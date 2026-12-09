// Dữ liệu mẫu để phát triển và demo. Chạy: npm run seed:demo
// Chỉ XÓA và tạo lại các tài khoản @example.com cùng kèo của họ; tài khoản khác giữ nguyên.
// Mật khẩu mọi tài khoản mẫu: DEMO_PASSWORD trong .env (mặc định Demo@123).
require('dotenv').config();
const bcrypt = require('bcryptjs');

const mongoose = require('../config/mongoose');
const User = require('../modules/user/user.model');
const Post = require('../modules/post/post.model');
const Shuttle = require('../modules/shuttle/shuttle.model');
const { PostEvent } = require('../modules/post/postEvent.model');
const { Report } = require('../modules/report/report.model');
const { LevelRating } = require('../modules/rating/levelRating.model');
const { Conversation, Message, ChatRead, Block } = require('../modules/chat/chat.model');
const { vnDateTime } = require('./vnTime');

const DEMO_DOMAIN = '@example.com';

const PEOPLE = [
    { email: 'minh@example.com', displayName: 'Minh', gender: 'male', level: 'TB', phone: '0912000001' },
    { email: 'lan@example.com', displayName: 'Lan', gender: 'female', level: 'TB_MINUS', phone: '0912000002' },
    { email: 'hung@example.com', displayName: 'Hùng', gender: 'male', level: 'KHA' },
    { email: 'thu@example.com', displayName: 'Thu', gender: 'female', level: 'TB_PLUS' }
];

