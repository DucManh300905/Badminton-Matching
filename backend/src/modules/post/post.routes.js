const express = require('express');
const { body, query } = require('express-validator');

const { authenticate, optionalAuthenticate } = require('../../middlewares/auth.middleware');
const { validate } = require('../../middlewares/validate.middleware');
const { HANOI_AREAS } = require('../../utils/constants');
const { SKILL_LEVELS } = require('../../utils/skillLevel');
const { MAX_PRICE_PER_PERSON, MAX_TOTAL_SLOTS } = require('./post.rules');
const { listPosts, getPost, createPost, setContactPhone, joinPost, leavePost, cancelPost, setPaid, updateCosts, setAttendance, disputeAttendance, reportNotHappened, reportPost, rateLevels, setCover, deleteCover, addBill, removeBill, addProof, removeProof } = require('./post.controller');
const { receiveImage } = require('../../utils/images');
const { phoneRule } = require('../user/user.rules');

const router = express.Router();

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const listRules = [
    query('district').optional().isIn(HANOI_AREAS).withMessage('Khu vực không hợp lệ'),
    query('date')
        .optional()
        .matches(DATE_REGEX)
        .withMessage('Ngày phải có dạng YYYY-MM-DD')
        .bail()
        .custom((value) => !Number.isNaN(new Date(`${value}T00:00:00+07:00`).getTime()))
        .withMessage('Ngày không hợp lệ'),
    query('level').optional().isIn(SKILL_LEVELS).withMessage('Trình độ không hợp lệ')
];

const slotRule = (kind) =>
    body(`slots.${kind}`)
        .default(0)
        .isInt({ min: 0, max: MAX_TOTAL_SLOTS })
        .withMessage(`Số chỗ phải là số nguyên từ 0 đến ${MAX_TOTAL_SLOTS}`)
        .toInt();

const createRules = [
    body('courtName')
        .isString()
        .withMessage('Tên sân không được để trống')
        .bail()
        .trim()
        .notEmpty()
        .withMessage('Tên sân không được để trống')
        .isLength({ max: 100 })
        .withMessage('Tên sân tối đa 100 ký tự'),
    body('district').isIn(HANOI_AREAS).withMessage('Khu vực không hợp lệ'),
    body('address').optional({ values: 'falsy' }).isString().trim().isLength({ max: 200 }).withMessage('Địa chỉ tối đa 200 ký tự'),
    body('startsAt').isISO8601().withMessage('Giờ bắt đầu không hợp lệ').bail().toDate(),
    body('endsAt').isISO8601().withMessage('Giờ kết thúc không hợp lệ').bail().toDate(),
    body('levelMin').isIn(SKILL_LEVELS).withMessage('Trình độ không hợp lệ'),
    body('levelMax').isIn(SKILL_LEVELS).withMessage('Trình độ không hợp lệ'),
    body('pricePerPerson')
        .isInt({ min: 0, max: MAX_PRICE_PER_PERSON })
        .withMessage(`Chi phí phải là số nguyên từ 0 đến ${MAX_PRICE_PER_PERSON.toLocaleString('vi-VN')}đ`)
        .toInt(),
    slotRule('male'),
    slotRule('female'),
    slotRule('any'),
    body('note').optional({ values: 'falsy' }).isString().trim().isLength({ max: 1000 }).withMessage('Ghi chú tối đa 1000 ký tự'),
    // Số liên hệ của kèo (WBS 4.16): không gửi = dùng số trong hồ sơ; "" = không để số
    phoneRule('contactPhone'),
    body('savePhone').optional().isBoolean({ strict: true }).withMessage('savePhone phải là true hoặc false')
];

// :id sai định dạng ObjectId → Mongoose báo CastError → errorHandler trả 404 NOT_FOUND
router.get('/', listRules, validate, listPosts);
// Có token thì người trong kèo thấy thêm phần thanh toán; không có vẫn xem được như khách
router.get('/:id', optionalAuthenticate, getPost);

