
const beneficiariesRepository = require("./beneficiaries.repository");
const { assertAccess } = require("../roles/authorization.guard");
const { isAdmin } = require("../roles/authorization.policy");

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

    if (!requester.roleKey) {
        throw createError("Unsupported user role", 403);
    }
};

// =====================================
// Get Audit Actor
// =====================================
const getAuditActor = (requester) => ({
    actorId: requester.UserID
});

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
const validateBeneficiaryData = (
    data,
    isUpdate = false,
    allowUserId = false
) => {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw createError("Invalid request body", 400);
    }

    const allowedFields = [
        "BeneficiaryName",
        "AccountNumber",
        "Nickname"
    ];

    if (allowUserId) allowedFields.push("UserID");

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
    assertAccess(requester, {
        operation: "beneficiaries:get",
        action: "read",
        permission: "ManageBeneficiaries",
        ownerUserId: beneficiary.UserID
    });
};

// =====================================
// Get All Beneficiaries
// =====================================
const getAllBeneficiaries = async (requester) => {
    validateRequester(requester);

    assertAccess(requester, {
        operation: "beneficiaries:list",
        action: "list",
        permission: "ManageBeneficiaries"
    });

    const userId = isAdmin(requester)
        ? null
        : requester.UserID;

    return beneficiariesRepository.findAllBeneficiaries(userId);
};

// =====================================
// Get Beneficiary By ID
// =====================================
const getBeneficiaryById = async (id, requester) => {
    validateRequester(requester);

    const beneficiaryId = validateBeneficiaryId(id);

    assertAccess(requester, {
        operation: "beneficiaries:get",
        action: "read",
        permission: "ManageBeneficiaries"
    });

    const beneficiary = isAdmin(requester)
        ? await beneficiariesRepository.findBeneficiaryById(beneficiaryId)
        : await beneficiariesRepository.findBeneficiaryByIdForOwner(
            beneficiaryId,
            requester.UserID
        );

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

    const validatedData = validateBeneficiaryData(
        data,
        false,
        isAdmin(requester)
    );

    let userId = requester.UserID;

    if (isAdmin(requester)) {
        assertAccess(requester, {
            operation: "beneficiaries:create",
            action: "create",
            permission: "ManageBeneficiaries"
        });

        userId = validateUserId(data.UserID);
    } else {
        assertAccess(requester, {
            operation: "beneficiaries:create",
            action: "create",
            permission: "ManageBeneficiaries",
            ownerUserId: requester.UserID
        });

        if (data.UserID !== undefined) {
            throw createError(
                "You cannot specify another UserID",
                403
            );
        }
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

    return beneficiariesRepository.createBeneficiary(
        {
            ...validatedData,
            UserID: userId
        },
        getAuditActor(requester)
    );
};

// =====================================
// Update Beneficiary
// =====================================
const updateBeneficiary = async (id, data, requester) => {
    validateRequester(requester);

    const beneficiaryId = validateBeneficiaryId(id);

    assertAccess(requester, {
        operation: "beneficiaries:update",
        action: "update",
        permission: "ManageBeneficiaries"
    });

    const existing = isAdmin(requester)
        ? await beneficiariesRepository.findBeneficiaryById(beneficiaryId)
        : await beneficiariesRepository.findBeneficiaryByIdForOwner(
            beneficiaryId,
            requester.UserID
        );

    if (!existing) {
        throw createError("Beneficiary not found", 404);
    }

    assertAccess(requester, {
        operation: "beneficiaries:update",
        action: "update",
        permission: "ManageBeneficiaries",
        ownerUserId: existing.UserID
    });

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

    const updated = await beneficiariesRepository.updateBeneficiary(
        beneficiaryId,
        validatedData,
        isAdmin(requester) ? undefined : requester.UserID,
        getAuditActor(requester)
    );

    if (!updated) {
        throw createError("Beneficiary not found", 404);
    }

    return updated;
};

// =====================================
// Delete Beneficiary
// =====================================
const deleteBeneficiary = async (id, requester) => {
    validateRequester(requester);

    const beneficiaryId = validateBeneficiaryId(id);

    assertAccess(requester, {
        operation: "beneficiaries:delete",
        action: "delete",
        permission: "ManageBeneficiaries"
    });

    const existing = isAdmin(requester)
        ? await beneficiariesRepository.findBeneficiaryById(beneficiaryId)
        : await beneficiariesRepository.findBeneficiaryByIdForOwner(
            beneficiaryId,
            requester.UserID
        );

    if (!existing) {
        throw createError("Beneficiary not found", 404);
    }

    assertAccess(requester, {
        operation: "beneficiaries:delete",
        action: "delete",
        permission: "ManageBeneficiaries",
        ownerUserId: existing.UserID
    });

    const deleted = await beneficiariesRepository.deleteBeneficiary(
        beneficiaryId,
        isAdmin(requester) ? undefined : requester.UserID,
        getAuditActor(requester)
    );

    if (deleted.count !== 1) {
        throw createError("Beneficiary not found", 404);
    }

    return {
        BeneficiaryID: beneficiaryId.toString()
    };
};

// =====================================
// Export Functions
// =====================================
module.exports = {
    getAllBeneficiaries,
    getBeneficiaryById,
    createBeneficiary,
    updateBeneficiary,
    deleteBeneficiary
};
