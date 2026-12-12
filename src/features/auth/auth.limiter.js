const rateLimit = require("express-rate-limit");

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes

    limit: 10, // Maximum 10 login requests per IP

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

module.exports = {
    loginLimiter
};