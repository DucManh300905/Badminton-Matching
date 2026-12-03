const request = require('supertest');
const app = require('../../src/app');
const Post = require('../../src/modules/post/post.model');
const postService = require('../../src/modules/post/post.service');
const { setupDatabase } = require('../helpers/db');
const { createUserAndLogin, auth } = require('../helpers/auth');
const { vnDateTime } = require('../../src/utils/vnTime');

// ── US-36: chi tiêu theo tháng (6 tháng gần nhất, giờ VN) ──

setupDatabase();

const NOW = new Date('2026-12-20T05:00:00Z');

const createPost = async (token, price = 50_000) =>
    (
        await request(app)
            .post('/api/posts')
            .set(auth(token))
            .send({
                courtName: `Sân ${Math.random()}`,
                district: 'Long Biên',
                startsAt: vnDateTime(1, 19).toISOString(),
                endsAt: vnDateTime(1, 21).toISOString(),
                levelMin: 'YEU',
                levelMax: 'GIOI',
                pricePerPerson: price,
                slots: { any: 3 }
            })
            .expect(201)
    ).body.data;

/** Dời kèo về một thời điểm cố định (giờ VN) */
const moveTo = (id, isoVn) => {
    const start = new Date(`${isoVn}+07:00`);
    return Post.updateOne({ _id: id }, { $set: { startsAt: start, endsAt: new Date(start.getTime() + 2 * 3600e3) } });
};

describe('Chi tiêu theo tháng', () => {
    test('phần của mình theo từng khoản; chưa có chi phí thì theo giá dự kiến (ước tính); bỏ kèo hủy, kèo chưa diễn ra, kèo quá 6 tháng', async () => {
        const host = await createUserAndLogin();
        const b = await createUserAndLogin();
        const join = (id) => request(app).post(`/api/posts/${id}/join`).set(auth(b.token)).expect(200);

        // Tháng 12: kèo có chi phí (sân 300k cả 2 người, ăn 100k chỉ B) → B 250k, chủ kèo 150k
        const p1 = await createPost(host.token);
        await join(p1.id);
        await request(app)
            .put(`/api/posts/${p1.id}/costs`)
            .set(auth(host.token))
            .send({
                guests: [],
                expenses: [
                    { kind: 'court', amount: 300_000, everyone: true },
                    { kind: 'food', amount: 100_000, everyone: false, sharedBy: [`u:${b.user.id}`] }
                ]
            })
            .expect(200);
        await moveTo(p1.id, '2026-12-05T19:00:00');
        // Tháng 12: chưa có chi phí → B ước tính 70k
        const p2 = await createPost(host.token, 70_000);
        await join(p2.id);
        await moveTo(p2.id, '2026-12-01T00:30:00'); // đầu tháng theo giờ VN (UTC vẫn là 30/11)
        // Tháng 10: có chi phí → B 60k
        const p3 = await createPost(host.token);
        await join(p3.id);
        await request(app).put(`/api/posts/${p3.id}/costs`).set(auth(host.token)).send({ guests: [], expenses: [{ kind: 'court', amount: 120_000, everyone: true }] }).expect(200);
        await moveTo(p3.id, '2026-10-10T19:00:00');
        // Bỏ qua: kèo hủy, kèo chưa diễn ra (sau NOW), kèo tháng 6 (quá 6 tháng)
        const p4 = await createPost(host.token);
        await join(p4.id);
        await request(app).post(`/api/posts/${p4.id}/cancel`).set(auth(host.token)).expect(200);
        await moveTo(p4.id, '2026-12-10T19:00:00');
        const p5 = await createPost(host.token);
        await join(p5.id);
        await moveTo(p5.id, '2026-12-25T19:00:00');
        const p6 = await createPost(host.token);
        await join(p6.id);
        await moveTo(p6.id, '2026-06-15T19:00:00');

        const mine = await postService.spendingByMonth(b.user.id, NOW);
        expect(mine.months.map((m) => m.month)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
        expect(mine.months[5]).toEqual({ month: '2026-12', total: 320_000, posts: 2, estimated: 1 });
        expect(mine.months[3]).toEqual({ month: '2026-10', total: 60_000, posts: 1, estimated: 0 });
        expect(mine.months[4]).toEqual({ month: '2026-11', total: 0, posts: 0, estimated: 0 });
        expect(mine.total).toBe(380_000);

        // Chủ kèo: phần của chính mình
        const hostSpend = await postService.spendingByMonth(host.user.id, NOW);
        expect(hostSpend.months[5]).toMatchObject({ total: 150_000 + 70_000, posts: 2, estimated: 1 });
    });

    test('API: cần đăng nhập, trả 6 tháng', async () => {
        await request(app).get('/api/users/me/spending').expect(401);
        const u = await createUserAndLogin();
        const res = await request(app).get('/api/users/me/spending').set(auth(u.token)).expect(200);
        expect(res.body.data.months).toHaveLength(6);
        expect(res.body.data.total).toBe(0);
    });
});
