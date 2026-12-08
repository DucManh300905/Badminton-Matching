const mongoose = require('mongoose');

const Post = require('../post/post.model');
const User = require('../user/user.model');
const AppError = require('../../utils/AppError');
const { LevelRating, LEVEL_VERDICTS } = require('./levelRating.model');

// ── Đánh giá trình độ sau buổi chơi (US-21) ──

// Chỉ hiện kết quả khi có ít nhất chừng này lượt chấm ở trình độ hiện tại
const MIN_RATINGS = 3;

const invalid = (msg) => new AppError(400, 'VALIDATION_ERROR', msg, [{ field: 'ratings', msg }]);

/**
 * Người được chấm / chấm trong một kèo: chủ kèo và người tham gia không bị ghi vắng.
 * @returns {Set<string>}
 */
const raterSet = (post) =>
    new Set([
        String(post.author?._id ?? post.author),
        ...post.participants.filter((p) => p.attended !== false).map((p) => String(p.user?._id ?? p.user))
    ]);

/** Kèo đã kết thúc, chưa hủy: mở cho người trong kèo (không bị ghi vắng) chấm nhau */
const ratingOpen = (post, now) => post.status !== 'closed' && now.getTime() >= post.endsAt.getTime();

/**
 * Lưu đánh giá trình độ của một người cho những người cùng kèo (thêm mới hoặc sửa).
 * @param {string} postId
 * @param {string} raterId
 * @param {{ userId: string, verdict: string }[]} ratings
 * @param {Date} now
 */
const rateLevels = async (postId, raterId, ratings, now) => {
    const post = await Post.findById(postId).select('author status endsAt participants.user participants.attended');
    if (!post) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy kèo');
    const isMember = String(post.author) === raterId || post.participants.some((p) => String(p.user) === raterId);
    if (!isMember) throw new AppError(403, 'NOT_PARTICIPANT', 'Chỉ người trong kèo mới đánh giá được');
    if (post.status === 'closed') throw new AppError(409, 'POST_NOT_OPEN', 'Kèo đã bị hủy');
    if (now.getTime() < post.endsAt.getTime()) throw new AppError(409, 'NOT_ENDED', 'Chỉ đánh giá được sau giờ kết thúc');

    const members = raterSet(post);
    if (!members.has(raterId)) throw new AppError(403, 'ABSENT', 'Bạn bị ghi vắng buổi này nên không đánh giá được');

    const seen = new Set();
    for (const r of ratings) {
        if (!LEVEL_VERDICTS.includes(r.verdict)) throw invalid('Đánh giá không hợp lệ');
        if (r.userId === raterId) throw invalid('Không tự đánh giá mình');
        if (!members.has(r.userId)) throw invalid('Chỉ đánh giá được người có mặt trong kèo');
        if (seen.has(r.userId)) throw invalid('Mỗi người chỉ một đánh giá');
        seen.add(r.userId);
    }

    const levels = new Map((await User.find({ _id: { $in: [...seen] } }).select('level').lean()).map((u) => [String(u._id), u.level]));
    await LevelRating.bulkWrite(
        ratings
            .filter((r) => levels.has(r.userId))
            .map((r) => ({
                updateOne: {
                    filter: { post: post._id, rater: raterId, ratee: r.userId },
                    update: { $set: { verdict: r.verdict, ratedLevel: levels.get(r.userId) } },
                    upsert: true
                }
            }))
    );
};

/**
 * Kết quả gộp của một người ở trình độ hiện tại: ý kiến nhiều nhất (hòa thì ưu tiên "đúng trình độ").
 * @param {{ verdict: string, ratedLevel: string, n: number }[]} rows
 * @param {string | undefined} currentLevel
 * @returns {{ verdict: string, count: number, total: number } | null}
 */
const summarizeRatings = (rows, currentLevel) => {
    const counts = { right: 0, higher: 0, lower: 0 };
    for (const r of rows ?? []) if (r.ratedLevel === currentLevel) counts[r.verdict] += r.n;
    const total = counts.right + counts.higher + counts.lower;
    if (total < MIN_RATINGS) return null;
    const verdict = LEVEL_VERDICTS.reduce((best, v) => (counts[v] > counts[best] ? v : best), 'right');
    return { verdict, count: counts[verdict], total };
};

/**
 * Số lượt chấm của nhiều người, theo kết quả và trình độ lúc chấm.
 * @param {unknown[]} userIds
 * @returns {Promise<Map<string, { verdict: string, ratedLevel: string, n: number }[]>>}
 */
const ratingRowsOf = async (userIds) => {
    const ids = [...new Set(userIds.map(String))].filter(mongoose.isValidObjectId).map((id) => new mongoose.Types.ObjectId(id));
    const out = new Map(ids.map((id) => [String(id), []]));
    if (ids.length === 0) return out;
    const rows = await LevelRating.aggregate([
        { $match: { ratee: { $in: ids } } },
        { $group: { _id: { ratee: '$ratee', verdict: '$verdict', ratedLevel: '$ratedLevel' }, n: { $sum: 1 } } }
    ]);
    for (const r of rows) out.get(String(r._id.ratee)).push({ verdict: r._id.verdict, ratedLevel: r._id.ratedLevel, n: r.n });
    return out;
};

/**
 * Lượt chấm trong một kèo: serializer chỉ đưa cho người chấm phần của chính họ.
 * @returns {Promise<{ rater: string, ratee: string, verdict: string }[]>}
 */
const ratingsInPost = async (postId) =>
    (await LevelRating.find({ post: postId }).select('rater ratee verdict').lean()).map((r) => ({
        rater: String(r.rater),
        ratee: String(r.ratee),
        verdict: r.verdict
    }));

module.exports = { MIN_RATINGS, raterSet, ratingOpen, rateLevels, summarizeRatings, ratingRowsOf, ratingsInPost };
