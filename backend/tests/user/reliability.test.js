const request = require('supertest');
const app = require('../../src/app');
const Post = require('../../src/modules/post/post.model');
const { PostEvent } = require('../../src/modules/post/postEvent.model');
const { Report } = require('../../src/modules/report/report.model');
const { setupDatabase } = require('../helpers/db');
const { createUserAndLogin, auth } = require('../helpers/auth');
const { vnDateTime } = require('../../src/utils/vnTime');

// ── US-29: độ tin cậy "đã chơi N kèo · có mặt X%" ──

setupDatabase();

const DAY = 86400e3;
let host;
let me;

beforeEach(async () => {
    host = await createUserAndLogin();
    me = await createUserAndLogin();
});

/** Kèo đã diễn ra `daysAgo` ngày trước, `me` tham gia với điểm danh `attended` */
const pastPost = (attended, { daysAgo = 2, status = 'open', user = me.user.id } = {}) =>
    Post.create({
        author: host.user.id,
        courtName: 'Sân Đã Chơi',
        district: 'Đống Đa',
        startsAt: new Date(Date.now() - daysAgo * DAY),
        endsAt: new Date(Date.now() - daysAgo * DAY + 2 * 3600e3),
        levelMin: 'YEU',
        levelMax: 'GIOI',
        pricePerPerson: 50_000,
        slots: { any: 5 },
        status,
        participants: [{ user, slot: 'any', attended }]
    });

const lateLeave = (post) => PostEvent.create({ post: post._id, user: me.user.id, type: 'leave', at: new Date(), meta: { slot: 'any', late: true } });
const mine = async () => (await request(app).get('/api/users/me/reliability').set(auth(me.token)).expect(200)).body.data;

describe('GET /api/users/me/reliability', () => {
    test('người mới: chưa có gì, chưa hiện tỉ lệ; cần đăng nhập', async () => {
        expect(await mine()).toEqual({ marked: 0, played: 0, absent: 0, lateLeaves: 0, rate: null, minMarked: 3, restrictedUntil: null, levelRating: null, levelRatingCount: 0, minRatings: 3 });
        expect((await request(app).get('/api/users/me/reliability')).status).toBe(401);
    });

    test('chưa đủ 3 kèo được điểm danh thì chưa có tỉ lệ; đủ thì có; chưa điểm danh và kèo đã hủy không tính', async () => {
        await pastPost(true);
        await pastPost(false);
        await pastPost(null);
        await pastPost(false, { status: 'closed' });
        expect(await mine()).toMatchObject({ marked: 2, played: 1, absent: 1, rate: null });

        await pastPost(true);
        expect(await mine()).toMatchObject({ marked: 3, played: 2, absent: 1, rate: 67 });
    });

    test('rời sát giờ tính nửa lần vắng; kèo bị hủy sau đó thì không tính', async () => {
        for (let i = 0; i < 3; i += 1) await pastPost(true);
        await lateLeave(await pastPost(null, { user: host.user.id }));
        await lateLeave(await pastPost(null, { user: host.user.id, status: 'closed' }));
        // (3 + 0,5) / 4 = 87,5%
        expect(await mine()).toMatchObject({ marked: 3, played: 3, lateLeaves: 1, rate: 88 });
    });

    test('lần vắng có phản hồi đang chờ chưa tính; bị bác bỏ thì tính', async () => {
        for (let i = 0; i < 3; i += 1) await pastPost(true);
        const absent = await pastPost(false);
        const report = await Report.create({ post: absent._id, reporter: me.user.id, type: 'attendance_dispute', note: 'Tôi có đến' });
        expect(await mine()).toMatchObject({ marked: 3, absent: 0, rate: 100 });

        await Report.updateOne({ _id: report._id }, { $set: { status: 'resolved', resolution: 'rejected' } });
        expect(await mine()).toMatchObject({ marked: 4, absent: 1, rate: 75 });
    });
});

describe('Chi tiết kèo: độ tin cậy của người tham gia', () => {
    test('người trong kèo thấy "đã chơi · có mặt", chưa đủ kèo thì null; khách và người ngoài không thấy', async () => {
        for (let i = 0; i < 3; i += 1) await pastPost(i < 2);
        const other = await createUserAndLogin();
        const post = (
            await request(app)
                .post('/api/posts')
                .set(auth(host.token))
                .send({
                    courtName: 'Sân Sắp Chơi',
                    district: 'Cầu Giấy',
                    startsAt: vnDateTime(1, 19).toISOString(),
                    endsAt: vnDateTime(1, 21).toISOString(),
                    levelMin: 'YEU',
                    levelMax: 'GIOI',
                    pricePerPerson: 50_000,
                    slots: { any: 4 }
                })
                .expect(201)
        ).body.data;
        await request(app).post(`/api/posts/${post.id}/join`).set(auth(me.token)).expect(200);
        const joined = await request(app).post(`/api/posts/${post.id}/join`).set(auth(other.token)).expect(200);

        const byName = (data, id) => data.participants.find((p) => p.id === id);
        expect(byName(joined.body.data, me.user.id).reliability).toEqual({ played: 2, rate: 67 });
        expect(byName(joined.body.data, other.user.id).reliability).toBeNull();

        const hostView = (await request(app).get(`/api/posts/${post.id}`).set(auth(host.token)).expect(200)).body.data;
        expect(byName(hostView, me.user.id).reliability).toEqual({ played: 2, rate: 67 });

        const guest = (await request(app).get(`/api/posts/${post.id}`).expect(200)).body.data;
        expect(byName(guest, me.user.id)).not.toHaveProperty('reliability');
        const outsider = await createUserAndLogin();
        const outView = (await request(app).get(`/api/posts/${post.id}`).set(auth(outsider.token)).expect(200)).body.data;
        expect(byName(outView, me.user.id)).not.toHaveProperty('reliability');
    });
});
