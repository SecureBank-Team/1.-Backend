
const accountTypesRepository = require("./account-types.repository");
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
// Get Audit Actor
// =====================================
const getAuditActor = (principal) => {
    const actorId = Number(principal?.UserID);

    if (!Number.isSafeInteger(actorId) || actorId <= 0) {
        throw createError("Invalid authenticated user", 401);
    }

    return { actorId };
};

// =====================================
// Validate Account Type ID
// =====================================
const validateAccountTypeId = (accountTypeId) => {
    const id = Number(accountTypeId);

    if (!Number.isSafeInteger(id) || id <= 0) {
        throw createError("Invalid Account Type ID", 400);
    }

    return id;
};

// =====================================
// Validate Account Type Data
// =====================================
const validateAccountTypeData = (data, isUpdate = false) => {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw createError("Invalid request body", 400);
    }

    const allowedFields = ["TypeName", "Description"];
    const providedFields = Object.keys(data);

    if (providedFields.length === 0) {
        throw createError("No data provided for update", 400);
    }

    const invalidFields = providedFields.filter(
        field => !allowedFields.includes(field)
    );

    if (invalidFields.length > 0) {
        throw createError(
            `Invalid fields: ${invalidFields.join(", ")}`,
            400
        );
    }

    const result = {};

    if (!isUpdate || data.TypeName !== undefined) {
        if (
            typeof data.TypeName !== "string" ||
            !data.TypeName.trim()
        ) {
            throw createError("TypeName is required", 400);
        }

        const typeName = data.TypeName.trim();

        if (typeName.length > 50) {
            throw createError(
                "TypeName cannot exceed 50 characters",
                400
            );
        }

        result.TypeName = typeName;
    }

    if (data.Description !== undefined) {
        if (
            data.Description !== null &&
            typeof data.Description !== "string"
        ) {
            throw createError(
                "Description must be a string or null",
                400
            );
        }

        const description = data.Description?.trim() || null;

        if (description && description.length > 255) {
            throw createError(
                "Description cannot exceed 255 characters",
                400
            );
        }

        result.Description = description;
    }

    return result;
};

// =====================================
// Get All Account Types
// =====================================
const getAllAccountTypes = async (principal) => {
    assertAccess(principal, {
        operation: "account-types:list",
        action: "list",
        permission: "ViewAccounts"
    });

    const includeInactive = isAdmin(principal);

    return accountTypesRepository.findAllAccountTypes(
        includeInactive
    );
};

// =====================================
// Get Account Type By ID
// =====================================
const getAccountTypeById = async (accountTypeId, principal) => {
    assertAccess(principal, {
        operation: "account-types:get",
        action: "read",
        permission: "ViewAccounts"
    });

    const id = validateAccountTypeId(accountTypeId);

    const accountType =
        await accountTypesRepository.findAccountTypeById(id);

    if (!accountType) {
        throw createError("Account Type not found", 404);
    }

    if (!accountType.IsActive && !isAdmin(principal)) {
        throw createError("Account Type not found", 404);
    }

    return accountType;
};

// =====================================
// Create Account Type
// =====================================
const createAccountType = async (data, principal) => {
    assertAccess(principal, {
        operation: "account-types:create",
        action: "create",
        permission: "ManageAccountTypes"
    });

    const validatedData = validateAccountTypeData(data);

    const existingType =
        await accountTypesRepository.findAccountTypeByName(
            validatedData.TypeName
        );

    if (existingType) {
        throw createError("Account Type already exists", 409);
    }

    try {
        return await accountTypesRepository.createAccountType(
            validatedData,
            getAuditActor(principal)
        );
    } catch (error) {
        if (error.code === "P2002") {
            throw createError("Account Type already exists", 409);
        }

        throw error;
    }
};

// =====================================
// Update Account Type
// =====================================
const updateAccountType = async (accountTypeId, data, principal) => {
    assertAccess(principal, {
        operation: "account-types:update",
        action: "update",
        permission: "ManageAccountTypes"
    });

    const id = validateAccountTypeId(accountTypeId);
    const validatedData = validateAccountTypeData(data, true);

    const existingType =
        await accountTypesRepository.findAccountTypeById(id);

    if (!existingType) {
        throw createError("Account Type not found", 404);
    }

    if (validatedData.TypeName !== undefined) {
        const duplicate =
            await accountTypesRepository.findAccountTypeByName(
                validatedData.TypeName
            );

        if (
            duplicate &&
            duplicate.AccountTypeID !== id
        ) {
            throw createError("Account Type already exists", 409);
        }
    }

    try {
        return await accountTypesRepository.updateAccountType(
            id,
            validatedData,
            getAuditActor(principal)
        );
    } catch (error) {
        if (error.code === "P2002") {
            throw createError("Account Type already exists", 409);
        }

        throw error;
    }
};

// =====================================
// Deactivate Account Type
// =====================================
const deactivateAccountType = async (accountTypeId, principal) => {
    assertAccess(principal, {
        operation: "account-types:deactivate",
        action: "deactivate",
        permission: "ManageAccountTypes"
    });

    const id = validateAccountTypeId(accountTypeId);

    const existingType =
        await accountTypesRepository.findAccountTypeById(id);

    if (!existingType) {
        throw createError("Account Type not found", 404);
    }

    if (!existingType.IsActive) {
        throw createError("Account Type is already inactive", 409);
    }

    return accountTypesRepository.deactivateAccountType(
        id,
        getAuditActor(principal)
    );
};

// =====================================
// Activate Account Type
// =====================================
const activateAccountType = async (accountTypeId, principal) => {
    assertAccess(principal, {
        operation: "account-types:activate",
        action: "activate",
        permission: "ManageAccountTypes"
    });

    const id = validateAccountTypeId(accountTypeId);

    const existingType =
        await accountTypesRepository.findAccountTypeById(id);

    if (!existingType) {
        throw createError("Account Type not found", 404);
    }

    if (existingType.IsActive) {
        throw createError("Account Type is already active", 409);
    }

    return accountTypesRepository.activateAccountType(
        id,
        getAuditActor(principal)
    );
};

module.exports = {
    getAllAccountTypes,
    getAccountTypeById,
    createAccountType,
    updateAccountType,
    deactivateAccountType,
    activateAccountType
};
