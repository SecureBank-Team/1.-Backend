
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

    // =====================================
    // Resolve Role Names
    // =====================================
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

    // =====================================
    // Find Authenticated Principal
    // =====================================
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
                                    select: {
                                        PermissionName: true
                                    }
                                }
                            }
                        }
                    }
                }
            }
        });

        if (!user) return null;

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
                .filter((permission) =>
                    typeof permission === "string"
                ),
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
    // Revoke One Refresh Token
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
    // Update Password And Revoke Sessions
    // Uses optimistic concurrency protection
    // =====================================
    const updatePasswordAndRevokeRefreshTokens = async (
        userId,
        passwordHash,
        expectedCurrentPasswordHash
    ) => {
        return await prisma.$transaction(async (tx) => {
            const now = new Date();

            const userResult = await tx.users.updateMany({
                where: {
                    UserID: Number(userId),
                    PasswordHash: expectedCurrentPasswordHash,
                    IsActive: true
                },
                data: {
                    PasswordHash: passwordHash
                }
            });

            if (userResult.count !== 1) {
                const error = new Error(
                    "Password or account changed concurrently"
                );

                error.code = "PASSWORD_CHANGE_CONFLICT";
                throw error;
            }

            await tx.refreshTokens.updateMany({
                where: {
                    UserID: Number(userId),
                    RevokedAt: null
                },
                data: {
                    RevokedAt: now
                }
            });

            return {
                UserID: Number(userId)
            };
        });
    };

    // =====================================
    // Create Password Reset Token
    // Invalidates previous unused tokens
    // =====================================
    const createPasswordResetToken = async (data) => {
        return await prisma.$transaction(async (tx) => {
            const now = new Date();

            await tx.passwordResetTokens.updateMany({
                where: {
                    UserID: Number(data.UserID),
                    UsedAt: null
                },
                data: {
                    UsedAt: now
                }
            });

            return await tx.passwordResetTokens.create({
                data
            });
        });
    };

    // =====================================
    // Find Password Reset Token By Hash
    // =====================================
    const findPasswordResetTokenByHash = async (tokenHash) => {
        return await prisma.passwordResetTokens.findUnique({
            where: {
                TokenHash: tokenHash
            }
        });
    };

    // =====================================
    // Invalidate Password Reset Token
    // =====================================
    const invalidatePasswordResetToken = async (tokenHash) => {
        return await prisma.passwordResetTokens.updateMany({
            where: {
                TokenHash: tokenHash,
                UsedAt: null
            },
            data: {
                UsedAt: new Date()
            }
        });
    };

    // =====================================
    // Reset Password And Consume Token
    // Atomic transaction
    // =====================================
    const resetPasswordAndConsumeToken = async (
        tokenHash,
        passwordHash
    ) => {
        return await prisma.$transaction(async (tx) => {
            const now = new Date();

            const tokenResult =
                await tx.passwordResetTokens.updateMany({
                    where: {
                        TokenHash: tokenHash,
                        UsedAt: null,
                        ExpiresAt: {
                            gt: now
                        }
                    },
                    data: {
                        UsedAt: now
                    }
                });

            if (tokenResult.count !== 1) {
                const error = new Error(
                    "Password reset token is invalid, expired or already used"
                );

                error.code = "PASSWORD_RESET_TOKEN_REJECTED";
                throw error;
            }

            const token =
                await tx.passwordResetTokens.findUnique({
                    where: {
                        TokenHash: tokenHash
                    },
                    select: {
                        UserID: true
                    }
                });

            if (!token) {
                const error = new Error(
                    "Password reset token not found"
                );

                error.code = "PASSWORD_RESET_TOKEN_REJECTED";
                throw error;
            }

            const user = await tx.users.update({
                where: {
                    UserID: token.UserID
                },
                data: {
                    PasswordHash: passwordHash
                },
                select: {
                    UserID: true
                }
            });

            await tx.refreshTokens.updateMany({
                where: {
                    UserID: token.UserID,
                    RevokedAt: null
                },
                data: {
                    RevokedAt: now
                }
            });

            return user;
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
    // Create Login Attempt
    // =====================================
    const createLoginAttempt = async ({
        userId,
        email,
        isSuccessful
    }) => {
        return await prisma.loginAttempts.create({
            data: {
                UserID: userId,
                Email: email,
                IsSuccessful: isSuccessful
            }
        });
    };

    // =====================================
    // Repository Exports
    // =====================================
    return {
        findUserByEmail,
        findUserById,
        findRolesByNormalizedName,
        findAuthenticatedPrincipalByUserId,

        createRefreshToken,
        findRefreshTokenByHash,
        revokeRefreshToken,
        rotateRefreshToken,

        updatePasswordAndRevokeRefreshTokens,

        createPasswordResetToken,
        findPasswordResetTokenByHash,
        invalidatePasswordResetToken,
        resetPasswordAndConsumeToken,

        countFailedLoginAttempts,
        findLatestFailedLoginAttempt,
        createLoginAttempt
    };
};

module.exports = {
    ...createAuthRepository(),
    createAuthRepository
};
