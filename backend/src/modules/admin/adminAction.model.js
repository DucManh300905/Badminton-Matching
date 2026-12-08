const mongoose = require('mongoose');

// ── Nhật ký thao tác của quản trị viên (US-26) ──
// Mỗi lệnh quản trị có ghi (khôi phục / ẩn kèo, khóa / mở khóa tài khoản, xử lý phản hồi điểm danh) ghi một dòng:
// ai làm, lúc nào, với kèo / tài khoản / báo cáo nào, lý do. Không sửa, không xóa.

const ADMIN_ACTIONS = /** @type {const} */ ([
    'restore_post',
    'hide_post',
    'lock_user',
    'unlock_user',
    'accept_dispute',
    'reject_dispute'
]);
const MAX_ADMIN_REASON = 300;

const adminActionSchema = new mongoose.Schema(
    {
        action: { type: String, enum: ADMIN_ACTIONS, required: true },
        // Tên người vận hành (tham số --by hoặc tên tài khoản trên máy chủ)
        by: { type: String, required: true, trim: true, maxlength: 50 },
        reason: { type: String, required: true, trim: true, maxlength: MAX_ADMIN_REASON },
        post: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', default: undefined },
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: undefined },
        report: { type: mongoose.Schema.Types.ObjectId, ref: 'Report', default: undefined },
        // Thông tin thêm theo loại: resolved (số báo cáo đã đóng), hiddenPosts (số kèo bị ẩn khi khóa tài khoản)
        meta: { type: mongoose.Schema.Types.Mixed, default: undefined },
        at: { type: Date, required: true }
    },
    { versionKey: false }
);

adminActionSchema.index({ at: -1 });

const AdminAction = mongoose.model('AdminAction', adminActionSchema);

module.exports = { AdminAction, ADMIN_ACTIONS, MAX_ADMIN_REASON };