router.post('/', authenticate, createRules, validate, createPost);
router.post('/:id/join', authenticate, joinPost);
router.delete('/:id/join', authenticate, leavePost);
router.post('/:id/cancel', authenticate, cancelPost);
// Chủ kèo đổi / xóa số liên hệ của kèo (WBS 4.16)
router.patch(
    '/:id/contact-phone',
    authenticate,
    [body('contactPhone').exists().withMessage('Thiếu số điện thoại'), phoneRule('contactPhone')],
    validate,
    setContactPhone
);
router.patch(
    '/:id/participants/:userId/payment',
    authenticate,
    [body('paid').isBoolean({ strict: true }).withMessage('paid phải là true hoặc false')],
    validate,
    setPaid
);

// Chỉ kiểm tra kiểu dữ liệu ở đây; ràng buộc nghiệp vụ (BR-16, BR-17) nằm trong post.costs.js
router.put(
    '/:id/costs',
    authenticate,
    [
        body('guests').default([]).isArray({ max: 50 }).withMessage('Danh sách bạn không dùng app không hợp lệ'),
        body('expenses').default([]).isArray({ max: 50 }).withMessage('Danh sách khoản chi không hợp lệ'),
        // Khoản "Cầu" theo số quả không gửi amount (server tự tính); khoản khác normalizeCosts kiểm tra lại
        body('expenses.*.amount').optional({ values: 'null' }).isInt().withMessage('Số tiền phải là số nguyên').bail().toInt(),
        body('expenses.*.everyone').default(false).isBoolean({ strict: true }).withMessage('everyone phải là true hoặc false'),
        body('expenses.*.sharedBy').default([]).isArray({ max: 100 }).withMessage('Người cùng chịu không hợp lệ'),
        // Khoản "Cầu" theo số quả
        body('expenses.*.quantity').optional({ values: 'null' }).isInt().withMessage('Số quả phải là số nguyên').bail().toInt(),
        body('expenses.*.unitPrice').optional({ values: 'null' }).isFloat().withMessage('Giá mỗi quả không hợp lệ').bail().toFloat()
    ],
    validate,
    updateCosts
);
router.put(
    '/:id/attendance',
    authenticate,
    [
        body('attendance').isArray({ max: 50 }).withMessage('Điểm danh không hợp lệ'),
        body('attendance.*.userId').isString().withMessage('Điểm danh không hợp lệ'),
        body('attendance.*.attended').isBoolean({ strict: true }).withMessage('Điểm danh không hợp lệ')
    ],
    validate,
    setAttendance
);
// US-28: ghi chú kiểm tra độ dài trong report.service.js
const noteRule = body('note').optional({ values: 'null' }).isString().withMessage('Ghi chú không hợp lệ');
router.post('/:id/attendance/dispute', authenticate, [noteRule], validate, disputeAttendance);
router.post('/:id/not-happened', authenticate, [noteRule], validate, reportNotHappened);
// US-21: kiểm tra người được chấm trong rating.service.js
router.put(
    '/:id/ratings',
    authenticate,
    [
        body('ratings').isArray({ min: 1, max: 30 }).withMessage('Danh sách đánh giá không hợp lệ'),
        body('ratings.*.userId').isString().withMessage('Danh sách đánh giá không hợp lệ'),
        body('ratings.*.verdict').isIn(['right', 'higher', 'lower']).withMessage('Đánh giá không hợp lệ')
    ],
    validate,
    rateLevels
);
// US-25: lý do kiểm tra trong report.service.js
router.post('/:id/report', authenticate, [body('reason').isString().withMessage('Hãy chọn lý do'), noteRule], validate, reportPost);

// Ảnh bìa (WBS 4.9): kiểm tra quyền trong service; nhận file trước để trả lỗi kích thước rõ ràng
router.put('/:id/cover', authenticate, receiveImage, setCover);
router.delete('/:id/cover', authenticate, deleteCover);

// Ảnh bill / hóa đơn (WBS 4.11): chủ kèo thêm / xóa, người trong kèo xem trong chi tiết kèo
router.post('/:id/bills', authenticate, receiveImage, addBill);
router.delete('/:id/bills/:file', authenticate, removeBill);

// Ảnh chuyển khoản (WBS 4.14): người chơi gửi / xóa; chủ kèo xem trong chi tiết kèo
router.post('/:id/proofs', authenticate, receiveImage, addProof);
router.delete('/:id/proofs/:file', authenticate, removeProof);

module.exports = router;
