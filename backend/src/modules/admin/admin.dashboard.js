const { zipSync, strToU8 } = require('fflate');

const Post = require('../post/post.model');
const User = require('../user/user.model');
const { Report } = require('../report/report.model');
const { AdminAction } = require('./adminAction.model');
const { buildExport, THRESHOLDS } = require('../research/research.compute');
const { loadData, README, DATE_RE, isTestEmail } = require('../research/research.export');
const { vnDateString } = require('../../utils/vnTime');
const AppError = require('../../utils/AppError');

// ── Trang quản trị: Tổng quan và Số liệu nghiên cứu (WBS 4.20) ──
// Số liệu nghiên cứu dùng lại đúng phần tính của lệnh `npm run export:research` (US-22): cùng mã giả, cùng file.

const DAY_MS = 24 * 3600 * 1000;
// Mỗi lần tải tối đa 1 năm (đủ cho thử nghiệm; tránh đọc cả CSDL một lúc)
const MAX_RANGE_DAYS = 366;

/**
 * Các con số chính của hệ thống. Người dùng và kèo của tài khoản demo / thử tính riêng.
 * @param {Date} [now]
 */
const overview = async (now = new Date()) => {
    const weekAgo = new Date(now.getTime() - 7 * DAY_MS);
    const [emails, newUsers, locked, upcoming, playedWeek, createdWeek, openReports, hidden] = await Promise.all([
        User.find().select('email').lean(),
        User.countDocuments({ createdAt: { $gte: weekAgo } }),
        User.countDocuments({ lockedAt: { $ne: null } }),
        Post.countDocuments({ startsAt: { $gt: now }, status: { $ne: 'closed' }, hiddenAt: null }),
        Post.countDocuments({ startsAt: { $gte: weekAgo, $lte: now }, status: { $ne: 'closed' } }),
        Post.countDocuments({ createdAt: { $gte: weekAgo } }),
        Report.distinct('post', { status: 'open' }),
        Post.countDocuments({ hiddenAt: { $ne: null } })
    ]);
    // Chỉ đếm kèo còn tồn tại, khớp với danh sách ở trang Báo cáo
    const openPosts = await Post.countDocuments({ _id: { $in: openReports } });
    const testUsers = emails.filter((u) => isTestEmail(u.email)).length;
    return {
        users: { total: emails.length, test: testUsers, newThisWeek: newUsers, locked },
        posts: { upcoming, playedThisWeek: playedWeek, createdThisWeek: createdWeek, hidden },
        reports: { openPosts },
        generatedAt: now
    };
};

/**
 * Kiểm tra khoảng ngày (giờ VN, YYYY-MM-DD). Thiếu `to` = hôm nay.
 * @param {{ from?: unknown, to?: unknown }} query
 * @param {Date} now
 */
const parseRange = ({ from, to }, now) => {
    const range = { from: typeof from === 'string' ? from : '', to: typeof to === 'string' && to ? to : vnDateString(now) };
    const bad = (msg) => new AppError(400, 'VALIDATION_ERROR', msg, [{ field: 'from', msg }]);
    for (const k of ['from', 'to']) {
        if (!DATE_RE.test(range[k]) || Number.isNaN(new Date(`${range[k]}T00:00:00+07:00`).getTime())) {
            throw bad(k === 'from' ? 'Chọn ngày bắt đầu' : 'Ngày kết thúc không hợp lệ');
        }
    }
    if (range.from > range.to) throw bad('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc');
    const days = (new Date(`${range.to}T00:00:00Z`).getTime() - new Date(`${range.from}T00:00:00Z`).getTime()) / DAY_MS;
    if (days >= MAX_RANGE_DAYS) throw bad(`Mỗi lần xem tối đa ${MAX_RANGE_DAYS} ngày`);
    return range;
};

const saltOrFail = () => {
    const salt = process.env.RESEARCH_SALT;
    if (!salt || salt.length < 16) {
        throw new AppError(503, 'RESEARCH_NOT_CONFIGURED', 'Máy chủ chưa đặt RESEARCH_SALT nên chưa xuất được số liệu');
    }
    return salt;
};

const computeRange = async (query, now) => {
    const range = parseRange(query, now);
    const salt = saltOrFail();
    const { posts, events, users, excludedPosts } = await loadData(range);
    const { files, metrics } = buildExport({ posts, events, users, salt, now, ...range, excludedPosts });
    return { range, files, metrics, posts: posts.length, excludedPosts };
};

/** Số dòng dữ liệu của file CSV (bỏ dòng tiêu đề) */
const csvRows = (text) => Math.max(0, text.trim().split('\n').length - 1);

/**
 * H1–H3 và cỡ mẫu trong khoảng ngày, để xem trên trang trước khi tải.
 * @param {{ from?: unknown, to?: unknown }} query
 * @param {Date} [now]
 */
const researchSummary = async (query, now = new Date()) => {
    const { range, files, metrics, posts, excludedPosts } = await computeRange(query, now);
    return {
        ...range,
        posts,
        excludedPosts,
        metrics,
        thresholds: THRESHOLDS,
        files: Object.entries(files)
            .filter(([name]) => name.endsWith('.csv'))
            .map(([name, text]) => ({ name, rows: csvRows(text) })),
        summary: files['summary.txt']
    };
};

/**
 * File .zip gồm 5 CSV, summary.txt, README.txt; ghi nhật ký quản trị.
 * @param {{ from?: unknown, to?: unknown }} query
 * @param {{ adminId: string, email: string }} admin
 * @param {Date} [now]
 */
const researchZip = async (query, admin, now = new Date()) => {
    const { range, files, posts } = await computeRange(query, now);
    const entries = Object.fromEntries(
        Object.entries({ ...files, 'README.txt': README }).map(([name, text]) => [name, [strToU8(text), { mtime: now }]])
    );
    const zip = zipSync(entries, { level: 6 });
    await AdminAction.create({
        action: 'export_research',
        by: admin.email,
        actor: admin.adminId,
        reason: `Tải số liệu nghiên cứu ${range.from} → ${range.to}`,
        meta: { from: range.from, to: range.to, posts },
        at: now
    });
    return { zip: Buffer.from(zip), filename: `so-lieu-nghien-cuu_${range.from}_${range.to}.zip` };
};

module.exports = { overview, parseRange, researchSummary, researchZip, MAX_RANGE_DAYS };
