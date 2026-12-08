const request = require('supertest');
const app = require('../../src/app');
const Post = require('../../src/modules/post/post.model');
const { PostEvent } = require('../../src/modules/post/postEvent.model');
const { Report } = require('../../src/modules/report/report.model');
const { setupDatabase } = require('../helpers/db');
const { createUserAndLogin, auth } = require('../helpers/auth');
const { vnDateTime } = require('../../src/utils/vnTime');

// ── US-25: báo cáo kèo có dấu hiệu giả; đủ 3 người khác nhau thì tạm ẩn (BR-20) ──

setupDatabase();

const createPost = async (token) =>
    (
        await request(app)
            .post('/api/posts')
            .set(auth(token))
            .send({
                courtName: 'Sân Báo Cáo',
                district: 'Cầu Giấy',
                startsAt: vnDateTime(1, 19).toISOString(),
                endsAt: vnDateTime(1, 21).toISOString(),
                levelMin: 'YEU',
                levelMax: 'GIOI',
                pricePerPerson: 50_000,
                slots: { any: 5 }
            })
            .expect(201)
    ).body.data;

const report = (postId, token, body) => request(app).post(`/api/posts/${postId}/report`).set(auth(token)).send(body);
const view = async (postId, token) => {
    const req = request(app).get(`/api/posts/${postId}`);
    return (await (token ? req.set(auth(token)) : req).expect(200)).body.data;
};
const listedIds = async () => (await request(app).get('/api/posts').expect(200)).body.data.map((p) => p.id);

let host;
let post;

beforeEach(async () => {
    host = await createUserAndLogin();
    post = await createPost(host.token);
});

describe('POST /api/posts/:id/report', () => {
    test('kiểm tra đầu vào: thiếu / sai lý do → 400, chủ kèo → 403, kèo không có → 404', async () => {
        const u = await createUserAndLogin();
        expect((await report(post.id, u.token, {})).status).toBe(400);
        expect((await report(post.id, u.token, { reason: 'other' })).status).toBe(400);
        expect((await report(post.id, u.token, { reason: 'fake', note: 'a'.repeat(301) })).status).toBe(400);
        expect((await report(post.id, u.token, { reason: 'fake', note: 12 })).status).toBe(400);
        const own = await report(post.id, host.token, { reason: 'fake' });
        expect(own.status).toBe(403);
        expect(own.body.code).toBe('IS_AUTHOR');
        expect((await report('64b7f0f0f0f0f0f0f0f0f0f0', u.token, { reason: 'fake' })).status).toBe(404);
        expect((await request(app).post(`/api/posts/${post.id}/report`).send({ reason: 'fake' })).status).toBe(401);
        expect(await Report.countDocuments()).toBe(0);
    });

    test('báo một lần; người báo thấy báo cáo của mình, chủ kèo và khách không thấy gì; nhật ký không có ghi chú', async () => {
        const u = await createUserAndLogin();
        const res = await report(post.id, u.token, { reason: 'scam', note: '  Đòi   chuyển cọc trước  ' }).expect(201);
        expect(res.body.data.myReport).toEqual({ reason: 'scam', note: 'Đòi chuyển cọc trước', at: expect.any(String) });
        expect(res.body.data.hidden).toBe(false);

        const again = await report(post.id, u.token, { reason: 'fake' });
        expect(again.status).toBe(409);
        expect(again.body.code).toBe('ALREADY_REPORTED');

        const hostView = await view(post.id, host.token);
        expect(hostView).not.toHaveProperty('myReport');
        expect(JSON.stringify(hostView)).not.toContain('Đòi chuyển cọc');
        expect(await view(post.id)).not.toHaveProperty('myReport');
        expect((await view(post.id, (await createUserAndLogin()).token)).myReport).toBeNull();

        const events = await PostEvent.find({ post: post.id, type: 'post_report' }).lean();
        expect(events).toHaveLength(1);
        expect(events[0].meta).toEqual({ reason: 'scam' });
    });

    test('3 người khác nhau báo → kèo tạm ẩn khỏi danh sách, không ai tham gia thêm được; nhật ký "hidden" một lần', async () => {
        const [a, b, c, d] = await Promise.all([1, 2, 3, 4].map(() => createUserAndLogin()));
        await report(post.id, a.token, { reason: 'fake' }).expect(201);
        await report(post.id, b.token, { reason: 'spam' }).expect(201);
        expect(await listedIds()).toContain(post.id);

        const res = await report(post.id, c.token, { reason: 'wrong_info' }).expect(201);
        expect(res.body.data.hidden).toBe(true);
        expect(await listedIds()).not.toContain(post.id);
        // Vẫn mở được bằng đường dẫn, chủ kèo vẫn thấy kèo của mình
        expect((await view(post.id, host.token)).hidden).toBe(true);

        const join = await request(app).post(`/api/posts/${post.id}/join`).set(auth(d.token));
        expect(join.status).toBe(409);
        expect(join.body.code).toBe('POST_HIDDEN');

        await report(post.id, d.token, { reason: 'fake' }).expect(201);
        const hidden = await PostEvent.find({ post: post.id, type: 'hidden' }).lean();
        expect(hidden).toHaveLength(1);
        expect(hidden[0].meta).toEqual({ reporters: 3 });
    });

    test('báo "Kèo không diễn ra" tính vào ngưỡng; một người báo cả hai loại chỉ tính một', async () => {
        const [a, b, c] = await Promise.all([1, 2, 3].map(() => createUserAndLogin()));
        for (const u of [a, b]) await request(app).post(`/api/posts/${post.id}/join`).set(auth(u.token)).expect(200);
        await Post.updateOne({ _id: post.id }, { $set: { startsAt: new Date(Date.now() - 3600e3), endsAt: new Date(Date.now() + 3600e3) } });

        await request(app).post(`/api/posts/${post.id}/not-happened`).set(auth(a.token)).send({}).expect(201);
        await report(post.id, a.token, { reason: 'fake' }).expect(201);
        await report(post.id, b.token, { reason: 'fake' }).expect(201);
        expect((await Post.findById(post.id)).hiddenAt).toBeNull();

        await request(app).post(`/api/posts/${post.id}/not-happened`).set(auth(b.token)).send({}).expect(201);
        expect((await Post.findById(post.id)).hiddenAt).toBeNull();

        await report(post.id, c.token, { reason: 'scam' }).expect(201);
        expect((await Post.findById(post.id)).hiddenAt).toBeInstanceOf(Date);
    });

    test('báo cáo đã được quản trị viên xử lý không còn tính; phản hồi điểm danh không tính', async () => {
        const users = await Promise.all([1, 2, 3, 4].map(() => createUserAndLogin()));
        for (const u of users.slice(0, 2)) await report(post.id, u.token, { reason: 'fake' }).expect(201);
        await Report.updateMany({ post: post.id }, { $set: { status: 'resolved' } });
        await report(post.id, users[2].token, { reason: 'fake' }).expect(201);
        await Report.create({ post: post.id, reporter: users[3].user.id, type: 'attendance_dispute', note: 'x' });
        expect((await Post.findById(post.id)).hiddenAt).toBeNull();
        expect(await listedIds()).toContain(post.id);
    });
});
