const request = require('supertest');
const app = require('../../src/app');
const Post = require('../../src/modules/post/post.model');
const { LevelRating } = require('../../src/modules/rating/levelRating.model');
const { summarizeRatings } = require('../../src/modules/rating/rating.service');
const { setupDatabase } = require('../helpers/db');
const { createUserAndLogin, auth } = require('../helpers/auth');
const { vnDateTime } = require('../../src/utils/vnTime');

// ── US-21: người cùng kèo đánh giá trình độ của nhau sau buổi chơi ──

setupDatabase();

let host;
let an;
let binh;
let chi;
let post;

const rate = (token, ratings, postId = post.id) => request(app).put(`/api/posts/${postId}/ratings`).set(auth(token)).send({ ratings });
const view = async (token) => {
    const req = request(app).get(`/api/posts/${post.id}`);
    return (await (token ? req.set(auth(token)) : req).expect(200)).body.data;
};
const setTimes = (startH, endH) =>
    Post.updateOne({ _id: post.id }, { $set: { startsAt: new Date(Date.now() + startH * 3600e3), endsAt: new Date(Date.now() + endH * 3600e3) } });

beforeEach(async () => {
    host = await createUserAndLogin({ displayName: 'Chủ' });
    an = await createUserAndLogin({ displayName: 'An' });
    binh = await createUserAndLogin({ displayName: 'Bình' });
    chi = await createUserAndLogin({ displayName: 'Chi' });
    post = (
        await request(app)
            .post('/api/posts')
            .set(auth(host.token))
            .send({
                courtName: 'Sân Đánh Giá',
                district: 'Tây Hồ',
                startsAt: vnDateTime(1, 19).toISOString(),
                endsAt: vnDateTime(1, 21).toISOString(),
                levelMin: 'YEU',
                levelMax: 'GIOI',
                pricePerPerson: 50_000,
                slots: { any: 4 }
            })
            .expect(201)
    ).body.data;
    for (const u of [an, binh, chi]) await request(app).post(`/api/posts/${post.id}/join`).set(auth(u.token)).expect(200);
});

describe('summarizeRatings', () => {
    test('dưới 3 lượt → null; lấy ý kiến nhiều nhất, hòa thì ưu tiên "đúng trình độ"; chỉ tính trình độ hiện tại', () => {
        const row = (verdict, n, ratedLevel = 'TB') => ({ verdict, ratedLevel, n });
        expect(summarizeRatings([row('right', 2)], 'TB')).toBeNull();
        expect(summarizeRatings([row('right', 1), row('higher', 3)], 'TB')).toEqual({ verdict: 'higher', count: 3, total: 4 });
        expect(summarizeRatings([row('right', 2), row('lower', 2)], 'TB')).toEqual({ verdict: 'right', count: 2, total: 4 });
        expect(summarizeRatings([row('higher', 5, 'YEU')], 'TB')).toBeNull();
        expect(summarizeRatings(undefined, 'TB')).toBeNull();
    });
});

