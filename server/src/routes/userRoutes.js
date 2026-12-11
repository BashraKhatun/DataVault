
const express = require('express');

const router = express.Router();

const authenticateToken = require('../middleware/authMiddleware');

const {
    registerUser,
    loginUser
} = require('../controllers/userController');

// Protected test API
router.get('/profile', authenticateToken, (req, res) => {
    res.status(200).json({
        message: 'Access granted!',
        user: req.user
    });
});

// Registration API
router.post('/register', registerUser);

// Login API
router.post('/login', loginUser);

router.get('/profile', authenticateToken, (req, res) => {
    res.status(200).json({
        message: 'Access granted!',
        user: req.user
    });
});

module.exports = router;
