const mongoose = require('mongoose');

// ── Tài khoản quản trị viên (WBS 4.20) ──
// Tách hẳn khỏi `users`: quản trị viên không phải người chơi, không đăng / tham gia kèo, không có trong số liệu nghiên cứu.
// Tạo bằng ADMIN_EMAIL / ADMIN_PASSWORD trong .env (lúc khởi động) hoặc lệnh `npm run admin`; đổi mật khẩu, xóa bằng lệnh.
// Không có API đăng ký.

const adminSchema = new mongoose.Schema(
    {
        email: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 254 },
        password: { type: String, required: true, select: false },
        displayName: { type: String, required: true, trim: true, minlength: 2, maxlength: 50 },
        // Tăng khi đổi mật khẩu → mọi phiên quản trị cũ hết hiệu lực
        tokenVersion: { type: Number, default: 0, select: false },
        lastLoginAt: { type: Date, default: null }
    },
    { timestamps: true }
);

const Admin = mongoose.model('Admin', adminSchema);

module.exports = { Admin };
