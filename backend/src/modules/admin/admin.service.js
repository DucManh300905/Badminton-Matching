const mongoose = require('mongoose');

const Post = require('../post/post.model');
const User = require('../user/user.model');
const { logEvents } = require('../post/postEvent.model');
const { Report, FAKE_REPORT_TYPES } = require('../report/report.model');
const { AdminAction, MAX_ADMIN_REASON } = require('./adminAction.model');
const { isTestEmail } = require('../research/research.export');

// ── Quản trị viên xử lý báo cáo (US-26) ──
// Dùng chung cho lệnh máy chủ `npm run admin` và trang quản trị (WBS 4.20, admin.controller).
// Lỗi nghiệp vụ ném Error có `expose` với câu tiếng Việt: lệnh in ra, API trả về cho trang quản trị.

const fail = (msg, status = 400) => Object.assign(new Error(msg), { expose: true, status });
const notFound = (msg) => fail(msg, 404);

const inTransaction = async (work) => {
    const session = await mongoose.startSession();
    try {
        let result;
        await session.withTransaction(async () => {
            result = await work(session);
        });
        return result;
    } finally {
        await session.endSession();
    }
};

/**
 * Người làm và lý do: bắt buộc, lý do tối đa MAX_ADMIN_REASON ký tự.
 * `actor`: mã tài khoản quản trị khi làm trên trang quản trị (lệnh máy chủ không có).
 */
const checkActor = ({ by, reason, actor }) => {
    const name = typeof by === 'string' ? by.trim() : '';
    const text = typeof reason === 'string' ? reason.trim().replace(/\s+/g, ' ') : '';
    if (!name) throw fail('Thiếu tên người làm (--by)');
    if (!text) throw fail('Thiếu lý do (--reason "...")');
    if (text.length > MAX_ADMIN_REASON) throw fail(`Lý do tối đa ${MAX_ADMIN_REASON} ký tự`);
    return { by: name.slice(0, 254), reason: text, actor: actor ?? undefined };
};

const objectId = (id, what) => {
    if (!mongoose.isValidObjectId(id)) throw fail(`Mã ${what} không hợp lệ: ${id}`);
    return id;
};

/** Tài khoản theo email hoặc mã */
const findUser = async (who, session) => {
    const q = mongoose.isValidObjectId(who) ? { _id: who } : { email: String(who).trim().toLowerCase() };
    const user = await User.findOne(q).select('email displayName createdAt +lockedAt +tokenVersion').session(session ?? null);
    if (!user) throw notFound(`Không tìm thấy tài khoản: ${who}`);
    return user;
};

/** Đóng các báo cáo kèo giả / kèo không diễn ra đang chờ của những kèo này */
const resolveFakeReports = (postIds, resolution, by, now, session) =>
    Report.updateMany(
        { post: { $in: postIds }, status: 'open', type: { $in: FAKE_REPORT_TYPES } },
        { $set: { status: 'resolved', resolution, resolvedAt: now, resolvedBy: by } },
        { session }
    );

/**
 * Lịch sử đăng kèo của các chủ kèo: số kèo đã đăng, đã hủy, bị báo cáo, đang bị ẩn.
 * @param {unknown[]} authorIds
 * @returns {Promise<Map<string, { posts: number, cancelled: number, reported: number, hidden: number }>>}
 */
const hostHistories = async (authorIds) => {
    const posts = await Post.find({ author: { $in: authorIds } }).select('author status hiddenAt').lean();
    const reported = new Set(
        (await Report.distinct('post', { post: { $in: posts.map((p) => p._id) }, type: { $in: FAKE_REPORT_TYPES } })).map(String)
    );
    const out = new Map(authorIds.map((id) => [String(id), { posts: 0, cancelled: 0, reported: 0, hidden: 0 }]));
    for (const p of posts) {
        const h = out.get(String(p.author));
        h.posts += 1;
        if (p.status === 'closed') h.cancelled += 1;
        if (reported.has(String(p._id))) h.reported += 1;
        if (p.hiddenAt) h.hidden += 1;
    }
    return out;
};

