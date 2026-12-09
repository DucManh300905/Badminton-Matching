const asyncHandler = require('../../utils/asyncHandler');
const AppError = require('../../utils/AppError');
const { overview, researchSummary, researchZip } = require('./admin.dashboard');
const service = require('./admin.service');

// ── Helpers ──

/** Lỗi nghiệp vụ của admin.service (câu tiếng Việt) → AppError để trang quản trị hiện nguyên câu */
const run = async (work) => {
    try {
        return await work();
    } catch (err) {
        if (err.expose) throw new AppError(err.status ?? 400, 'ADMIN_ACTION_FAILED', err.message);
        throw err;
    }
};

const badQuery = (field, msg) => new AppError(400, 'VALIDATION_ERROR', msg, [{ field, msg }]);

/** Số nguyên dương trong query, không có = mặc định */
const intQuery = (value, field, def, max) => {
    if (value === undefined || value === '') return def;
    const n = Number(value);
    if (!Number.isInteger(n) || n < 1 || n > max) throw badQuery(field, `${field} phải là số nguyên 1–${max}`);
    return n;
};

/** Người làm: email tài khoản quản trị đang đăng nhập; lý do lấy từ thân request */
const actorOf = (req) => ({ by: req.admin.email, actor: req.admin.adminId, reason: req.body?.reason });

// GET /api/admin/me — kiểm tra phiên khi mở lại trang quản trị
const me = asyncHandler(async (req, res) => {
    const { adminId, email, displayName } = req.admin;
    res.json({ success: true, data: { id: adminId, email, displayName } });
});

// GET /api/admin/overview
const getOverview = asyncHandler(async (req, res) => {
    res.json({ success: true, data: await overview() });
});

// GET /api/admin/research?from=YYYY-MM-DD&to=YYYY-MM-DD
const getResearch = asyncHandler(async (req, res) => {
    res.json({ success: true, data: await researchSummary(req.query) });
});

// GET /api/admin/research/download?from&to — file .zip
const downloadResearch = asyncHandler(async (req, res) => {
    const { zip, filename } = await researchZip(req.query, req.admin);
    res.set({
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store'
    });
    res.send(zip);
});

// GET /api/admin/reports?all=1&limit=N — báo cáo theo từng kèo (mặc định: đang chờ)
const getReports = asyncHandler(async (req, res) => {
    const all = req.query.all === '1' || req.query.all === 'true';
    const limit = intQuery(req.query.limit, 'limit', 30, 100);
    res.json({ success: true, data: await service.listReports({ all, limit }) });
});

// POST /api/admin/posts/:id/restore · /hide  { reason }
const restorePost = asyncHandler(async (req, res) => {
    res.json({ success: true, data: await run(() => service.restorePost(req.params.id, actorOf(req))) });
});

const hidePost = asyncHandler(async (req, res) => {
    res.json({ success: true, data: await run(() => service.hidePost(req.params.id, actorOf(req))) });
});

// POST /api/admin/reports/:id/accept · /reject  { reason } — phản hồi điểm danh (US-28)
const acceptDispute = asyncHandler(async (req, res) => {
    res.json({ success: true, data: await run(() => service.resolveDispute(req.params.id, true, actorOf(req))) });
});

const rejectDispute = asyncHandler(async (req, res) => {
    res.json({ success: true, data: await run(() => service.resolveDispute(req.params.id, false, actorOf(req))) });
});

// GET /api/admin/users?q=&locked=1&page=N
const getUsers = asyncHandler(async (req, res) => {
    const page = intQuery(req.query.page, 'page', 1, 10_000);
    const locked = req.query.locked === '1' || req.query.locked === 'true';
    res.json({ success: true, data: await service.listUsers({ q: req.query.q, locked, page, limit: 20 }) });
});

// GET /api/admin/users/:id — chỉ nhận mã tài khoản (email đi qua ô tìm kiếm)
const getUser = asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!/^[a-f0-9]{24}$/i.test(id)) throw new AppError(404, 'ADMIN_ACTION_FAILED', `Không tìm thấy tài khoản: ${id}`);
    res.json({ success: true, data: await run(() => service.userInfo(id)) });
});

// POST /api/admin/users/:id/lock · /unlock  { reason }
const lockUser = asyncHandler(async (req, res) => {
    res.json({ success: true, data: await run(() => service.lockUser(req.params.id, actorOf(req))) });
});

const unlockUser = asyncHandler(async (req, res) => {
    res.json({ success: true, data: await run(() => service.unlockUser(req.params.id, actorOf(req))) });
});

// GET /api/admin/actions?before=ISO&limit=N — nhật ký, mới nhất trước; `before` để xem thêm
const getActions = asyncHandler(async (req, res) => {
    const limit = intQuery(req.query.limit, 'limit', 30, 100);
    let before = null;
    if (req.query.before) {
        before = new Date(String(req.query.before));
        if (Number.isNaN(before.getTime())) throw badQuery('before', 'before phải là thời điểm hợp lệ');
    }
    res.json({ success: true, data: await service.actionLog({ limit, before }) });
});

module.exports = {
    me,
    getOverview,
    getResearch,
    downloadResearch,
    getReports,
    restorePost,
    hidePost,
    acceptDispute,
    rejectDispute,
    getUsers,
    getUser,
    lockUser,
    unlockUser,
    getActions
};
