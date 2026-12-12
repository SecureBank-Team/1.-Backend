
const prisma = require("../../../config/prisma");

// =====================================
// Get All Users
// =====================================
const getAllUsers = async () => {
    return await prisma.users.findMany({
        select: {
            UserID: true,
            FullName: true,
            Email: true,
            Phone: true,
            RoleID: true,
            IsActive: true,
            CreatedAt: true
        }
    });
};

// =====================================
// Find User By Email
// =====================================
const findUserByEmail = async (Email) => {
    return await prisma.users.findUnique({
        where: { Email }
    });
};

// =====================================
// Create User
// =====================================
const createUser = async (data) => {
    return await prisma.users.create({
        data,
        select: {
            UserID: true,
            FullName: true,
            Email: true,
            Phone: true,
            RoleID: true,
            IsActive: true,
            CreatedAt: true
        }
    });
};

// =====================================
// Find User By Name
// =====================================
const findUserByName = async (name) => {
    return await prisma.users.findMany({
        where: {
            FullName: {
                contains: name
            }
        },
        select: {
            UserID: true,
            FullName: true,
            Email: true,
            Phone: true,
            RoleID: true,
            IsActive: true,
            CreatedAt: true
        }
    });
};

// =====================================
// Find User By Email
// =====================================
const searchUsersByEmail = async (email) => {
    return await prisma.users.findMany({
        where: {
            Email: {
                contains: email
            }
        },
        select: {
            UserID: true,
            FullName: true,
            Email: true,
            Phone: true,
            RoleID: true,
            IsActive: true,
            CreatedAt: true
        }
    });
};

// =====================================
// Find User By ID
// =====================================
const findUserById = async (id) => {
    return await prisma.users.findUnique({
        where: {
            UserID: Number(id)
        },
        select: {
            UserID: true,
            FullName: true,
            Email: true,
            Phone: true,
            RoleID: true,
            IsActive: true,
            CreatedAt: true,
            Roles: { select: { RoleKey: true } }
        }
    });
};

// =====================================
// Find Users By Role
// =====================================
const findUsersByRole = async (roleKey) => {
    return await prisma.users.findMany({
        where: {
            Roles: { is: { RoleKey: roleKey } }
        },
        select: {
            UserID: true,
            FullName: true,
            Email: true,
            Phone: true,
            RoleID: true,
            IsActive: true,
            CreatedAt: true
        }
    });
};


// =====================================
// Update User
// =====================================
const updateUser = async (id, data) => {
    return await prisma.users.update({
        where: {
            UserID: Number(id)
        },
        data,
        select: {
            UserID: true,
            FullName: true,
            Email: true,
            Phone: true,
            RoleID: true,
            IsActive: true,
            CreatedAt: true
        }
    });
};

// =====================================
// Delete User
// =====================================
const deleteUser = async (id) => {
    return await prisma.users.delete({
        where: {
            UserID: Number(id)
        }
    });
};


// =====================================
// Export Repository Functions
// =====================================
module.exports = {
    getAllUsers,
    findUserByEmail,
    createUser,
    findUserByName,
    searchUsersByEmail,
    findUserById,
    findUsersByRole,
    updateUser,
    deleteUser
};
