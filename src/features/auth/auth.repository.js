
const defaultPrisma = require("../../../config/prisma");

const createAuthRepository = (prisma = defaultPrisma) => {

// =====================================
// Find User By Email
// =====================================
const findUserByEmail = async (email) => {
    return await prisma.users.findUnique({
        where: { Email: email }
    });
};

// =====================================
// Find User By ID
// =====================================
const findUserById = async (userId) => {
    return await prisma.users.findUnique({
        where: { UserID: Number(userId) }
    });
};

// Resolve role names for registration without assuming database RoleID values.
const findRolesByNormalizedName = async (roleName) => {
    const normalizedName = typeof roleName === "string"
        ? roleName.trim().toLowerCase()
        : "";
    if (!normalizedName) return [];

    const roles = await prisma.roles.findMany({
        select: {
            RoleID: true,
            RoleName: true,
            RoleKey: true
        }
    });

    return roles.filter((role) =>
        typeof role.RoleName === "string" &&
        role.RoleName.trim().toLowerCase() === normalizedName
    );
};

// Current role and permissions are resolved from database relations on every
// authenticated request. RoleKey requires the separately approved schema/client
// migration; query failures intentionally propagate so auth middleware fails closed.
const findAuthenticatedPrincipalByUserId = async (userId) => {
    const user = await prisma.users.findUnique({
        where: { UserID: Number(userId) },
        select: {
            UserID: true,
            FullName: true,
            Email: true,
            RoleID: true,
            IsActive: true,
            Roles: {
                select: {
                    RoleKey: true,
                    RolePermissions: {
                        select: {
                            Permissions: {
                                select: { PermissionName: true }
                            }
                        }
                    }
                }
            }
        }
    });

    if (!user) return null;

    // Detect duplicate exact canonical keys rather than selecting one. RoleKey
    // values are never normalized as part of authorization principal resolution.
    const roles = await prisma.roles.findMany({
        select: { RoleKey: true }
    });
    const roleKey = user.Roles?.RoleKey;
    const matchingRoleCount = typeof roleKey === "string"
        ? roles.filter((role) => role.RoleKey === roleKey).length
        : 0;

    return {
        UserID: user.UserID,
        FullName: user.FullName,
        Email: user.Email,
        RoleID: user.RoleID,
        IsActive: user.IsActive,
        RoleKey: roleKey,
        permissions: (user.Roles?.RolePermissions || [])
            .map((item) => item.Permissions?.PermissionName)
            .filter((permission) => typeof permission === "string"),
        matchingRoleCount
    };
};

// =====================================
// Create Refresh Token
// =====================================
const createRefreshToken = async (data) => {
    return await prisma.refreshTokens.create({
        data
    });
};

// =====================================
// Find Refresh Token By Hash
// =====================================
const findRefreshTokenByHash = async (tokenHash) => {
    return await prisma.refreshTokens.findUnique({
        where: { TokenHash: tokenHash }
    });
};

// =====================================
// Revoke Refresh Token
// =====================================
const revokeRefreshToken = async (tokenHash, userId) => {
    return await prisma.refreshTokens.updateMany({
        where: {
            TokenHash: tokenHash,
            UserID: Number(userId),
            RevokedAt: null
        },
        data: {
            RevokedAt: new Date()
        }
    });
};

// =====================================
// Rotate Refresh Token
// =====================================
const rotateRefreshToken = async (
    oldTokenHash,
    userId,
    newTokenData
) => {
    return await prisma.$transaction(async (tx) => {
        const now = new Date();

        const result = await tx.refreshTokens.updateMany({
            where: {
                TokenHash: oldTokenHash,
                UserID: Number(userId),
                RevokedAt: null,
                ExpiresAt: { gt: now }
            },
            data: {
                RevokedAt: now,
                ReplacedByTokenHash: newTokenData.TokenHash
            }
        });

        if (result.count !== 1) {
            const error = new Error(
                "Refresh token has already been used, expired or revoked"
            );

            error.code = "REFRESH_TOKEN_REJECTED";
            throw error;
        }

        return await tx.refreshTokens.create({
            data: newTokenData
        });
    });
};

// =====================================
// Revoke Every Refresh Token For A User
// =====================================
const revokeAllRefreshTokensForUser = async (userId, client = prisma) => {
    return await client.refreshTokens.updateMany({
        where: {
            UserID: Number(userId),
            RevokedAt: null
        },
        data: {
            RevokedAt: new Date()
        }
    });
};

// =====================================
// Create Password Reset Token
// =====================================
const createPasswordResetToken = async (data) => {
    return await prisma.passwordResetTokens.create({
        data
    });
};

// =====================================
// Find Password Reset Token By Hash
// =====================================
const findPasswordResetTokenByHash = async (tokenHash) => {
    return await prisma.passwordResetTokens.findUnique({
        where: { TokenHash: tokenHash }
    });
};

// =====================================
// Count Failed Login Attempts
// =====================================
const countFailedLoginAttempts = async (email, since) => {
    return await prisma.loginAttempts.count({
        where: {
            Email: email,
            IsSuccessful: false,
            AttemptTime: {
                gte: since
            }
        }
    });
};

// =====================================
// Find Latest Failed Login Attempt
// =====================================
const findLatestFailedLoginAttempt = async (email) => {
    return await prisma.loginAttempts.findFirst({
        where: {
            Email: email,
            IsSuccessful: false
        },
        orderBy: {
            AttemptTime: "desc"
        }
    });
};

// =====================================
// Login Attempt Retention
// =====================================
// dbo.LoginAttempts grows with every login attempt and nothing removed old
// rows, so the lockout query's scan got slower for every user as the table
// grew. Retention keeps the working set bounded. The delete is attempted at
// most once an hour per process and never blocks or fails the attempt itself.
const LOGIN_ATTEMPT_RETENTION_DAYS = (() => {
    const configured = Number(process.env.LOGIN_ATTEMPT_RETENTION_DAYS);

    return Number.isSafeInteger(configured) && configured > 0 ? configured : 30;
})();

const LOGIN_ATTEMPT_PRUNE_INTERVAL_MS = 60 * 60 * 1000;
let lastLoginAttemptPruneAt = 0;

const deleteLoginAttemptsOlderThan = async (cutoff) => {
    return await prisma.loginAttempts.deleteMany({
        where: {
            AttemptTime: {
                lt: cutoff
            }
        }
    });
};

const pruneLoginAttemptsIfDue = async (now = Date.now()) => {
    if (now - lastLoginAttemptPruneAt < LOGIN_ATTEMPT_PRUNE_INTERVAL_MS) {
        return null;
    }

    lastLoginAttemptPruneAt = now;

    try {
        return await deleteLoginAttemptsOlderThan(
            new Date(now - LOGIN_ATTEMPT_RETENTION_DAYS * 24 * 60 * 60 * 1000)
        );
    } catch (error) {
        console.error("Login attempt prune failed:", error.message);
        return null;
    }
};

// =====================================
// Create Login Attempt
// =====================================
const createLoginAttempt = async ({
    userId,
    email,
    isSuccessful,
    ipAddress
}) => {
    await pruneLoginAttemptsIfDue();

    return await prisma.loginAttempts.create({
        data: {
            UserID: userId,
            Email: email,
            IsSuccessful: isSuccessful,
            IpAddress: ipAddress || null
        }
    });
};

return {
    findUserByEmail,
    findUserById,
    findRolesByNormalizedName,
    findAuthenticatedPrincipalByUserId,
    createRefreshToken,
    findRefreshTokenByHash,
    revokeRefreshToken,
    revokeAllRefreshTokensForUser,
    createPasswordResetToken,
    findPasswordResetTokenByHash,
    rotateRefreshToken,
    countFailedLoginAttempts,
    findLatestFailedLoginAttempt,
    createLoginAttempt,
    deleteLoginAttemptsOlderThan,
    pruneLoginAttemptsIfDue
};
};

module.exports = {
    ...createAuthRepository(),
    createAuthRepository
};
