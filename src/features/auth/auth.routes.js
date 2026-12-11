
const express = require("express");
const router = express.Router();

const {
    register,
    login,
    refreshToken,
    logout
} = require("./auth.controller");

const {
    authenticateToken
} = require("./auth.middleware");

// Register
router.post("/register", register);

// Login
router.post("/login", login);

// Refresh Access Token
router.post("/refresh-token", refreshToken);

// Logout
router.post("/logout", logout);

module.exports = router;
