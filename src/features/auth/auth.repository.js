const defaultPrisma = require("../../../config/prisma");

const createAuthRepository = (prisma = defaultPrisma) => {

    // =====================================
    // Find User By Email
    // =====================================
    const findUserByEmail = async (email) => {
        return prisma.users.findUnique({
            where: { Email: email }
        });
    };

    // =====================================
    // Find User By ID
    // =====================================
    const findUserById = async (userId) => {
        return prisma.users.findUnique({
            where: { UserID: userId }
        });
    };

    // =====================================
    // Find Roles By Normalized Name
    // =====================================
    const findRolesByNormalizedName = async (normalizedName) => {
        return prisma.roles.findMany({
            where: {
                RoleName: {
                    equals: normalizedName,
                    mode: "insensitive"
                }
            }
        });
    };

    // =====================================
    // Find Authenticated Principal
    // =====================================
    const findAuthenticatedPrincipalByUserId = async (userId) => {
        const user = await prisma.users.findUnique({
            where: { UserID: userId },
            include: {
                Roles: {
                    include: {
                        RolePermissions: {
                            include: {
                                Permissions: true
                            }
                        }
                    }
                }
            }
        });

        if (!user) return null;

        const role = user.Roles;

        const matchingRoleCount = await prisma.roles.count({
            where: {
                RoleKey: role?.RoleKey
            }
        });

        return {
            UserID: user.UserID,
            FullName: user.FullName,
            Email: user.Email,
            RoleID: user.RoleID,
            IsActive: user.IsActive,
            RoleKey: role?.RoleKey ?? null,
            matchingRoleCount,
            permissions: role?.RolePermissions?.map(
                (item) => item.Permissions?.PermissionKey
            ).filter(Boolean) ?? []
        };
    };

    // =====================================
    // Create Refresh Token
    // =====================================
    const createRefreshToken = async (data) => {
        return prisma.refreshTokens.create({
            data
        });
    };

    // =====================================
    // Find Refresh Token
    // =====================================
    const findRefreshTokenByHash = async (tokenHash) => {
        return prisma.refreshTokens.findUnique({
            where: { TokenHash: tokenHash }
        });
    };

    // =====================================
    // Revoke Refresh Token
    // =====================================
    const revokeRefreshToken = async (tokenHash) => {
        return prisma.refreshTokens.updateMany({
            where: {
                TokenHash: tokenHash,
                RevokedAt: null
            },
            data: {
                RevokedAt: new Date()
            }
        });
    };

    // =====================================
    // Revoke All User Refresh Tokens
    // =====================================
    const revokeAllUserRefreshTokens = async (userId) => {
        return prisma.refreshTokens.updateMany({
            where: {
                UserID: userId,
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
        newTokenData
    ) => {
        return prisma.$transaction(async (tx) => {

            const result = await tx.refreshTokens.updateMany({
                where: {
                    TokenHash: oldTokenHash,
                    RevokedAt: null,
                    ExpiresAt: {
                        gt: new Date()
                    }
                },
                data: {
                    RevokedAt: new Date()
                }
            });

            if (result.count !== 1) {
                const error = new Error("Refresh token rejected");
                error.code = "REFRESH_TOKEN_REJECTED";
                throw error;
            }

            return tx.refreshTokens.create({
                data: newTokenData
            });
        });
    };

    // =====================================
    // Update Password And Revoke Tokens
    // =====================================
    const updatePasswordAndRevokeRefreshTokens = async (
        userId,
        passwordHash,
        expectedCurrentPasswordHash
    ) => {
        return prisma.$transaction(async (tx) => {

            const result = await tx.users.updateMany({
                where: {
                    UserID: userId,
                    PasswordHash: expectedCurrentPasswordHash,
                    IsActive: true
                },
                data: {
                    PasswordHash: passwordHash
                }
            });

            if (result.count !== 1) {
                const error = new Error("Password change conflict");
                error.code = "PASSWORD_CHANGE_CONFLICT";
                throw error;
            }

            await tx.refreshTokens.updateMany({
                where: {
                    UserID: userId,
                    RevokedAt: null
                },
                data: {
                    RevokedAt: new Date()
                }
            });

            return { success: true };
        });
    };

    // =====================================
    // Create Password Reset Token
    // =====================================
    const createPasswordResetToken = async (data) => {
        return prisma.$transaction(async (tx) => {

            await tx.passwordResetTokens.updateMany({
                where: {
                    UserID: data.UserID,
                    UsedAt: null
                },
                data: {
                    UsedAt: new Date()
                }
            });

            return tx.passwordResetTokens.create({
                data
            });
        });
    };

    // =====================================
    // Find Password Reset Token
    // =====================================
    const findPasswordResetTokenByHash = async (tokenHash) => {
        return prisma.passwordResetTokens.findUnique({
            where: {
                TokenHash: tokenHash
            }
        });
    };

    // =====================================
    // Invalidate Password Reset Token
    // =====================================
    const invalidatePasswordResetToken = async (tokenHash) => {
        return prisma.passwordResetTokens.updateMany({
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
    // =====================================
    const resetPasswordAndConsumeToken = async (
        tokenHash,
        passwordHash
    ) => {
        return prisma.$transaction(async (tx) => {

            const tokenResult = await tx.passwordResetTokens.updateMany({
                where: {
                    TokenHash: tokenHash,
                    UsedAt: null,
                    ExpiresAt: {
                        gt: new Date()
                    }
                },
                data: {
                    UsedAt: new Date()
                }
            });

            if (tokenResult.count !== 1) {
                const error = new Error("Password reset token rejected");
                error.code = "PASSWORD_RESET_TOKEN_REJECTED";
                throw error;
            }

            const token = await tx.passwordResetTokens.findUnique({
                where: {
                    TokenHash: tokenHash
                }
            });

            if (!token) {
                const error = new Error("Password reset token rejected");
                error.code = "PASSWORD_RESET_TOKEN_REJECTED";
                throw error;
            }

            const userResult = await tx.users.updateMany({
                where: {
                    UserID: token.UserID,
                    IsActive: true
                },
                data: {
                    PasswordHash: passwordHash
                }
            });

            if (userResult.count !== 1) {
                const error = new Error("Password reset rejected");
                error.code = "PASSWORD_RESET_TOKEN_REJECTED";
                throw error;
            }

            await tx.refreshTokens.updateMany({
                where: {
                    UserID: token.UserID,
                    RevokedAt: null
                },
                data: {
                    RevokedAt: new Date()
                }
            });

            return { success: true };
        });
    };

    // =====================================
    // Count Failed Login Attempts
    // =====================================
    const countFailedLoginAttempts = async (userId, since) => {
        return prisma.loginAttempts.count({
            where: {
                UserID: userId,
                IsSuccessful: false,
                AttemptedAt: {
                    gte: since
                }
            }
        });
    };

    // =====================================
    // Find Latest Failed Login Attempt
    // =====================================
    const findLatestFailedLoginAttempt = async (userId) => {
        return prisma.loginAttempts.findFirst({
            where: {
                UserID: userId,
                IsSuccessful: false
            },
            orderBy: {
                AttemptedAt: "desc"
            }
        });
    };

    // =====================================
    // Create Login Attempt
    // =====================================
    const createLoginAttempt = async (data) => {
        return prisma.loginAttempts.create({
            data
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
        revokeAllUserRefreshTokens,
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

module.exports = createAuthRepository();
module.exports.createAuthRepository = createAuthRepository;