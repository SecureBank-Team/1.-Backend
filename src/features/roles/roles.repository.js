
const prisma = require("../../../config/prisma");

// Return role with its permissions
const roleInclude = {
    RolePermissions: {
        include: {
            Permissions: true
        }
    }
};

const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// Format role response
const formatRole = (role) => {
    if (!role) return null;

    return {
        RoleID: role.RoleID,
        RoleName: role.RoleName,
        Permissions: (role.RolePermissions || [])
            .filter((item) => item.Permissions)
            .map((item) => ({
                PermissionID: item.Permissions.PermissionID,
                PermissionName: item.Permissions.PermissionName,
                Description: item.Permissions.Description
            }))
    };
};

// Get all roles
const getAllRoles = async () => {
    const roles = await prisma.roles.findMany({
        orderBy: { RoleID: "asc" },
        include: roleInclude
    });

    return roles.map(formatRole);
};

// Get role by ID
const findRoleById = async (id) => {
    const role = await prisma.roles.findUnique({
        where: { RoleID: Number(id) },
        include: roleInclude
    });

    return formatRole(role);
};

// Get role by name
const findRoleByName = async (name) => {
    const role = await prisma.roles.findFirst({
        where: { RoleName: name },
        include: roleInclude
    });

    return formatRole(role);
};

// Find role name without case sensitivity
const findRolesByNormalizedName = async (name) => {
    if (typeof name !== "string" || !name.trim()) return [];
    const roles = await prisma.roles.findMany({
        select: {
            RoleID: true,
            RoleName: true,
            RoleKey: true
        }
    });

    const normalizedName = name.trim().toLowerCase();

    return roles.filter(
        (role) =>
            typeof role.RoleName === "string" &&
            role.RoleName.trim().toLowerCase() === normalizedName
    );
};

const findRoleByNormalizedName = async (name) => {
    const matches = await findRolesByNormalizedName(name);
    return matches.length === 1 ? matches[0] : null;
};

const findRoleByIdWithKey = async (id) => prisma.roles.findUnique({
    where: { RoleID: Number(id) },
    select: { RoleID: true, RoleName: true, RoleKey: true }
});

// Check role existence
const roleExists = async (id) => {
    return await prisma.roles.findUnique({
        where: { RoleID: Number(id) },
        select: { RoleID: true }
    });
};

// Check permission IDs
const findPermissionsByIds = async (ids) => {
    return await prisma.permissions.findMany({
        where: {
            PermissionID: { in: ids }
        },
        select: {
            PermissionID: true
        }
    });
};

// Create role and connect permissions
const createRole = async (data, permissionIds) => {
    throw createError("Role management is read-only", 403);
};

// Update role and optionally replace its permissions
const updateRole = async (id, data, permissionIds) => {
    throw createError("Role management is read-only", 403);
};

// Delete role and its permission links
const deleteRole = async (id) => {
    throw createError("Role management is read-only", 403);
};

// Count users assigned to a role
const countUsersByRole = async (id) => {
    return await prisma.users.count({
        where: { RoleID: Number(id) }
    });
};

module.exports = {
    getAllRoles,
    findRoleById,
    findRoleByName,
    findRolesByNormalizedName,
    findRoleByNormalizedName,
    findRoleByIdWithKey,
    roleExists,
    findPermissionsByIds,
    createRole,
    updateRole,
    deleteRole,
    countUsersByRole
};
