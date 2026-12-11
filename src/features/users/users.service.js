
const usersRepository = require("./users.repository");
const rolesRepository = require("../roles/roles.repository");
const bcrypt = require("bcrypt");

// =====================================
// Helper: Create Error
// =====================================
const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// =====================================
// Get All Users
// =====================================
const getAllUsers = async () => {
    return await usersRepository.getAllUsers();
};

// =====================================
// Create New User
// =====================================
const createUser = async ({ FullName, Email, Password, Phone }) => {

    if (
        !FullName ||
        typeof FullName !== "string" ||
        !FullName.trim() ||
        !Email ||
        typeof Email !== "string" ||
        !Email.trim() ||
        !Password ||
        typeof Password !== "string"
    ) {
        throw createError(
            "FullName, Email and Password are required",
            400
        );
    }

    const cleanEmail = Email.trim();

    const existingUser =
        await usersRepository.findUserByEmail(cleanEmail);

    if (existingUser) {
        throw createError("Email already exists", 409);
    }

    // Users API can only create Customer accounts
    const customerRole = await rolesRepository.roleExists(3);

    if (!customerRole) {
        throw createError(
            "Default Customer role does not exist",
            500
        );
    }

    const passwordHash = await bcrypt.hash(Password, 12);

    try {
        return await usersRepository.createUser({
            FullName: FullName.trim(),
            Email: cleanEmail,
            PasswordHash: passwordHash,
            Phone: Phone || null,
            RoleID: 3,
            IsActive: true
        });

    } catch (error) {
        if (error.code === "P2002") {
            throw createError("Email already exists", 409);
        }

        throw error;
    }
};

// =====================================
// Get User By Name
// =====================================
const getUserByName = async (name) => {

    if (!name || typeof name !== "string" || !name.trim()) {
        throw createError("User name is required", 400);
    }

    return await usersRepository.findUserByName(name.trim());
};

// =====================================
// Get User By Email
// =====================================
const getUserByEmail = async (email) => {

    if (!email || typeof email !== "string" || !email.trim()) {
        throw createError("Email is required", 400);
    }

    return await usersRepository.searchUsersByEmail(
        email.trim()
    );
};

// =====================================
// Get User By ID
// =====================================
const getUserById = async (id) => {

    if (!id || !/^\d+$/.test(String(id))) {
        throw createError("Invalid user ID", 400);
    }

    const user = await usersRepository.findUserById(id);

    if (!user) {
        throw createError("User not found", 404);
    }

    return user;
};

// =====================================
// Get Users By Role
// =====================================
const getUsersByRole = async (roleId) => {

    if (!roleId || !/^\d+$/.test(String(roleId))) {
        throw createError("Invalid role ID", 400);
    }

    return await usersRepository.findUsersByRole(roleId);
};

// =====================================
// Update User
// =====================================
const updateUser = async (id, data, requester) => {

    // Validate User ID
    if (!id || !/^\d+$/.test(String(id))) {
        throw createError("Invalid user ID", 400);
    }

    // Validate requester
    if (!requester || !requester.UserID) {
        throw createError("Authenticated user information is missing", 401);
    }

    // Check if user exists
    const existingUser = await usersRepository.findUserById(id);

    if (!existingUser) {
        throw createError("User not found", 404);
    }

    // Allowed fields only
    const { FullName, Email, Phone, RoleID, IsActive } = data;

    const updateData = {};

    // Prevent users from changing their own role or account status
    if (Number(requester.UserID) === Number(id)) {

        if (RoleID !== undefined) {
            throw createError("You cannot change your own role", 403);
        }

        if (IsActive !== undefined) {
            throw createError(
                "You cannot change your own account status",
                403
            );
        }
    }

    // Protect existing Admin accounts
    if (existingUser.RoleID === 1) {

        if (RoleID !== undefined && Number(RoleID) !== 1) {
            throw createError("Admin role cannot be changed", 403);
        }

        if (IsActive === false) {
            throw createError("Admin account cannot be deactivated", 403);
        }
    }

    // Validate FullName
    if (FullName !== undefined) {

        if (
            typeof FullName !== "string" ||
            !FullName.trim()
        ) {
            throw createError("Invalid full name", 400);
        }

        updateData.FullName = FullName.trim();
    }

    // Validate Email
    if (Email !== undefined) {

        if (
            typeof Email !== "string" ||
            !Email.trim()
        ) {
            throw createError("Invalid email", 400);
        }

        const cleanEmail = Email.trim();

        const userWithEmail =
            await usersRepository.findUserByEmail(cleanEmail);

        if (
            userWithEmail &&
            userWithEmail.UserID !== Number(id)
        ) {
            throw createError("Email already exists", 409);
        }

        updateData.Email = cleanEmail;
    }

    // Update Phone
    if (Phone !== undefined) {
        updateData.Phone = Phone || null;
    }

    // Validate RoleID
    if (RoleID !== undefined) {

        if (
            !Number.isInteger(Number(RoleID)) ||
            Number(RoleID) <= 0
        ) {
            throw createError("Invalid role ID", 400);
        }

        // Prevent assigning Admin role through Users API
        if (
            Number(RoleID) === 1 &&
            existingUser.RoleID !== 1
        ) {
            throw createError(
                "Admin accounts cannot be created or assigned through Users API",
                403
            );
        }

        const existingRole =
            await rolesRepository.roleExists(Number(RoleID));

        if (!existingRole) {
            throw createError("Role not found", 404);
        }

        updateData.RoleID = Number(RoleID);
    }

    // Validate IsActive
    if (IsActive !== undefined) {

        if (typeof IsActive !== "boolean") {
            throw createError(
                "IsActive must be true or false",
                400
            );
        }

        updateData.IsActive = IsActive;
    }

    // Check if there is data to update
    if (Object.keys(updateData).length === 0) {
        throw createError(
            "No valid data provided for update",
            400
        );
    }

    try {
        return await usersRepository.updateUser(id, updateData);

    } catch (error) {

        if (error.code === "P2002") {
            throw createError("Email already exists", 409);
        }

        throw error;
    }
};

// =====================================
// Delete User
// =====================================
const deleteUser = async (id, requester) => {

    // Validate User ID
    if (!id || !/^\d+$/.test(String(id))) {
        throw createError("Invalid user ID", 400);
    }

    // Validate requester
    if (!requester || !requester.UserID) {
        throw createError("Authenticated user information is missing", 401);
    }

    // Check if user exists
    const existingUser = await usersRepository.findUserById(id);

    if (!existingUser) {
        throw createError("User not found", 404);
    }

    // Prevent users from deleting their own accounts
    if (Number(requester.UserID) === Number(id)) {
        throw createError("You cannot delete your own account", 403);
    }

    // Protect Admin accounts
    if (existingUser.RoleID === 1) {
        throw createError("Admin account cannot be deleted", 403);
    }

    try {
        return await usersRepository.deleteUser(id);

    } catch (error) {

        if (error.code === "P2003") {
            throw createError(
                "Cannot delete user because related records exist",
                409
            );
        }

        throw error;
    }
};

// =====================================
// Export Functions
// =====================================
module.exports = {
    getAllUsers,
    createUser,
    getUserByName,
    getUserByEmail,
    getUserById,
    getUsersByRole,
    updateUser,
    deleteUser
};
