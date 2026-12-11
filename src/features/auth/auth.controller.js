
const authService = require("./auth.service");

// =====================================
// Common Error Handler
// =====================================
const handleError = (res, error, defaultMessage) => {

    const statusCode = error.statusCode || 500;

    if (statusCode === 500) {
        console.error("Auth Controller Error:", error.message);
    }

    return res.status(statusCode).json({
        success: false,
        message: statusCode === 500
            ? defaultMessage
            : error.message
    });
};

// =====================================
// Register
// =====================================
const register = async (req, res) => {
    try {
        const result = await authService.register(req.body || {});

        return res.status(201).json({
            success: true,
            message: "User registered successfully",
            user: result
        });

    } catch (error) {
        return handleError(
            res,
            error,
            "Registration failed"
        );
    }
};

// =====================================
// Login
// =====================================
const login = async (req, res) => {
    try {
        const { Email, Password } = req.body || {};

        const result = await authService.login({
            Email,
            Password
        });

        return res.status(200).json({
            success: true,
            message: "Login successful",
            accessToken: result.accessToken,
            refreshToken: result.refreshToken,
            user: result.user
        });

    } catch (error) {
        return handleError(
            res,
            error,
            "Login failed"
        );
    }
};

// =====================================
// Refresh Token
// =====================================
const refreshToken = async (req, res) => {
    try {
        const { refreshToken } = req.body || {};

        const result = await authService.refreshAccessToken(
            refreshToken
        );

        return res.status(200).json({
            success: true,
            message: "Tokens refreshed successfully",
            accessToken: result.accessToken,
            refreshToken: result.refreshToken
        });

    } catch (error) {
        return handleError(
            res,
            error,
            "Token refresh failed"
        );
    }
};

// =====================================
// Logout
// =====================================
const logout = async (req, res) => {
    try {
        const { refreshToken } = req.body || {};

        const result = await authService.logout(refreshToken);

        return res.status(200).json({
            success: true,
            message: result.message
        });

    } catch (error) {
        return handleError(
            res,
            error,
            "Logout failed"
        );
    }
};

// =====================================
// Export Controllers
// =====================================
module.exports = {
    register,
    login,
    refreshToken,
    logout
};
