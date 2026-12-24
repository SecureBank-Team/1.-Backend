
const prisma = require("../../../config/prisma");

// =====================================
// Shared Select
// =====================================
const userSelect = {
    UserID: true,
    FullName: true,
    Email: true,
    Phone: true,
    RoleID: true,
    IsActive: true,
    CreatedAt: true
};

// =====================================
// Audit Log Helper
// =====================================
const createUserAuditLog = async (tx, {
    actorId,
    actionType,
    targetUserId,
    details
}) => {
    await tx.auditLogs.create({
        data: {
            UserID: Number(actorId),
            ActionType: actionType,
            TableName: "Users",
            RecordID: BigInt(targetUserId),
            Details: JSON.stringify(details).slice(0, 500),
            CreatedAt: new Date()
        }
    });
};

// =====================================
// Get All Users
// =====================================
const getAllUsers = async () => {
    return prisma.users.findMany({
        select: userSelect
    });
};

// =====================================
// Find User By Email
// =====================================
const findUserByEmail = async (Email) => {
    return prisma.users.findUnique({
        where: { Email }
    });
};

// =====================================
// Create User + Audit Log
// =====================================
const createUser = async (data, audit) => {
    return prisma.$transaction(async (tx) => {
        const user = await tx.users.create({
            data,
            select: userSelect
        });

        await createUserAuditLog(tx, {
            actorId: audit.actorId,
            actionType: "CREATE_USER",
            targetUserId: user.UserID,
            details: {
                FullName: user.FullName,
                Email: user.Email,
                RoleID: user.RoleID,
                IsActive: user.IsActive
            }
        });

        return user;
    });
};

// =====================================
// Find User By Name
// =====================================
const findUserByName = async (name) => {
    return prisma.users.findMany({
        where: {
            FullName: {
                contains: name
            }
        },
        select: userSelect
    });
};

// =====================================
// Search Users By Email
// =====================================
const searchUsersByEmail = async (email) => {
    return prisma.users.findMany({
        where: {
            Email: {
                contains: email
            }
        },
        select: userSelect
    });
};

// =====================================
// Find User By ID
// =====================================
const findUserById = async (id) => {
    return prisma.users.findUnique({
        where: {
            UserID: Number(id)
        },
        select: {
            ...userSelect,
            Roles: {
                select: {
                    RoleKey: true
                }
            }
        }
    });
};

// =====================================
// Find Users By Role
// =====================================
const findUsersByRole = async (roleKey) => {
    return prisma.users.findMany({
        where: {
            Roles: {
                is: { RoleKey: roleKey }
            }
        },
        select: userSelect
    });
};

// =====================================
// Update User + Audit Log
// =====================================
const updateUser = async (id, data, audit) => {
    return prisma.$transaction(async (tx) => {
        const userId = Number(id);

        const previousUser = await tx.users.findUnique({
            where: { UserID: userId },
            select: userSelect
        });

        if (!previousUser) {
            const error = new Error("User not found");
            error.code = "P2025";
            throw error;
        }

        const user = await tx.users.update({
            where: { UserID: userId },
            data,
            select: userSelect
        });

        if (data.IsActive === false) {
            await tx.refreshTokens.updateMany({
                where: {
                    UserID: userId,
                    RevokedAt: null
                },
                data: {
                    RevokedAt: new Date()
                }
            });
        }

        const changedFields = Object.keys(data);

        const previousValues = {};
        const newValues = {};

        for (const field of changedFields) {
            previousValues[field] = previousUser[field];
            newValues[field] = user[field];
        }

        await createUserAuditLog(tx, {
            actorId: audit.actorId,
            actionType: "UPDATE_USER",
            targetUserId: userId,
            details: {
                ChangedFields: changedFields,
                PreviousValues: previousValues,
                NewValues: newValues
            }
        });

        return user;
    });
};

// =====================================
// Deactivate User + Revoke Tokens + Audit
// =====================================
const deactivateUser = async (id, audit) => {
    return prisma.$transaction(async (tx) => {
        const userId = Number(id);

        const result = await tx.users.updateMany({
            where: {
                UserID: userId,
                IsActive: true
            },
            data: {
                IsActive: false
            }
        });

        if (result.count !== 1) {
            return null;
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

        const user = await tx.users.findUnique({
            where: { UserID: userId },
            select: userSelect
        });

        await createUserAuditLog(tx, {
            actorId: audit.actorId,
            actionType: "DEACTIVATE_USER",
            targetUserId: userId,
            details: {
                Email: user.Email,
                PreviousIsActive: true,
                NewIsActive: false
            }
        });

        return user;
    });
};

// =====================================
// Export Repository Functions
// =====================================
module.exports = {
    getAllUsers,
    findUserByEmail,
    createUser,
    findUserByName,
    searchUsersByEmail,
    findUserById,
    findUsersByRole,
    updateUser,
    deactivateUser
};
