const { verifyAdminToken } = require('../modules/admin/admin.account');

/** Chỉ quản trị viên (WBS 4.20): gắn req.admin = { adminId, email, displayName } */
const requireAdmin = async (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            success: false,
            message: 'Authentication required',
            code: 'UNAUTHORIZED'
        });
    }

    try {
        req.admin = await verifyAdminToken(authHeader.split(' ')[1]);
        next();
    } catch (error) {
        next(error);
    }
};

module.exports = { requireAdmin };
