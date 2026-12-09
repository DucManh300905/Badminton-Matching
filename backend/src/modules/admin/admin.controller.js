const asyncHandler = require('../../utils/asyncHandler');

// GET /api/admin/me — kiểm tra phiên khi mở lại trang quản trị
const me = asyncHandler(async (req, res) => {
    const { adminId, email, displayName } = req.admin;
    res.json({ success: true, data: { id: adminId, email, displayName } });
});

module.exports = { me };