/**
 * Báo cáo theo từng kèo, kèo có báo cáo mới nhất lên trước; kèm chủ kèo và lịch sử của chủ kèo.
 * @param {{ all?: boolean, limit?: number }} [opts]  all: cả báo cáo đã xử lý
 */
const listReports = async ({ all = false, limit = 20 } = {}) => {
    const reports = await Report.find(all ? {} : { status: 'open' })
        .sort({ createdAt: -1 })
        .populate('reporter', 'displayName email')
        .lean();
    const order = [...new Set(reports.map((r) => String(r.post)))].slice(0, limit);
    const posts = await Post.find({ _id: { $in: order } })
        .select('author courtName district startsAt status hiddenAt hiddenBy participants.user participants.attended')
        .populate('author', 'displayName email +lockedAt')
        .lean();
    const byId = new Map(posts.map((p) => [String(p._id), p]));
    const histories = await hostHistories([...new Set(posts.map((p) => String(p.author?._id ?? p.author)))]);

    return order
        .filter((id) => byId.has(id))
        .map((id) => {
            const post = byId.get(id);
            const author = post.author;
            return {
                post: {
                    id,
                    courtName: post.courtName,
                    district: post.district,
                    startsAt: post.startsAt,
                    status: post.status,
                    hiddenBy: post.hiddenAt ? post.hiddenBy ?? 'reports' : null
                },
                host: {
                    id: String(author?._id ?? author),
                    displayName: author?.displayName ?? 'Người dùng đã xóa',
                    email: author?.email ?? null,
                    locked: !!author?.lockedAt,
                    history: histories.get(String(author?._id ?? author))
                },
                reports: reports
                    .filter((r) => String(r.post) === id)
                    .map((r) => ({
                        id: String(r._id),
                        type: r.type,
                        reason: r.reason ?? null,
                        note: r.note ?? '',
                        status: r.status,
                        resolution: r.resolution ?? null,
                        reporter: { displayName: r.reporter?.displayName ?? 'Người dùng đã xóa', email: r.reporter?.email ?? null },
                        at: r.createdAt
                    }))
            };
        });
};

/**
 * Khôi phục kèo đang bị ẩn (tự tạm ẩn hoặc quản trị viên ẩn). Báo cáo kèo đang chờ được đóng (restored),
 * nên phải có đủ 3 người báo mới thì kèo mới bị tạm ẩn lại.
 */
const restorePost = async (postId, actor, now = new Date()) => {
    const { by, reason, actor: adminId } = checkActor(actor);
    objectId(postId, 'kèo');
    return inTransaction(async (session) => {
        const post = await Post.findById(postId).select('hiddenAt').session(session);
        if (!post) throw notFound(`Không tìm thấy kèo: ${postId}`);
        if (!post.hiddenAt) throw fail('Kèo này không bị ẩn', 409);
        await Post.updateOne({ _id: postId }, { $set: { hiddenAt: null, hiddenBy: null } }, { session });
        const { modifiedCount } = await resolveFakeReports([postId], 'restored', by, now, session);
        await logEvents([{ post: postId, user: null, type: 'unhidden', at: now }], session);
        await AdminAction.create([{ action: 'restore_post', by, actor: adminId, reason, post: postId, meta: { resolved: modifiedCount }, at: now }], {
            session
        });
        return { resolved: modifiedCount };
    });
};

/** Ẩn hẳn kèo vi phạm: không hiện trong danh sách, không tham gia được, báo cáo đang chờ được đóng (removed). */
const hidePost = async (postId, actor, now = new Date()) => {
    const { by, reason, actor: adminId } = checkActor(actor);
    objectId(postId, 'kèo');
    return inTransaction(async (session) => {
        const post = await Post.findById(postId).select('hiddenAt hiddenBy').session(session);
        if (!post) throw notFound(`Không tìm thấy kèo: ${postId}`);
        if (post.hiddenAt && post.hiddenBy === 'admin') throw fail('Kèo này đã bị quản trị viên ẩn', 409);
        await Post.updateOne({ _id: postId }, { $set: { hiddenAt: post.hiddenAt ?? now, hiddenBy: 'admin' } }, { session });
        const { modifiedCount } = await resolveFakeReports([postId], 'removed', by, now, session);
        await logEvents([{ post: postId, user: null, type: 'hidden', at: now, meta: { admin: true } }], session);
        await AdminAction.create([{ action: 'hide_post', by, actor: adminId, reason, post: postId, meta: { resolved: modifiedCount }, at: now }], {
            session
        });
        return { resolved: modifiedCount };
    });
};

