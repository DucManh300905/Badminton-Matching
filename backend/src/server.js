require('dotenv').config();

const app = require('./app');
const connectDatabase = require('./config/database');
const chatHub = require('./modules/chat/chat.hub');
const User = require('./modules/user/user.model');
const { seedAdminFromEnv } = require('./modules/admin/admin.account');

const PORT = Number(process.env.PORT) || 8080;

const startServer = async () => {
    if (!process.env.JWT_SECRET || !process.env.MONGODB_URI) {
        console.error('Missing JWT_SECRET or MONGODB_URI in .env (copy backend/.env.example to backend/.env)');
        process.exit(1);
    }

    // Secret ngắn / mặc định → đoán được → giả mạo được token của bất kỳ ai. Tạo: openssl rand -hex 48
    if (process.env.JWT_SECRET.length < 32 || /change-me/i.test(process.env.JWT_SECRET)) {
        console.error('JWT_SECRET is too weak (need >= 32 random characters). Generate one: openssl rand -hex 48');
        process.exit(1);
    }

    await connectDatabase();

    // Tiện ích "Hôm nay" đã bỏ (WBS 4.15): ai còn lưu thì về thanh dưới mặc định
    await User.updateMany({ tabBar: 'today' }, { $unset: { tabBar: 1 } });

    // Tài khoản quản trị khai trong .env (WBS 4.20): tạo một lần, không in mật khẩu
    const seeded = await seedAdminFromEnv();
    if (seeded.status === 'failed') console.error(seeded.message);
    else if (seeded.message) console.warn(seeded.message);

    const server = app.listen(PORT, () => {
        console.log(`Server is running at http://localhost:${PORT}`);
    });
    // Kênh WebSocket /api/ws: đẩy tin nhắn mới tới người đang mở app
    chatHub.attach(server);
};

startServer();
