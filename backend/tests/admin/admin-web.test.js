const request = require('supertest');
const app = require('../../src/app');
const Post = require('../../src/modules/post/post.model');
const { Report } = require('../../src/modules/report/report.model');
const { AdminAction } = require('../../src/modules/admin/adminAction.model');
const { createAdmin } = require('../../src/modules/admin/admin.account');
const { setupDatabase } = require('../helpers/db');
const { createUserAndLogin, auth } = require('../helpers/auth');
const { vnDateTime } = require('../../src/utils/vnTime');

// ── WBS 4.20: Báo cáo, Người dùng, Nhật ký trên trang quản trị (US-26 trên web) ──

setupDatabase();

const ADMIN_EMAIL = 'quantri@badminton.vn';
let adminToken;
let host;
let post;
let reporters;

const createPost = async (token, courtName = 'Sân Bị Báo') =>
    (
        await request(app)
            .post('/api/posts')
            .set(auth(token))
            .send({
                courtName,
                district: 'Hà Đông',
                startsAt: vnDateTime(1, 19).toISOString(),
                endsAt: vnDateTime(1, 21).toISOString(),
                levelMin: 'YEU',
                levelMax: 'GIOI',
                pricePerPerson: 50_000,
                slots: { any: 5 }
            })
            .expect(201)
    ).body.data;

const report = (postId, token, reason = 'fake') => request(app).post(`/api/posts/${postId}/report`).set(auth(token)).send({ reason }).expect(201);
const hideByReports = async () => {
    for (const r of reporters) await report(post.id, r.token);
};
const get = (path) => request(app).get(`/api/admin${path}`).set(auth(adminToken));
const post_ = (path, body) => request(app).post(`/api/admin${path}`).set(auth(adminToken)).send(body);

beforeEach(async () => {
    await createAdmin({ email: ADMIN_EMAIL, displayName: 'Quản Trị', password: 'QuanTri@2026' }, 'test');
    adminToken = (await request(app).post('/api/auth/login').send({ email: ADMIN_EMAIL, password: 'QuanTri@2026' }).expect(200)).body.data
        .token;
    host = await createUserAndLogin({ displayName: 'Chủ Kèo Giả' });
    post = await createPost(host.token);
    reporters = await Promise.all([1, 2, 3].map(() => createUserAndLogin()));
});

describe('chỉ token quản trị', () => {
    test('token người chơi bị từ chối ở mọi API mới', async () => {
        for (const [method, path] of [
            ['get', '/reports'],
            ['get', '/users'],
            ['get', `/users/${host.user.id}`],
            ['get', '/actions'],
            ['post', `/posts/${post.id}/hide`],
            ['post', `/users/${host.user.id}/lock`]
        ]) {
            const res = await request(app)[method](`/api/admin${path}`).set(auth(host.token)).send({ reason: 'x' });
            expect(res.status).toBe(403);
            expect(res.body.code).toBe('NOT_ADMIN');
        }
    });
});

describe('Báo cáo', () => {
    test('danh sách theo kèo, kèm chủ kèo và lịch sử; khôi phục ghi người làm là tài khoản quản trị', async () => {
        expect((await get('/reports').expect(200)).body.data).toEqual([]);
        await hideByReports();
        const [group] = (await get('/reports').expect(200)).body.data;
        expect(group.post).toMatchObject({ id: post.id, hiddenBy: 'reports' });
        expect(group.host).toMatchObject({ email: host.user.email, locked: false });
        expect(group.reports).toHaveLength(3);

        const noReason = await post_(`/posts/${post.id}/restore`, {}).expect(400);
        expect(noReason.body).toMatchObject({ code: 'ADMIN_ACTION_FAILED', message: 'Thiếu lý do (--reason "...")' });

        expect((await post_(`/posts/${post.id}/restore`, { reason: 'Đã gọi sân, có lịch thật' }).expect(200)).body.data).toEqual({ resolved: 3 });
        expect((await Post.findById(post.id)).hiddenAt).toBeNull();
        expect((await get('/reports').expect(200)).body.data).toEqual([]);
        expect((await get('/reports?all=1').expect(200)).body.data[0].reports[0]).toMatchObject({ status: 'resolved', resolution: 'restored' });

        const action = await AdminAction.findOne({ action: 'restore_post' }).lean();
        expect(action.by).toBe(ADMIN_EMAIL);
        expect(String(action.actor)).toBeTruthy();

        const again = await post_(`/posts/${post.id}/restore`, { reason: 'x' }).expect(409);
        expect(again.body.message).toBe('Kèo này không bị ẩn');
        expect((await post_('/posts/000000000000000000000000/hide', { reason: 'x' }).expect(404)).body.code).toBe('ADMIN_ACTION_FAILED');
        expect((await post_('/posts/khong-phai-ma/hide', { reason: 'x' }).expect(400)).body.message).toContain('Mã kèo không hợp lệ');
    });

    test('ẩn hẳn kèo; tham số limit sai báo lỗi', async () => {
        await report(post.id, reporters[0].token, 'scam');
        expect((await post_(`/posts/${post.id}/hide`, { reason: 'Quảng cáo sân' }).expect(200)).body.data).toEqual({ resolved: 1 });
        expect((await Post.findById(post.id)).hiddenBy).toBe('admin');
        expect((await get('/reports?limit=0').expect(400)).body.code).toBe('VALIDATION_ERROR');
    });

    test('phản hồi điểm danh: chấp nhận / bác bỏ', async () => {
        const who = reporters[0];
        await request(app).post(`/api/posts/${post.id}/join`).set(auth(who.token)).expect(200);
        await Post.updateOne({ _id: post.id }, { $set: { startsAt: new Date(Date.now() - 3600e3), endsAt: new Date(Date.now() + 3600e3) } });
        await request(app)
            .put(`/api/posts/${post.id}/attendance`)
            .set(auth(host.token))
            .send({ attendance: [{ userId: who.user.id, attended: false }] })
            .expect(200);
        await request(app).post(`/api/posts/${post.id}/attendance/dispute`).set(auth(who.token)).send({ note: 'Tôi có đến' }).expect(201);
        const id = (await Report.findOne({ type: 'attendance_dispute' }))._id.toString();

        expect((await post_(`/reports/${id}/accept`, { reason: 'Sân xác nhận' }).expect(200)).body.data).toEqual({ resolution: 'accepted' });
        expect((await post_(`/reports/${id}/reject`, { reason: 'x' }).expect(409)).body.message).toBe('Phản hồi này đã được xử lý');
    });
});