/**
 * Khóa tài khoản: không đăng nhập được, mọi phiên cũ hết hiệu lực ngay (tăng tokenVersion).
 * Kèo chưa diễn ra, chưa hủy của người này bị ẩn hẳn (quản trị viên khôi phục từng kèo nếu cần).
 */
const lockUser = async (who, actor, now = new Date()) => {
    const { by, reason, actor: adminId } = checkActor(actor);
    return inTransaction(async (session) => {
        const user = await findUser(who, session);
        if (user.lockedAt) throw fail('Tài khoản này đã bị khóa', 409);
        await User.updateOne({ _id: user._id }, { $set: { lockedAt: now }, $inc: { tokenVersion: 1 } }, { session });

        const upcoming = await Post.find({ author: user._id, status: { $ne: 'closed' }, startsAt: { $gt: now }, hiddenBy: { $ne: 'admin' } })
            .select('_id hiddenAt')
            .session(session);
        const ids = upcoming.map((p) => p._id);
        if (ids.length > 0) {
            await Post.updateMany({ _id: { $in: ids }, hiddenAt: null }, { $set: { hiddenAt: now } }, { session });
            await Post.updateMany({ _id: { $in: ids } }, { $set: { hiddenBy: 'admin' } }, { session });
            await resolveFakeReports(ids, 'removed', by, now, session);
            await logEvents(ids.map((id) => ({ post: id, user: null, type: 'hidden', at: now, meta: { admin: true } })), session);
        }
        await AdminAction.create([{ action: 'lock_user', by, actor: adminId, reason, user: user._id, meta: { hiddenPosts: ids.length }, at: now }], {
            session
        });
        return { email: user.email, hiddenPosts: ids.length };
    });
};

/** Mở khóa tài khoản. Kèo đã bị ẩn khi khóa không tự hiện lại. */
const unlockUser = async (who, actor, now = new Date()) => {
    const { by, reason, actor: adminId } = checkActor(actor);
    return inTransaction(async (session) => {
        const user = await findUser(who, session);
        if (!user.lockedAt) throw fail('Tài khoản này không bị khóa', 409);
        await User.updateOne({ _id: user._id }, { $set: { lockedAt: null } }, { session });
        await AdminAction.create([{ action: 'unlock_user', by, actor: adminId, reason, user: user._id, at: now }], { session });
        return { email: user.email };
    });
};

/**
 * Xử lý phản hồi điểm danh (US-28). Chấp nhận: ghi lại người đó "Có đến" (lần ghi vắng được gỡ, US-30 không tính);
 * bác bỏ: giữ nguyên ghi nhận vắng. Người phản hồi thấy kết quả ở trang chi tiết kèo.
 * @param {string} reportId
 * @param {boolean} accept
 */
const resolveDispute = async (reportId, accept, actor, now = new Date()) => {
    const { by, reason, actor: adminId } = checkActor(actor);
    objectId(reportId, 'báo cáo');
    return inTransaction(async (session) => {
        const report = await Report.findById(reportId).session(session);
        if (!report || report.type !== 'attendance_dispute') throw notFound(`Không tìm thấy phản hồi điểm danh: ${reportId}`);
        if (report.status !== 'open') throw fail('Phản hồi này đã được xử lý', 409);
        const resolution = accept ? 'accepted' : 'rejected';
        await Report.updateOne(
            { _id: report._id },
            { $set: { status: 'resolved', resolution, resolvedAt: now, resolvedBy: by } },
            { session }
        );
        if (accept) {
            const res = await Post.updateOne(
                { _id: report.post, participants: { $elemMatch: { user: report.reporter, attended: false } } },
                { $set: { 'participants.$.attended': true } },
                { session }
            );
            if (res.modifiedCount > 0) {
                await logEvents(
                    [{ post: report.post, user: report.reporter, type: 'attendance', at: now, meta: { attended: true, admin: true } }],
                    session
                );
            }
        }
        await AdminAction.create(
            [{ action: accept ? 'accept_dispute' : 'reject_dispute', by, actor: adminId, reason, post: report.post, user: report.reporter, report: report._id, at: now }],
            { session }
        );
        return { resolution };
    });
};

