
const express = require('express');
const router = express.Router();

const authenticateToken = require('../middleware/authMiddleware');
const { getActivityLogs } = require('../controllers/activityController');

// Admin-only access
const requireAdmin = (req, res, next) => {
    if (req.user.role !== 'admin') {
        return res.status(403).json({
            message: 'Access denied. Admin permission required.'
        });
    }

    next();
};

// Admin: View activity history
router.get(
    '/',
    authenticateToken,
    requireAdmin,
    getActivityLogs
);

module.exports = router;