const run = async () => {
    if (process.env.NODE_ENV === 'production') {
        throw new Error('Không chạy seed demo trên production');
    }
    if (!process.env.MONGODB_URI) {
        throw new Error('Missing MONGODB_URI in .env');
    }

    await mongoose.connect(process.env.MONGODB_URI);

    const oldUsers = await User.find({ email: { $regex: `${DEMO_DOMAIN.replace('.', '\\.')}$` } }).select('_id');
    const oldIds = oldUsers.map((u) => u._id);
    // Tin nhắn, kho cầu của tài khoản mẫu cũ (WBS 4.10, 4.13): xóa theo kèo và theo người
    const oldPostIds = (await Post.find({ author: { $in: oldIds } }).select('_id')).map((p) => p._id);
    const oldConvs = await Conversation.find({
        $or: [{ post: { $in: oldPostIds } }, { members: { $in: oldIds } }]
    }).select('key');
    const oldKeys = [...oldConvs.map((c) => c.key), ...oldPostIds.map((id) => `p-${id}`)];
    await Message.deleteMany({ $or: [{ key: { $in: oldKeys } }, { sender: { $in: oldIds } }] });
    await Conversation.deleteMany({ key: { $in: oldKeys } });
    await ChatRead.deleteMany({ $or: [{ user: { $in: oldIds } }, { key: { $in: oldKeys } }] });
    await Block.deleteMany({ $or: [{ blocker: { $in: oldIds } }, { blocked: { $in: oldIds } }] });
    await Shuttle.deleteMany({ owner: { $in: oldIds } });
    await PostEvent.deleteMany({ post: { $in: oldPostIds } });
    // Báo cáo, đánh giá trình độ của kèo / người mẫu cũ: không xóa thì Tổng quan quản trị đếm cả báo cáo mồ côi
    await Report.deleteMany({ $or: [{ post: { $in: oldPostIds } }, { reporter: { $in: oldIds } }] });
    await LevelRating.deleteMany({ $or: [{ post: { $in: oldPostIds } }, { rater: { $in: oldIds } }, { ratee: { $in: oldIds } }] });
    await Post.deleteMany({ author: { $in: oldIds } });
    await User.deleteMany({ _id: { $in: oldIds } });

    const password = await bcrypt.hash(process.env.DEMO_PASSWORD || 'Demo@123', 10);
    const [minh, lan, hung, thu] = await User.insertMany(PEOPLE.map((p) => ({ ...p, password })));

    // Nếu đã quá 18h thì kèo "tối nay" chuyển sang tối mai để vẫn hiện trong danh sách
    const tonight = vnDateTime(0, 18) > new Date() ? 0 : 1;

    const posts = await Post.insertMany([
        {
            author: minh._id,
            courtName: 'Sân Cầu Giấy',
            district: 'Cầu Giấy',
            startsAt: vnDateTime(tonight, 19),
            endsAt: vnDateTime(tonight, 21),
            levelMin: 'TB_MINUS',
            levelMax: 'TB_PLUS',
            pricePerPerson: 50_000,
            slots: { male: 2, female: 1, any: 0 },
            participants: [{ user: lan._id, slot: 'female' }]
        },
        {
            author: hung._id,
            courtName: 'Sân Thành Công',
            district: 'Đống Đa',
            startsAt: vnDateTime(1, 5, 30),
            endsAt: vnDateTime(1, 7, 30),
            levelMin: 'TB_PLUS',
            levelMax: 'GIOI',
            pricePerPerson: 45_000,
            slots: { male: 0, female: 0, any: 2 },
            note: 'Đánh đôi nam nữ, cầu Thành Công'
        },
        {
            author: thu._id,
            courtName: 'Sân Hoàng Mai Sport',
            district: 'Hoàng Mai',
            startsAt: vnDateTime(1, 19),
            endsAt: vnDateTime(1, 21),
            levelMin: 'TB_YEU',
            levelMax: 'TB',
            pricePerPerson: 60_000,
            slots: { male: 1, female: 1, any: 1 },
            note: 'Giao lưu vui vẻ, mới chơi cũng được'
        },
        {
            author: lan._id,
            courtName: 'Sân Mỹ Đình',
            district: 'Nam Từ Liêm',
            startsAt: vnDateTime(2, 18),
            endsAt: vnDateTime(2, 20),
            levelMin: 'YEU',
            levelMax: 'TB_MINUS',
            pricePerPerson: 40_000,
            slots: { male: 0, female: 2, any: 0 }
        },
        {
            author: minh._id,
            courtName: 'Sân Long Biên',
            district: 'Long Biên',
            startsAt: vnDateTime(3, 20),
            endsAt: vnDateTime(3, 22),
            levelMin: 'TB',
            levelMax: 'KHA',
            pricePerPerson: 55_000,
            slots: { male: 1, female: 0, any: 1 }
        },
        // Kèo đã diễn ra 2 ngày trước, đã chốt chi phí: Lịch sử có kèo "Đã diễn ra", thẻ chi tiêu (US-36) có số liệu.
        // Sân 240.000đ + nước 30.000đ chia đều 3 người → mỗi người 90.000đ; Hùng đã trả.
        {
            author: minh._id,
            courtName: 'Sân Tây Hồ',
            district: 'Tây Hồ',
            startsAt: vnDateTime(-2, 19),
            endsAt: vnDateTime(-2, 21),
            levelMin: 'TB_MINUS',
            levelMax: 'KHA',
            pricePerPerson: 90_000,
            slots: { male: 1, female: 1, any: 0 },
            status: 'full',
            participants: [
                { user: lan._id, slot: 'female', attended: true },
                { user: hung._id, slot: 'male', attended: true, paidAt: vnDateTime(-2, 22), paidAmount: 90_000 }
            ],
            expenses: [
                { kind: 'court', amount: 240_000, everyone: true },
                { kind: 'water', amount: 30_000, everyone: true }
            ],
            costsUpdatedAt: vnDateTime(-2, 21, 30)
        }
    ]);

    console.log(`Seeded ${PEOPLE.length} demo users (${PEOPLE.map((p) => p.email).join(', ')}) and ${posts.length} posts`);
    console.log(`Password: ${process.env.DEMO_PASSWORD ? '(DEMO_PASSWORD in .env)' : 'Demo@123'}`);
};

run()
    .catch((error) => {
        console.error('Seed failed:', error.message);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
