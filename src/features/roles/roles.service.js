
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
    const existingRoles = await rolesRepository.findRolesByNormalizedName(name);
    if (existingRoles.some((role) => role.RoleID !== excludeId)) {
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

// Create role. Custom roles have no canonical RoleKey and therefore remain
// unable to authenticate until an explicit authorization policy is defined.
const createRole = async (data = {}, principal) => {
    assertAdmin(principal);
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw createError("Invalid role data", 400);
    }
    const allowedKeys = new Set(["RoleName", "PermissionIDs"]);
    if (Object.keys(data).some((key) => !allowedKeys.has(key))) {
        throw createError("Only RoleName and PermissionIDs can be supplied", 400);
    }
    const roleName = validateRoleName(data.RoleName);
    await checkDuplicateRoleName(roleName);
    const permissionIds = await validatePermissionIds(data.PermissionIDs ?? []);
    try {
        return await rolesRepository.createRole({ RoleName: roleName }, permissionIds);
    } catch (error) {
        if (error.code === "P2002") throw createError("Role name already exists", 409);
        throw error;
    }
};

// Update a non-Admin role. RoleKey is never accepted from the request.
const updateRole = async (id, data, principal) => {
    assertAdmin(principal);
    validateRoleId(id);
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw createError("Invalid role data", 400);
    }
    const allowedKeys = new Set(["RoleName", "PermissionIDs"]);
    if (Object.keys(data).length === 0 || Object.keys(data).some((key) => !allowedKeys.has(key))) {
        throw createError("Only RoleName and PermissionIDs can be updated", 400);
    }

    const existing = await rolesRepository.findRoleByIdWithKey(id);
    if (!existing) throw createError("Role not found", 404);
    if (existing.RoleKey === "ADMIN") throw createError("The Admin role cannot be modified", 403);

    const updateData = {};
    if (Object.hasOwn(data, "RoleName")) {
        updateData.RoleName = validateRoleName(data.RoleName);
        if (existing.RoleKey === "CUSTOMER" && updateData.RoleName.toLowerCase() !== "customer") {
            throw createError("The canonical Customer role name cannot be changed", 403);
        }
        await checkDuplicateRoleName(updateData.RoleName, Number(id));
    }
    const permissionIds = Object.hasOwn(data, "PermissionIDs")
        ? await validatePermissionIds(data.PermissionIDs)
        : undefined;

    try {
        return await rolesRepository.updateRole(id, updateData, permissionIds);
    } catch (error) {
        if (error.code === "P2002") throw createError("Role name already exists", 409);
        throw error;
    }
};

// Delete only an unassigned, non-Admin role.
const deleteRole = async (id, principal) => {
    assertAdmin(principal);
    validateRoleId(id);
    const existing = await rolesRepository.findRoleByIdWithKey(id);
    if (!existing) throw createError("Role not found", 404);
    if (existing.RoleKey === "ADMIN") throw createError("The Admin role cannot be deleted", 403);
    if (existing.RoleKey) throw createError("Canonical system roles cannot be deleted", 403);

    const assignedUsers = await rolesRepository.countUsersByRole(id);
    if (assignedUsers > 0) {
        throw createError("Role cannot be deleted while users are assigned to it", 409);
    }

    try {
        await rolesRepository.deleteRole(id);
    } catch (error) {
        if (error.code === "P2003") {
            throw createError("Role is still in use and cannot be deleted", 409);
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
