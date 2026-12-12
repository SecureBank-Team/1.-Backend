const express = require("express");
const router = express.Router();

const {
    register,
    login,
    refreshToken,
    logout,
    issueCsrfToken,
    changePassword,
    requestPasswordReset,
    resetPassword
} = require("./auth.controller");

const { authenticateToken } = require("./auth.middleware");
const { loginLimiter, passwordResetLimiter } = require("./auth.limiter");
const { requireCsrfToken } = require("./auth.cookies");

router.post("/register", register);

// Rate limit protection
router.post("/login", loginLimiter, login);

// The session lives in a cookie, which the browser also sends on a cross-site
// request, so both routes that act on it require the double-submit CSRF header.
router.get("/csrf", issueCsrfToken);
router.post("/refresh-token", requireCsrfToken, refreshToken);
router.post("/logout", requireCsrfToken, logout);

// Password lifecycle. Changing a password needs the current one, so it is
// authenticated; the reset flow is not, so it is rate limited.
router.post("/change-password", authenticateToken, changePassword);
router.post("/forgot-password", passwordResetLimiter, requestPasswordReset);
router.post("/reset-password", passwordResetLimiter, resetPassword);

module.exports = router;
