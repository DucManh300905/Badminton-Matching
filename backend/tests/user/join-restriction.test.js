const request = require('supertest');
const app = require('../../src/app');
const Post = require('../../src/modules/post/post.model');
const { Report } = require('../../src/modules/report/report.model');
const { restrictionFrom } = require('../../src/modules/reliability/reliability.service');
const { setupDatabase } = require('../helpers/db');
const { createUserAndLogin, auth } = require('../helpers/auth');
const { vnDateTime } = require('../../src/utils/vnTime');

// ── US-30 (BR-21): vắng 2 lần trong 30 ngày thì tạm không tham gia kèo mới trong 7 ngày ──

setupDatabase();

const DAY = 86400e3;
let host;
let me;
let upcoming;

const newPost = async (token, courtName) =>
    (
        await request(app)
            .post('/api/posts')
            .set(auth(token))
            .send({
                courtName,
                district: 'Thanh Xuân',
                startsAt: vnDateTime(2, 19).toISOString(),
                endsAt: vnDateTime(2, 21).toISOString(),
                levelMin: 'YEU',
                levelMax: 'GIOI',
                pricePerPerson: 50_000,
                slots: { any: 5 }
            })
            .expect(201)
    ).body.data;

beforeEach(async () => {
    host = await createUserAndLogin();
    me = await createUserAndLogin();
    upcoming = await newPost(host.token, 'Sân Sắp Tới');
});

const absentDaysAgo = (daysAgo, attended = false) =>
    Post.create({
        author: host.user.id,
        courtName: 'Sân Cũ',
        district: 'Đống Đa',
        startsAt: new Date(Date.now() - daysAgo * DAY),
        endsAt: new Date(Date.now() - daysAgo * DAY + 2 * 3600e3),
        levelMin: 'YEU',
        levelMax: 'GIOI',
        pricePerPerson: 50_000,
        slots: { any: 5 },
        participants: [{ user: me.user.id, slot: 'any', attended }]
    });

const join = (postId = upcoming.id) => request(app).post(`/api/posts/${postId}/join`).set(auth(me.token));
const mine = async () => (await request(app).get('/api/users/me/reliability').set(auth(me.token)).expect(200)).body.data;

describe('restrictionFrom', () => {
    const now = new Date('2026-12-20T12:00:00Z');
    const at = (d) => ({ at: new Date(now.getTime() - d * DAY) });
    test('2 lần trong 30 ngày → 7 ngày từ buổi vắng sau; cách xa hơn 30 ngày hoặc đã quá 7 ngày → không', () => {
        expect(restrictionFrom({ absences: [at(2), at(10)] }, now)).toEqual(new Date(now.getTime() + 5 * DAY));
        expect(restrictionFrom({ absences: [at(2)] }, now)).toBeNull();
        expect(restrictionFrom({ absences: [at(2), at(33)] }, now)).toBeNull();
        expect(restrictionFrom({ absences: [at(8), at(12)] }, now)).toBeNull();
        expect(restrictionFrom({ absences: [] }, now)).toBeNull();
    });
});

describe('POST /api/posts/:id/join khi đã vắng nhiều lần', () => {
    test('vắng 1 lần vẫn tham gia được', async () => {
        await absentDaysAgo(3);
        await join().expect(200);
        expect((await mine()).restrictedUntil).toBeNull();
    });

    test('vắng 2 lần trong 30 ngày → 409 JOIN_RESTRICTED kèm ngày mở lại; vẫn đăng kèo được; kèo đang tham gia giữ nguyên', async () => {
        const other = await newPost(host.token, 'Sân Khác');
        await join(other.id).expect(200);
        await absentDaysAgo(2);
        await absentDaysAgo(9);

        const res = await join();
        expect(res.status).toBe(409);
        expect(res.body.code).toBe('JOIN_RESTRICTED');
        expect(res.body.message).toMatch(/^Bạn đã vắng mặt 2 lần trong 30 ngày.*Mở lại lúc \d{2}:\d{2} ngày \d{2}\/\d{2}\/\d{4}\.$/);

        const { restrictedUntil } = await mine();
        expect(new Date(restrictedUntil).getTime()).toBeGreaterThan(Date.now() + 4.9 * DAY);
        expect(new Date(restrictedUntil).getTime()).toBeLessThan(Date.now() + 5.1 * DAY);

        await newPost(me.token, 'Sân Của Tôi');
        const kept = (await Post.findById(other.id)).participants.map((p) => String(p.user));
        expect(kept).toContain(me.user.id);
    });

    test('cách nhau hơn 30 ngày, hoặc buổi vắng sau đã quá 7 ngày → tham gia được', async () => {
        await absentDaysAgo(3);
        await absentDaysAgo(40);
        await join().expect(200);
        await request(app).delete(`/api/posts/${upcoming.id}/join`).set(auth(me.token)).expect(200);

        await Post.deleteMany({ courtName: 'Sân Cũ' });
        await absentDaysAgo(8);
        await absentDaysAgo(15);
        await join().expect(200);
    });

    test('phản hồi đang chờ không tính; bị bác bỏ thì tính; được chấp nhận (ghi lại có đến) thì không tính', async () => {
        await absentDaysAgo(2);
        const disputed = await absentDaysAgo(4);
        const report = await Report.create({ post: disputed._id, reporter: me.user.id, type: 'attendance_dispute', note: 'Tôi có đến' });
        expect((await mine()).restrictedUntil).toBeNull();

        await Report.updateOne({ _id: report._id }, { $set: { status: 'resolved', resolution: 'rejected' } });
        expect((await join()).body.code).toBe('JOIN_RESTRICTED');

        await Post.updateOne({ _id: disputed._id }, { $set: { 'participants.0.attended': true } });
        await join().expect(200);
    });
});
