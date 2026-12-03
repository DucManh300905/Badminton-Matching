const request = require('supertest');
const app = require('../../src/app');
const { PostEvent } = require('../../src/modules/post/postEvent.model');
const { Message } = require('../../src/modules/chat/chat.model');
const { setupDatabase } = require('../helpers/db');
const { createUserAndLogin, auth } = require('../helpers/auth');
const { vnDateTime } = require('../../src/utils/vnTime');

// ── US-31: rời kèo sát giờ (trong vòng 2 giờ trước giờ bắt đầu) → tin tự động trong nhóm, chủ kèo thấy ở chi tiết ──

setupDatabase();

const createPost = async (token, startsAt) =>
    (
        await request(app)
            .post('/api/posts')
            .set(auth(token))
            .send({
                courtName: 'Sân Sát Giờ',
                district: 'Hoàng Mai',
                startsAt: startsAt.toISOString(),
                endsAt: new Date(startsAt.getTime() + 2 * 3600e3).toISOString(),
                levelMin: 'YEU',
                levelMax: 'GIOI',
                pricePerPerson: 50_000,
                slots: { female: 1, any: 2 }
            })
            .expect(201)
    ).body.data;

describe('Rời kèo sát giờ', () => {
    test('rời trước giờ chơi 90 phút: nhật ký "late", tin tự động trong nhóm, chủ kèo có tin chưa đọc và thấy ở chi tiết', async () => {
        const host = await createUserAndLogin();
        const lan = await createUserAndLogin({ gender: 'female', displayName: 'Lan Sát Giờ' });
        const other = await createUserAndLogin();
        const post = await createPost(host.token, new Date(Date.now() + 90 * 60_000));
        await request(app).post(`/api/posts/${post.id}/join`).set(auth(lan.token)).expect(200);
        await request(app).post(`/api/posts/${post.id}/join`).set(auth(other.token)).expect(200);
        await request(app).delete(`/api/posts/${post.id}/join`).set(auth(lan.token)).expect(200);

        const leave = await PostEvent.findOne({ post: post.id, type: 'leave' }).lean();
        expect(leave.meta).toEqual({ slot: 'female', late: true });

        const msgs = await Message.find({ key: `p-${post.id}` }).lean();
        expect(msgs).toHaveLength(1);
        expect(msgs[0].kind).toBe('system');
        expect(msgs[0].text).toMatch(/^Lan Sát Giờ đã rời kèo lúc \d\d:\d\d \(sát giờ\)\. Kèo mở lại 1 chỗ nữ\.$/);

        // Chủ kèo và người còn lại có tin chưa đọc; tin hiện là tin hệ thống
        for (const u of [host, other]) {
            expect((await request(app).get('/api/chats/unread').set(auth(u.token)).expect(200)).body.data.count).toBe(1);
        }
        const open = (await request(app).get(`/api/chats/p-${post.id}`).set(auth(host.token)).expect(200)).body.data;
        expect(open.messages[0]).toMatchObject({ kind: 'system', sender: { id: lan.user.id } });

        // Chủ kèo thấy danh sách rời sát giờ; người khác không thấy
        const hostView = (await request(app).get(`/api/posts/${post.id}`).set(auth(host.token)).expect(200)).body.data;
        expect(hostView.lateLeaves).toEqual([expect.objectContaining({ userId: lan.user.id, displayName: 'Lan Sát Giờ', slot: 'female' })]);
        const otherView = (await request(app).get(`/api/posts/${post.id}`).set(auth(other.token)).expect(200)).body.data;
        expect(otherView).not.toHaveProperty('lateLeaves');
    });

    test('rời sớm (còn hơn 2 giờ): không tính sát giờ, không có tin tự động', async () => {
        const host = await createUserAndLogin();
        const player = await createUserAndLogin();
        const post = await createPost(host.token, vnDateTime(1, 19));
        await request(app).post(`/api/posts/${post.id}/join`).set(auth(player.token)).expect(200);
        await request(app).delete(`/api/posts/${post.id}/join`).set(auth(player.token)).expect(200);

        expect((await PostEvent.findOne({ post: post.id, type: 'leave' }).lean()).meta).toEqual({ slot: 'any' });
        expect(await Message.countDocuments({ key: `p-${post.id}` })).toBe(0);
        const hostView = (await request(app).get(`/api/posts/${post.id}`).set(auth(host.token)).expect(200)).body.data;
        expect(hostView.lateLeaves).toEqual([]);
    });

    test('chủ kèo hủy kèo sát giờ: không phải "rời sát giờ"', async () => {
        const host = await createUserAndLogin();
        const player = await createUserAndLogin();
        const post = await createPost(host.token, new Date(Date.now() + 60 * 60_000));
        await request(app).post(`/api/posts/${post.id}/join`).set(auth(player.token)).expect(200);
        await request(app).post(`/api/posts/${post.id}/cancel`).set(auth(host.token)).expect(200);
        expect(await PostEvent.countDocuments({ post: post.id, 'meta.late': true })).toBe(0);
        expect(await Message.countDocuments({ key: `p-${post.id}` })).toBe(0);
    });
});
