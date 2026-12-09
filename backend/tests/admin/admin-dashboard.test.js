const request = require('supertest');
const { unzipSync, strFromU8 } = require('fflate');
const app = require('../../src/app');
const mongoose = require('mongoose');
const { AdminAction } = require('../../src/modules/admin/adminAction.model');
const { Report } = require('../../src/modules/report/report.model');
const { parseRange } = require('../../src/modules/admin/admin.dashboard');
const { createAdmin } = require('../../src/modules/admin/admin.account');
const { setupDatabase } = require('../helpers/db');
const { createUserAndLogin, auth } = require('../helpers/auth');
const { vnDateTime, vnDateString } = require('../../src/utils/vnTime');

// ── WBS 4.20: Tổng quan và Số liệu nghiên cứu trên trang quản trị ──

setupDatabase();

const SALT = 'muoi-sau-ky-tu-tro-len-cho-test';
const NOW = new Date();
const TODAY = vnDateString(NOW);
const TOMORROW = vnDateString(new Date(NOW.getTime() + 24 * 3600 * 1000));

let adminToken;

const binary = (res, cb) => {
    const chunks = [];
    res.on('data', (c) => chunks.push(c));
    res.on('end', () => cb(null, Buffer.concat(chunks)));
};

const createPost = (token, courtName) =>
    request(app)
        .post('/api/posts')
        .set(auth(token))
        .send({
            courtName,
            district: 'Cầu Giấy',
            startsAt: vnDateTime(1, 19).toISOString(),
            endsAt: vnDateTime(1, 21).toISOString(),
            levelMin: 'YEU',
            levelMax: 'GIOI',
            pricePerPerson: 50_000,
            slots: { any: 3 }
        })
        .expect(201);

beforeEach(async () => {
    process.env.RESEARCH_SALT = SALT;
    await createAdmin({ email: 'quantri@badminton.vn', displayName: 'Quản Trị', password: 'QuanTri@2026' }, 'test');
    adminToken = (await request(app).post('/api/auth/login').send({ email: 'quantri@badminton.vn', password: 'QuanTri@2026' }).expect(200)).body
        .data.token;
});

afterAll(() => {
    delete process.env.RESEARCH_SALT;
});

test('chỉ quản trị viên: không token 401, token người chơi 403', async () => {
    const player = await createUserAndLogin();
    for (const path of ['/api/admin/overview', `/api/admin/research?from=${TODAY}`, `/api/admin/research/download?from=${TODAY}`]) {
        await request(app).get(path).expect(401);
        await request(app).get(path).set(auth(player.token)).expect(403);
    }
});

test('Tổng quan: người dùng (tách tài khoản thử), kèo sắp diễn ra, báo cáo đang chờ', async () => {
    const real = await createUserAndLogin({ email: 'that@gmail.com' });
    await createUserAndLogin();
    await createPost(real.token, 'Sân Thật');

    const res = await request(app).get('/api/admin/overview').set(auth(adminToken)).expect(200);
    expect(res.body.data).toMatchObject({
        users: { total: 2, test: 1, newThisWeek: 2, locked: 0 },
        posts: { upcoming: 1, createdThisWeek: 1, hidden: 0 },
        reports: { openPosts: 0 }
    });
});

test('Tổng quan: báo cáo của kèo đã bị xóa không tính vào số kèo chờ xử lý', async () => {
    const host = await createUserAndLogin({ email: 'chu@gmail.com' });
    const reporter = await createUserAndLogin({ email: 'nguoibao@gmail.com' });
    const post = (await createPost(host.token, 'Sân Còn')).body.data;
    await Report.create([
        { post: post.id, reporter: reporter.user.id, type: 'post_report', reason: 'fake' },
        { post: new mongoose.Types.ObjectId(), reporter: reporter.user.id, type: 'post_report', reason: 'fake' }
    ]);

    const res = await request(app).get('/api/admin/overview').set(auth(adminToken)).expect(200);
    expect(res.body.data.reports).toEqual({ openPosts: 1 });
});

