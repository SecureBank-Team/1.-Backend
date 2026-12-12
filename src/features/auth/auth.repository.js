
const prisma = require("../../../config/prisma");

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

module.exports = {
    findUserByEmail,
    findUserById,
    createRefreshToken,
    findRefreshTokenByHash,
    revokeRefreshToken,
    rotateRefreshToken,
    countFailedLoginAttempts,
    findLatestFailedLoginAttempt,
    createLoginAttempt
};
