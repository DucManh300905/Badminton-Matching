const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../../src/app');
const { Admin } = require('../../src/modules/admin/admin.model');
const { AdminAction } = require('../../src/modules/admin/adminAction.model');
const { parseAdminArgs, runCommand, needsPassword } = require('../../src/modules/admin/admin.cli');
const { verifyToken } = require('../../src/middlewares/auth.middleware');
const { seedAdminFromEnv } = require('../../src/modules/admin/admin.account');
const { setupDatabase } = require('../helpers/db');
const { createUserAndLogin, auth } = require('../helpers/auth');

// ── WBS 4.20: tài khoản quản trị tách khỏi người chơi; đăng nhập chung trang, token riêng ──

setupDatabase();

const ENV = { ADMIN_NAME: 'Mạnh' };
const ADMIN_EMAIL = 'quantri@badminton.vn';
const ADMIN_PASSWORD = 'QuanTri@2026';

const cli = (argv, password) => runCommand({ ...parseAdminArgs(argv, ENV), password });
const createAdmin = (email = ADMIN_EMAIL, password = ADMIN_PASSWORD) => cli(['create-admin', email, '--name', 'Quản Trị'], password);
const adminLogin = (email = ADMIN_EMAIL, password = ADMIN_PASSWORD) => request(app).post('/api/auth/login').send({ email, password });

describe('lệnh tạo / đổi mật khẩu / xóa tài khoản quản trị', () => {
    test('đọc tham số: create-admin cần email và tên; lệnh nào cần hỏi mật khẩu', () => {
        expect(parseAdminArgs(['create-admin', ADMIN_EMAIL, '--name', 'Quản Trị'], ENV)).toMatchObject({
            command: 'create-admin',
            target: ADMIN_EMAIL,
            name: 'Quản Trị'
        });
        expect(() => parseAdminArgs(['create-admin', ADMIN_EMAIL], ENV)).toThrow('--name');
        expect(() => parseAdminArgs(['create-admin'], ENV)).toThrow('cần');
        expect(needsPassword('create-admin')).toBe(true);
        expect(needsPassword('admin-password')).toBe(true);
        expect(needsPassword('remove-admin')).toBe(false);
        expect(needsPassword('admins')).toBe(false);
    });

    test('tạo tài khoản: mật khẩu băm, theo chính sách mật khẩu, không trùng email, ghi nhật ký', async () => {
        await expect(createAdmin(ADMIN_EMAIL, '12345678')).rejects.toThrow('phổ biến');
        await expect(createAdmin('khong-phai-email', ADMIN_PASSWORD)).rejects.toThrow('Email không hợp lệ');

        expect(await createAdmin()).toContain('Đã tạo tài khoản quản trị quantri@badminton.vn');
        const saved = await Admin.findOne({ email: ADMIN_EMAIL }).select('+password').lean();
        expect(saved.password).not.toBe(ADMIN_PASSWORD);
        expect(saved.password).toMatch(/^\$2[aby]\$/);

        await expect(createAdmin(ADMIN_EMAIL.toUpperCase())).rejects.toThrow('Đã có tài khoản quản trị');
        const logRow = await AdminAction.findOne({ action: 'create_admin' }).lean();
        expect(logRow).toMatchObject({ by: 'Mạnh', admin: saved._id });

        expect(await cli(['admins'])).toContain(`${ADMIN_EMAIL}  Quản Trị · đăng nhập lần cuối: chưa`);
    });

    test('một email chỉ thuộc một loại tài khoản', async () => {
        await createUserAndLogin({ email: 'nguoichoi@test.com' });
        await expect(createAdmin('nguoichoi@test.com')).rejects.toThrow('đang là tài khoản người chơi');

        await createAdmin();
        const res = await request(app)
            .post('/api/auth/register')
            .send({ email: ADMIN_EMAIL, password: 'Test@12345', displayName: 'Mạo Danh', gender: 'male', level: 'TB' })
            .expect(409);
        expect(res.body.code).toBe('DUPLICATE');
    });

    test('đặt lại mật khẩu: phiên cũ hết hiệu lực, đăng nhập bằng mật khẩu mới', async () => {
        await createAdmin();
        const oldToken = (await adminLogin().expect(200)).body.data.token;

        expect(await cli(['admin-password', ADMIN_EMAIL], 'MatKhauMoi@99')).toContain('đã bị đăng xuất');
        await request(app).get('/api/admin/me').set(auth(oldToken)).expect(401);
        await adminLogin().expect(401);
        await adminLogin(ADMIN_EMAIL, 'MatKhauMoi@99').expect(200);
        await expect(cli(['admin-password', 'khong-co@badminton.vn'], 'MatKhauMoi@99')).rejects.toThrow('Không có tài khoản quản trị');
    });

    test('xóa tài khoản: không đăng nhập được, token đang dùng hết hiệu lực', async () => {
        await createAdmin();
        const token = (await adminLogin().expect(200)).body.data.token;

        expect(await cli(['remove-admin', ADMIN_EMAIL])).toContain('Đã xóa');
        await request(app).get('/api/admin/me').set(auth(token)).expect(401);
        await adminLogin().expect(401);
        expect(await AdminAction.countDocuments({ action: 'remove_admin' })).toBe(1);
    });
});

