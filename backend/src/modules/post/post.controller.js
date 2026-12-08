const asyncHandler = require('../../utils/asyncHandler');
const postService = require('./post.service');
const reportService = require('../report/report.service');
const ratingService = require('../rating/rating.service');
const User = require('../user/user.model');
const { attendanceOf, MIN_MARKED, summarize, restrictionFrom } = require('../reliability/reliability.service');
const { toPostSummary, toPostDetail, contactPhoneOf } = require('./post.serializer');

// GET /api/posts?district=&date=YYYY-MM-DD&level= — kèo sắp diễn ra, không cần đăng nhập
const listPosts = asyncHandler(async (req, res) => {
    const { district, date, level } = req.query;
    const posts = await postService.listPosts({ district, date, level }, new Date());

    res.json({ success: true, data: posts.map(toPostSummary) });
});

// GET /api/users/me/posts — kèo tôi đã đăng và đã tham gia
const listMyPosts = asyncHandler(async (req, res) => {
    const { authored, joined } = await postService.listMyPosts(req.user.userId);

    res.json({
        success: true,
        data: {
            authored: authored.map(toPostSummary),
            // Kèo sắp diễn ra, chưa hủy: kèm số liên hệ của chủ kèo để gọi nhanh (WBS 4.16)
            joined: joined.map((p) => ({
                ...toPostSummary(p),
                ...(p.status !== 'closed' && p.endsAt > new Date() && { hostPhone: contactPhoneOf(p) })
            }))
        }
    });
});

// GET /api/posts/:id — không cần đăng nhập
const getPost = asyncHandler(async (req, res) => {
    const post = await postService.getPost(req.params.id);
    const data = toPostDetail(post, req.user?.userId);
    // Chủ kèo thấy ai đã rời sát giờ (US-31)
    if (req.user && String(post.author?._id ?? post.author) === req.user.userId) {
        data.lateLeaves = await postService.lateLeavesOf(post._id);
    }
    res.json({ success: true, data });
});

// GET /api/users/me/spending — chi tiêu theo tháng (US-36)
const mySpending = asyncHandler(async (req, res) => {
    res.json({ success: true, data: await postService.spendingByMonth(req.user.userId, new Date()) });
});

// GET /api/users/me/reliability — độ tin cậy của chính mình (US-29)
const myReliability = asyncHandler(async (req, res) => {
    const mine = (await attendanceOf([req.user.userId])).get(req.user.userId);
    // US-21: đánh giá trình độ của người cùng chơi ở trình độ hiện tại
    const rows = (await ratingService.ratingRowsOf([req.user.userId])).get(req.user.userId);
    const level = (await User.findById(req.user.userId).select('level').lean())?.level;
    const atLevel = rows.filter((r) => r.ratedLevel === level).reduce((s, r) => s + r.n, 0);
    res.json({
        success: true,
        data: {
            ...summarize(mine),
            minMarked: MIN_MARKED,
            // US-30: đang bị hạn chế tham gia kèo mới thì kèm ngày mở lại
            restrictedUntil: restrictionFrom(mine, new Date()),
            levelRating: ratingService.summarizeRatings(rows, level),
            levelRatingCount: atLevel,
            minRatings: ratingService.MIN_RATINGS
        }
    });
});

// POST /api/posts
const createPost = asyncHandler(async (req, res) => {
    const post = await postService.createPost(req.user.userId, req.body, new Date());

    res.status(201).json({ success: true, message: 'Đăng kèo thành công', data: toPostDetail(post, req.user.userId) });
});

// PATCH /api/posts/:id/contact-phone — chủ kèo đổi / xóa số liên hệ (WBS 4.16)
const setContactPhone = asyncHandler(async (req, res) => {
    const post = await postService.setContactPhone(req.params.id, req.user.userId, req.body.contactPhone);

    res.json({ success: true, message: 'Đã lưu số liên hệ', data: toPostDetail(post, req.user.userId) });
});

// POST /api/posts/:id/join
const joinPost = asyncHandler(async (req, res) => {
    const post = await postService.joinPost(req.params.id, req.user, new Date());

    res.json({ success: true, message: 'Tham gia kèo thành công', data: toPostDetail(post, req.user.userId) });
});

// DELETE /api/posts/:id/join
const leavePost = asyncHandler(async (req, res) => {
    const post = await postService.leavePost(req.params.id, req.user.userId, new Date());

    res.json({ success: true, message: 'Đã rời kèo', data: toPostDetail(post, req.user.userId) });
});

// POST /api/posts/:id/cancel — chỉ chủ kèo (BR-13)
const cancelPost = asyncHandler(async (req, res) => {
    const post = await postService.cancelPost(req.params.id, req.user.userId, new Date());

    res.json({ success: true, message: 'Đã hủy kèo', data: toPostDetail(post, req.user.userId) });
});

// PATCH /api/posts/:id/participants/:userId/payment — chủ kèo đánh dấu đã / chưa trả (BR-14)
const setPaid = asyncHandler(async (req, res) => {
    const { paid } = req.body;
    const post = await postService.setPaid(req.params.id, req.user.userId, req.params.userId, paid, new Date());

    res.json({
        success: true,
        message: paid ? 'Đã đánh dấu đã trả' : 'Đã bỏ đánh dấu',
        data: toPostDetail(post, req.user.userId)
    });
});

