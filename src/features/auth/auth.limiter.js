
const rateLimit = require("express-rate-limit");

// =====================================
// Login Rate Limiter
// =====================================
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,

    standardHeaders: "draft-7",
    legacyHeaders: false,

    message: {
        success: false,
        message: "Too many login attempts. Please try again later."
    },

    handler: (req, res) => {
        return res.status(429).json({
            success: false,
            message: "Too many login requests. Please try again after 15 minutes."
        });
    }
});

// =====================================
// Password Reset Rate Limiter
// =====================================
const passwordResetLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,

    standardHeaders: "draft-7",
    legacyHeaders: false,

    handler: (req, res) => {
        return res.status(429).json({
            success: false,
            message: "Too many password reset requests. Please try again after 15 minutes."
        });
    }
});

module.exports = {
    loginLimiter,
    passwordResetLimiter
};
