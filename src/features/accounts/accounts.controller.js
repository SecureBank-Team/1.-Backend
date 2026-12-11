
const accountsService = require("./accounts.service");
const { serializeData } = require("../../utils/serialize");

// =====================================
// Handle Common Errors
// =====================================
const handleError = (res, error, defaultMessage) => {
    const statusCode = error.statusCode || 500;

    if (statusCode === 500) {
        console.error(defaultMessage, error);
    }

    return res.status(statusCode).json({
        success: false,
        message: statusCode === 500
            ? defaultMessage
            : error.message
    });
};

// =====================================
// Validate Positive Integer
// =====================================
const isValidPositiveInteger = (value) => {
    return Number.isSafeInteger(value) && value > 0;
};

// =====================================
// Get All Accounts
// =====================================
const getAllAccounts = async (req, res) => {
    try {
        const accounts = await accountsService.getAllAccounts(
            req.user.UserID,
            req.user.RoleID
        );

        return res.status(200).json({
            success: true,
            message: "Accounts retrieved successfully",
            data: serializeData(accounts)
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Failed to retrieve accounts"
        );
    }
};

// =====================================
// Get Account By ID
// =====================================
const getAccountById = async (req, res) => {
    try {
        const account = await accountsService.getAccountById(
            req.params.id,
            req.user.UserID,
            req.user.RoleID
        );

        return res.status(200).json({
            success: true,
            message: "Account retrieved successfully",
            data: serializeData(account)
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Failed to retrieve account"
        );
    }
};

// =====================================
// Get My Accounts
// =====================================
const getMyAccounts = async (req, res) => {
    try {
        const accounts = await accountsService.getMyAccounts(
            req.user.UserID
        );

        return res.status(200).json({
            success: true,
            message: "Your accounts retrieved successfully",
            data: serializeData(accounts)
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Failed to retrieve your accounts"
        );
    }
};

// =====================================
// Create New Account
// =====================================
const createAccount = async (req, res) => {
    try {
        const roleId = Number(req.user.RoleID);
        const { AccountTypeID } = req.body;

        let targetUserID;

        if (roleId === 3) {
            targetUserID = Number(req.user.UserID);
        } else if (roleId === 1 || roleId === 2) {
            targetUserID = Number(req.body.UserID);
        } else {
            return res.status(403).json({
                success: false,
                message: "You are not allowed to create accounts"
            });
        }

        if (!isValidPositiveInteger(targetUserID)) {
            return res.status(400).json({
                success: false,
                message: "Valid UserID is required"
            });
        }

        if (!isValidPositiveInteger(AccountTypeID)) {
            return res.status(400).json({
                success: false,
                message: "Valid AccountTypeID is required"
            });
        }

        const account = await accountsService.createAccount(
            targetUserID,
            AccountTypeID
        );

        return res.status(201).json({
            success: true,
            message: "Account created successfully",
            data: serializeData(account)
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Failed to create account"
        );
    }
};

// =====================================
// Update Account
// =====================================
const updateAccount = async (req, res) => {
    try {
        const { AccountTypeID } = req.body;

        if (!isValidPositiveInteger(AccountTypeID)) {
            return res.status(400).json({
                success: false,
                message: "Valid AccountTypeID is required"
            });
        }

        const account = await accountsService.updateAccount(
            req.params.id,
            { AccountTypeID },
            req.user.RoleID
        );

        return res.status(200).json({
            success: true,
            message: "Account updated successfully",
            data: serializeData(account)
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Failed to update account"
        );
    }
};

// =====================================
// Delete Account
// =====================================
const deleteAccount = async (req, res) => {
    try {
        await accountsService.deleteAccount(
            req.params.id,
            req.user.RoleID
        );

        return res.status(200).json({
            success: true,
            message: "Account closed successfully"
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Failed to close account"
        );
    }
};

// =====================================
// Freeze Account
// =====================================
const freezeAccount = async (req, res) => {
    try {
        const account = await accountsService.freezeAccount(
            req.params.id,
            req.user.RoleID
        );

        return res.status(200).json({
            success: true,
            message: "Account frozen successfully",
            data: serializeData(account)
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Failed to freeze account"
        );
    }
};

// =====================================
// Unfreeze Account
// =====================================
const unfreezeAccount = async (req, res) => {
    try {
        const account = await accountsService.unfreezeAccount(
            req.params.id,
            req.user.RoleID
        );

        return res.status(200).json({
            success: true,
            message: "Account unfrozen successfully",
            data: serializeData(account)
        });
    } catch (error) {
        return handleError(
            res,
            error,
            "Failed to unfreeze account"
        );
    }
};

// =====================================
// Export Controllers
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
