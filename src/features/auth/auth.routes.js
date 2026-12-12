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

router.post("/register", register);

// Rate limit protection
router.post("/login", loginLimiter, login);

router.post("/refresh-token", refreshToken);
router.post("/logout", logout);

module.exports = router;