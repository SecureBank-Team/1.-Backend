const jwt = require("jsonwebtoken");
const authRepository = require("./auth.repository");

const CANONICAL_ROLE_KEYS = new Set(["ADMIN", "CUSTOMER", "AUDITOR"]);

const invalidToken = (res, message = "Invalid access token") =>
    res.status(401).json({ success: false, message });

const isValidPrincipal = (principal) => {
    if (!principal || typeof principal !== "object" || principal.IsActive !== true) return false;
    if (!Number.isSafeInteger(principal.UserID) || principal.UserID <= 0) return false;
    if (typeof principal.RoleKey !== "string" ||
        principal.RoleKey !== principal.RoleKey.trim() ||
        !CANONICAL_ROLE_KEYS.has(principal.RoleKey)) return false;
    if (principal.matchingRoleCount !== 1) return false;
    return Array.isArray(principal.permissions) &&
        principal.permissions.every((permission) =>
            typeof permission === "string" && Boolean(permission.trim())
        );
};

const createAuthenticateToken = ({
    jwtVerifier = jwt,
    resolvePrincipal = authRepository.findAuthenticatedPrincipalByUserId,
    logger = console
} = {}) => async (req, res, next) => {
    const accessSecret = process.env.ACCESS_TOKEN_SECRET;

    if (!accessSecret || accessSecret.length < 32) {
        logger.error("ACCESS_TOKEN_SECRET is missing or weak");
        return res.status(500).json({
            success: false,
            message: "Authentication service is not configured"
        });
    }

    const authHeader = req.headers?.authorization;
    if (typeof authHeader !== "string" || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ success: false, message: "Access token is required" });
    }

    const token = authHeader.slice(7).trim();
    if (!token) return res.status(401).json({ success: false, message: "Access token is required" });

    let decoded;
    try {
        decoded = jwtVerifier.verify(token, accessSecret, { algorithms: ["HS256"] });
        if (!decoded || typeof decoded !== "object" ||
            decoded.tokenType !== "access" ||
            !Number.isSafeInteger(decoded.UserID) || decoded.UserID <= 0 ||
            typeof decoded.exp !== "number" || typeof decoded.iat !== "number") {
            return invalidToken(res);
        }
    } catch (error) {
        if (["JsonWebTokenError", "TokenExpiredError", "NotBeforeError"].includes(error.name)) {
            return invalidToken(res, "Invalid or expired access token");
        }
        logger.error("JWT Verification Error:", error.message);
        return res.status(500).json({ success: false, message: "Authentication error" });
    }

    try {
        // Only the verified UserID is used to resolve the current principal.
        // All role and permission claims in the token are deliberately ignored.
        const principal = await resolvePrincipal(decoded.UserID);
        if (!principal || !principal.IsActive) {
            return res.status(401).json({ success: false, message: "User account is unavailable" });
        }
        if (!isValidPrincipal(principal)) {
            return res.status(403).json({ success: false, message: "User role is unavailable" });
        }

        req.user = {
            UserID: principal.UserID,
            FullName: principal.FullName,
            Email: principal.Email,
            // Temporary compatibility only; authorization must use RoleKey.
            RoleID: principal.RoleID,
            roleKey: principal.RoleKey,
            permissions: [...principal.permissions],
            tokenType: "access"
        };
        return next();
    } catch (error) {
        logger.error("Authentication Principal Lookup Error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to authenticate user"
        });
    }
};

const authenticateToken = createAuthenticateToken();

module.exports = {
    authenticateToken,
    createAuthenticateToken,
    isValidPrincipal
};
