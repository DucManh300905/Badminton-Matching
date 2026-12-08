const mongoose = require('mongoose');

// ── Báo cáo của người dùng về một kèo ──
// Dùng chung cho các loại báo cáo, quản trị viên xem và xử lý (US-26):
//   attendance_dispute: người bị chủ kèo ghi "Không đến" phản hồi là ghi sai (US-28)
//   not_happened:       người tham gia báo kèo không diễn ra, tính như một báo cáo kèo giả (US-28, US-25)
// Mỗi người chỉ gửi một báo cáo mỗi loại cho một kèo. Chủ kèo không thấy ai đã báo cáo.

const REPORT_TYPES = /** @type {const} */ (['attendance_dispute', 'not_happened']);
const REPORT_STATUSES = /** @type {const} */ (['open', 'resolved']);
const MAX_REPORT_NOTE = 300;

const reportSchema = new mongoose.Schema(
    {
        post: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', required: true },
        reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        type: { type: String, enum: REPORT_TYPES, required: true },
        note: { type: String, trim: true, maxlength: MAX_REPORT_NOTE, default: '' },
        // open: chờ quản trị viên xem; resolved: đã xử lý (US-26)
        status: { type: String, enum: REPORT_STATUSES, default: 'open' }
    },
    { timestamps: true }
);

reportSchema.index({ post: 1, reporter: 1, type: 1 }, { unique: true });
reportSchema.index({ status: 1, createdAt: -1 });

const Report = mongoose.model('Report', reportSchema);

module.exports = { Report, REPORT_TYPES, REPORT_STATUSES, MAX_REPORT_NOTE };
