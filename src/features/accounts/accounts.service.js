
const accountsRepository = require("./accounts.repository");
const crypto = require("crypto");

// =====================================
// Create Service Error
// =====================================
const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// =====================================
// Validate Account ID
// =====================================
const validateAccountId = (accountId) => {
    const value = String(accountId);

    if (!/^\d+$/.test(value) || BigInt(value) <= 0n) {
        throw createError("Invalid account ID", 400);
    }

    return value;
};

// =====================================
// Validate User ID
// =====================================
const validateUserId = (userId) => {
    const value = Number(userId);

    if (!Number.isSafeInteger(value) || value <= 0) {
        throw createError("Invalid user ID", 400);
    }

    return value;
};

// =====================================
// Validate Account Type ID
// =====================================
const validateAccountTypeId = (accountTypeId) => {
    const value = Number(accountTypeId);

    if (!Number.isSafeInteger(value) || value <= 0) {
        throw createError("Invalid account type ID", 400);
    }

    return value;
};

// =====================================
// Check Management Permission
// =====================================
const checkManagementRole = (roleId) => {
    const normalizedRoleId = Number(roleId);

    if (![1, 2].includes(normalizedRoleId)) {
        throw createError(
            "You are not allowed to perform this action",
            403
        );
    }
};

// =====================================
// Generate Unique Account Number
// =====================================
const generateAccountNumber = async () => {
    let accountNumber;
    let existingAccount;

    do {
        accountNumber = "10" + crypto.randomInt(
            1000000000,
            10000000000
        ).toString();

        existingAccount =
            await accountsRepository.findAccountByNumber(accountNumber);

    } while (existingAccount);

    return accountNumber;
};

// =====================================
// Get All Accounts
// =====================================
const getAllAccounts = async (userId, roleId) => {
    const normalizedRoleId = Number(roleId);

    if (normalizedRoleId === 1 || normalizedRoleId === 2) {
        return await accountsRepository.getAllAccounts();
    }

    if (normalizedRoleId === 3) {
        const validUserId = validateUserId(userId);
        return await accountsRepository.getMyAccounts(validUserId);
    }

    throw createError("Invalid user role", 403);
};

// =====================================
// Get Account By ID
// =====================================
const getAccountById = async (accountId, userId, roleId) => {
    const validAccountId = validateAccountId(accountId);
    const normalizedRoleId = Number(roleId);

    if (![1, 2, 3].includes(normalizedRoleId)) {
        throw createError("Invalid user role", 403);
    }

    const account =
        await accountsRepository.getAccountById(validAccountId);

    if (!account) {
        throw createError("Account not found", 404);
    }

    if (normalizedRoleId === 3) {
        const validUserId = validateUserId(userId);

        if (account.UserID !== validUserId) {
            throw createError(
                "You are not allowed to access this account",
                403
            );
        }
    }

    return account;
};

// =====================================
// Get My Accounts
// =====================================
const getMyAccounts = async (userId) => {
    const validUserId = validateUserId(userId);

    return await accountsRepository.getMyAccounts(validUserId);
};

// =====================================
// Create Account
// =====================================
const createAccount = async (userId, accountTypeId) => {
    const validUserId = validateUserId(userId);
    const validAccountTypeId = validateAccountTypeId(accountTypeId);

    const user = await accountsRepository.findUserById(validUserId);

    if (!user || !user.IsActive || user.RoleID !== 3) {
        throw createError("Invalid or inactive customer", 400);
    }

    const accountType =
        await accountsRepository.findAccountTypeById(validAccountTypeId);

    if (!accountType || !accountType.IsActive) {
        throw createError("Invalid or inactive account type", 400);
    }

    const accountNumber = await generateAccountNumber();

    try {
        return await accountsRepository.createAccount({
            UserID: validUserId,
            AccountTypeID: validAccountTypeId,
            AccountNumber: accountNumber
        });
    } catch (error) {
        if (error.code === "P2002") {
            throw createError("Account number already exists", 409);
        }

        throw error;
    }
};