/**
 * Tài khoản và lịch sử đăng kèo, để quản trị viên xem trước khi khóa.
 * @param {string} who  Email hoặc mã tài khoản
 */
const userInfo = async (who) => {
    const user = await findUser(who);
    const history = (await hostHistories([user._id])).get(String(user._id));
    const posts = await Post.find({ author: user._id })
        .sort({ startsAt: -1 })
        .limit(10)
        .select('courtName startsAt status hiddenAt hiddenBy')
        .lean();
    return {
        id: String(user._id),
        email: user.email,
        displayName: user.displayName,
        createdAt: user.createdAt,
        lockedAt: user.lockedAt ?? null,
        test: isTestEmail(user.email),
        history,
        posts: posts.map((p) => ({
            id: String(p._id),
            courtName: p.courtName,
            startsAt: p.startsAt,
            status: p.status,
            hiddenBy: p.hiddenAt ? p.hiddenBy ?? 'reports' : null
        }))
    };
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Danh sách tài khoản người chơi cho trang quản trị, mới đăng ký trước.
 * @param {{ q?: unknown, locked?: boolean, page?: number, limit?: number }} [opts]  q: tìm trong email / tên
 */
const listUsers = async ({ q, locked = false, page = 1, limit = 20 } = {}) => {
    const text = typeof q === 'string' ? q.trim().slice(0, 100) : '';
    const filter = {};
    if (text) {
        const re = new RegExp(escapeRegex(text), 'i');
        filter.$or = [{ email: re }, { displayName: re }];
    }
    if (locked) filter.lockedAt = { $ne: null };
    const [rows, total] = await Promise.all([
        User.find(filter)
            .sort({ createdAt: -1, _id: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .select('email displayName createdAt +lockedAt')
            .lean(),
        User.countDocuments(filter)
    ]);
    const histories = await hostHistories(rows.map((u) => u._id));
    return {
        total,
        page,
        limit,
        items: rows.map((u) => ({
            id: String(u._id),
            email: u.email,
            displayName: u.displayName,
            createdAt: u.createdAt,
            lockedAt: u.lockedAt ?? null,
            test: isTestEmail(u.email),
            history: histories.get(String(u._id))
        }))
    };
};

/**
 * Nhật ký thao tác quản trị, mới nhất trước.
 * @param {number | { limit?: number, before?: Date | null }} [opts]  before: chỉ lấy thao tác trước mốc này (xem thêm)
 */
const actionLog = async (opts = {}) => {
    const { limit = 20, before = null } = typeof opts === 'number' ? { limit: opts } : opts;
    const rows = await AdminAction.find(before ? { at: { $lt: before } } : {})
        .sort({ at: -1, _id: -1 })
        .limit(limit)
        .populate('user', 'email')
        .populate('admin', 'email')
        .lean();
    return rows.map((a) => ({
        id: String(a._id),
        action: a.action,
        by: a.by,
        reason: a.reason,
        post: a.post ? String(a.post) : null,
        user: a.user?.email ?? (a.user ? String(a.user._id ?? a.user) : null),
        report: a.report ? String(a.report) : null,
        admin: a.admin?.email ?? (a.admin ? String(a.admin._id ?? a.admin) : null),
        meta: a.meta ?? null,
        at: a.at
    }));
};

module.exports = { listReports, restorePost, hidePost, lockUser, unlockUser, resolveDispute, userInfo, listUsers, actionLog };