describe('Số liệu nghiên cứu', () => {
    test('khoảng ngày: thiếu ngày đầu, ngược ngày, quá 1 năm báo 400', async () => {
        expect(parseRange({ from: '2026-12-01' }, NOW)).toEqual({ from: '2026-12-01', to: TODAY });
        expect(() => parseRange({}, NOW)).toThrow('Chọn ngày bắt đầu');
        expect(() => parseRange({ from: '2026-12-10', to: '2026-12-01' }, NOW)).toThrow('trước hoặc bằng');
        expect(() => parseRange({ from: '2025-01-01', to: '2026-12-01' }, NOW)).toThrow('tối đa');
        expect(() => parseRange({ from: '2026-13-01' }, NOW)).toThrow('Chọn ngày bắt đầu');

        const res = await request(app).get('/api/admin/research?from=abc').set(auth(adminToken)).expect(400);
        expect(res.body.code).toBe('VALIDATION_ERROR');
    });

    test('máy chủ chưa đặt RESEARCH_SALT → 503', async () => {
        delete process.env.RESEARCH_SALT;
        const res = await request(app).get(`/api/admin/research?from=${TODAY}`).set(auth(adminToken)).expect(503);
        expect(res.body.code).toBe('RESEARCH_NOT_CONFIGURED');
    });

    test('xem trước: số kèo, kèo thử bị loại, số dòng mỗi file, H1–H3 và ngưỡng', async () => {
        const real = await createUserAndLogin({ email: 'that@gmail.com' });
        const tester = await createUserAndLogin();
        await createPost(real.token, 'Sân Thật');
        await createPost(tester.token, 'Sân Thử');

        const res = await request(app).get(`/api/admin/research?from=${TODAY}&to=${TOMORROW}`).set(auth(adminToken)).expect(200);
        const d = res.body.data;
        expect(d).toMatchObject({ from: TODAY, to: TOMORROW, posts: 1, excludedPosts: 1, thresholds: { h1Share: 0.3, h3Share: 0.6 } });
        expect(d.files).toEqual(
            expect.arrayContaining([
                { name: 'posts.csv', rows: 1 },
                { name: 'participants.csv', rows: 0 }
            ])
        );
        expect(d.files).toHaveLength(5);
        expect(d.metrics.h3).toMatchObject({ posts: 0, share: null });
        expect(d.summary).toContain('Số kèo: 1 (đã loại 1 kèo của tài khoản demo / thử)');
        expect(JSON.stringify(d)).not.toMatch(/Sân Thật|that@gmail\.com/);
    });

    test('tải .zip: đủ 7 file, không có thông tin cá nhân, ghi nhật ký quản trị', async () => {
        const real = await createUserAndLogin({ email: 'that@gmail.com' });
        await createPost(real.token, 'Sân Thật');

        const res = await request(app)
            .get(`/api/admin/research/download?from=${TODAY}&to=${TOMORROW}`)
            .set(auth(adminToken))
            .buffer(true)
            .parse(binary)
            .expect(200);
        expect(res.headers['content-type']).toBe('application/zip');
        expect(res.headers['content-disposition']).toContain(`so-lieu-nghien-cuu_${TODAY}_${TOMORROW}.zip`);

        const files = unzipSync(new Uint8Array(res.body));
        expect(Object.keys(files).sort()).toEqual(
            ['README.txt', 'dues.csv', 'events.csv', 'expenses.csv', 'participants.csv', 'posts.csv', 'summary.txt'].sort()
        );
        const all = Object.values(files).map(strFromU8).join('\n');
        expect(all).not.toMatch(/Sân Thật|that@gmail\.com|Người chơi/);
        expect(strFromU8(files['posts.csv'])).toMatch(/P-[0-9a-f]+/);

        const logRow = await AdminAction.findOne({ action: 'export_research' }).lean();
        expect(logRow).toMatchObject({ by: 'quantri@badminton.vn', meta: { from: TODAY, to: TOMORROW, posts: 1 } });
        expect(logRow.actor).toBeDefined();
    });
});
