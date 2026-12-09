// Phải nạp trước các route (route require model) để plugin toJSON áp dụng cho mọi schema
require('./config/mongoose');

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const { notFound, errorHandler } = require('./middlewares/error.middleware');
const authRoutes = require('./modules/auth/auth.routes');
const userRoutes = require('./modules/user/user.routes');
const postRoutes = require('./modules/post/post.routes');
const shuttleRoutes = require('./modules/shuttle/shuttle.routes');
const chatRoutes = require('./modules/chat/chat.routes');
const adminRoutes = require('./modules/admin/admin.routes');
const { uploadDir } = require('./utils/images');

const app = express();

// Chạy sau proxy (nginx, Render…): TRUST_PROXY=1 để lấy đúng IP người dùng (giới hạn số lần đăng nhập theo IP)
app.set('trust proxy', Number(process.env.TRUST_PROXY) || false);

// Header bảo mật: nosniff, chống nhúng iframe, HSTS…
app.use(helmet());

// Chỉ cho frontend của mình gọi API từ trình duyệt
app.use(
    cors({
        origin: process.env.CLIENT_URL || 'http://localhost:5173'
    })
);

// Ảnh người dùng tải lên. Trên máy chủ Nginx phục vụ thẳng thư mục này (docs/DEPLOY.md); dòng dưới dùng khi chạy trên máy
app.use('/uploads', express.static(uploadDir(), { maxAge: '30d', immutable: true }));

// Giới hạn body JSON để chặn request khổng lồ
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        message: 'Badminton Matching API is running'
    });
});

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
// Kèo: xem không cần đăng nhập; tạo / tham gia / rời / hủy cần đăng nhập
app.use('/api/posts', postRoutes);
// Kho cầu của từng người (WBS 4.10)
app.use('/api/shuttles', shuttleRoutes);
// Nhắn tin trong app (WBS 4.13); tin mới được đẩy qua WebSocket /api/ws (chat.hub.js)
app.use('/api/chats', chatRoutes);
// Trang quản trị (WBS 4.20): tài khoản và token riêng, không dùng chung với người chơi
app.use('/api/admin', adminRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
