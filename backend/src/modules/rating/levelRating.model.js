const mongoose = require('mongoose');
const { SKILL_LEVELS } = require('../../utils/skillLevel');

// ── Đánh giá trình độ sau buổi chơi (US-21) ──
// Người cùng kèo (chủ kèo + người tham gia có mặt) chấm nhau sau giờ kết thúc: trình độ thực tế so với mức người đó
// đăng ký. Mỗi người chấm mỗi người một lần trong một kèo, sửa lại được. Không ai thấy ai đã chấm mình.

const LEVEL_VERDICTS = /** @type {const} */ (['right', 'higher', 'lower']);

const levelRatingSchema = new mongoose.Schema(
    {
        post: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', required: true },
        rater: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        ratee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        // right: đúng trình độ · higher: chơi tốt hơn mức đăng ký · lower: chưa tới mức đăng ký
        verdict: { type: String, enum: LEVEL_VERDICTS, required: true },
        // Trình độ người được chấm lúc chấm: đổi trình độ thì các lượt chấm cũ không tính nữa
        ratedLevel: { type: String, enum: SKILL_LEVELS, required: true }
    },
    { timestamps: true }
);

levelRatingSchema.index({ post: 1, rater: 1, ratee: 1 }, { unique: true });
levelRatingSchema.index({ ratee: 1 });

const LevelRating = mongoose.model('LevelRating', levelRatingSchema);

module.exports = { LevelRating, LEVEL_VERDICTS };
