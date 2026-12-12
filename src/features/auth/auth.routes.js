const express = require("express");
const router = express.Router();

const {
    register,
    login,
    refreshToken,
    logout,
    changePassword,
    requestPasswordReset,
    resetPassword
} = require("./auth.controller");

const { authenticateToken } = require("./auth.middleware");
const { loginLimiter, passwordResetLimiter } = require("./auth.limiter");

router.post("/register", register);

// Rate limit protection
router.post("/login", loginLimiter, login);

router.post("/refresh-token", refreshToken);
router.post("/logout", logout);

// Password lifecycle. Changing a password needs the current one, so it is
// authenticated; the reset flow is not, so it is rate limited.
router.post("/change-password", authenticateToken, changePassword);
router.post("/forgot-password", passwordResetLimiter, requestPasswordReset);
router.post("/reset-password", passwordResetLimiter, resetPassword);

module.exports = router;
