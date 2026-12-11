
const jwt = require("jsonwebtoken");
const prisma = require("../../../config/prisma");

// =====================================
// Authentication Middleware
// =====================================
const authenticateToken = async (req, res, next) => {
    const accessSecret = process.env.ACCESS_TOKEN_SECRET;

    if (
        !accessSecret ||
        accessSecret.length < 32
    ) {
        console.error("ACCESS_TOKEN_SECRET is missing or weak");

        return res.status(500).json({
            success: false,
            message: "Authentication service is not configured"
        });
    }

    const authHeader = req.headers.authorization;

    if (
        !authHeader ||
        !authHeader.startsWith("Bearer ")
    ) {
        return res.status(401).json({
            success: false,
            message: "Access token is required"
        });
    }

    const token = authHeader.slice(7).trim();

    if (!token) {
        return res.status(401).json({
            success: false,
            message: "Access token is required"
        });
    }

    let decoded;

    try {
        decoded = jwt.verify(
            token,
            accessSecret,
            {
                algorithms: ["HS256"]
            }
        );

        if (
            decoded.tokenType !== "access" ||
            !Number.isSafeInteger(decoded.UserID) ||
            decoded.UserID <= 0 ||
            typeof decoded.exp !== "number" ||
            typeof decoded.iat !== "number"
        ) {
            return res.status(401).json({
                success: false,
                message: "Invalid access token"
            });
        }

    } catch (error) {
        if (
            error.name === "JsonWebTokenError" ||
            error.name === "TokenExpiredError" ||
            error.name === "NotBeforeError"
        ) {
            return res.status(401).json({
                success: false,
                message: "Invalid or expired access token"
            });
        }

        console.error("JWT Verification Error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Authentication error"
        });
    }

    try {
        const user = await prisma.users.findUnique({
            where: {
                UserID: decoded.UserID
            },
            select: {
                UserID: true,
                FullName: true,
                Email: true,
                RoleID: true,
                IsActive: true
            }
        });

        if (!user || !user.IsActive) {
            return res.status(401).json({
                success: false,
                message: "User account is unavailable"
            });
        }

        req.user = {
            UserID: user.UserID,
            FullName: user.FullName,
            Email: user.Email,
            RoleID: user.RoleID,
            tokenType: "access"
        };

        return next();

    } catch (error) {
        console.error("Authentication Database Error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to authenticate user"
        });
    }
};

module.exports = {
    authenticateToken
};
