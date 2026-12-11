
const rolesRepository = require("./roles.repository");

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
const getAllRoles = async () => {
    return await rolesRepository.getAllRoles();
};

// Get role by ID
const getRoleById = async (id) => {
    validateRoleId(id);

    const role = await rolesRepository.findRoleById(id);

    if (!role) {
        throw createError("Role not found", 404);
    }

    return role;
};

// Get role by name
const getRoleByName = async (name) => {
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
    const cleanName = validateRoleName(RoleName);

    await checkDuplicateRoleName(cleanName);

    const permissionIds = await validatePermissionIds(PermissionIDs);

    try {
        return await rolesRepository.createRole(
            { RoleName: cleanName },
            permissionIds
        );
    } catch (error) {
        if (error.code === "P2002") {
            throw createError("Role name already exists", 409);
        }

        throw error;
    }
};

// Update role
const updateRole = async (id, data) => {
    validateRoleId(id);

    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw createError("Invalid update data", 400);
    }

    const existingRole = await rolesRepository.roleExists(id);

    if (!existingRole) {
        throw createError("Role not found", 404);
    }

    // Protect the default Admin role
    if (Number(id) === 1) {
        throw createError("The default Admin role cannot be modified", 403);
    }

    const updateData = {};
    let permissionIds;

    if (data.RoleName !== undefined) {
        const cleanName = validateRoleName(data.RoleName);

        await checkDuplicateRoleName(cleanName, Number(id));

        updateData.RoleName = cleanName;
    }

    if (data.PermissionIDs !== undefined) {
        permissionIds = await validatePermissionIds(data.PermissionIDs);
    }

    if (
        Object.keys(updateData).length === 0 &&
        permissionIds === undefined
    ) {
        throw createError("No update data provided", 400);
    }

    try {
        return await rolesRepository.updateRole(
            id,
            updateData,
            permissionIds
        );
    } catch (error) {
        if (error.code === "P2002") {
            throw createError("Role name already exists", 409);
        }

        throw error;
    }
};

// Delete role
const deleteRole = async (id) => {
    validateRoleId(id);

    const existingRole = await rolesRepository.roleExists(id);

    if (!existingRole) {
        throw createError("Role not found", 404);
    }

    // Protect the default Admin role
    if (Number(id) === 1) {
        throw createError("The default Admin role cannot be deleted", 403);
    }

    const usersCount = await rolesRepository.countUsersByRole(id);

    if (usersCount > 0) {
        throw createError(
            "Cannot delete this role because users are assigned to it",
            409
        );
    }

    try {
        await rolesRepository.deleteRole(id);
        return true;
    } catch (error) {
        if (error.code === "P2003") {
            throw createError(
                "Cannot delete role because related records exist",
                409
            );
        }

        throw error;
    }
};

module.exports = {
    getAllRoles,
    getRoleById,
    getRoleByName,
    createRole,
    updateRole,
    deleteRole
};
