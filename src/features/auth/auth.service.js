
const defaultPrisma = require("../../../config/prisma");
const defaultBcrypt = require("bcrypt");
const defaultJwt = require("jsonwebtoken");
const defaultCrypto = require("crypto");
const defaultAuthRepository = require("./auth.repository");
const { AUDIT_ACTIONS, writeAuditLogSafely } = require("../audit-logs/audit-log.writer");
const SUPPORTED_ROLE_KEYS = new Set(["ADMIN", "CUSTOMER", "AUDITOR"]);

const createAuthService = (dependencies = {}) => {
const prisma = dependencies.prisma || defaultPrisma;
const bcrypt = dependencies.bcrypt || defaultBcrypt;
const jwt = dependencies.jwt || defaultJwt;
const crypto = dependencies.crypto || defaultCrypto;
const authRepository = dependencies.authRepository || defaultAuthRepository;

// =====================================
// Configuration
// =====================================
const ACCESS_TOKEN_LIFETIME = "5m";
const REFRESH_TOKEN_LIFETIME = "7d";
const REFRESH_TOKEN_DAYS = 7;

const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOGIN_ATTEMPT_WINDOW_MINUTES = 15;
const ACCOUNT_LOCKOUT_MINUTES = 15;

// =====================================
// Common Error Helper
// =====================================
const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const hasSupportedPrincipal = (principal) => Boolean(
    principal &&
    principal.IsActive === true &&
    Number.isSafeInteger(principal.UserID) &&
    principal.UserID > 0 &&
    typeof principal.RoleKey === "string" &&
    SUPPORTED_ROLE_KEYS.has(principal.RoleKey) &&
    principal.matchingRoleCount === 1 &&
    Array.isArray(principal.permissions) &&
    principal.permissions.every((permission) =>
        typeof permission === "string" && Boolean(permission.trim())
    )
);

// =====================================
// Validate Token Configuration
// =====================================
const validateTokenSecrets = () => {
    const accessSecret = process.env.ACCESS_TOKEN_SECRET;
    const refreshSecret = process.env.REFRESH_TOKEN_SECRET;

    if (
        !accessSecret ||
        !refreshSecret ||
        accessSecret.length < 32 ||
        refreshSecret.length < 32 ||
        accessSecret === refreshSecret
    ) {
        throw createError(
            "Authentication service is not configured correctly",
            500
        );
    }
};

// =====================================
// Validate Email
// =====================================
const normalizeEmail = (email) => {
    if (typeof email !== "string") {
        throw createError("Valid email is required", 400);
    }

    const normalized = email.trim().toLowerCase();

    if (
        normalized.length > 150 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)
    ) {
        throw createError("Invalid email format", 400);
    }

    return normalized;
};

// =====================================
// Validate Password
// =====================================
const validatePassword = (password) => {
    if (
        typeof password !== "string" ||
        password.length < 8 ||
        Buffer.byteLength(password, "utf8") > 72
    ) {
        throw createError(
            "Password must be at least 8 characters and no more than 72 UTF-8 bytes",
            400
        );
    }
};

// =====================================
// Token Helpers
// =====================================
const generateAccessToken = (user) => {
    return jwt.sign(
        {
            UserID: user.UserID,
            Email: user.Email,
            tokenType: "access"
        },
        process.env.ACCESS_TOKEN_SECRET,
        {
            expiresIn: ACCESS_TOKEN_LIFETIME,
            algorithm: "HS256"
        }
    );
};

const generateRefreshToken = (user) => {
    return jwt.sign(
        {
            UserID: user.UserID,
            tokenType: "refresh",
            jti: crypto.randomUUID()
        },
        process.env.REFRESH_TOKEN_SECRET,
        {
            expiresIn: REFRESH_TOKEN_LIFETIME,
            algorithm: "HS256"
        }
    );
};

const hashToken = (token) => {
    return crypto
        .createHash("sha256")
        .update(token)
        .digest("hex");
};

// =====================================
// Record Login Attempt
// =====================================
const recordLoginAttempt = async (userId, email, isSuccessful) => {
    try {
        await authRepository.createLoginAttempt({
            userId,
            email,
            isSuccessful
        });

        return true;
    } catch (error) {
        console.error(
            "Login attempt recording failed:",
            error.message
        );

        return false;
    }
};

