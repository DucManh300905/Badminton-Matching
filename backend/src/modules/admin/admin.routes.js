const express = require('express');

const { requireAdmin } = require('../../middlewares/admin.middleware');
const { me, getOverview, getResearch, downloadResearch } = require('./admin.controller');

// ── API trang quản trị (WBS 4.20) ──
// Chỉ token quản trị: đăng nhập ở trang đăng nhập chung (POST /api/auth/login trả role: 'admin').
// Tài khoản quản trị tạo bằng `npm run admin -- create-admin`.

const router = express.Router();

router.use(requireAdmin);
router.get('/me', me);
router.get('/overview', getOverview);
router.get('/research', getResearch);
router.get('/research/download', downloadResearch);

module.exports = router;
