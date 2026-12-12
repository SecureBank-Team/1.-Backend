
const accountTypesService = require("./account-types.service");
const { serializeData } = require("../../utils/serialize");

// =====================================
// Error Handler
// =====================================
const handleError = (res, error) => {
    const statusCode = error.statusCode || 500;

    if (statusCode === 500) {
        console.error("Account Types Error:", error.message);
    }

    return res.status(statusCode).json({
        success: false,
        message: statusCode === 500
            ? "Internal server error"
            : error.message
    });
};

// =====================================
// Get All Account Types
// =====================================
const getAllAccountTypes = async (req, res) => {
    try {
        const accountTypes =
            await accountTypesService.getAllAccountTypes(
                req.user
            );

        return res.status(200).json({
            success: true,
            count: accountTypes.length,
            accountTypes: serializeData(accountTypes)
        });
    } catch (error) {
        return handleError(res, error);
    }
};

// =====================================
// Get Account Type By ID
// =====================================
const getAccountTypeById = async (req, res) => {
    try {
        const accountType =
            await accountTypesService.getAccountTypeById(
                req.params.id,
                req.user
            );

        return res.status(200).json({
            success: true,
            accountType: serializeData(accountType)
        });
    } catch (error) {
        return handleError(res, error);
    }
};

// =====================================
// Create Account Type
// =====================================
const createAccountType = async (req, res) => {
    try {
        const accountType =
            await accountTypesService.createAccountType(
                req.body,
                req.user
            );

        return res.status(201).json({
            success: true,
            message: "Account Type created successfully",
            accountType: serializeData(accountType)
        });
    } catch (error) {
        return handleError(res, error);
    }
};

// =====================================
// Update Account Type
// =====================================
const updateAccountType = async (req, res) => {
    try {
        const accountType =
            await accountTypesService.updateAccountType(
                req.params.id,
                req.body,
                req.user
            );

        return res.status(200).json({
            success: true,
            message: "Account Type updated successfully",
            accountType: serializeData(accountType)
        });
    } catch (error) {
        return handleError(res, error);
    }
};

// =====================================
// Deactivate Account Type
// =====================================
const deactivateAccountType = async (req, res) => {
    try {
        const accountType =
            await accountTypesService.deactivateAccountType(
                req.params.id,
                req.user
            );

        return res.status(200).json({
            success: true,
            message: "Account Type deactivated successfully",
            accountType: serializeData(accountType)
        });
    } catch (error) {
        return handleError(res, error);
    }
};

// =====================================
// Activate Account Type
// =====================================
const activateAccountType = async (req, res) => {
    try {
        const accountType =
            await accountTypesService.activateAccountType(
                req.params.id,
                req.user
            );

        return res.status(200).json({
            success: true,
            message: "Account Type activated successfully",
            accountType: serializeData(accountType)
        });
    } catch (error) {
        return handleError(res, error);
    }
};

module.exports = {
    getAllAccountTypes,
    getAccountTypeById,
    createAccountType,
    updateAccountType,
    deactivateAccountType,
    activateAccountType
};
