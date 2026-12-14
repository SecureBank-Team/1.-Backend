const crypto = require("crypto");

// The refresh token is the long-lived credential, so it lives in an httpOnly
// cookie: a script injected into the page can read an access token for five
// minutes, but not a seven-day session. A cookie is sent automatically by the
// browser, which is what makes CSRF possible, so the routes that rotate or revoke
// the session also require a double-submit CSRF token that a cross-site page
// cannot produce.
const REFRESH_COOKIE_NAME = "refreshToken";
const CSRF_COOKIE_NAME = "csrfToken";
const CSRF_HEADER_NAME = "x-csrf-token";

// The refresh cookie only has to reach the auth routes.
const REFRESH_COOKIE_PATH = "/api/auth";
const CSRF_COOKIE_PATH = "/";
const COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const CSRF_TOKEN_BYTES = 32;

const isProduction = () => process.env.NODE_ENV === "production";

// The SPA and the API are separate origins in production, so a browser only sends
// the cookie cross-site with SameSite=None, which is exactly the case the CSRF
// token covers. Local development is same-site and plain http, so Lax and a
// non-Secure cookie keep it working there.
const baseCookieOptions = (path, maxAge) => ({
    secure: isProduction(),
    sameSite: isProduction() ? "none" : "lax",
    path,
    maxAge
});

const refreshCookieOptions = () => ({
    ...baseCookieOptions(REFRESH_COOKIE_PATH, COOKIE_MAX_AGE_MS),
    // No page script can read the long-lived credential.
    httpOnly: true
});

const csrfCookieOptions = () => ({
    ...baseCookieOptions(CSRF_COOKIE_PATH, COOKIE_MAX_AGE_MS),
    // Only the server compares this value with the header, so it stays httpOnly
    // too. The client receives the same value in the response body instead.
    httpOnly: true
});

const readCookie = (req, name) => {
    const header = req?.headers?.cookie;

    if (typeof header !== "string" || !header) return null;

    for (const part of header.split(";")) {
        const separator = part.indexOf("=");

        if (separator === -1) continue;
        if (part.slice(0, separator).trim() !== name) continue;

        const value = part.slice(separator + 1).trim();

        return value || null;
    }

    return null;
};

const readRefreshCookie = (req) => readCookie(req, REFRESH_COOKIE_NAME);

const createCsrfToken = () => crypto.randomBytes(CSRF_TOKEN_BYTES).toString("base64url");

const setAuthCookies = (res, { refreshToken, csrfToken } = {}) => {
    if (refreshToken) {
        res.cookie(REFRESH_COOKIE_NAME, refreshToken, refreshCookieOptions());
    }

    if (csrfToken) {
        res.cookie(CSRF_COOKIE_NAME, csrfToken, csrfCookieOptions());
    }
};

const clearAuthCookies = (res) => {
    res.clearCookie(REFRESH_COOKIE_NAME, refreshCookieOptions());
    res.clearCookie(CSRF_COOKIE_NAME, csrfCookieOptions());
};

// Constant-time comparison, so a wrong token cannot be narrowed down by timing.
const tokensMatch = (left, right) => {
    if (typeof left !== "string" || typeof right !== "string") return false;

    const leftBuffer = Buffer.from(left);
    const rightBuffer = Buffer.from(right);

    if (leftBuffer.length !== rightBuffer.length) return false;

    return crypto.timingSafeEqual(leftBuffer, rightBuffer);
};

// The browser sends the CSRF cookie on a cross-site request too, so the header is
// what proves the caller was handed the token by this API.
const requireCsrfToken = (req, res, next) => {
    const headerToken = req.get(CSRF_HEADER_NAME);
    const cookieToken = readCookie(req, CSRF_COOKIE_NAME);

    if (!tokensMatch(headerToken, cookieToken)) {
        return res.status(403).json({
            success: false,
            message: "CSRF token is missing or invalid"
        });
    }

    return next();
};

module.exports = {
    REFRESH_COOKIE_NAME,
    CSRF_COOKIE_NAME,
    CSRF_HEADER_NAME,
    REFRESH_COOKIE_PATH,
    CSRF_COOKIE_PATH,
    COOKIE_MAX_AGE_MS,
    refreshCookieOptions,
    csrfCookieOptions,
    readCookie,
    readRefreshCookie,
    createCsrfToken,
    setAuthCookies,
    clearAuthCookies,
    tokensMatch,
    requireCsrfToken
};
