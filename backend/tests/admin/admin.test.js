const request = require('supertest');
const app = require('../../src/app');
const Post = require('../../src/modules/post/post.model');
const { PostEvent } = require('../../src/modules/post/postEvent.model');
const { Report } = require('../../src/modules/report/report.model');
const { AdminAction } = require('../../src/modules/admin/adminAction.model');
const { parseAdminArgs, runCommand } = require('../../src/modules/admin/admin.cli');
const { setupDatabase } = require('../helpers/db');
const { createUserAndLogin, auth, PASSWORD } = require('../helpers/auth');
const { vnDateTime } = require('../../src/utils/vnTime');

// ── US-26: lệnh quản trị trên máy chủ ──

setupDatabase();

const ENV = { ADMIN_NAME: 'Mạnh' };
const admin = async (...argv) => runCommand(parseAdminArgs(argv, ENV));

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

const report = (postId, token, reason = 'fake', note) => request(app).post(`/api/posts/${postId}/report`).set(auth(token)).send({ reason, note }).expect(201);
const listedIds = async () => (await request(app).get('/api/posts').expect(200)).body.data.map((p) => p.id);
const login = (email, password = PASSWORD) => request(app).post('/api/auth/login').send({ email, password });

let host;
let post;
let reporters;

beforeEach(async () => {
    host = await createUserAndLogin({ displayName: 'Chủ Kèo Giả' });
    post = await createPost(host.token);
    reporters = await Promise.all([1, 2, 3].map(() => createUserAndLogin()));
});

const hideByReports = async () => {
    await report(post.id, reporters[0].token, 'scam', 'Đòi cọc trước');
    await report(post.id, reporters[1].token, 'fake');
    await report(post.id, reporters[2].token, 'spam');
};

describe('parseAdminArgs', () => {
    test('đọc lệnh, mã, lý do, người làm; báo lỗi rõ ràng', () => {
        expect(parseAdminArgs([], ENV).command).toBe('help');
        expect(parseAdminArgs(['restore', 'abc', '--reason', 'Kèo thật'], ENV)).toMatchObject({
            command: 'restore',
            target: 'abc',
            reason: 'Kèo thật',
            by: 'Mạnh'
        });
        expect(parseAdminArgs(['reports', '--all', '--limit', '5', '--by', 'An'], ENV)).toMatchObject({ all: true, limit: 5, by: 'An' });
        expect(() => parseAdminArgs(['xoa'], ENV)).toThrow('Lệnh không có');
        expect(() => parseAdminArgs(['restore', 'abc'], ENV)).toThrow('cần lý do');
        expect(() => parseAdminArgs(['lock', '--reason', 'x'], ENV)).toThrow('cần mã kèo / email');
        expect(() => parseAdminArgs(['reports', '--limit', '0'], ENV)).toThrow('--limit');
        expect(() => parseAdminArgs(['reports', 'thừa'], ENV)).toThrow('Tham số không hợp lệ');
        expect(() => parseAdminArgs(['hide', 'abc', '--reason'], ENV)).toThrow('Thiếu giá trị');
    });
});

describe('reports, user, log', () => {
    test('liệt kê báo cáo đang chờ theo kèo, kèm chủ kèo, lịch sử, ghi chú; không có gì thì báo', async () => {
        expect(await admin('reports')).toBe('Không có báo cáo nào đang chờ.');
        await hideByReports();
        const out = await admin('reports');
        expect(out).toContain(`Kèo ${post.id}  Sân Bị Báo (Hà Đông)`);
        expect(out).toContain('TẠM ẨN (đủ người báo cáo)');
        expect(out).toContain(`Chủ kèo: Chủ Kèo Giả <${host.user.email}>`);
        expect(out).toContain('đã đăng 1 kèo · hủy 0 · bị báo cáo 1 · đang ẩn 1');
        expect(out).toContain('Báo cáo kèo (lừa đảo, thu tiền trước)');
        expect(out).toContain('"Đòi cọc trước"');
        expect(out).toContain(reporters[1].user.email);

        const user = await admin('user', host.user.email.toUpperCase());
        expect(user).toContain('Chủ Kèo Giả');
        expect(user).toContain(`${post.id}`);
        await expect(admin('user', 'khong-co@test.com')).rejects.toThrow('Không tìm thấy tài khoản');
    });
});