describe('tự tạo tài khoản quản trị từ .env lúc khởi động', () => {
    const SEED_ENV = { ADMIN_EMAIL: ' QuanTri@Badminton.vn ', ADMIN_PASSWORD };

    test('thiếu email hoặc mật khẩu: bỏ qua', async () => {
        expect(await seedAdminFromEnv({})).toEqual({ status: 'skipped' });
        expect(await seedAdminFromEnv({ ADMIN_EMAIL })).toEqual({ status: 'skipped' });
        expect(await seedAdminFromEnv({ ADMIN_PASSWORD })).toEqual({ status: 'skipped' });
        expect(await Admin.countDocuments()).toBe(0);
    });

    test('tạo một lần, tên mặc định, ghi nhật ký; khởi động lại không tạo lại, không đổi mật khẩu', async () => {
        const first = await seedAdminFromEnv(SEED_ENV);
        expect(first.status).toBe('created');
        expect(first.message).not.toContain(ADMIN_PASSWORD);
        const admin = await Admin.findOne({ email: ADMIN_EMAIL });
        expect(admin.displayName).toBe('Quản trị viên');
        expect(await AdminAction.findOne({ action: 'create_admin', admin: admin._id })).toMatchObject({ by: 'Tạo từ .env' });

        const again = await seedAdminFromEnv({ ...SEED_ENV, ADMIN_PASSWORD: 'MatKhauKhac@2026' });
        expect(again.status).toBe('exists');
        expect(await Admin.countDocuments()).toBe(1);
        expect((await adminLogin()).body.data.role).toBe('admin');
    });

    test('tên hiển thị tùy chọn; lỗi (mật khẩu yếu, email của người chơi) chỉ báo, không ném', async () => {
        expect((await seedAdminFromEnv({ ...SEED_ENV, ADMIN_PASSWORD: '12345678' })).status).toBe('failed');
        await createUserAndLogin({ email: 'nguoichoi@badminton.vn' });
        const taken = await seedAdminFromEnv({ ADMIN_EMAIL: 'nguoichoi@badminton.vn', ADMIN_PASSWORD });
        expect(taken).toMatchObject({ status: 'failed' });
        expect(taken.message).toContain('người chơi');

        expect((await seedAdminFromEnv({ ...SEED_ENV, ADMIN_DISPLAY_NAME: 'Mạnh' })).status).toBe('created');
        expect(await Admin.findOne({ email: ADMIN_EMAIL })).toMatchObject({ displayName: 'Mạnh' });
    });
});

describe('đăng nhập chung trang (POST /api/auth/login), GET /api/admin/me', () => {
    beforeEach(() => createAdmin());

    test('email quản trị: trả role admin, token và thông tin, không có mật khẩu; ghi lần đăng nhập cuối', async () => {
        const res = await adminLogin('QuanTri@Badminton.vn').expect(200);
        const { role, token, admin, user } = res.body.data;
        expect(role).toBe('admin');
        expect(user).toBeUndefined();
        expect(admin).toMatchObject({ email: ADMIN_EMAIL, displayName: 'Quản Trị' });
        expect(JSON.stringify(res.body)).not.toMatch(/password|tokenVersion/);
        expect(jwt.decode(token)).toMatchObject({ aud: 'admin' });
        expect((await Admin.findOne({ email: ADMIN_EMAIL }).lean()).lastLoginAt).toBeInstanceOf(Date);

        const me = await request(app).get('/api/admin/me').set(auth(token)).expect(200);
        expect(me.body.data).toMatchObject({ email: ADMIN_EMAIL, displayName: 'Quản Trị' });
    });

    test('sai mật khẩu quản trị, email không tồn tại, sai mật khẩu người chơi: cùng một lỗi', async () => {
        await createUserAndLogin({ email: 'nguoichoi@test.com' });
        const wrongAdmin = await adminLogin(ADMIN_EMAIL, 'SaiMatKhau@1').expect(401);
        const unknown = await adminLogin('khong-co@badminton.vn').expect(401);
        const wrongPlayer = await adminLogin('nguoichoi@test.com', 'SaiMatKhau@1').expect(401);
        expect(wrongAdmin.body).toEqual(unknown.body);
        expect(wrongPlayer.body).toEqual(unknown.body);
        expect(unknown.body.code).toBe('INVALID_CREDENTIALS');
    });

    test('email người chơi: trả role user như trước, token không dùng được cho trang quản trị', async () => {
        const player = await createUserAndLogin({ email: 'nguoichoi@test.com' });
        const res = await adminLogin('nguoichoi@test.com', player.password).expect(200);
        expect(res.body.data).toMatchObject({ role: 'user', user: { email: 'nguoichoi@test.com' } });
        await request(app).get('/api/admin/me').set(auth(res.body.data.token)).expect(403);
    });

    test('không có token → 401; token người chơi → 403 NOT_ADMIN; token giả → 401', async () => {
        await request(app).get('/api/admin/me').expect(401);
        const player = await createUserAndLogin();
        const res = await request(app).get('/api/admin/me').set(auth(player.token)).expect(403);
        expect(res.body.code).toBe('NOT_ADMIN');
        const forged = jwt.sign({ adminId: '507f1f77bcf86cd799439011', v: 0 }, 'sai-khoa', { audience: 'admin' });
        await request(app).get('/api/admin/me').set(auth(forged)).expect(401);
    });

    test('token quản trị không dùng được cho API người chơi và kênh tin nhắn', async () => {
        const token = (await adminLogin().expect(200)).body.data.token;
        const res = await request(app).get('/api/users/me').set(auth(token)).expect(401);
        expect(res.body.code).toBe('TOKEN_EXPIRED');
        await request(app).post('/api/posts').set(auth(token)).send({}).expect(401);
        await expect(verifyToken(token)).rejects.toMatchObject({ status: 401 });
    });
});