describe('Người dùng', () => {
    test('tìm theo email / tên, lọc đang khóa, phân trang; xem chi tiết', async () => {
        const all = (await get('/users').expect(200)).body.data;
        expect(all).toMatchObject({ total: 4, page: 1, limit: 20 });
        expect(all.items[0]).toHaveProperty('history');
        expect(all.items.every((u) => u.test === true)).toBe(true);

        const found = (await get(`/users?q=${encodeURIComponent('chủ kèo')}`).expect(200)).body.data;
        expect(found.items.map((u) => u.email)).toEqual([host.user.email]);
        expect((await get('/users?q=.*').expect(200)).body.data.total).toBe(0);
        expect((await get('/users?locked=1').expect(200)).body.data.total).toBe(0);
        expect((await get('/users?page=0').expect(400)).body.code).toBe('VALIDATION_ERROR');

        const detail = (await get(`/users/${host.user.id}`).expect(200)).body.data;
        expect(detail).toMatchObject({ email: host.user.email, lockedAt: null, history: { posts: 1 } });
        expect(detail.posts[0].id).toBe(post.id);
        expect(detail).not.toHaveProperty('password');
        expect((await get('/users/khong-co').expect(404)).body.code).toBe('ADMIN_ACTION_FAILED');
        expect((await get('/users/000000000000000000000000').expect(404)).body.message).toContain('Không tìm thấy tài khoản');
    });

    test('khóa: đăng xuất người đó, ẩn kèo sắp tới; mở khóa', async () => {
        expect((await post_(`/users/${host.user.id}/lock`, { reason: 'Đăng kèo giả nhiều lần' }).expect(200)).body.data).toEqual({
            email: host.user.email,
            hiddenPosts: 1
        });
        expect((await request(app).get('/api/users/me').set(auth(host.token))).status).toBe(401);
        expect((await get('/users?locked=1').expect(200)).body.data.items.map((u) => u.id)).toEqual([host.user.id]);
        expect((await post_(`/users/${host.user.id}/lock`, { reason: 'x' }).expect(409)).body.message).toBe('Tài khoản này đã bị khóa');

        await post_(`/users/${host.user.id}/unlock`, { reason: 'Đã xác minh' }).expect(200);
        expect((await get(`/users/${host.user.id}`).expect(200)).body.data.lockedAt).toBeNull();
    });
});

describe('Nhật ký', () => {
    test('mới nhất trước, có người làm, đối tượng; xem thêm bằng before', async () => {
        await post_(`/users/${host.user.id}/lock`, { reason: 'Lần 1' }).expect(200);
        await post_(`/users/${host.user.id}/unlock`, { reason: 'Lần 2' }).expect(200);

        const rows = (await get('/actions').expect(200)).body.data;
        expect(rows.map((a) => a.action)).toEqual(['unlock_user', 'lock_user', 'create_admin']);
        expect(rows[0]).toMatchObject({ by: ADMIN_EMAIL, user: host.user.email, reason: 'Lần 2' });
        expect(rows[2]).toMatchObject({ admin: ADMIN_EMAIL, by: 'test' });

        const page1 = (await get('/actions?limit=2').expect(200)).body.data;
        expect(page1).toHaveLength(2);
        const page2 = (await get(`/actions?limit=2&before=${encodeURIComponent(page1[1].at)}`).expect(200)).body.data;
        expect(page2.map((a) => a.action)).toEqual(['create_admin']);
        expect((await get('/actions?before=hom-qua').expect(400)).body.code).toBe('VALIDATION_ERROR');
    });
});
