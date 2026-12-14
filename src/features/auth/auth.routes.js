
const express = require("express");
const router = express.Router();

const {
    register,
    login,
    refreshToken,
    logout
} = require("./auth.controller");

const { authenticateToken } = require("./auth.middleware");
const { loginLimiter } = require("./auth.limiter");

// Reuse the existing profile controller
const { getMyProfile } = require("../users/users.controller");

router.post("/register", register);

// Rate limit protection
router.post("/login", loginLimiter, login);

router.post("/refresh-token", refreshToken);
router.post("/logout", logout);

// Get current authenticated user's profile
router.get("/profile", authenticateToken, getMyProfile);

module.exports = router;
