
const prisma = require("../../../config/prisma");

// =====================================
// Common Account Include
// =====================================
const accountInclude = {
    AccountTypes: true,
    Users: {
        select: {
            UserID: true,
            FullName: true,
            Email: true
        }
    }
};

const getAccountByIdWithClient = async (client, accountId) => {
    return client.accounts.findUnique({
        where: {
            AccountID: BigInt(accountId)
        },
        include: accountInclude
    });
};

// =====================================
// Create Audit Log (inside transaction)
// =====================================
const createAccountAudit = async (tx, accountId, audit) => {
    await tx.auditLogs.create({
        data: {
            UserID: audit.UserID,
            ActionType: audit.ActionType,
            TableName: "Accounts",
            RecordID: BigInt(accountId),
            Details: audit.Details,
            CreatedAt: new Date()
        }
    });
};

// =====================================
// Get All Accounts
// =====================================
const getAllAccounts = async () => {
    return prisma.accounts.findMany({
        include: accountInclude,
        orderBy: {
            AccountID: "desc"
        }
    });
};

// =====================================
// Get Account By ID
// =====================================
const getAccountById = async (accountId) => {
    return prisma.accounts.findUnique({
        where: {
            AccountID: BigInt(accountId)
        },
        include: accountInclude
    });
};

const getAccountByIdForOwner = async (accountId, userId) => {
    return prisma.accounts.findFirst({
        where: {
            AccountID: BigInt(accountId),
            UserID: Number(userId)
        },
        include: accountInclude
    });
};

// =====================================
// Get My Accounts
// =====================================
const getMyAccounts = async (userId) => {
    return prisma.accounts.findMany({
        where: {
            UserID: Number(userId)
        },
        include: {
            AccountTypes: true
        },
        orderBy: {
            AccountID: "desc"
        }
    });
};

// =====================================
// Find User
// =====================================
const findUserById = async (userId) => {
    return prisma.users.findUnique({
        where: {
            UserID: Number(userId)
        },
        select: {
            UserID: true,
            IsActive: true
        }
    });
};

// =====================================
// Find Account Type
// =====================================
const findAccountTypeById = async (accountTypeId) => {
    return prisma.accountTypes.findUnique({
        where: {
            AccountTypeID: Number(accountTypeId)
        }
    });
};

// =====================================
// Find Account By Number
// =====================================
const findAccountByNumber = async (accountNumber) => {
    return prisma.accounts.findUnique({
        where: {
            AccountNumber: accountNumber
        }
    });
};

// =====================================
// Create Account + Audit
// =====================================
const createAccount = async (data, audit) => {
    return prisma.$transaction(async (tx) => {
        const account = await tx.accounts.create({
            data,
            include: {
                AccountTypes: true
            }
        });

        await createAccountAudit(tx, account.AccountID, {
            ...audit,
            ActionType: "CREATE_ACCOUNT",
            Details: JSON.stringify({
                AccountNumber: account.AccountNumber,
                OwnerUserID: account.UserID,
                AccountTypeID: account.AccountTypeID
            })
        });

        return account;
    });
};

// =====================================
// Update Account + Audit
// =====================================
const updateAccount = async (accountId, data, audit) => {
    return prisma.$transaction(async (tx) => {
        const existing = await getAccountByIdWithClient(tx, accountId);

        if (!existing || existing.AccountStatus === "Closed") {
            return null;
        }

        const result = await tx.accounts.updateMany({
            where: {
                AccountID: BigInt(accountId),
                AccountStatus: {
                    not: "Closed"
                }
            },
            data
        });

        if (result.count === 0) {
            return null;
        }

        const updated = await getAccountByIdWithClient(tx, accountId);

        await createAccountAudit(tx, accountId, {
            ...audit,
            ActionType: "UPDATE_ACCOUNT",
            Details: JSON.stringify({
                PreviousAccountTypeID: existing.AccountTypeID,
                NewAccountTypeID: updated.AccountTypeID
            })
        });

        return updated;
    });
};

// =====================================
// Close Account + Audit
// =====================================
const deleteAccount = async (accountId, audit) => {
    return prisma.$transaction(async (tx) => {
        const result = await tx.accounts.updateMany({
            where: {
                AccountID: BigInt(accountId),
                AccountStatus: {
                    not: "Closed"
                },
                Balance: 0
            },
            data: {
                AccountStatus: "Closed"
            }
        });

        if (result.count === 0) {
            return null;
        }

        const account = await getAccountByIdWithClient(tx, accountId);

        await createAccountAudit(tx, accountId, {
            ...audit,
            ActionType: "CLOSE_ACCOUNT",
            Details: JSON.stringify({
                PreviousStatus: "Active",
                NewStatus: "Closed"
            })
        });

        return account;
    });
};

// =====================================
// Freeze Account + Audit
// =====================================
const freezeAccount = async (accountId, audit) => {
    return prisma.$transaction(async (tx) => {
        const result = await tx.accounts.updateMany({
            where: {
                AccountID: BigInt(accountId),
                AccountStatus: "Active"
            },
            data: {
                AccountStatus: "Frozen"
            }
        });

        if (result.count === 0) {
            return null;
        }

        const account = await getAccountByIdWithClient(tx, accountId);

        await createAccountAudit(tx, accountId, {
            ...audit,
            ActionType: "FREEZE_ACCOUNT",
            Details: JSON.stringify({
                PreviousStatus: "Active",
                NewStatus: "Frozen"
            })
        });

        return account;
    });
};

// =====================================
// Unfreeze Account + Audit
// =====================================
const unfreezeAccount = async (accountId, audit) => {
    return prisma.$transaction(async (tx) => {
        const result = await tx.accounts.updateMany({
            where: {
                AccountID: BigInt(accountId),
                AccountStatus: "Frozen"
            },
            data: {
                AccountStatus: "Active"
            }
        });

        if (result.count === 0) {
            return null;
        }

        const account = await getAccountByIdWithClient(tx, accountId);

        await createAccountAudit(tx, accountId, {
            ...audit,
            ActionType: "UNFREEZE_ACCOUNT",
            Details: JSON.stringify({
                PreviousStatus: "Frozen",
                NewStatus: "Active"
            })
        });

        return account;
    });
};

// =====================================
// Export Functions
// =====================================
module.exports = {
    getAllAccounts,
    getAccountById,
    getAccountByIdForOwner,
    getMyAccounts,
    findUserById,
    findAccountTypeById,
    findAccountByNumber,
    createAccount,
    updateAccount,
    deleteAccount,
    freezeAccount,
    unfreezeAccount
};
