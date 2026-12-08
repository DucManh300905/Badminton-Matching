const mongoose = require('mongoose');

const Post = require('../post/post.model');
const { PostEvent } = require('../post/postEvent.model');
const { Report } = require('../report/report.model');

// ── Độ tin cậy của người chơi (US-29) ──
// Tính từ điểm danh (US-28) và rời sát giờ (US-31), không lưu riêng:
//   - chỉ tính kèo chưa hủy; lần vắng đang có phản hồi chờ quản trị viên xử lý thì chưa tính (bị bác bỏ mới tính);
//     phản hồi được chấp nhận thì đã được ghi lại là có đến (US-26)
//   - rời sát giờ tính như nửa lần không đến: tỉ lệ = (có mặt + 0,5 × rời sát giờ) / (có mặt + vắng + rời sát giờ)
//   - chỉ hiện khi đã có ít nhất MIN_MARKED kèo được điểm danh, tránh đánh giá oan người mới

const MIN_MARKED = 3;

const toIds = (userIds) => [...new Set(userIds.map(String))].filter(mongoose.isValidObjectId).map((id) => new mongoose.Types.ObjectId(id));

/**
 * Điểm danh và rời sát giờ của từng người.
 * @param {unknown[]} userIds
 * @returns {Promise<Map<string, { present: number, absences: { post: string, at: Date }[], lateLeaves: number }>>}
 */
const attendanceOf = async (userIds) => {
    const ids = toIds(userIds);
    const out = new Map(ids.map((id) => [String(id), { present: 0, absences: [], lateLeaves: 0 }]));
    if (ids.length === 0) return out;

    const [marks, pending, late] = await Promise.all([
        Post.aggregate([
            { $match: { 'participants.user': { $in: ids }, status: { $ne: 'closed' } } },
            { $unwind: '$participants' },
            { $match: { 'participants.user': { $in: ids }, 'participants.attended': { $in: [true, false] } } },
            { $project: { user: '$participants.user', attended: '$participants.attended', startsAt: 1 } }
        ]),
        Report.find({ type: 'attendance_dispute', status: 'open', reporter: { $in: ids } }).select('post reporter').lean(),
        PostEvent.find({ type: 'leave', 'meta.late': true, user: { $in: ids } }).select('user post').lean()
    ]);

    const waiting = new Set(pending.map((r) => `${r.post}:${r.reporter}`));
    for (const m of marks) {
        const row = out.get(String(m.user));
        if (m.attended) row.present += 1;
        else if (!waiting.has(`${m._id}:${m.user}`)) row.absences.push({ post: String(m._id), at: m.startsAt });
    }

    // Kèo bị chủ kèo hủy sau đó thì không tính lần rời sát giờ
    const closed = new Set(
        (await Post.find({ _id: { $in: [...new Set(late.map((e) => String(e.post)))] }, status: 'closed' }).select('_id').lean()).map((p) =>
            String(p._id)
        )
    );
    for (const e of late) {
        if (!closed.has(String(e.post))) out.get(String(e.user)).lateLeaves += 1;
    }
    return out;
};

/**
 * @param {{ present: number, absences: unknown[], lateLeaves: number }} a
 * @returns {{ marked: number, played: number, absent: number, lateLeaves: number, rate: number | null }}
 */
const summarize = (a) => {
    const absent = a.absences.length;
    const marked = a.present + absent;
    const total = marked + a.lateLeaves;
    return {
        marked,
        played: a.present,
        absent,
        lateLeaves: a.lateLeaves,
        rate: marked >= MIN_MARKED ? Math.round((100 * (a.present + 0.5 * a.lateLeaves)) / total) : null
    };
};

/**
 * Độ tin cậy của nhiều người một lần (danh sách người tham gia của một kèo).
 * @param {unknown[]} userIds
 */
const reliabilityOf = async (userIds) => {
    const all = await attendanceOf(userIds);
    return new Map([...all].map(([id, a]) => [id, summarize(a)]));
};

module.exports = { MIN_MARKED, attendanceOf, reliabilityOf };
