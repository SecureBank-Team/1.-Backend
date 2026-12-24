
const prisma = require("../../../config/prisma");

// =====================================
// Create Account Type Audit Log
// =====================================
const createAccountTypeAuditLog = async (
    tx,
    { actorId, actionType, accountTypeId, details }
) => {
    await tx.auditLogs.create({
        data: {
            UserID: actorId,
            ActionType: actionType,
            TableName: "AccountTypes",
            RecordID: BigInt(accountTypeId),
            Details: JSON.stringify(details).slice(0, 500),
            CreatedAt: new Date()
        }
    });
};

// =====================================
// Get All Account Types
// =====================================
const findAllAccountTypes = async (includeInactive = false) => {
    return prisma.accountTypes.findMany({
        where: includeInactive ? {} : { IsActive: true },
        orderBy: {
            AccountTypeID: "asc"
        }
    });
};

// =====================================
// Get Account Type By ID
// =====================================
const findAccountTypeById = async (accountTypeId) => {
    return prisma.accountTypes.findUnique({
        where: {
            AccountTypeID: accountTypeId
        }
    });
};

// =====================================
// Get Account Type By Name
// =====================================
const findAccountTypeByName = async (typeName) => {
    return prisma.accountTypes.findFirst({
        where: {
            TypeName: {
                equals: typeName
            }
        }
    });
};

// =====================================
// Create Account Type
// =====================================
const createAccountType = async (data, audit) => {
    return prisma.$transaction(async (tx) => {
        const accountType = await tx.accountTypes.create({
            data: {
                TypeName: data.TypeName,
                Description: data.Description,
                IsActive: true
            }
        });

        await createAccountTypeAuditLog(tx, {
            ...audit,
            actionType: "CREATE_ACCOUNT_TYPE",
            accountTypeId: accountType.AccountTypeID,
            details: {
                TypeName: accountType.TypeName,
                Description: accountType.Description
            }
        });

        return accountType;
    });
};

// =====================================
// Update Account Type
// =====================================
const updateAccountType = async (accountTypeId, data, audit) => {
    return prisma.$transaction(async (tx) => {
        const previous = await tx.accountTypes.findUnique({
            where: { AccountTypeID: accountTypeId }
        });

        if (!previous) {
            const error = new Error("Account Type not found");
            error.statusCode = 404;
            throw error;
        }

        const updated = await tx.accountTypes.update({
            where: { AccountTypeID: accountTypeId },
            data
        });

        await createAccountTypeAuditLog(tx, {
            ...audit,
            actionType: "UPDATE_ACCOUNT_TYPE",
            accountTypeId,
            details: {
                PreviousTypeName: previous.TypeName,
                NewTypeName: updated.TypeName,
                PreviousDescription: previous.Description,
                NewDescription: updated.Description
            }
        });

        return updated;
    });
};

// =====================================
// Deactivate Account Type
// =====================================
const deactivateAccountType = async (accountTypeId, audit) => {
    return prisma.$transaction(async (tx) => {
        const previous = await tx.accountTypes.findUnique({
            where: { AccountTypeID: accountTypeId }
        });

        if (!previous) {
            const error = new Error("Account Type not found");
            error.statusCode = 404;
            throw error;
        }

        const updated = await tx.accountTypes.update({
            where: { AccountTypeID: accountTypeId },
            data: {
                IsActive: false
            }
        });

        await createAccountTypeAuditLog(tx, {
            ...audit,
            actionType: "DEACTIVATE_ACCOUNT_TYPE",
            accountTypeId,
            details: {
                TypeName: previous.TypeName,
                PreviousIsActive: previous.IsActive,
                NewIsActive: updated.IsActive
            }
        });

        return updated;
    });
};

// =====================================
// Activate Account Type
// =====================================
const activateAccountType = async (accountTypeId, audit) => {
    return prisma.$transaction(async (tx) => {
        const previous = await tx.accountTypes.findUnique({
            where: { AccountTypeID: accountTypeId }
        });

        if (!previous) {
            const error = new Error("Account Type not found");
            error.statusCode = 404;
            throw error;
        }

        const updated = await tx.accountTypes.update({
            where: { AccountTypeID: accountTypeId },
            data: {
                IsActive: true
            }
        });

        await createAccountTypeAuditLog(tx, {
            ...audit,
            actionType: "ACTIVATE_ACCOUNT_TYPE",
            accountTypeId,
            details: {
                TypeName: previous.TypeName,
                PreviousIsActive: previous.IsActive,
                NewIsActive: updated.IsActive
            }
        });

        return updated;
    });
};

module.exports = {
    findAllAccountTypes,
    findAccountTypeById,
    findAccountTypeByName,
    createAccountType,
    updateAccountType,
    deactivateAccountType,
    activateAccountType
};
