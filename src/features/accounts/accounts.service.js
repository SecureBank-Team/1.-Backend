const accountsRepository = require("./accounts.repository");
const crypto = require("crypto");
const { assertAccess } = require("../roles/authorization.guard");
const { isAdmin, isAuditor } = require("../roles/authorization.policy");

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const validateAccountId = (id) => {
    const value = String(id);
    if (!/^\d+$/.test(value) || BigInt(value) <= 0n) {
        throw createError("Invalid account ID", 400);
    }
    return value;
};

const validateUserId = (id) => {
    const value = Number(id);
    if (!Number.isSafeInteger(value) || value <= 0) {
        throw createError("Invalid user ID", 400);
    }
    return value;
};

const validateAccountTypeId = (id) => {
    const value = Number(id);
    if (!Number.isSafeInteger(value) || value <= 0) {
        throw createError("Invalid account type ID", 400);
    }
    return value;
};

// The actor is the authenticated user performing the operation,
// not necessarily the account owner.
const getAuditActor = (principal) => ({
    UserID: validateUserId(principal?.UserID)
});

const generateAccountNumber = async () => {
    let accountNumber;
    let existing;

    do {
        accountNumber = "10" + crypto.randomInt(1000000000, 10000000000).toString();
        existing = await accountsRepository.findAccountByNumber(accountNumber);
    } while (existing);

    return accountNumber;
};

// =====================================
// Get All Accounts
// =====================================
const getAllAccounts = async (principal) => {
    assertAccess(principal, {
        operation: "accounts:list",
        action: "list",
        permission: "ViewAccounts"
    });

    if (isAdmin(principal) || isAuditor(principal)) {
        return accountsRepository.getAllAccounts();
    }

    return accountsRepository.getMyAccounts(validateUserId(principal.UserID));
};

// =====================================
// Get Account By ID
// =====================================
const getAccountById = async (accountId, principal) => {
    const id = validateAccountId(accountId);

    assertAccess(principal, {
        operation: "accounts:get",
        action: "read",
        permission: "ViewAccounts"
    });

    const account = isAdmin(principal) || isAuditor(principal)
        ? await accountsRepository.getAccountById(id)
        : await accountsRepository.getAccountByIdForOwner(
            id,
            validateUserId(principal.UserID)
        );

    if (!account) {
        throw createError("Account not found", 404);
    }

    assertAccess(principal, {
        operation: "accounts:get",
        action: "read",
        permission: "ViewAccounts",
        ownerUserId: account.UserID
    });

    return account;
};

// =====================================
// Get My Accounts
// =====================================
const getMyAccounts = async (principal) => {
    assertAccess(principal, {
        operation: "accounts:list",
        action: "list",
        permission: "ViewAccounts"
    });

    return accountsRepository.getMyAccounts(validateUserId(principal.UserID));
};

