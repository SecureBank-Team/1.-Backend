
const authService = require("./auth.service");
const { getRequestContext } = require("../../utils/request-context");
const {
    createCsrfToken,
    readRefreshCookie,
    setAuthCookies,
    clearAuthCookies
} = require("./auth.cookies");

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
        // The answer never says whether the address was free: it is the same
        // status and the same body either way, and it carries no account data,
        // so registration cannot be used to test addresses in bulk.
        await authService.register(req.body || {});

        return res.status(201).json({
            success: true,
            message: "Registration received. If this email can be registered, you can now sign in."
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
            Password,
            // Used only to key the lockout to this address, so five wrong
            // passwords cannot lock an account for everyone else.
            IpAddress: getRequestContext().ipAddress || null
        });

        // The refresh token leaves in an httpOnly cookie and never in the body, so
        // a script running on the page cannot read the long-lived credential.
        const csrfToken = createCsrfToken();

        setAuthCookies(res, { refreshToken: result.refreshToken, csrfToken });

        return res.status(200).json({
            success: true,
            message: "Login successful",
            accessToken: result.accessToken,
            csrfToken,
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
        const presentedToken = readRefreshCookie(req);

        if (!presentedToken) {
            clearAuthCookies(res);

            return res.status(401).json({
                success: false,
                message: "Refresh token cookie is missing"
            });
        }

        const result = await authService.refreshAccessToken(
            presentedToken
        );

        // Every rotation issues a new CSRF token alongside the new refresh token.
        const csrfToken = createCsrfToken();

        setAuthCookies(res, { refreshToken: result.refreshToken, csrfToken });

        return res.status(200).json({
            success: true,
            message: "Tokens refreshed successfully",
            accessToken: result.accessToken,
            csrfToken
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
        const presentedToken = readRefreshCookie(req);

        // Logging out without a session is already the desired end state.
        if (!presentedToken) {
            clearAuthCookies(res);

            return res.status(200).json({
                success: true,
                message: "No session cookie to revoke"
            });
        }

        const result = await authService.logout(presentedToken);

        clearAuthCookies(res);

        return res.status(200).json({
            success: true,
            message: result.message
        });

    } catch (error) {
        // A stale or already revoked cookie must not survive a failed logout.
        clearAuthCookies(res);

        return handleError(
            res,
            error,
            "Logout failed"
        );
    }
};

// =====================================
// Issue CSRF Token
// =====================================
// A page reload loses the CSRF token it was given at login, so the client asks for
// a fresh one before its first refresh. Issuing it also sets the matching cookie.
const issueCsrfToken = (req, res) => {
    const csrfToken = createCsrfToken();

    setAuthCookies(res, { csrfToken });

    return res.status(200).json({
        success: true,
        csrfToken
    });
};

// =====================================
// Change Password
// =====================================
const changePassword = async (req, res) => {
    try {
        const { CurrentPassword, NewPassword } = req.body || {};

        const result = await authService.changePassword(
            req.user,
            { CurrentPassword, NewPassword }
        );

        return res.status(200).json({
            success: true,
            message: result.message
        });

    } catch (error) {
        return handleError(
            res,
            error,
            "Password change failed"
        );
    }
};

// =====================================
// Request Password Reset
// =====================================
const requestPasswordReset = async (req, res) => {
    try {
        const { Email } = req.body || {};

        const result = await authService.requestPasswordReset({ Email });

        return res.status(200).json({
            success: true,
            message: result.message
        });

    } catch (error) {
        return handleError(
            res,
            error,
            "Password reset request failed"
        );
    }
};

// =====================================
// Reset Password
// =====================================
const resetPassword = async (req, res) => {
    try {
        const { Token, NewPassword } = req.body || {};

        const result = await authService.resetPassword({
            Token,
            NewPassword
        });

        return res.status(200).json({
            success: true,
            message: result.message
        });

    } catch (error) {
        return handleError(
            res,
            error,
            "Password reset failed"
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
    logout,
    issueCsrfToken,
    changePassword,
    requestPasswordReset,
    resetPassword
};
