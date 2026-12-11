
const prisma = require("../../../config/prisma");

// =====================================
// Get All Account Types
// =====================================
const findAllAccountTypes = async (includeInactive = false) => {
    return await prisma.accountTypes.findMany({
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
    return await prisma.accountTypes.findUnique({
        where: {
            AccountTypeID: accountTypeId
        }
    });
};

// =====================================
// Get Account Type By Name
// =====================================
const findAccountTypeByName = async (typeName) => {
    return await prisma.accountTypes.findFirst({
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
const createAccountType = async (data) => {
    return await prisma.accountTypes.create({
        data: {
            TypeName: data.TypeName,
            Description: data.Description,
            IsActive: true
        }
    });
};

// =====================================
// Update Account Type
// =====================================
const updateAccountType = async (accountTypeId, data) => {
    return await prisma.accountTypes.update({
        where: {
            AccountTypeID: accountTypeId
        },
        data
    });
};

// =====================================
// Deactivate Account Type
// =====================================
const deactivateAccountType = async (accountTypeId) => {
    return await prisma.accountTypes.update({
        where: {
            AccountTypeID: accountTypeId
        },
        data: {
            IsActive: false
        }
    });
};

// =====================================
// Activate Account Type
// =====================================
const activateAccountType = async (accountTypeId) => {
    return await prisma.accountTypes.update({
        where: {
            AccountTypeID: accountTypeId
        },
        data: {
            IsActive: true
        }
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
