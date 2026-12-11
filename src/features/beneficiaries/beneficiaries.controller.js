
const beneficiariesService = require("./beneficiaries.service");
const { serializeData } = require("../../utils/serialize");

// =====================================
// Handle Errors
// =====================================
const handleError = (res, error) => {
    const statusCode = error.statusCode || 500;

    if (statusCode === 500) {
        console.error("Beneficiaries Error:", error.message);
    }

    return res.status(statusCode).json({
        success: false,
        message: statusCode === 500
            ? "Internal server error"
            : error.message
    });
};

// =====================================
// Get All Beneficiaries
// =====================================
const getAllBeneficiaries = async (req, res) => {
    try {
        const beneficiaries =
            await beneficiariesService.getAllBeneficiaries(req.user);

        return res.status(200).json({
            success: true,
            count: beneficiaries.length,
            beneficiaries: serializeData(beneficiaries)
        });
    } catch (error) {
        return handleError(res, error);
    }
};

// =====================================
// Get Beneficiary By ID
// =====================================
const getBeneficiaryById = async (req, res) => {
    try {
        const beneficiary =
            await beneficiariesService.getBeneficiaryById(
                req.params.id,
                req.user
            );

        return res.status(200).json({
            success: true,
            beneficiary: serializeData(beneficiary)
        });
    } catch (error) {
        return handleError(res, error);
    }
};

// =====================================
// Create Beneficiary
// =====================================
const createBeneficiary = async (req, res) => {
    try {
        const beneficiary =
            await beneficiariesService.createBeneficiary(
                req.body,
                req.user
            );

        return res.status(201).json({
            success: true,
            message: "Beneficiary created successfully",
            beneficiary: serializeData(beneficiary)
        });
    } catch (error) {
        return handleError(res, error);
    }
};

// =====================================
// Update Beneficiary
// =====================================
const updateBeneficiary = async (req, res) => {
    try {
        const beneficiary =
            await beneficiariesService.updateBeneficiary(
                req.params.id,
                req.body,
                req.user
            );

        return res.status(200).json({
            success: true,
            message: "Beneficiary updated successfully",
            beneficiary: serializeData(beneficiary)
        });
    } catch (error) {
        return handleError(res, error);
    }
};

// =====================================
// Delete Beneficiary
// =====================================
const deleteBeneficiary = async (req, res) => {
    try {
        const result =
            await beneficiariesService.deleteBeneficiary(
                req.params.id,
                req.user
            );

        return res.status(200).json({
            success: true,
            message: "Beneficiary deleted successfully",
            beneficiary: serializeData(result)
        });
    } catch (error) {
        return handleError(res, error);
    }
};

module.exports = {
    getAllBeneficiaries,
    getBeneficiaryById,
    createBeneficiary,
    updateBeneficiary,
    deleteBeneficiary
};