// PUT /api/posts/:id/costs — chủ kèo lưu các khoản chi + bạn không dùng app (BR-16, BR-17)
const updateCosts = asyncHandler(async (req, res) => {
    const { guests, expenses } = req.body;
    const post = await postService.updateCosts(req.params.id, req.user.userId, { guests, expenses }, new Date());

    res.json({ success: true, message: 'Đã lưu chi phí', data: toPostDetail(post, req.user.userId) });
});

// PUT /api/posts/:id/attendance — chủ kèo điểm danh, từ giờ bắt đầu
const setAttendance = asyncHandler(async (req, res) => {
    const post = await postService.setAttendance(req.params.id, req.user.userId, { attendance: req.body.attendance }, new Date());

    res.json({ success: true, message: 'Đã lưu điểm danh', data: toPostDetail(post, req.user.userId) });
});

// POST /api/posts/:id/attendance/dispute — người bị ghi vắng phản hồi là ghi sai (US-28)
const disputeAttendance = asyncHandler(async (req, res) => {
    await reportService.disputeAttendance(req.params.id, req.user.userId, req.body.note, new Date());
    const post = await postService.getPost(req.params.id);

    res.status(201).json({ success: true, message: 'Đã gửi phản hồi', data: toPostDetail(post, req.user.userId) });
});

// POST /api/posts/:id/not-happened — người tham gia báo kèo không diễn ra (US-28)
const reportNotHappened = asyncHandler(async (req, res) => {
    await reportService.reportNotHappened(req.params.id, req.user.userId, req.body.note, new Date());
    const post = await postService.getPost(req.params.id);

    res.status(201).json({ success: true, message: 'Đã báo kèo không diễn ra', data: toPostDetail(post, req.user.userId) });
});

// PUT /api/posts/:id/ratings — đánh giá trình độ người cùng kèo sau buổi chơi (US-21)
const rateLevels = asyncHandler(async (req, res) => {
    await ratingService.rateLevels(req.params.id, req.user.userId, req.body.ratings, new Date());
    const post = await postService.getPost(req.params.id);

    res.json({ success: true, message: 'Đã lưu đánh giá', data: toPostDetail(post, req.user.userId) });
});

// POST /api/posts/:id/report — báo cáo kèo có dấu hiệu giả (US-25)
const reportPost = asyncHandler(async (req, res) => {
    await reportService.reportPost(req.params.id, req.user.userId, { reason: req.body.reason, note: req.body.note }, new Date());
    const post = await postService.getPost(req.params.id);

    res.status(201).json({ success: true, message: 'Đã gửi báo cáo', data: toPostDetail(post, req.user.userId) });
});

// PUT /api/posts/:id/cover — chủ kèo tải ảnh bìa (multipart, trường "image")
const setCover = asyncHandler(async (req, res) => {
    const post = await postService.setCover(req.params.id, req.user.userId, req.file?.buffer);

    res.json({ success: true, message: 'Đã đổi ảnh bìa', data: toPostDetail(post, req.user.userId) });
});

// DELETE /api/posts/:id/cover
const deleteCover = asyncHandler(async (req, res) => {
    const post = await postService.setCover(req.params.id, req.user.userId, null);

    res.json({ success: true, message: 'Đã xóa ảnh bìa', data: toPostDetail(post, req.user.userId) });
});

// POST /api/posts/:id/bills — chủ kèo thêm ảnh bill (WBS 4.11)
const addBill = asyncHandler(async (req, res) => {
    const post = await postService.addBill(req.params.id, req.user.userId, req.file?.buffer);

    res.json({ success: true, message: 'Đã thêm ảnh bill', data: toPostDetail(post, req.user.userId) });
});

// DELETE /api/posts/:id/bills/:file
const removeBill = asyncHandler(async (req, res) => {
    const post = await postService.removeBill(req.params.id, req.user.userId, req.params.file);

    res.json({ success: true, message: 'Đã xóa ảnh bill', data: toPostDetail(post, req.user.userId) });
});

// POST /api/posts/:id/proofs — người chơi gửi ảnh chuyển khoản (WBS 4.14)
const addProof = asyncHandler(async (req, res) => {
    const post = await postService.addProof(req.params.id, req.user.userId, req.file?.buffer, new Date());

    res.json({ success: true, message: 'Đã gửi ảnh chuyển khoản cho chủ kèo', data: toPostDetail(post, req.user.userId) });
});

// DELETE /api/posts/:id/proofs/:file
const removeProof = asyncHandler(async (req, res) => {
    const post = await postService.removeProof(req.params.id, req.user.userId, req.params.file);

    res.json({ success: true, message: 'Đã xóa ảnh chuyển khoản', data: toPostDetail(post, req.user.userId) });
});

module.exports = {
    addProof,
    removeProof,
    addBill,
    removeBill,
    setCover,
    deleteCover,
    updateCosts,
    setAttendance,
    disputeAttendance,
    reportNotHappened,
    reportPost,
    rateLevels,
    setPaid,
    listPosts,
    listMyPosts,
    mySpending,
    myReliability,
    getPost,
    createPost,
    setContactPhone,
    joinPost,
    leavePost,
    cancelPost
};
