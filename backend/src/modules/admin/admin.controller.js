const asyncHandler = require('../../utils/asyncHandler');
const { overview, researchSummary, researchZip } = require('./admin.dashboard');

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

module.exports = { me, getOverview, getResearch, downloadResearch };