describe('restore / hide', () => {
    test('restore: kèo hiện lại, báo cáo đóng, ghi nhật ký; phải đủ 3 người báo mới thì mới ẩn lại', async () => {
        await hideByReports();
        expect(await listedIds()).not.toContain(post.id);
        await expect(admin('restore', post.id)).rejects.toThrow('cần lý do');

        expect(await admin('restore', post.id, '--reason', 'Đã gọi sân, có lịch đặt thật')).toBe(`Đã khôi phục kèo ${post.id}, đóng 3 báo cáo.`);
        expect(await listedIds()).toContain(post.id);
        expect(await Report.countDocuments({ post: post.id, status: 'resolved', resolution: 'restored', resolvedBy: 'Mạnh' })).toBe(3);
        expect(await PostEvent.countDocuments({ post: post.id, type: 'unhidden' })).toBe(1);
        const action = await AdminAction.findOne({ action: 'restore_post' }).lean();
        expect(action).toMatchObject({ by: 'Mạnh', reason: 'Đã gọi sân, có lịch đặt thật', meta: { resolved: 3 } });
        expect(await admin('reports')).toBe('Không có báo cáo nào đang chờ.');
        expect(await admin('reports', '--all')).toContain('[đã khôi phục kèo]');

        // Người đã báo không báo lại được; một người mới báo thì chưa đủ ngưỡng
        await report(post.id, (await createUserAndLogin()).token);
        expect((await Post.findById(post.id)).hiddenAt).toBeNull();

        await expect(admin('restore', post.id, '--reason', 'x')).rejects.toThrow('Kèo này không bị ẩn');
        await expect(admin('restore', 'sai-ma', '--reason', 'x')).rejects.toThrow('Mã kèo không hợp lệ');
    });

    test('hide: ẩn hẳn, hiện "quản trị viên ẩn", không tham gia được, báo cáo mới không đổi gì', async () => {
        await report(post.id, reporters[0].token);
        expect(await admin('hide', post.id, '--reason', 'Quảng cáo sân')).toBe(`Đã ẩn kèo ${post.id}, đóng 1 báo cáo.`);
        const detail = (await request(app).get(`/api/posts/${post.id}`).expect(200)).body.data;
        expect(detail).toMatchObject({ hidden: true, hiddenBy: 'admin' });
        expect(await listedIds()).not.toContain(post.id);
        const join = await request(app).post(`/api/posts/${post.id}/join`).set(auth(reporters[1].token));
        expect(join.body.code).toBe('POST_HIDDEN');

        await report(post.id, reporters[1].token);
        await report(post.id, reporters[2].token);
        await report(post.id, (await createUserAndLogin()).token);
        expect((await Post.findById(post.id)).hiddenBy).toBe('admin');
        await expect(admin('hide', post.id, '--reason', 'x')).rejects.toThrow('đã bị quản trị viên ẩn');
    });
});

