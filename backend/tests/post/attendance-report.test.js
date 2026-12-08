const request = require('supertest');
const app = require('../../src/app');
const Post = require('../../src/modules/post/post.model');
const { PostEvent } = require('../../src/modules/post/postEvent.model');
const { Report } = require('../../src/modules/report/report.model');
const { setupDatabase } = require('../helpers/db');
const { createUserAndLogin, auth } = require('../helpers/auth');
const { vnDateTime } = require('../../src/utils/vnTime');

// ── US-28: người bị ghi "Không đến" phản hồi; người tham gia báo "Kèo không diễn ra" ──

setupDatabase();

const createPost = async (token) =>
    (
        await request(app)
            .post('/api/posts')
            .set(auth(token))
            .send({
                courtName: 'Sân Điểm Danh',
                district: 'Đống Đa',
                startsAt: vnDateTime(1, 19).toISOString(),
                endsAt: vnDateTime(1, 21).toISOString(),
                levelMin: 'YEU',
                levelMax: 'GIOI',
                pricePerPerson: 50_000,
                slots: { any: 3 }
            })
            .expect(201)
    ).body.data;

const startNow = (postId) =>
    Post.updateOne({ _id: postId }, { $set: { startsAt: new Date(Date.now() - 3600e3), endsAt: new Date(Date.now() + 3600e3) } });

const view = async (postId, token) => (await request(app).get(`/api/posts/${postId}`).set(auth(token)).expect(200)).body.data;
const dispute = (postId, token, body) => request(app).post(`/api/posts/${postId}/attendance/dispute`).set(auth(token)).send(body);
const notHappened = (postId, token, body = {}) => request(app).post(`/api/posts/${postId}/not-happened`).set(auth(token)).send(body);

let host;
let an;
let binh;
let outsider;
let post;

beforeEach(async () => {
    host = await createUserAndLogin();
    an = await createUserAndLogin();
    binh = await createUserAndLogin();
    outsider = await createUserAndLogin();
    post = await createPost(host.token);
    await request(app).post(`/api/posts/${post.id}/join`).set(auth(an.token)).expect(200);
    await request(app).post(`/api/posts/${post.id}/join`).set(auth(binh.token)).expect(200);
});

describe('POST /api/posts/:id/attendance/dispute', () => {
    test('chưa bị ghi vắng → 409 NOT_ABSENT; người ngoài kèo → 403', async () => {
        const res = await dispute(post.id, an.token, { note: 'Tôi có đến' });
        expect(res.status).toBe(409);
        expect(res.body.code).toBe('NOT_ABSENT');
        expect((await dispute(post.id, outsider.token, { note: 'x' })).status).toBe(403);
        expect((await dispute(post.id, host.token, { note: 'x' })).status).toBe(403);
    });

    test('bị ghi vắng: phản hồi một lần, chủ kèo chỉ thấy nhãn, nhật ký không có nội dung', async () => {
        await startNow(post.id);
        await request(app)
            .put(`/api/posts/${post.id}/attendance`)
            .set(auth(host.token))
            .send({ attendance: [{ userId: an.user.id, attended: false }, { userId: binh.user.id, attended: false }] })
            .expect(200);

        // Thiếu lý do / quá dài → 400
        expect((await dispute(post.id, an.token, { note: '   ' })).status).toBe(400);
        expect((await dispute(post.id, an.token, { note: 'a'.repeat(301) })).status).toBe(400);

        const res = await dispute(post.id, an.token, { note: '  Tôi đến   muộn 15 phút  ' }).expect(201);
        expect(res.body.data.payment.dispute).toEqual({ note: 'Tôi đến muộn 15 phút', at: expect.any(String), resolution: null });

        // Lần hai → 409
        const again = await dispute(post.id, an.token, { note: 'Lần nữa' });
        expect(again.status).toBe(409);
        expect(again.body.code).toBe('ALREADY_REPORTED');

        const hostView = await view(post.id, host.token);
        const people = Object.fromEntries(hostView.participants.map((p) => [p.id, p]));
        expect(people[an.user.id].disputed).toBe(true);
        expect(people[binh.user.id].disputed).toBe(false);
        expect(JSON.stringify(hostView)).not.toContain('muộn 15 phút');

        // Người khác trong kèo không thấy nhãn, không thấy phản hồi của người khác
        const binhView = await view(post.id, binh.token);
        expect(binhView.participants.every((p) => !('disputed' in p))).toBe(true);
        expect(binhView.payment.dispute).toBeNull();

        const events = await PostEvent.find({ post: post.id, type: 'attendance_dispute' }).lean();
        expect(events).toHaveLength(1);
        expect(String(events[0].user)).toBe(an.user.id);
        expect(events[0].meta).toBeUndefined();
        expect(await Report.countDocuments({ post: post.id, type: 'attendance_dispute', status: 'open' })).toBe(1);
    });

    test('chủ kèo sửa lại thành "Có đến" → nhãn "Có phản hồi" mất', async () => {
        await startNow(post.id);
        const mark = (attended) =>
            request(app).put(`/api/posts/${post.id}/attendance`).set(auth(host.token)).send({ attendance: [{ userId: an.user.id, attended }] }).expect(200);
        await mark(false);
        await dispute(post.id, an.token, { note: 'Tôi có đến' }).expect(201);
        await mark(true);
        expect((await view(post.id, host.token)).participants.find((p) => p.id === an.user.id).disputed).toBe(false);
    });
});

describe('POST /api/posts/:id/not-happened', () => {
    test('trước giờ bắt đầu → 409 NOT_STARTED; chủ kèo, người ngoài → 403', async () => {
        expect((await view(post.id, an.token)).payment.canReportNotHappened).toBe(false);
        const res = await notHappened(post.id, an.token);
        expect(res.status).toBe(409);
        expect(res.body.code).toBe('NOT_STARTED');
        await startNow(post.id);
        expect((await notHappened(post.id, host.token)).status).toBe(403);
        expect((await notHappened(post.id, outsider.token)).status).toBe(403);
    });

    test('từ giờ bắt đầu: báo một lần (ghi chú không bắt buộc), chủ kèo không thấy ai báo', async () => {
        await startNow(post.id);
        expect((await view(post.id, an.token)).payment.canReportNotHappened).toBe(true);

        const res = await notHappened(post.id, an.token).expect(201);
        expect(res.body.data.payment.notHappenedAt).toEqual(expect.any(String));
        expect(res.body.data.payment.canReportNotHappened).toBe(false);
        expect((await notHappened(post.id, an.token, { note: 'Sân đóng cửa' })).body.code).toBe('ALREADY_REPORTED');
        await notHappened(post.id, binh.token, { note: 'Sân đóng cửa' }).expect(201);

        const hostView = await view(post.id, host.token);
        expect(JSON.stringify(hostView)).not.toMatch(/notHappened|Sân đóng cửa/);
        expect(await PostEvent.countDocuments({ post: post.id, type: 'not_happened' })).toBe(2);
        expect(await Report.countDocuments({ post: post.id, type: 'not_happened' })).toBe(2);
    });

    test('kèo đã hủy → 409 POST_NOT_OPEN', async () => {
        await request(app).post(`/api/posts/${post.id}/cancel`).set(auth(host.token)).expect(200);
        await startNow(post.id);
        expect((await notHappened(post.id, an.token)).body.code).toBe('POST_NOT_OPEN');
    });

    test('ghi chú sai kiểu → 400', async () => {
        await startNow(post.id);
        expect((await notHappened(post.id, an.token, { note: 123 })).status).toBe(400);
    });
});
