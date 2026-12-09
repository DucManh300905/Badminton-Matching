const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const { Admin } = require('./admin.model');
const User = require('../user/user.model');
const { AdminAction } = require('./adminAction.model');
const { BCRYPT_ROUNDS } = require('../auth/auth.service');
const { passwordError } = require('../../utils/passwordPolicy');
const AppError = require('../../utils/AppError');

// ── Tài khoản và phiên đăng nhập của quản trị viên (WBS 4.20) ──
// Đăng nhập chung trang với người chơi (POST /api/auth/login): email không phải người chơi thì thử tài khoản quản trị.
// Token quản trị có `aud: 'admin'`: API người chơi từ chối token này, API quản trị từ chối token người chơi.

const ADMIN_AUDIENCE = 'admin';
// Ngắn hơn token người chơi (7 ngày): quản trị viên mở trang để làm việc rồi đóng
const ADMIN_TOKEN_TTL = '8h';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const sessionExpired = () => new AppError(401, 'TOKEN_EXPIRED', 'Phiên đăng nhập quản trị đã hết hạn');

/** @param {{ _id: unknown, tokenVersion?: number }} admin */
const signAdminToken = (admin) =>
    jwt.sign({ adminId: String(admin._id), v: admin.tokenVersion ?? 0 }, process.env.JWT_SECRET, {
        expiresIn: ADMIN_TOKEN_TTL,
        audience: ADMIN_AUDIENCE
    });

/** Thông tin trả về cho trang quản trị (không có mật khẩu, tokenVersion) */
const publicAdmin = (a) => ({ id: String(a._id), email: a.email, displayName: a.displayName, lastLoginAt: a.lastLoginAt ?? null });

/**
 * Giải mã token quản trị và đọc lại tài khoản trong CSDL.
 * @param {string} token
 * @returns {Promise<{ adminId: string, email: string, displayName: string }>}
 * @throws AppError 401 TOKEN_EXPIRED · 403 NOT_ADMIN (token của người chơi)
 */
const verifyAdminToken = async (token) => {
    let decoded;
    try {
        decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    } catch {
        throw sessionExpired();
    }
    if (decoded.aud !== ADMIN_AUDIENCE || !decoded.adminId) {
        throw new AppError(403, 'NOT_ADMIN', 'Chỉ quản trị viên mới dùng được chức năng này');
    }
    const admin = await Admin.findById(decoded.adminId).select('email displayName +tokenVersion').lean();
    if (!admin || (admin.tokenVersion ?? 0) !== decoded.v) {
        throw sessionExpired();
    }
    return { adminId: String(admin._id), email: admin.email, displayName: admin.displayName };
};

/**
 * Thử đăng nhập bằng tài khoản quản trị (gọi khi email không phải người chơi).
 * Luôn so mật khẩu bằng bcrypt một lần (với hash giả nếu không có tài khoản) để thời gian phản hồi như nhau.
 * @param {string} email
 * @param {string} password
 * @param {string} dummyHash  Hash giả của trang đăng nhập
 * @param {Date} [now]
 * @returns {Promise<{ token: string, admin: ReturnType<typeof publicAdmin> } | null>}  null = sai email / mật khẩu
 */
const tryAdminLogin = async (email, password, dummyHash, now = new Date()) => {
    const admin = await Admin.findOne({ email: String(email).trim().toLowerCase() }).select('+password +tokenVersion');
    const ok = await bcrypt.compare(String(password), admin?.password ?? dummyHash);
    if (!admin || !ok) return null;
    admin.lastLoginAt = now;
    await admin.save();
    return { token: signAdminToken(admin), admin: publicAdmin(admin) };
};

/** Email đã là tài khoản quản trị? (đăng ký người chơi không được dùng email này) */
const isAdminEmail = async (email) => !!(await Admin.exists({ email: String(email).trim().toLowerCase() }));

// ── Quản lý tài khoản quản trị: chỉ gọi từ lệnh trên máy chủ; lỗi ném Error với câu tiếng Việt để in ra ──

const checkPassword = (password) => {
    const error = passwordError(password);
    if (error) throw new Error(error);
};

const findAdmin = async (email, session) => {
    const admin = await Admin.findOne({ email: String(email).trim().toLowerCase() })
        .select('+tokenVersion')
        .session(session ?? null);
    if (!admin) throw new Error(`Không có tài khoản quản trị: ${email}`);
    return admin;
};

const inTransaction = async (work) => {
    const session = await mongoose.startSession();
    try {
        let result;
        await session.withTransaction(async () => {
            result = await work(session);
        });
        return result;
    } finally {
        await session.endSession();
    }
};

