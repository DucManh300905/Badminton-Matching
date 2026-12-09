const express = require('express');

const { requireAdmin } = require('../../middlewares/admin.middleware');
const c = require('./admin.controller');

// ── API trang quản trị (WBS 4.20) ──
// Chỉ token quản trị: đăng nhập ở trang đăng nhập chung (POST /api/auth/login trả role: 'admin').
// Tài khoản quản trị tạo bằng `npm run admin -- create-admin`.

const router = express.Router();

router.use(requireAdmin);
router.get('/me', c.me);
router.get('/overview', c.getOverview);
router.get('/research', c.getResearch);
router.get('/research/download', c.downloadResearch);

// Báo cáo, người dùng, nhật ký (US-26 trên web): mọi thao tác ghi cần lý do, ghi vào nhật ký
router.get('/reports', c.getReports);
router.post('/reports/:id/accept', c.acceptDispute);
router.post('/reports/:id/reject', c.rejectDispute);
router.post('/posts/:id/restore', c.restorePost);
router.post('/posts/:id/hide', c.hidePost);
router.get('/users', c.getUsers);
router.get('/users/:id', c.getUser);
router.post('/users/:id/lock', c.lockUser);
router.post('/users/:id/unlock', c.unlockUser);
router.get('/actions', c.getActions);

module.exports = router;
