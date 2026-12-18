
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
const {
    loginLimiter,
    passwordResetLimiter,
    registerLimiter,
    refreshLimiter,
    changePasswordLimiter
} = require("./auth.limiter");
const { requireCsrfToken } = require("./auth.cookies");

// Reuse the existing profile controller
const { getMyProfile } = require("../users/users.controller");

// Registration is unauthenticated and creates a row, so it is limited before
// anything else in the request runs.
router.post("/register", registerLimiter, register);

// Rate limit protection
router.post("/login", loginLimiter, login);

// The session lives in a cookie, which the browser also sends on a cross-site
// request, so both routes that act on it require the double-submit CSRF header.
router.get("/csrf", issueCsrfToken);
router.post("/refresh-token", refreshLimiter, requireCsrfToken, refreshToken);
router.post("/logout", requireCsrfToken, logout);

// Password lifecycle. Changing a password needs the current one, so it is
// authenticated; the reset flow is not, so it is rate limited.
router.post("/change-password", changePasswordLimiter, authenticateToken, changePassword);
router.post("/forgot-password", passwordResetLimiter, requestPasswordReset);
router.post("/reset-password", passwordResetLimiter, resetPassword);

// Get current authenticated user's profile
router.get("/profile", authenticateToken, getMyProfile);

module.exports = router;