// =====================================
// Check Account Lockout
// Uses SQL Server time to avoid timezone mismatch
// =====================================
const getAccountLockStatus = async (email) => {
    const result = await prisma.$queryRaw`
        WITH LastSuccess AS (
            SELECT MAX(AttemptTime) AS LastSuccessfulTime
            FROM dbo.LoginAttempts
            WHERE Email = ${email}
              AND IsSuccessful = 1
        ),
        FailedAttempts AS (
            SELECT
                COUNT_BIG(*) AS FailedCount,
                MAX(LoginAttempts.AttemptTime) AS LatestFailedTime
            FROM dbo.LoginAttempts
            CROSS JOIN LastSuccess
            WHERE LoginAttempts.Email = ${email}
              AND LoginAttempts.IsSuccessful = 0
              AND LoginAttempts.AttemptTime >=
                  DATEADD(
                      MINUTE,
                      -${LOGIN_ATTEMPT_WINDOW_MINUTES},
                      SYSDATETIME()
                  )
              AND (
                  LastSuccess.LastSuccessfulTime IS NULL
                  OR LoginAttempts.AttemptTime >
                     LastSuccess.LastSuccessfulTime
              )
        )
        SELECT
            CASE
                WHEN FailedCount >= ${MAX_FAILED_LOGIN_ATTEMPTS}
                THEN
                    CASE
                        WHEN LatestFailedTime IS NOT NULL
                        THEN
                            CASE
                                WHEN DATEDIFF_BIG(
                                    MILLISECOND,
                                    SYSDATETIME(),
                                    DATEADD(
                                        MINUTE,
                                        ${ACCOUNT_LOCKOUT_MINUTES},
                                        LatestFailedTime
                                    )
                                ) > 0
                                THEN DATEDIFF_BIG(
                                    MILLISECOND,
                                    SYSDATETIME(),
                                    DATEADD(
                                        MINUTE,
                                        ${ACCOUNT_LOCKOUT_MINUTES},
                                        LatestFailedTime
                                    )
                                )
                                ELSE 0
                            END
                        ELSE 0
                    END
                ELSE 0
            END AS RemainingMs
        FROM FailedAttempts;
    `;

    const remainingMs = Number(result[0]?.RemainingMs ?? 0);

    return {
        isLocked: remainingMs > 0,
        remainingMs
    };
};

// =====================================
// Check If Login Is Allowed
// =====================================
const checkLoginLockout = async (email) => {
    const lockStatus = await getAccountLockStatus(email);

    if (lockStatus.isLocked) {
        const remainingMinutes = Math.ceil(
            lockStatus.remainingMs / 60000
        );

        await writeAuditLogSafely({
            userId: null,
            actionType: AUDIT_ACTIONS.LOGIN_LOCKED,
            tableName: "LoginAttempts",
            details: "Login rejected while the account lockout was active"
        });

        throw createError(
            `Account temporarily locked. Try again in ${remainingMinutes} minute(s).`,
            423
        );
    }
};

// =====================================
// Handle Failed Login
// =====================================
const handleFailedLogin = async (userId, email) => {
    await recordLoginAttempt(userId, email, false);

    await writeAuditLogSafely({
        userId,
        actionType: AUDIT_ACTIONS.LOGIN_FAILED,
        tableName: "Users",
        recordId: userId,
        details: "Failed login attempt"
    });

    await checkLoginLockout(email);

    throw createError(
        "Invalid email or password",
        401
    );
};

// =====================================
// Register Service
// =====================================
const register = async ({
    FullName,
    Email,
    Password,
    Phone
}) => {
    if (
        typeof FullName !== "string" ||
        !FullName.trim() ||
        FullName.trim().length > 100
    ) {
        throw createError(
            "FullName is required and must not exceed 100 characters",
            400
        );
    }

    const normalizedEmail = normalizeEmail(Email);

    validatePassword(Password);

    if (
        Phone !== undefined &&
        Phone !== null &&
        (
            typeof Phone !== "string" ||
            Phone.trim().length > 30
        )
    ) {
        throw createError("Invalid phone number", 400);
    }

    const customerRoles = await authRepository.findRolesByNormalizedName("customer");
    if (!Array.isArray(customerRoles) || customerRoles.length !== 1 ||
        !Number.isSafeInteger(customerRoles[0]?.RoleID) || customerRoles[0].RoleID <= 0) {
        throw createError("Customer role is unavailable", 500);
    }
    const customerRole = customerRoles[0];

    const passwordHash = await bcrypt.hash(Password, 12);

    try {
        return await prisma.users.create({
            data: {
                FullName: FullName.trim(),
                Email: normalizedEmail,
                PasswordHash: passwordHash,
                Phone: Phone ? Phone.trim() : null,
                // RoleID is used here only as the foreign key for the resolved
                // normalized Customer role, never as an authorization value.
                RoleID: customerRole.RoleID,
                IsActive: true
            },
            select: {
                UserID: true,
                FullName: true,
                Email: true,
                Phone: true,
                RoleID: true,
                IsActive: true,
                CreatedAt: true
            }
        });
    } catch (error) {
        if (error.code === "P2002") {
            throw createError("Email already exists", 409);
        }

        throw error;
    }
};