describe('lock / unlock', () => {
    test('khóa: phiên cũ hết hiệu lực, không đăng nhập được, kèo sắp tới bị ẩn; mở khóa đăng nhập lại được', async () => {
        const old = await Post.create({
            ...(await Post.findById(post.id).lean()),
            _id: undefined,
            courtName: 'Kèo cũ',
            startsAt: new Date(Date.now() - 86400e3),
            endsAt: new Date(Date.now() - 80000e3),
            participants: []
        });
        await request(app).get('/api/users/me').set(auth(host.token)).expect(200);

        expect(await admin('lock', host.user.email, '--reason', 'Đăng kèo giả nhiều lần')).toBe(
            `Đã khóa ${host.user.email}: đăng xuất mọi nơi, ẩn 1 kèo sắp diễn ra.`
        );
        expect((await request(app).get('/api/users/me').set(auth(host.token))).status).toBe(401);
        const locked = await login(host.user.email);
        expect(locked.status).toBe(403);
        expect(locked.body.code).toBe('ACCOUNT_LOCKED');
        // Sai mật khẩu vẫn chỉ báo sai thông tin, không lộ việc bị khóa
        expect((await login(host.user.email, 'Sai@12345')).body.code).toBe('INVALID_CREDENTIALS');
        expect((await Post.findById(post.id)).hiddenBy).toBe('admin');
        expect((await Post.findById(old._id)).hiddenAt).toBeNull();
        await expect(admin('lock', host.user.email, '--reason', 'x')).rejects.toThrow('đã bị khóa');

        expect(await admin('unlock', host.user.email, '--reason', 'Đã xác minh')).toContain(`Đã mở khóa ${host.user.email}`);
        const again = await login(host.user.email).expect(200);
        expect(again.body.data.user).not.toHaveProperty('lockedAt');
        expect((await Post.findById(post.id)).hiddenBy).toBe('admin');
        await expect(admin('unlock', host.user.email, '--reason', 'x')).rejects.toThrow('không bị khóa');

        const log = await admin('log');
        expect(log).toContain(`Mạnh: mở khóa (tài khoản ${host.user.email}) · Đã xác minh`);
        expect(log).toContain('khóa tài khoản');
    });
});

describe('accept / reject phản hồi điểm danh', () => {
    const absentWithDispute = async (who) => {
        await request(app).post(`/api/posts/${post.id}/join`).set(auth(who.token)).expect(200);
        await Post.updateOne({ _id: post.id }, { $set: { startsAt: new Date(Date.now() - 3600e3), endsAt: new Date(Date.now() + 3600e3) } });
        await request(app)
            .put(`/api/posts/${post.id}/attendance`)
            .set(auth(host.token))
            .send({ attendance: [{ userId: who.user.id, attended: false }] })
            .expect(200);
        await request(app).post(`/api/posts/${post.id}/attendance/dispute`).set(auth(who.token)).send({ note: 'Tôi có đến' }).expect(201);
        return (await Report.findOne({ type: 'attendance_dispute', reporter: who.user.id }))._id.toString();
    };
    const myPayment = async (who) => (await request(app).get(`/api/posts/${post.id}`).set(auth(who.token)).expect(200)).body.data.payment;

    test('chấp nhận: ghi lại "Có đến", người phản hồi thấy kết quả; xử lý lần hai báo lỗi', async () => {
        const id = await absentWithDispute(reporters[0]);
        expect(await admin('reports')).toContain(`Mã phản hồi: ${id}`);

        expect(await admin('accept', id, '--reason', 'Sân xác nhận có đến')).toContain('Có đến');
        const pay = await myPayment(reporters[0]);
        expect(pay.attended).toBe(true);
        expect(pay.dispute.resolution).toBe('accepted');
        expect(await PostEvent.countDocuments({ post: post.id, type: 'attendance', 'meta.admin': true })).toBe(1);
        await expect(admin('reject', id, '--reason', 'x')).rejects.toThrow('đã được xử lý');
    });

    test('bác bỏ: giữ nguyên vắng; mã không phải phản hồi điểm danh thì báo lỗi', async () => {
        const id = await absentWithDispute(reporters[1]);
        await admin('reject', id, '--reason', 'Không có bằng chứng');
        const pay = await myPayment(reporters[1]);
        expect(pay.attended).toBe(false);
        expect(pay.dispute.resolution).toBe('rejected');
        expect(await AdminAction.countDocuments({ action: 'reject_dispute', reason: 'Không có bằng chứng' })).toBe(1);

        await report(post.id, reporters[2].token);
        const other = (await Report.findOne({ type: 'post_report' }))._id.toString();
        await expect(admin('accept', other, '--reason', 'x')).rejects.toThrow('Không tìm thấy phản hồi điểm danh');
    });
});
