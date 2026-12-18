
const defaultPrisma = require("../../../config/prisma");
const defaultBcrypt = require("bcrypt");
const defaultJwt = require("jsonwebtoken");
const defaultCrypto = require("crypto");
const defaultAuthRepository = require("./auth.repository");
const { AUDIT_ACTIONS, writeAuditLogSafely } = require("../audit-logs/audit-log.writer");
const { writeAuditLog } = require("../audit-logs/audit-log.writer");
const { deliverPasswordResetToken } = require("./password-reset.delivery");
const { validatePassword } = require("./password-policy");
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

// A login for an address with no account used to answer without hashing
// anything, so response time told the caller whether the address exists. Every
// failed login now pays for one bcrypt comparison, against this fixed hash when
// there is no stored password to compare with. It is a real bcrypt hash at the
// same cost factor as stored passwords; no account can match it.
const DUMMY_PASSWORD_HASH = "$2b$12$TZl58JZIbPPze5lrclfRmuxi/C9I7NqmVacnV8d3TUK4Gmpucvo1G"; // gitleaks:allow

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
const recordLoginAttempt = async (userId, email, isSuccessful, ipAddress) => {
    try {
        await authRepository.createLoginAttempt({
            userId,
            email,
            isSuccessful,
            ipAddress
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
const getAccountLockStatus = async (email, ipAddress) => {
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
              AND (
                  (${ipAddress} IS NULL AND LoginAttempts.IpAddress IS NULL)
                  OR LoginAttempts.IpAddress = ${ipAddress}
              )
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
// The lockout is keyed on the email and the address the attempts came from.
// Keyed on the email alone, anyone could lock any account out of the product by
// sending five wrong passwords for it, which is a denial of service that needs
// no account of its own. With both parts, an attacker only locks their own
// address out; the per-IP limiter on /login bounds how fast one address can try.
const checkLoginLockout = async (email, ipAddress) => {
    const lockStatus = await getAccountLockStatus(email, ipAddress);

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
const handleFailedLogin = async (userId, email, ipAddress) => {
    await recordLoginAttempt(userId, email, false, ipAddress);

    await writeAuditLogSafely({
        userId,
        actionType: AUDIT_ACTIONS.LOGIN_FAILED,
        tableName: "Users",
        recordId: userId,
        details: "Failed login attempt"
    });

    await checkLoginLockout(email, ipAddress);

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

    validatePassword(Password, { email: normalizedEmail, fullName: FullName });

    if (
        Phone !== undefined &&
        Phone !== null &&
        (
            typeof Phone !== "string" ||
            Phone.trim().length > 20
        )
    ) {
        throw createError("Invalid phone number", 400);
    }

    const customerRoles = await authRepository.findRolesByNormalizedName("customer");
    if (!Array.isArray(customerRoles) || customerRoles.length !== 1 ||
        !Number.isSafeInteger(customerRoles[0]?.RoleID) || customerRoles[0].RoleID <= 0 ||
        customerRoles[0]?.RoleKey !== "CUSTOMER") {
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
                Phone: Phone?.trim() || null,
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
            // Answering "this address already exists" turns registration into a
            // free user list: anyone can test addresses in bulk. A taken address
            // now answers exactly like a created one, and the caller finds out at
            // sign-in, where the reset flow gets them back into their account.
            // The password is still hashed above, so both answers take the same
            // bcrypt time.
            return null;
        }

        throw error;
    }
};

// =====================================
// Login Service
// =====================================
const login = async ({ Email, Password, IpAddress }) => {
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

    // Check whether the account is temporarily locked for this address pair
    await checkLoginLockout(normalizedEmail, IpAddress || null);

    const user = await authRepository.findUserByEmail(
        normalizedEmail
    );

    if (!user || !user.IsActive) {
        // Spend the same bcrypt work as a real verification before failing, so
        // an unknown address and a wrong password take the same time.
        await bcrypt.compare(Password, DUMMY_PASSWORD_HASH);

        await handleFailedLogin(
            user ? user.UserID : null,
            normalizedEmail,
            IpAddress || null
        );
    }

    const isPasswordValid = await bcrypt.compare(
        Password,
        user.PasswordHash
    );

    if (!isPasswordValid) {
        await handleFailedLogin(
            user.UserID,
            normalizedEmail,
            IpAddress || null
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
        true,
        IpAddress || null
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
            // A token that was already rotated has been presented again, so it
            // has leaked. End every session for the user instead of leaving the
            // holder of the newer token with a working refresh token.
            await authRepository.revokeAllRefreshTokensForUser(decoded.UserID);

            await writeAuditLogSafely({
                userId: decoded.UserID,
                actionType: AUDIT_ACTIONS.REFRESH_TOKEN_REUSE,
                tableName: "RefreshTokens",
                recordId: decoded.UserID,
                details: "Refresh token reused; every session for the user was revoked"
            });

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
// Password Change
// =====================================
const changePassword = async (principal, { CurrentPassword, NewPassword } = {}) => {
    validateTokenSecrets();

    const userId = Number(principal?.UserID);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
        throw createError("Invalid authenticated user", 401);
    }

    if (typeof CurrentPassword !== "string" || !CurrentPassword) {
        throw createError("Current password is required", 400);
    }

    const user = await authRepository.findUserById(userId);

    if (!user || !user.IsActive) {
        throw createError("User account is unavailable", 401);
    }

    validatePassword(NewPassword, { email: user.Email, fullName: user.FullName });

    const isCurrentPasswordValid = await bcrypt.compare(
        CurrentPassword,
        user.PasswordHash
    );

    if (!isCurrentPasswordValid) {
        await writeAuditLogSafely({
            userId,
            actionType: AUDIT_ACTIONS.PASSWORD_CHANGE_FAILED,
            tableName: "Users",
            recordId: userId,
            details: "Password change rejected: current password did not match"
        });

        throw createError("Current password is incorrect", 401);
    }

    if (await bcrypt.compare(NewPassword, user.PasswordHash)) {
        throw createError(
            "New password must be different from the current password",
            400
        );
    }

    const passwordHash = await bcrypt.hash(NewPassword, 12);
    const now = new Date();

    await prisma.$transaction(async (tx) => {
        await tx.users.update({
            where: { UserID: userId },
            data: { PasswordHash: passwordHash }
        });

        // A password change ends every existing session.
        await tx.refreshTokens.updateMany({
            where: { UserID: userId, RevokedAt: null },
            data: { RevokedAt: now }
        });

        // Any reset link that is still open stops working too.
        await tx.passwordResetTokens.updateMany({
            where: { UserID: userId, UsedAt: null },
            data: { UsedAt: now }
        });

        await writeAuditLog(tx, {
            userId,
            actionType: AUDIT_ACTIONS.PASSWORD_CHANGED,
            tableName: "Users",
            recordId: userId,
            details: "Password changed; all refresh tokens revoked"
        });
    });

    return {
        message: "Password changed. Sign in again on every device."
    };
};

// =====================================
// Request Password Reset
// =====================================
const PASSWORD_RESET_TOKEN_BYTES = 32;
const PASSWORD_RESET_TOKEN_MINUTES = 30;
const PASSWORD_RESET_RESPONSE =
    "If that email belongs to an active account, a reset link has been created.";

const requestPasswordReset = async ({ Email } = {}) => {
    const normalizedEmail = normalizeEmail(Email);

    const user = await authRepository.findUserByEmail(normalizedEmail);

    // Unknown and inactive accounts get the same answer, so the endpoint cannot
    // be used to discover which addresses exist.
    if (!user || !user.IsActive) {
        return { message: PASSWORD_RESET_RESPONSE };
    }

    const token = crypto
        .randomBytes(PASSWORD_RESET_TOKEN_BYTES)
        .toString("base64url");

    const expiresAt = new Date(
        Date.now() + PASSWORD_RESET_TOKEN_MINUTES * 60 * 1000
    );

    await authRepository.createPasswordResetToken({
        UserID: user.UserID,
        TokenHash: hashToken(token),
        ExpiresAt: expiresAt
    });

    await writeAuditLogSafely({
        userId: user.UserID,
        actionType: AUDIT_ACTIONS.PASSWORD_RESET_REQUESTED,
        tableName: "PasswordResetTokens",
        details: "Password reset token issued"
    });

    // The token is never logged and never returned in a response. Delivery
    // failures do not change the answer either, so the endpoint stays silent
    // about which addresses exist.
    await deliverPasswordResetToken({ user, token, expiresAt });

    return { message: PASSWORD_RESET_RESPONSE };
};

// =====================================
// Reset Password With A Token
// =====================================
const resetPassword = async ({ Token, NewPassword } = {}) => {
    validateTokenSecrets();

    if (typeof Token !== "string" || !Token.trim()) {
        throw createError("Reset token is required", 400);
    }

    const storedToken = await authRepository.findPasswordResetTokenByHash(
        hashToken(Token.trim())
    );

    if (
        !storedToken ||
        storedToken.UsedAt ||
        storedToken.ExpiresAt <= new Date()
    ) {
        throw createError("Reset token is invalid or has expired", 400);
    }

    const user = await authRepository.findUserById(storedToken.UserID);

    if (!user || !user.IsActive) {
        throw createError("User account is unavailable", 400);
    }

    validatePassword(NewPassword, { email: user.Email, fullName: user.FullName });

    const passwordHash = await bcrypt.hash(NewPassword, 12);
    const now = new Date();

    await prisma.$transaction(async (tx) => {
        // Conditional consume: the token can only be spent once, even if two
        // requests arrive with it at the same time.
        const consumed = await tx.passwordResetTokens.updateMany({
            where: {
                ResetTokenID: storedToken.ResetTokenID,
                UsedAt: null,
                ExpiresAt: { gt: now }
            },
            data: { UsedAt: now }
        });

        if (consumed.count !== 1) {
            const error = createError(
                "Reset token is invalid or has expired",
                400
            );

            error.code = "RESET_TOKEN_REJECTED";
            throw error;
        }

        await tx.users.update({
            where: { UserID: storedToken.UserID },
            data: { PasswordHash: passwordHash }
        });

        await tx.refreshTokens.updateMany({
            where: { UserID: storedToken.UserID, RevokedAt: null },
            data: { RevokedAt: now }
        });

        await writeAuditLog(tx, {
            userId: storedToken.UserID,
            actionType: AUDIT_ACTIONS.PASSWORD_RESET_COMPLETED,
            tableName: "Users",
            recordId: storedToken.UserID,
            details: "Password reset with a single-use token; all refresh tokens revoked"
        });
    });

    return {
        message: "Password reset. Sign in with your new password."
    };
};

// =====================================
// Export Services
// =====================================
return {
    register,
    login,
    refreshAccessToken,
    logout,
    changePassword,
    requestPasswordReset,
    resetPassword
};
};

module.exports = {
    ...createAuthService(),
    createAuthService
};
