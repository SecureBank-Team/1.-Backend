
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
const findRoleByNormalizedName = async (name) => {
    const roles = await prisma.roles.findMany({
        select: {
            RoleID: true,
            RoleName: true
        }
    });

    const normalizedName = name.trim().toLowerCase();

    return roles.find(
        (role) =>
            role.RoleName.trim().toLowerCase() === normalizedName
    ) || null;
};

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
    if (data.RoleName.trim().toLowerCase() === "admin") {
        throw createError("The Admin role name is reserved", 403);
    }

    return await prisma.$transaction(async (tx) => {
        const role = await tx.roles.create({
            data: {
                RoleName: data.RoleName
            }
        });

        if (permissionIds.length > 0) {
            await tx.rolePermissions.createMany({
                data: permissionIds.map((permissionId) => ({
                    RoleID: role.RoleID,
                    PermissionID: permissionId
                }))
            });
        }

        const createdRole = await tx.roles.findUnique({
            where: { RoleID: role.RoleID },
            include: roleInclude
        });

        return formatRole(createdRole);
    });
};

// Update role and optionally replace its permissions
const updateRole = async (id, data, permissionIds) => {
    if (Number(id) === 1) {
        throw createError("The default Admin role cannot be modified", 403);
    }

    if (
        data.RoleName !== undefined &&
        data.RoleName.trim().toLowerCase() === "admin"
    ) {
        throw createError("The Admin role name is reserved", 403);
    }

    return await prisma.$transaction(async (tx) => {
        if (Object.keys(data).length > 0) {
            await tx.roles.update({
                where: { RoleID: Number(id) },
                data
            });
        }

        if (permissionIds !== undefined) {
            await tx.rolePermissions.deleteMany({
                where: { RoleID: Number(id) }
            });

            if (permissionIds.length > 0) {
                await tx.rolePermissions.createMany({
                    data: permissionIds.map((permissionId) => ({
                        RoleID: Number(id),
                        PermissionID: permissionId
                    }))
                });
            }
        }

        const updatedRole = await tx.roles.findUnique({
            where: { RoleID: Number(id) },
            include: roleInclude
        });

        return formatRole(updatedRole);
    });
};

// Delete role and its permission links
const deleteRole = async (id) => {
    if (Number(id) === 1) {
        throw createError("The default Admin role cannot be deleted", 403);
    }

    return await prisma.$transaction(async (tx) => {
        const usersCount = await tx.users.count({
            where: { RoleID: Number(id) }
        });

        if (usersCount > 0) {
            throw createError(
                "Cannot delete this role because users are assigned to it",
                409
            );
        }

        await tx.rolePermissions.deleteMany({
            where: { RoleID: Number(id) }
        });

        return await tx.roles.delete({
            where: { RoleID: Number(id) }
        });
    });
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
    findRoleByNormalizedName,
    roleExists,
    findPermissionsByIds,
    createRole,
    updateRole,
    deleteRole,
    countUsersByRole
};
