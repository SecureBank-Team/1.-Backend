
const express = require("express");
const router = express.Router();

// =====================================
// Auth Controllers
// =====================================
const {
    register,
    login,
    refreshToken,
    logout,
    changePassword,
    forgotPassword,
    resetPassword
} = require("./auth.controller");

// =====================================
// Middleware & Rate Limiters
// =====================================
const { authenticateToken } = require("./auth.middleware");

const {
    loginLimiter,
    passwordResetLimiter
} = require("./auth.limiter");

// Reuse the existing profile controller
const { getMyProfile } = require("../users/users.controller");

// =====================================
// Register
// =====================================
router.post("/register", register);

// =====================================
// Login
// =====================================
router.post("/login", loginLimiter, login);

// =====================================
// Refresh Token
// =====================================
router.post("/refresh-token", refreshToken);

// =====================================
// Logout
// =====================================
router.post("/logout", logout);

// =====================================
// Profile
// =====================================
router.get("/profile", authenticateToken, getMyProfile);

// =====================================
// Change Password
// Requires Authentication
// =====================================
router.put("/change-password", authenticateToken, changePassword);

// =====================================
// Forgot Password
// Rate Limited
// =====================================
router.post("/forgot-password", passwordResetLimiter, forgotPassword);

// =====================================
// Reset Password
// Rate Limited
// =====================================
router.post("/reset-password", passwordResetLimiter, resetPassword);

module.exports = router;
