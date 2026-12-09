const mongoose = require('mongoose');

// ── Nhật ký thao tác của quản trị viên (US-26) ──
// Mỗi thao tác quản trị có ghi (khôi phục / ẩn kèo, khóa / mở khóa tài khoản, xử lý phản hồi điểm danh,
// tạo / đổi mật khẩu / xóa tài khoản quản trị) ghi một dòng: ai làm, lúc nào, với đối tượng nào, lý do.
// Không sửa, không xóa.

const ADMIN_ACTIONS = /** @type {const} */ ([
    'restore_post',
    'hide_post',
    'lock_user',
    'unlock_user',
    'accept_dispute',
    'reject_dispute',
    // WBS 4.20: tài khoản quản trị (lệnh trên máy chủ, hoặc tạo từ .env lúc khởi động)
    'create_admin',
    'reset_admin_password',
    'remove_admin',
    // Tải số liệu nghiên cứu ở trang quản trị (meta: from, to, posts)
    'export_research'
]);
const MAX_ADMIN_REASON = 300;

const adminActionSchema = new mongoose.Schema(
    {
        action: { type: String, enum: ADMIN_ACTIONS, required: true },
        // Tên người vận hành (tham số --by hoặc tên tài khoản trên máy chủ; trang quản trị: email tài khoản quản trị)
        by: { type: String, required: true, trim: true, maxlength: 254 },
        // Tài khoản quản trị đã làm (thao tác trên trang quản trị)
        actor: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: undefined },
        reason: { type: String, required: true, trim: true, maxlength: MAX_ADMIN_REASON },
        post: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', default: undefined },
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: undefined },
        report: { type: mongoose.Schema.Types.ObjectId, ref: 'Report', default: undefined },
        // Tài khoản quản trị bị tác động (tạo / đổi mật khẩu / xóa)
        admin: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: undefined },
        // Thông tin thêm theo loại: resolved (số báo cáo đã đóng), hiddenPosts (số kèo bị ẩn khi khóa tài khoản)
        meta: { type: mongoose.Schema.Types.Mixed, default: undefined },
        at: { type: Date, required: true }
    },
    { versionKey: false }
);

adminActionSchema.index({ at: -1 });

const AdminAction = mongoose.model('AdminAction', adminActionSchema);

module.exports = { AdminAction, ADMIN_ACTIONS, MAX_ADMIN_REASON };
