const rateLimit = require("express-rate-limit");

// Every limiter is per process and in memory, so on Vercel each warm instance
// counts on its own and a caller can multiply its budget by the instance count.
// That is still far better than no limit, and moving the store to Upstash Redis
// is the recorded infrastructure follow-up in the README.
const createLimiter = ({ windowMs, limit, message }) => rateLimit({
    windowMs,

    limit,

    standardHeaders: "draft-7",
    legacyHeaders: false,

    handler: (req, res) => {
        return res.status(429).json({
            success: false,
            message
        });
    }
});

const loginLimiter = createLimiter({
    windowMs: 15 * 60 * 1000, // 15 minutes
    limit: 10, // Maximum 10 login requests per IP
    message: "Too many login requests. Please try again after 15 minutes."
});

// Password reset is unauthenticated and touches stored tokens, so it gets a
// tighter budget than login.
const passwordResetLimiter = createLimiter({
    windowMs: 60 * 60 * 1000, // 1 hour
    limit: 5,
    message: "Too many password reset requests. Please try again later."
});

// Registration creates a row and hashes a password, so it is expensive to abuse
// and is also the endpoint an enumeration attempt would lean on.
const registerLimiter = createLimiter({
    windowMs: 60 * 60 * 1000, // 1 hour
    limit: 5,
    message: "Too many registration attempts. Please try again later."
});

// Refresh runs on every page load for an active session, so it needs a budget
// that a real browser never reaches but a script does.
const refreshLimiter = createLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    message: "Too many session refreshes. Please try again later."
});

// Changing a password verifies the current one, which is the expensive part of a
// credential-stuffing attempt against an already signed-in session.
const changePasswordLimiter = createLimiter({
    windowMs: 60 * 60 * 1000,
    limit: 10,
    message: "Too many password change attempts. Please try again later."
});

// A ceiling for the whole API, so no endpoint is left with no limit at all.
const apiLimiter = createLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    message: "Too many requests. Please slow down and try again later."
});

module.exports = {
    createLimiter,
    loginLimiter,
    passwordResetLimiter,
    registerLimiter,
    refreshLimiter,
    changePasswordLimiter,
    apiLimiter
};
