
const express = require('express');
const router = express.Router();

const authenticateToken = require('../middleware/authMiddleware');

const {
    createAccessRequest,
    getMyAccessRequests,
    getAccessRequests,
    reviewAccessRequest
} = require('../controllers/accessController');

// Check whether the logged-in user is an admin
const requireAdmin = (req, res, next) => {
    if (req.user.role !== 'admin') {
        return res.status(403).json({
            message: 'Access denied. Admin permission required.'
        });
    }

    next();
};

// User: Submit an access request
router.post(
    '/datasets/:datasetId',
    authenticateToken,
    createAccessRequest
);

// User: View own access requests
router.get(
    '/my-requests',
    authenticateToken,
    getMyAccessRequests
);

// Admin: View all access requests
router.get(
    '/',
    authenticateToken,
    requireAdmin,
    getAccessRequests
);

// Admin: Approve or reject a request
router.patch(
    '/:requestId',
    authenticateToken,
    requireAdmin,
    reviewAccessRequest
);

module.exports = router;