// =====================================
// Update Account
// =====================================
const updateAccount = async (accountId, data, roleId) => {
    const validAccountId = validateAccountId(accountId);

    checkManagementRole(roleId);

    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw createError("Invalid update data", 400);
    }

    const allowedFields = ["AccountTypeID"];
    const suppliedFields = Object.keys(data);

    if (
        suppliedFields.length === 0 ||
        suppliedFields.some((field) => !allowedFields.includes(field))
    ) {
        throw createError("Invalid or missing update data", 400);
    }

    const existingAccount =
        await accountsRepository.getAccountById(validAccountId);

    if (!existingAccount) {
        throw createError("Account not found", 404);
    }

    if (existingAccount.AccountStatus === "Closed") {
        throw createError("Closed account cannot be updated", 409);
    }

    const updateData = {};

    if (data.AccountTypeID !== undefined) {
        const accountTypeId = validateAccountTypeId(data.AccountTypeID);

        const accountType =
            await accountsRepository.findAccountTypeById(accountTypeId);

        if (!accountType || !accountType.IsActive) {
            throw createError("Invalid or inactive account type", 400);
        }

        updateData.AccountTypeID = accountTypeId;
    }

    const updatedAccount = await accountsRepository.updateAccount(
        validAccountId,
        updateData
    );

    if (!updatedAccount) {
        throw createError("Account could not be updated", 409);
    }

    return updatedAccount;
};

// =====================================
// Delete Account (Soft Delete)
// =====================================
const deleteAccount = async (accountId, roleId) => {
    const validAccountId = validateAccountId(accountId);

    checkManagementRole(roleId);

    const account =
        await accountsRepository.getAccountById(validAccountId);

    if (!account) {
        throw createError("Account not found", 404);
    }

    if (account.AccountStatus === "Closed") {
        throw createError("Account is already closed", 409);
    }

    const closedAccount =
        await accountsRepository.deleteAccount(validAccountId);

    if (!closedAccount) {
        throw createError("Account could not be closed", 409);
    }

    return closedAccount;
};

// =====================================
// Freeze Account
// =====================================
const freezeAccount = async (accountId, roleId) => {
    const validAccountId = validateAccountId(accountId);

    checkManagementRole(roleId);

    const account =
        await accountsRepository.getAccountById(validAccountId);

    if (!account) {
        throw createError("Account not found", 404);
    }

    if (account.AccountStatus === "Frozen") {
        throw createError("Account is already frozen", 409);
    }

    if (account.AccountStatus === "Closed") {
        throw createError("Closed account cannot be frozen", 409);
    }

    const frozenAccount =
        await accountsRepository.freezeAccount(validAccountId);

    if (!frozenAccount) {
        throw createError("Account could not be frozen", 409);
    }

    return frozenAccount;
};

// =====================================
// Unfreeze Account
// =====================================
const unfreezeAccount = async (accountId, roleId) => {
    const validAccountId = validateAccountId(accountId);

    checkManagementRole(roleId);

    const account =
        await accountsRepository.getAccountById(validAccountId);

    if (!account) {
        throw createError("Account not found", 404);
    }

    if (account.AccountStatus === "Active") {
        throw createError("Account is already active", 409);
    }

    if (account.AccountStatus === "Closed") {
        throw createError("Closed account cannot be unfrozen", 409);
    }

    const activeAccount =
        await accountsRepository.unfreezeAccount(validAccountId);

    if (!activeAccount) {
        throw createError("Account could not be unfrozen", 409);
    }

    return activeAccount;
};

// =====================================
// Export Functions
// =====================================
module.exports = {
    getAllAccounts,
    getAccountById,
    getMyAccounts,
    createAccount,
    updateAccount,
    deleteAccount,
    freezeAccount,
    unfreezeAccount
};
