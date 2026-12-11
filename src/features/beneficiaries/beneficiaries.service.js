
const beneficiariesRepository = require("./beneficiaries.repository");

// =====================================
// Custom Error
// =====================================
const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// =====================================
// Validate Requester
// =====================================
const validateRequester = (requester) => {
    if (
        !requester ||
        !Number.isSafeInteger(requester.UserID) ||
        requester.UserID <= 0
    ) {
        throw createError("Invalid authenticated user", 401);
    }

    if (![1, 3].includes(requester.RoleID)) {
        throw createError("You are not allowed to manage beneficiaries", 403);
    }
};

// =====================================
// Validate Beneficiary ID
// =====================================
const validateBeneficiaryId = (id) => {
    if (
        typeof id !== "string" ||
        !/^[1-9]\d*$/.test(id)
    ) {
        throw createError("Invalid Beneficiary ID", 400);
    }

    try {
        return BigInt(id);
    } catch {
        throw createError("Invalid Beneficiary ID", 400);
    }
};

// =====================================
// Validate User ID
// =====================================
const validateUserId = (id) => {
    const userId = Number(id);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
        throw createError("Invalid User ID", 400);
    }

    return userId;
};

// =====================================
// Validate Beneficiary Data
// =====================================
const validateBeneficiaryData = (data, isUpdate = false) => {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw createError("Invalid request body", 400);
    }

    const allowedFields = [
        "BeneficiaryName",
        "AccountNumber",
        "Nickname"
    ];

    const fields = Object.keys(data);

    if (fields.length === 0) {
        throw createError("No data provided", 400);
    }

    const invalidFields = fields.filter(
        field => !allowedFields.includes(field)
    );

    if (invalidFields.length > 0) {
        throw createError(
            `Invalid fields: ${invalidFields.join(", ")}`,
            400
        );
    }

    const result = {};

    if (!isUpdate || data.BeneficiaryName !== undefined) {
        if (
            typeof data.BeneficiaryName !== "string" ||
            !data.BeneficiaryName.trim()
        ) {
            throw createError("BeneficiaryName is required", 400);
        }

        const name = data.BeneficiaryName.trim();

        if (name.length > 100) {
            throw createError(
                "BeneficiaryName cannot exceed 100 characters",
                400
            );
        }

        result.BeneficiaryName = name;
    }

    if (!isUpdate || data.AccountNumber !== undefined) {
        if (
            typeof data.AccountNumber !== "string" ||
            !data.AccountNumber.trim()
        ) {
            throw createError("AccountNumber is required", 400);
        }

        const accountNumber = data.AccountNumber.trim();

        if (
            accountNumber.length > 20 ||
            !/^[A-Za-z0-9-]+$/.test(accountNumber)
        ) {
            throw createError("Invalid AccountNumber", 400);
        }

        result.AccountNumber = accountNumber;
    }

    if (data.Nickname !== undefined) {
        if (
            data.Nickname !== null &&
            typeof data.Nickname !== "string"
        ) {
            throw createError(
                "Nickname must be a string or null",
                400
            );
        }

        const nickname = data.Nickname?.trim() || null;

        if (nickname && nickname.length > 50) {
            throw createError(
                "Nickname cannot exceed 50 characters",
                400
            );
        }

        result.Nickname = nickname;
    }

    return result;
};

// =====================================
// Check Ownership
// =====================================
const checkOwnership = (beneficiary, requester) => {
    if (
        requester.RoleID !== 1 &&
        beneficiary.UserID !== requester.UserID
    ) {
        throw createError("You cannot access this beneficiary", 403);
    }
};

// =====================================
// Get All Beneficiaries
// =====================================
const getAllBeneficiaries = async (requester) => {
    validateRequester(requester);

    const userId = requester.RoleID === 1
        ? null
        : requester.UserID;

    return await beneficiariesRepository.findAllBeneficiaries(userId);
};

// =====================================
// Get Beneficiary By ID
// =====================================
const getBeneficiaryById = async (id, requester) => {
    validateRequester(requester);

    const beneficiaryId = validateBeneficiaryId(id);

    const beneficiary =
        await beneficiariesRepository.findBeneficiaryById(beneficiaryId);

    if (!beneficiary) {
        throw createError("Beneficiary not found", 404);
    }

    checkOwnership(beneficiary, requester);

    return beneficiary;
};

// =====================================
// Create Beneficiary
// =====================================
const createBeneficiary = async (data, requester) => {
    validateRequester(requester);

    const validatedData = validateBeneficiaryData(data);

    let userId = requester.UserID;

    // Admin must specify which user owns the beneficiary
    if (requester.RoleID === 1) {
        userId = validateUserId(data.UserID);
    } else if (data.UserID !== undefined) {
        throw createError("You cannot specify another UserID", 403);
    }

    const duplicate =
        await beneficiariesRepository.findByAccountNumber(
            userId,
            validatedData.AccountNumber
        );

    if (duplicate) {
        throw createError(
            "This account is already saved as a beneficiary",
            409
        );
    }

    return await beneficiariesRepository.createBeneficiary({
        ...validatedData,
        UserID: userId
    });
};

// =====================================
// Update Beneficiary
// =====================================
const updateBeneficiary = async (id, data, requester) => {
    validateRequester(requester);

    const beneficiaryId = validateBeneficiaryId(id);

    const existing =
        await beneficiariesRepository.findBeneficiaryById(beneficiaryId);

    if (!existing) {
        throw createError("Beneficiary not found", 404);
    }

    checkOwnership(existing, requester);

    const validatedData = validateBeneficiaryData(data, true);

    const accountNumber =
        validatedData.AccountNumber || existing.AccountNumber;

    const duplicate =
        await beneficiariesRepository.findByAccountNumber(
            existing.UserID,
            accountNumber,
            beneficiaryId
        );

    if (duplicate) {
        throw createError(
            "This account is already saved as a beneficiary",
            409
        );
    }

    return await beneficiariesRepository.updateBeneficiary(
        beneficiaryId,
        validatedData
    );
};

// =====================================
// Delete Beneficiary
// =====================================
const deleteBeneficiary = async (id, requester) => {
    validateRequester(requester);

    const beneficiaryId = validateBeneficiaryId(id);

    const existing =
        await beneficiariesRepository.findBeneficiaryById(beneficiaryId);

    if (!existing) {
        throw createError("Beneficiary not found", 404);
    }

    checkOwnership(existing, requester);

    await beneficiariesRepository.deleteBeneficiary(beneficiaryId);

    return {
        BeneficiaryID: beneficiaryId.toString()
    };
};

module.exports = {
    getAllBeneficiaries,
    getBeneficiaryById,
    createBeneficiary,
    updateBeneficiary,
    deleteBeneficiary
};