// =====================================
// Create Account
// =====================================
const createAccount = async (principal, targetUserId, accountTypeId) => {
    let ownerId;

    if (isAdmin(principal)) {
        assertAccess(principal, {
            operation: "accounts:create-for-another-user",
            action: "create-account-for-another-user",
            permission: "CreateAccount"
        });

        ownerId = validateUserId(targetUserId);
    } else {
        if (
            targetUserId !== undefined &&
            Number(targetUserId) !== Number(principal?.UserID)
        ) {
            throw createError("You cannot create an account for another user", 403);
        }

        assertAccess(principal, {
            operation: "accounts:create",
            action: "create",
            permission: "CreateAccount",
            ownerUserId: principal?.UserID
        });

        ownerId = validateUserId(principal.UserID);
    }

    const typeId = validateAccountTypeId(accountTypeId);

    const user = await accountsRepository.findUserById(ownerId);
    if (!user || !user.IsActive) {
        throw createError("Invalid or inactive customer", 400);
    }

    const accountType = await accountsRepository.findAccountTypeById(typeId);
    if (!accountType || !accountType.IsActive) {
        throw createError("Invalid or inactive account type", 400);
    }

    try {
        return await accountsRepository.createAccount(
            {
                UserID: ownerId,
                AccountTypeID: typeId,
                AccountNumber: await generateAccountNumber()
            },
            getAuditActor(principal)
        );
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
const updateAccount = async (accountId, data, principal) => {
    const id = validateAccountId(accountId);

    assertAccess(principal, {
        operation: "accounts:update",
        action: "update",
        permission: "UpdateAccount"
    });

    if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data) ||
        Object.keys(data).length !== 1 ||
        !Object.hasOwn(data, "AccountTypeID")
    ) {
        throw createError("Invalid or missing update data", 400);
    }

    const existing = await accountsRepository.getAccountById(id);

    if (!existing) {
        throw createError("Account not found", 404);
    }

    if (existing.AccountStatus === "Closed") {
        throw createError("Closed account cannot be updated", 409);
    }

    const typeId = validateAccountTypeId(data.AccountTypeID);
    const type = await accountsRepository.findAccountTypeById(typeId);

    if (!type || !type.IsActive) {
        throw createError("Invalid or inactive account type", 400);
    }

    const updated = await accountsRepository.updateAccount(
        id,
        { AccountTypeID: typeId },
        getAuditActor(principal)
    );

    if (!updated) {
        throw createError("Account could not be updated", 409);
    }

    return updated;
};

// =====================================
// Admin Account Mutation
// =====================================
const adminAccountMutation = async (
    accountId,
    principal,
    operation,
    action,
    permission
) => {
    const id = validateAccountId(accountId);

    assertAccess(principal, {
        operation,
        action,
        permission
    });

    return id;
};

// =====================================
// Close Account
// =====================================
const deleteAccount = async (accountId, principal) => {
    const id = await adminAccountMutation(
        accountId,
        principal,
        "accounts:close",
        "close-account",
        "CloseAccount"
    );

    const account = await accountsRepository.getAccountById(id);

    if (!account) {
        throw createError("Account not found", 404);
    }

    if (account.AccountStatus === "Closed") {
        throw createError("Account is already closed", 409);
    }

    if (Number(account.Balance) !== 0) {
        throw createError("Account balance must be zero before closing", 409);
    }

    const result = await accountsRepository.deleteAccount(
        id,
        getAuditActor(principal)
    );

    if (!result) {
        throw createError("Account could not be closed", 409);
    }

    return result;
};

// =====================================
// Freeze Account
// =====================================
const freezeAccount = async (accountId, principal) => {
    const id = await adminAccountMutation(
        accountId,
        principal,
        "accounts:freeze",
        "freeze-account",
        "FreezeAccount"
    );

    const account = await accountsRepository.getAccountById(id);

    if (!account) {
        throw createError("Account not found", 404);
    }

    if (account.AccountStatus === "Frozen") {
        throw createError("Account is already frozen", 409);
    }

    if (account.AccountStatus === "Closed") {
        throw createError("Closed account cannot be frozen", 409);
    }

    const result = await accountsRepository.freezeAccount(
        id,
        getAuditActor(principal)
    );

    if (!result) {
        throw createError("Account could not be frozen", 409);
    }

    return result;
};

// =====================================
// Unfreeze Account
// =====================================
const unfreezeAccount = async (accountId, principal) => {
    const id = await adminAccountMutation(
        accountId,
        principal,
        "accounts:unfreeze",
        "unfreeze-account",
        "FreezeAccount"
    );

    const account = await accountsRepository.getAccountById(id);

    if (!account) {
        throw createError("Account not found", 404);
    }

    if (account.AccountStatus === "Active") {
        throw createError("Account is already active", 409);
    }

    if (account.AccountStatus === "Closed") {
        throw createError("Closed account cannot be unfrozen", 409);
    }

    const result = await accountsRepository.unfreezeAccount(
        id,
        getAuditActor(principal)
    );

    if (!result) {
        throw createError("Account could not be unfrozen", 409);
    }

    return result;
};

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