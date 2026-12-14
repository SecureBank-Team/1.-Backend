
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

// =====================================
// Get All Accounts
// =====================================
const getAllAccounts = async () => {
    return await prisma.accounts.findMany({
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
    return await prisma.accounts.findUnique({
        where: {
            AccountID: BigInt(accountId)
        },
        include: accountInclude
    });
};

const getAccountByIdForOwner = async (accountId, userId) => {
    return await prisma.accounts.findFirst({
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
    return await prisma.accounts.findMany({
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
    return await prisma.users.findUnique({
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
    return await prisma.accountTypes.findUnique({
        where: {
            AccountTypeID: Number(accountTypeId)
        }
    });
};

// =====================================
// Find Account By Number
// =====================================
const findAccountByNumber = async (accountNumber) => {
    return await prisma.accounts.findUnique({
        where: {
            AccountNumber: accountNumber
        }
    });
};

// =====================================
// Create Account
// =====================================
const createAccount = async (data) => {
    return await prisma.accounts.create({
        data,
        include: {
            AccountTypes: true
        }
    });
};

// =====================================
// Update Account
// =====================================
const updateAccount = async (accountId, data) => {
    const result = await prisma.accounts.updateMany({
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

    return await getAccountById(accountId);
};

// =====================================
// Delete Account (Soft Delete)
// =====================================
const deleteAccount = async (accountId) => {
    const result = await prisma.accounts.updateMany({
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

    return await getAccountById(accountId);
};

// =====================================
// Freeze Account
// =====================================
const freezeAccount = async (accountId) => {
    const result = await prisma.accounts.updateMany({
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

    return await getAccountById(accountId);
};

// =====================================
// Unfreeze Account
// =====================================
const unfreezeAccount = async (accountId) => {
    const result = await prisma.accounts.updateMany({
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

    return await getAccountById(accountId);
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