/**
 * @param {{ email: string, displayName: string, password: string }} data
 * @param {string} by  Người chạy lệnh
 */
const createAdmin = async ({ email, displayName, password }, by, now = new Date()) => {
    const mail = String(email ?? '').trim().toLowerCase();
    const name = String(displayName ?? '').trim();
    if (!EMAIL_RE.test(mail)) throw new Error(`Email không hợp lệ: ${email}`);
    if (name.length < 2 || name.length > 50) throw new Error('Tên hiển thị 2–50 ký tự (--name "...")');
    checkPassword(password);
    if (await Admin.exists({ email: mail })) throw new Error(`Đã có tài khoản quản trị: ${mail}`);
    // Một email chỉ thuộc một loại tài khoản: trang đăng nhập chung dựa vào email để biết là ai
    if (await User.exists({ email: mail })) throw new Error(`Email ${mail} đang là tài khoản người chơi, hãy dùng email khác`);
    const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    return inTransaction(async (session) => {
        const [admin] = await Admin.create([{ email: mail, displayName: name, password: hash }], { session });
        await AdminAction.create(
            [{ action: 'create_admin', by, reason: `Tạo tài khoản quản trị ${mail}`, admin: admin._id, at: now }],
            { session }
        );
        return publicAdmin(admin);
    });
};

/** Đặt mật khẩu mới; mọi phiên cũ của tài khoản này hết hiệu lực */
const resetAdminPassword = async (email, password, by, now = new Date()) => {
    checkPassword(password);
    const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    return inTransaction(async (session) => {
        const admin = await findAdmin(email, session);
        await Admin.updateOne({ _id: admin._id }, { $set: { password: hash }, $inc: { tokenVersion: 1 } }, { session });
        await AdminAction.create(
            [{ action: 'reset_admin_password', by, reason: `Đặt lại mật khẩu ${admin.email}`, admin: admin._id, at: now }],
            { session }
        );
        return publicAdmin(admin);
    });
};

/** Xóa tài khoản quản trị; nhật ký cũ vẫn giữ tên người làm */
const removeAdmin = async (email, by, now = new Date()) =>
    inTransaction(async (session) => {
        const admin = await findAdmin(email, session);
        await Admin.deleteOne({ _id: admin._id }, { session });
        await AdminAction.create(
            [{ action: 'remove_admin', by, reason: `Xóa tài khoản quản trị ${admin.email}`, admin: admin._id, at: now }],
            { session }
        );
        return publicAdmin(admin);
    });

const listAdmins = async () => (await Admin.find().sort({ createdAt: 1 }).lean()).map(publicAdmin);

const ENV_ADMIN_NAME = 'Quản trị viên';

/**
 * Tạo tài khoản quản trị từ .env lúc máy chủ khởi động (ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_DISPLAY_NAME).
 * Chỉ tạo khi email đó chưa có; không bao giờ sửa mật khẩu của tài khoản đã có (đổi bằng lệnh admin-password).
 * Lỗi (mật khẩu yếu, email trùng người chơi…) chỉ báo, không chặn máy chủ chạy.
 * @returns {Promise<{ status: 'skipped' | 'created' | 'exists' | 'failed', message?: string }>}
 */
const seedAdminFromEnv = async (env = process.env, now = new Date()) => {
    const email = String(env.ADMIN_EMAIL ?? '').trim().toLowerCase();
    const password = env.ADMIN_PASSWORD ?? '';
    if (!email || !password) return { status: 'skipped' };
    if (await isAdminEmail(email)) {
        return { status: 'exists', message: `Đã có tài khoản quản trị ${email}; hãy xóa ADMIN_PASSWORD khỏi .env` };
    }
    try {
        await createAdmin({ email, displayName: env.ADMIN_DISPLAY_NAME || ENV_ADMIN_NAME, password }, 'Tạo từ .env', now);
        return { status: 'created', message: `Đã tạo tài khoản quản trị ${email}; hãy xóa ADMIN_PASSWORD khỏi .env` };
    } catch (err) {
        return { status: 'failed', message: `Không tạo được tài khoản quản trị từ .env: ${err.message}` };
    }
};

module.exports = {
    ADMIN_AUDIENCE,
    ADMIN_TOKEN_TTL,
    signAdminToken,
    verifyAdminToken,
    tryAdminLogin,
    isAdminEmail,
    createAdmin,
    resetAdminPassword,
    removeAdmin,
    listAdmins,
    seedAdminFromEnv
};
