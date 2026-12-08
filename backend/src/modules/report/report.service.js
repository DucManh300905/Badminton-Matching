const mongoose = require('mongoose');

const Post = require('../post/post.model');
const AppError = require('../../utils/AppError');
const { logEvents } = require('../post/postEvent.model');
const { Report, MAX_REPORT_NOTE } = require('./report.model');

// ── Phản hồi điểm danh và báo "Kèo không diễn ra" (US-28) ──

const notFound = () => new AppError(404, 'NOT_FOUND', 'Không tìm thấy kèo');
const alreadySent = (msg) => new AppError(409, 'ALREADY_REPORTED', msg);

/** Ghi chú: bỏ khoảng trắng thừa, kiểm tra độ dài */
const cleanNote = (note, required) => {
    const text = typeof note === 'string' ? note.trim().replace(/\s+/g, ' ') : '';
    if (required && !text) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Hãy ghi ngắn lý do', [{ field: 'note', msg: 'Hãy ghi ngắn lý do' }]);
    }
    if (text.length > MAX_REPORT_NOTE) {
        const msg = `Ghi chú tối đa ${MAX_REPORT_NOTE} ký tự`;
        throw new AppError(400, 'VALIDATION_ERROR', msg, [{ field: 'note', msg }]);
    }
    return text;
};

/** Người đang tham gia kèo (không tính chủ kèo); ném lỗi nếu không phải */
const participantOf = (post, userId) => {
    const p = post.participants.find((x) => String(x.user) === userId);
    if (!p) throw new AppError(403, 'NOT_PARTICIPANT', 'Chỉ người đã tham gia kèo mới làm được việc này');
    return p;
};

/**
 * Lưu báo cáo + nhật ký trong một transaction. Trùng (đã gửi trước đó, kể cả hai yêu cầu cùng lúc) → 409.
 * Nhật ký chỉ ghi loại và thời điểm, không ghi nội dung ghi chú (US-22).
 */
const saveReport = async (doc, event, duplicateMsg) => {
    const session = await mongoose.startSession();
    try {
        await session.withTransaction(async () => {
            await Report.create([doc], { session });
            await logEvents([event], session);
        });
    } catch (err) {
        if (err?.code === 11000) throw alreadySent(duplicateMsg);
        throw err;
    } finally {
        await session.endSession();
    }
};

/**
 * Người bị ghi "Không đến" phản hồi là ghi sai. Phản hồi chờ quản trị viên xem (US-26); chủ kèo chỉ thấy
 * nhãn "Có phản hồi". Mỗi kèo một lần.
 * @param {string} postId
 * @param {string} userId
 * @param {unknown} note
 * @param {Date} now
 */
const disputeAttendance = async (postId, userId, note, now) => {
    const post = await Post.findById(postId).select('participants.user participants.attended');
    if (!post) throw notFound();
    const me = participantOf(post, userId);
    if (me.attended !== false) {
        throw new AppError(409, 'NOT_ABSENT', 'Chủ kèo không ghi bạn vắng mặt, không cần phản hồi');
    }
    const text = cleanNote(note, true);
    await saveReport(
        { post: postId, reporter: userId, type: 'attendance_dispute', note: text },
        { post: postId, user: userId, type: 'attendance_dispute', at: now },
        'Bạn đã gửi phản hồi cho kèo này'
    );
};

/**
 * Người tham gia báo kèo không diễn ra (từ giờ bắt đầu, kèo chưa hủy). Mỗi kèo một lần.
 * @param {string} postId
 * @param {string} userId
 * @param {unknown} note  Không bắt buộc
 * @param {Date} now
 */
const reportNotHappened = async (postId, userId, note, now) => {
    const post = await Post.findById(postId).select('status startsAt participants.user');
    if (!post) throw notFound();
    participantOf(post, userId);
    if (post.status === 'closed') throw new AppError(409, 'POST_NOT_OPEN', 'Kèo đã bị hủy');
    if (now.getTime() < post.startsAt.getTime()) {
        throw new AppError(409, 'NOT_STARTED', 'Chỉ báo được từ giờ bắt đầu');
    }
    const text = cleanNote(note, false);
    await saveReport(
        { post: postId, reporter: userId, type: 'not_happened', note: text },
        { post: postId, user: userId, type: 'not_happened', at: now },
        'Bạn đã báo kèo này không diễn ra'
    );
};

/**
 * Báo cáo của một kèo, để trang chi tiết hiện đúng phần của từng người xem.
 * @param {unknown} postId
 * @returns {Promise<{ type: string, reporter: string, note: string, at: Date }[]>}
 */
const reportsOfPost = async (postId) => {
    const rows = await Report.find({ post: postId }).select('type reporter note createdAt').lean();
    return rows.map((r) => ({ type: r.type, reporter: String(r.reporter), note: r.note ?? '', at: r.createdAt }));
};

module.exports = { disputeAttendance, reportNotHappened, reportsOfPost };
