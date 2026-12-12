
const rolesRepository = require("./roles.repository");
const { assertAdmin } = require("./authorization.guard");

const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// Validate role ID
const validateRoleId = (id) => {
    const value = String(id);

    if (
        !/^\d+$/.test(value) ||
        !Number.isSafeInteger(Number(value)) ||
        Number(value) <= 0
    ) {
        throw createError("Invalid role ID", 400);
    }
};

// Validate role name
const validateRoleName = (name) => {
    if (typeof name !== "string" || !name.trim()) {
        throw createError("RoleName is required", 400);
    }

    const cleanName = name.trim();

    if (cleanName.length > 30) {
        throw createError("RoleName cannot exceed 30 characters", 400);
    }

    if (cleanName.toLowerCase() === "admin") {
        throw createError("The Admin role name is reserved", 403);
    }

    return cleanName;
};

// Validate permission IDs
const validatePermissionIds = async (permissionIds) => {
    if (!Array.isArray(permissionIds)) {
        throw createError("PermissionIDs must be an array", 400);
    }

    const ids = permissionIds.map(Number);

    if (
        ids.some(
            (id) => !Number.isSafeInteger(id) || id <= 0
        )
    ) {
        throw createError("Invalid permission ID", 400);
    }

    if (new Set(ids).size !== ids.length) {
        throw createError("Duplicate permission IDs are not allowed", 400);
    }

    const existing = await rolesRepository.findPermissionsByIds(ids);

    if (existing.length !== ids.length) {
        throw createError("One or more permissions do not exist", 404);
    }

    return ids;
};

// Check duplicate role name (case-insensitive)
const checkDuplicateRoleName = async (name, excludeId = null) => {
    const existingRole =
        await rolesRepository.findRoleByNormalizedName(name);

    if (existingRole && existingRole.RoleID !== excludeId) {
        throw createError("Role name already exists", 409);
    }
};

// Get all roles
const getAllRoles = async (principal) => {
    assertAdmin(principal);
    return await rolesRepository.getAllRoles();
};

// Get role by ID
const getRoleById = async (id, principal) => {
    assertAdmin(principal);
    validateRoleId(id);

    const role = await rolesRepository.findRoleById(id);

    if (!role) {
        throw createError("Role not found", 404);
    }

    return role;
};

// Get role by name
const getRoleByName = async (name, principal) => {
    assertAdmin(principal);
    if (typeof name !== "string" || !name.trim()) {
        throw createError("Role name is required", 400);
    }

    const role = await rolesRepository.findRoleByName(name.trim());

    if (!role) {
        throw createError("Role not found", 404);
    }

    return role;
};

// Create role
const createRole = async ({ RoleName, PermissionIDs = [] } = {}) => {
    throw createError("Role management is read-only", 403);
};

// Update role
const updateRole = async (id, data) => {
    throw createError("Role management is read-only", 403);
};

// Delete role
const deleteRole = async (id) => {
    throw createError("Role management is read-only", 403);
};

module.exports = {
    getAllRoles,
    getRoleById,
    getRoleByName,
    createRole,
    updateRole,
    deleteRole
};
