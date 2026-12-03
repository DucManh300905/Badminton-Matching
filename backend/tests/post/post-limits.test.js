const request = require('supertest');
const app = require('../../src/app');
const Post = require('../../src/modules/post/post.model');
const { setupDatabase } = require('../helpers/db');
const { createUserAndLogin, auth } = require('../helpers/auth');
const { vnDateTime } = require('../../src/utils/vnTime');

// ── BR-19 (US-24): tối đa 3 kèo chưa diễn ra, 5 kèo / ngày, chặn kèo trùng ──

setupDatabase();

// tests/setup/env.js tắt BR-19 cho các test khác; file này bật lại
beforeAll(() => {
    process.env.POST_LIMITS = 'on';
});
afterAll(() => {
    process.env.POST_LIMITS = 'off';
});

const post = (token, { court = 'Sân Giới Hạn', hour = 8, day = 2, slots = { any: 2 } } = {}) =>
    request(app)
        .post('/api/posts')
        .set(auth(token))
        .send({
            courtName: court,
            district: 'Đống Đa',
            startsAt: vnDateTime(day, hour).toISOString(),
            endsAt: vnDateTime(day, hour + 1).toISOString(),
            levelMin: 'YEU',
            levelMax: 'GIOI',
            pricePerPerson: 50_000,
            slots
        });
const cancel = (token, id) => request(app).post(`/api/posts/${id}/cancel`).set(auth(token)).expect(200);

describe('BR-19: giới hạn số kèo', () => {
    test('tối đa 3 kèo chưa diễn ra (tính cả kèo đủ người); kèo đã qua giờ không tính', async () => {
        const host = await createUserAndLogin();
        const player = await createUserAndLogin();
        const first = (await post(host.token, { court: 'Sân 1', hour: 8, slots: { any: 1 } }).expect(201)).body.data;
        await request(app).post(`/api/posts/${first.id}/join`).set(auth(player.token)).expect(200);
        await post(host.token, { court: 'Sân 2', hour: 10 }).expect(201);
        await post(host.token, { court: 'Sân 3', hour: 12 }).expect(201);

        const res = await post(host.token, { court: 'Sân 4', hour: 14 }).expect(409);
        expect(res.body.code).toBe('POST_LIMIT');
        expect(res.body.message).toMatch(/3 kèo chưa diễn ra/);

        // Kèo đầu đã diễn ra → còn 2 kèo chưa diễn ra → đăng được
        await Post.updateOne({ _id: first.id }, { $set: { startsAt: new Date(Date.now() - 3 * 3600e3), endsAt: new Date(Date.now() - 2 * 3600e3) } });
        await post(host.token, { court: 'Sân 4', hour: 14 }).expect(201);
    });

    test('tối đa 5 kèo đăng trong một ngày, tính cả kèo đã hủy', async () => {
        const host = await createUserAndLogin();
        const ids = [];
        for (let i = 0; i < 3; i += 1) ids.push((await post(host.token, { court: `Sân ${i}`, hour: 8 + 2 * i }).expect(201)).body.data.id);
        for (const id of ids) await cancel(host.token, id);
        await post(host.token, { court: 'Sân 3', hour: 14 }).expect(201);
        const fifth = (await post(host.token, { court: 'Sân 4', hour: 16 }).expect(201)).body.data;
        await cancel(host.token, fifth.id);

        // Mới có 1 kèo đang mở nhưng đã đăng 5 kèo hôm nay
        const res = await post(host.token, { court: 'Sân 5', hour: 18 }).expect(409);
        expect(res.body.code).toBe('DAILY_POST_LIMIT');
        // Người khác không bị ảnh hưởng
        const other = await createUserAndLogin();
        await post(other.token, { court: 'Sân 5', hour: 18 }).expect(201);
    });

    test('kèo trùng: cùng người, cùng sân (không phân biệt hoa thường, dấu cách), cách nhau dưới 1 giờ', async () => {
        const host = await createUserAndLogin();
        await post(host.token, { court: 'Sân Cầu Giấy', hour: 19 }).expect(201);

        const dup = await request(app)
            .post('/api/posts')
            .set(auth(host.token))
            .send({
                courtName: '  sân   cầu giấy ',
                district: 'Cầu Giấy',
                startsAt: new Date(vnDateTime(2, 19).getTime() + 59 * 60_000).toISOString(),
                endsAt: vnDateTime(2, 21).toISOString(),
                levelMin: 'YEU',
                levelMax: 'GIOI',
                pricePerPerson: 50_000,
                slots: { any: 2 }
            })
            .expect(409);
        expect(dup.body.code).toBe('DUPLICATE_POST');
        expect(dup.body.message).toMatch(/lúc 19:00/);

        // Cách đúng 1 giờ, sân khác, hoặc người khác: không trùng
        await post(host.token, { court: 'Sân Cầu Giấy', hour: 20 }).expect(201);
        const other = await createUserAndLogin();
        await post(other.token, { court: 'Sân Cầu Giấy', hour: 19 }).expect(201);
    });

    test('kèo đã hủy không tính là trùng', async () => {
        const host = await createUserAndLogin();
        const p = (await post(host.token, { court: 'Sân Hủy', hour: 19 }).expect(201)).body.data;
        await cancel(host.token, p.id);
        await post(host.token, { court: 'Sân Hủy', hour: 19 }).expect(201);
    });
});