describe('PUT /api/posts/:id/ratings', () => {
    test('chưa kết thúc → 409 NOT_ENDED; người ngoài → 403; kèo đã hủy → 409', async () => {
        await setTimes(-1, 1);
        const early = await rate(an.token, [{ userId: binh.user.id, verdict: 'right' }]);
        expect(early.status).toBe(409);
        expect(early.body.code).toBe('NOT_ENDED');
        expect((await view(an.token)).rating).toEqual({ canRate: false, targets: [], mine: {} });

        await setTimes(-3, -1);
        const outsider = await createUserAndLogin();
        expect((await rate(outsider.token, [{ userId: binh.user.id, verdict: 'right' }])).status).toBe(403);
        await Post.updateOne({ _id: post.id }, { $set: { status: 'closed' } });
        expect((await rate(an.token, [{ userId: binh.user.id, verdict: 'right' }])).status).toBe(409);
    });

    test('sau giờ kết thúc: chấm được chủ kèo và người cùng kèo, sửa lại được; chỉ thấy lượt mình chấm', async () => {
        await setTimes(-3, -1);
        const before = (await view(an.token)).rating;
        expect(before.canRate).toBe(true);
        expect(before.targets.map((t) => [t.displayName, t.isHost, t.level])).toEqual([
            ['Chủ', true, 'TB'],
            ['Bình', false, 'TB'],
            ['Chi', false, 'TB']
        ]);
        expect(await view()).not.toHaveProperty('rating');

        const res = await rate(an.token, [
            { userId: host.user.id, verdict: 'right' },
            { userId: binh.user.id, verdict: 'higher' }
        ]).expect(200);
        expect(res.body.data.rating.mine).toEqual({ [host.user.id]: 'right', [binh.user.id]: 'higher' });

        await rate(an.token, [{ userId: binh.user.id, verdict: 'lower' }]).expect(200);
        expect(await LevelRating.countDocuments()).toBe(2);
        expect((await view(an.token)).rating.mine[binh.user.id]).toBe('lower');
        // Bình không thấy ai đã chấm mình
        expect((await view(binh.token)).rating.mine).toEqual({});
    });

    test('đầu vào sai → 400: tự chấm, người ngoài kèo, trùng người, kết quả lạ, danh sách rỗng', async () => {
        await setTimes(-3, -1);
        const outsider = await createUserAndLogin();
        expect((await rate(an.token, [{ userId: an.user.id, verdict: 'right' }])).status).toBe(400);
        expect((await rate(an.token, [{ userId: outsider.user.id, verdict: 'right' }])).status).toBe(400);
        expect(
            (await rate(an.token, [
                { userId: binh.user.id, verdict: 'right' },
                { userId: binh.user.id, verdict: 'lower' }
            ])).status
        ).toBe(400);
        expect((await rate(an.token, [{ userId: binh.user.id, verdict: 'great' }])).status).toBe(400);
        expect((await rate(an.token, [])).status).toBe(400);
        expect(await LevelRating.countDocuments()).toBe(0);
    });

    test('người bị ghi vắng không chấm được và không bị chấm', async () => {
        await setTimes(-3, -1);
        await request(app)
            .put(`/api/posts/${post.id}/attendance`)
            .set(auth(host.token))
            .send({ attendance: [{ userId: chi.user.id, attended: false }] })
            .expect(200);
        const absent = await rate(chi.token, [{ userId: an.user.id, verdict: 'right' }]);
        expect(absent.status).toBe(403);
        expect(absent.body.code).toBe('ABSENT');
        expect((await rate(an.token, [{ userId: chi.user.id, verdict: 'right' }])).status).toBe(400);
        expect((await view(an.token)).rating.targets.map((t) => t.displayName)).toEqual(['Chủ', 'Bình']);
    });

    test('đủ 3 lượt thì người trong kèo thấy kết quả gộp; đổi trình độ thì lượt cũ không tính', async () => {
        await setTimes(-3, -1);
        await rate(host.token, [{ userId: binh.user.id, verdict: 'higher' }]).expect(200);
        await rate(an.token, [{ userId: binh.user.id, verdict: 'higher' }]).expect(200);
        const two = (await view(an.token)).participants.find((p) => p.id === binh.user.id);
        expect(two.levelRating).toBeNull();

        await rate(chi.token, [{ userId: binh.user.id, verdict: 'right' }]).expect(200);
        const three = (await view(an.token)).participants.find((p) => p.id === binh.user.id);
        expect(three.levelRating).toEqual({ verdict: 'higher', count: 2, total: 3 });
        expect((await view()).participants.find((p) => p.id === binh.user.id)).not.toHaveProperty('levelRating');

        const me = (await request(app).get('/api/users/me/reliability').set(auth(binh.token)).expect(200)).body.data;
        expect(me).toMatchObject({ levelRating: { verdict: 'higher', count: 2, total: 3 }, levelRatingCount: 3, minRatings: 3 });

        await request(app).put('/api/users/me').set(auth(binh.token)).send({ displayName: 'Bình', gender: 'male', level: 'KHA' }).expect(200);
        expect((await view(an.token)).participants.find((p) => p.id === binh.user.id).levelRating).toBeNull();
    });
});
