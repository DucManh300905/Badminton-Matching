const mongoose = require('mongoose');

// ── Báo cáo của người dùng về một kèo ──
// Dùng chung cho các loại báo cáo, quản trị viên xem và xử lý (US-26):
//   attendance_dispute: người bị chủ kèo ghi "Không đến" phản hồi là ghi sai (US-28)
//   not_happened:       người tham gia báo kèo không diễn ra, tính như một báo cáo kèo giả (US-28, US-25)
//   post_report:        người dùng báo kèo có dấu hiệu giả, kèm lý do (US-25)
// Mỗi người chỉ gửi một báo cáo mỗi loại cho một kèo. Chủ kèo không thấy ai đã báo cáo.

const REPORT_TYPES = /** @type {const} */ (['attendance_dispute', 'not_happened', 'post_report']);
// Lý do báo cáo kèo: kèo giả / sai thông tin / quảng cáo / lừa đảo, thu tiền trước
const REPORT_REASONS = /** @type {const} */ (['fake', 'wrong_info', 'spam', 'scam']);
// Loại báo cáo tính vào ngưỡng tạm ẩn kèo (BR-20)
const FAKE_REPORT_TYPES = /** @type {const} */ (['post_report', 'not_happened']);
const HIDE_THRESHOLD = 3;
const REPORT_STATUSES = /** @type {const} */ (['open', 'resolved']);
// Kết quả quản trị viên xử lý (US-26): khôi phục kèo / ẩn hẳn kèo (báo cáo kèo) · chấp nhận / bác bỏ (phản hồi điểm danh)
const REPORT_RESOLUTIONS = /** @type {const} */ (['restored', 'removed', 'accepted', 'rejected']);
const MAX_REPORT_NOTE = 300;

const reportSchema = new mongoose.Schema(
    {
        post: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', required: true },
        reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        type: { type: String, enum: REPORT_TYPES, required: true },
        // Chỉ với post_report
        reason: { type: String, enum: REPORT_REASONS, default: undefined },
        note: { type: String, trim: true, maxlength: MAX_REPORT_NOTE, default: '' },
        // open: chờ quản trị viên xem; resolved: đã xử lý (US-26)
        status: { type: String, enum: REPORT_STATUSES, default: 'open' },
        resolution: { type: String, enum: REPORT_RESOLUTIONS, default: undefined },
        resolvedAt: { type: Date, default: undefined },
        // Tên người vận hành đã xử lý (lệnh quản trị, US-26)
        resolvedBy: { type: String, default: undefined }
    },
    { timestamps: true }
);

reportSchema.index({ post: 1, reporter: 1, type: 1 }, { unique: true });
reportSchema.index({ status: 1, createdAt: -1 });

const Report = mongoose.model('Report', reportSchema);

module.exports = { Report, REPORT_TYPES, REPORT_REASONS, REPORT_STATUSES, REPORT_RESOLUTIONS, FAKE_REPORT_TYPES, HIDE_THRESHOLD, MAX_REPORT_NOTE };