// =====================================
// Login Service
// =====================================
const login = async ({ Email, Password }) => {
    validateTokenSecrets();

    const normalizedEmail = normalizeEmail(Email);

    if (
        typeof Password !== "string" ||
        !Password ||
        Buffer.byteLength(Password, "utf8") > 72
    ) {
        throw createError(
            "Email or password is incorrect",
            401
        );
    }

    // Check whether the account is temporarily locked
    await checkLoginLockout(normalizedEmail);

    const user = await authRepository.findUserByEmail(
        normalizedEmail
    );

    if (!user || !user.IsActive) {
        await handleFailedLogin(
            user ? user.UserID : null,
            normalizedEmail
        );
    }

    const isPasswordValid = await bcrypt.compare(
        Password,
        user.PasswordHash
    );

    if (!isPasswordValid) {
        await handleFailedLogin(
            user.UserID,
            normalizedEmail
        );
    }

    const currentPrincipal = await authRepository.findAuthenticatedPrincipalByUserId(user.UserID);
    if (!hasSupportedPrincipal(currentPrincipal)) {
        throw createError("User role is unavailable", 403);
    }

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    const tokenHash = hashToken(refreshToken);

    await authRepository.createRefreshToken({
        UserID: user.UserID,
        TokenHash: tokenHash,
        ExpiresAt: new Date(
            Date.now() + REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000
        )
    });

    // Successful login resets the effective failed-attempt count.
    // Previous attempts remain saved in LoginAttempts.
    await recordLoginAttempt(
        user.UserID,
        normalizedEmail,
        true
    );

    await writeAuditLogSafely({
        userId: user.UserID,
        actionType: AUDIT_ACTIONS.LOGIN_SUCCESS,
        tableName: "Users",
        recordId: user.UserID,
        details: "Successful password login"
    });

    return {
        accessToken,
        refreshToken,
        user: {
            UserID: user.UserID,
            FullName: user.FullName,
            Email: user.Email,
            Phone: user.Phone,
            RoleID: user.RoleID,
            IsActive: user.IsActive
        }
    };
};

// =====================================
// Refresh Access Token
// =====================================
const refreshAccessToken = async (refreshToken) => {
    validateTokenSecrets();

    if (
        typeof refreshToken !== "string" ||
        !refreshToken.trim()
    ) {
        throw createError("Refresh token is required", 400);
    }

    let decoded;

    try {
        decoded = jwt.verify(
            refreshToken,
            process.env.REFRESH_TOKEN_SECRET,
            {
                algorithms: ["HS256"]
            }
        );
    } catch {
        throw createError(
            "Invalid or expired refresh token",
            401
        );
    }

    if (
        decoded.tokenType !== "refresh" ||
        !Number.isSafeInteger(decoded.UserID) ||
        decoded.UserID <= 0 ||
        typeof decoded.jti !== "string" ||
        typeof decoded.exp !== "number"
    ) {
        throw createError("Invalid refresh token", 401);
    }

    const oldTokenHash = hashToken(refreshToken);

    const storedToken =
        await authRepository.findRefreshTokenByHash(oldTokenHash);

    if (
        !storedToken ||
        storedToken.UserID !== decoded.UserID ||
        storedToken.RevokedAt ||
        storedToken.ExpiresAt <= new Date()
    ) {
        throw createError(
            "Refresh token is expired, revoked or invalid",
            401
        );
    }

    const user = await authRepository.findAuthenticatedPrincipalByUserId(
        decoded.UserID
    );

    if (!hasSupportedPrincipal(user)) {
        throw createError(
            "User account or role is unavailable",
            403
        );
    }

    const newAccessToken = generateAccessToken(user);
    const newRefreshToken = generateRefreshToken(user);

    const newTokenHash = hashToken(newRefreshToken);

    try {
        await authRepository.rotateRefreshToken(
            oldTokenHash,
            user.UserID,
            {
                UserID: user.UserID,
                TokenHash: newTokenHash,
                ExpiresAt: new Date(
                    Date.now() + REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000
                )
            }
        );
    } catch (error) {
        if (error.code === "REFRESH_TOKEN_REJECTED") {
            throw createError(
                "Refresh token has already been used or revoked",
                401
            );
        }

        throw error;
    }

    return {
        accessToken: newAccessToken,
        refreshToken: newRefreshToken
    };
};

// =====================================
// Logout
// =====================================
const logout = async (refreshToken) => {
    validateTokenSecrets();

    if (
        typeof refreshToken !== "string" ||
        !refreshToken.trim()
    ) {
        throw createError("Refresh token is required", 400);
    }

    let decoded;

    try {
        decoded = jwt.verify(
            refreshToken,
            process.env.REFRESH_TOKEN_SECRET,
            {
                algorithms: ["HS256"],
                ignoreExpiration: true
            }
        );
    } catch {
        throw createError("Invalid refresh token", 401);
    }

    if (
        decoded.tokenType !== "refresh" ||
        !Number.isSafeInteger(decoded.UserID) ||
        decoded.UserID <= 0 ||
        typeof decoded.jti !== "string"
    ) {
        throw createError("Invalid refresh token", 401);
    }

    
    const tokenHash = hashToken(refreshToken);

    const result = await authRepository.revokeRefreshToken(
        tokenHash,
        decoded.UserID
    );

    if (result.count !== 1) {
        throw createError(
            "Refresh token not found or already revoked",
            401
        );
    }

    await writeAuditLogSafely({
        userId: decoded.UserID,
        actionType: AUDIT_ACTIONS.LOGOUT,
        tableName: "RefreshTokens",
        details: "Refresh token revoked on logout"
    });

    return {
        message: "Logout successful"
    };
};

// =====================================
// Export Services
// =====================================
return {
    register,
    login,
    refreshAccessToken,
    logout
};
};

module.exports = {
    ...createAuthService(),
    createAuthService
};
