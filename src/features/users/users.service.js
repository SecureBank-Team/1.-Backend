
const usersRepository = require("./users.repository");
const rolesRepository = require("../roles/roles.repository");
const bcrypt = require("bcrypt");
const { assertAccess } = require("../roles/authorization.guard");
const { ROLE_KEYS } = require("../roles/role-keys");
const { AUDIT_ACTIONS, writeAuditLogSafely } = require("../audit-logs/audit-log.writer");
const { validatePassword } = require("../auth/password-policy");

const checkOperation = (principal, operation, action) =>
    assertAccess(principal, { operation, action, permission: "ManageUsers" });

// Audit details describe which fields moved, never the values themselves.
const describeUserChanges = (existingUser, updateData) => {
    const fields = Object.keys(updateData).sort();
    const roleChange = updateData.RoleID !== undefined
        ? ` RoleID ${existingUser.RoleID} -> ${updateData.RoleID}.`
        : "";
    const statusChange = updateData.IsActive !== undefined
        ? ` IsActive ${existingUser.IsActive} -> ${updateData.IsActive}.`
        : "";

    return `Changed ${fields.join(", ")}.${roleChange}${statusChange}`;
};

// =====================================
// Helper: Create Error
// =====================================
const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// One pattern for create and update, so an address that would be rejected on
// creation cannot be slipped in through an update. The length bound matches
// Users.Email NVARCHAR(150); a longer value would only fail at the database.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const EMAIL_MAX_LENGTH = 150;

const normalizeEmail = (value) => {
    if (typeof value !== "string") {
        throw createError("Invalid email", 400);
    }

    const email = value.trim().toLowerCase();

    if (email.length > EMAIL_MAX_LENGTH || !EMAIL_PATTERN.test(email)) {
        throw createError("Invalid email", 400);
    }

    return email;
};

// =====================================
// Get All Users
// =====================================
const getAllUsers = async (principal) => {
    checkOperation(principal, "users:list", "list");
    return await usersRepository.getAllUsers();
};

// =====================================
// Create New User
// =====================================
const createUser = async ({ FullName, Email, Password, Phone }, principal) => {
    checkOperation(principal, "users:create", "create");

    if (
        typeof FullName !== "string" || !FullName.trim() || FullName.trim().length > 100 ||
        typeof Email !== "string" || !Email.trim() || Email.trim().length > 150 ||
        typeof Password !== "string"
    ) {
        throw createError(
            "FullName, Email and Password are required",
            400
        );
    }

    if (Phone !== undefined && Phone !== null &&
        (typeof Phone !== "string" || Phone.trim().length > 20)) {
        throw createError("Phone cannot exceed 20 characters", 400);
    }

    const cleanEmail = normalizeEmail(Email);

    validatePassword(Password, { email: cleanEmail, fullName: FullName });

    const existingUser =
        await usersRepository.findUserByEmail(cleanEmail);

    if (existingUser) {
        throw createError("Email already exists", 409);
    }

    // Users API can only create Customer accounts
    const customerRoles = await rolesRepository.findRolesByNormalizedName("Customer");

    if (customerRoles.length !== 1 || customerRoles[0].RoleKey !== ROLE_KEYS.CUSTOMER) {
        throw createError(
            "Default Customer role is missing, ambiguous, or unsupported",
            500
        );
    }
    const customerRole = customerRoles[0];

    const passwordHash = await bcrypt.hash(Password, 12);

    try {
        const createdUser = await usersRepository.createUser({
            FullName: FullName.trim(),
            Email: cleanEmail,
            PasswordHash: passwordHash,
            Phone: Phone?.trim() || null,
            RoleID: customerRole.RoleID,
            IsActive: true
        });

        await writeAuditLogSafely({
            userId: principal.UserID,
            actionType: AUDIT_ACTIONS.USER_CREATED,
            tableName: "Users",
            recordId: createdUser.UserID,
            details: `Created user with role ${customerRole.RoleKey || ROLE_KEYS.CUSTOMER}`
        });

        return createdUser;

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
const getUserByName = async (name, principal) => {
    checkOperation(principal, "users:search-by-name", "read");

    if (!name || typeof name !== "string" || !name.trim()) {
        throw createError("User name is required", 400);
    }

    return await usersRepository.findUserByName(name.trim());
};

// =====================================
// Get User By Email
// =====================================
const getUserByEmail = async (email, principal) => {
    checkOperation(principal, "users:search-by-email", "read");

    if (!email || typeof email !== "string" || !email.trim()) {
        throw createError("Email is required", 400);
    }

    return await usersRepository.searchUsersByEmail(
        email.trim()
    );
};

// =====================================
// Get Current Authenticated User
// =====================================
const getMyProfile = async (principal) => {
    const userId = Number(principal?.UserID);
    if (!Number.isSafeInteger(userId) || userId <= 0 ||
        !Object.values(ROLE_KEYS).includes(principal?.roleKey)) {
        throw createError("Authenticated user information is invalid", 401);
    }
    const user = await usersRepository.findUserById(userId);
    if (!user) throw createError("User not found", 404);
    return user;
};

// =====================================
// Get User By ID
// =====================================
const getUserById = async (id, principal) => {
    checkOperation(principal, "users:get-by-id", "read");

    if (!/^[1-9]\d*$/.test(String(id)) || !Number.isSafeInteger(Number(id))) {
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
const getUsersByRole = async (roleKey, principal) => {
    checkOperation(principal, "users:list-by-role", "read");
    if (!Object.values(ROLE_KEYS).includes(roleKey)) throw createError("Unsupported role key", 400);
    return await usersRepository.findUsersByRole(roleKey);
};

// =====================================
// Update User
// =====================================
const updateUser = async (id, data, requester) => {
    checkOperation(requester, "users:update", "update");
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw createError("Invalid request body", 400);
    }

    // Validate User ID
    if (!/^[1-9]\d*$/.test(String(id)) || !Number.isSafeInteger(Number(id))) {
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
    if (existingUser.Roles?.RoleKey === ROLE_KEYS.ADMIN) {
        if (Number(requester.UserID) !== Number(id)) {
            throw createError("Another Admin account cannot be modified", 403);
        }

        if (RoleID !== undefined) {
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
            !FullName.trim() ||
            FullName.trim().length > 100
        ) {
            throw createError("Invalid full name", 400);
        }

        updateData.FullName = FullName.trim();
    }

    // Validate Email
    if (Email !== undefined) {

        if (
            typeof Email !== "string" ||
            !Email.trim() ||
            Email.trim().length > 150
        ) {
            throw createError("Invalid email", 400);
        }

        const cleanEmail = normalizeEmail(Email);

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
        if (Phone !== null && (typeof Phone !== "string" || Phone.trim().length > 20)) {
            throw createError("Invalid phone number", 400);
        }
        updateData.Phone = Phone ? Phone.trim() : null;
    }

    // Validate RoleID
    if (RoleID !== undefined) {

        if (
            !Number.isInteger(Number(RoleID)) ||
            Number(RoleID) <= 0
        ) {
            throw createError("Invalid role ID", 400);
        }

        const targetRole = await rolesRepository.findRoleByIdWithKey(Number(RoleID));
        if (!targetRole) {
            throw createError("Role not found", 404);
        }

        if (!Object.values(ROLE_KEYS).includes(targetRole.RoleKey)) {
            throw createError("Unsupported roles cannot be assigned", 403);
        }
        if (targetRole.RoleKey === ROLE_KEYS.ADMIN && existingUser.Roles?.RoleKey !== ROLE_KEYS.ADMIN) {
            throw createError("Admin accounts cannot be assigned through Users API", 403);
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
        const updatedUser = await usersRepository.updateUser(id, updateData);

        await writeAuditLogSafely({
            userId: requester.UserID,
            actionType: AUDIT_ACTIONS.USER_UPDATED,
            tableName: "Users",
            recordId: updatedUser.UserID,
            details: describeUserChanges(existingUser, updateData)
        });

        return updatedUser;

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
    checkOperation(requester, "users:delete", "delete");

    // Validate User ID
    if (!/^[1-9]\d*$/.test(String(id)) || !Number.isSafeInteger(Number(id))) {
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

    if (!Object.values(ROLE_KEYS).includes(existingUser.Roles?.RoleKey)) {
        throw createError("Users assigned to unsupported roles cannot be deleted through this API", 403);
    }

    // Protect Admin accounts
    if (existingUser.Roles?.RoleKey === ROLE_KEYS.ADMIN) {
        throw createError("Admin account cannot be deleted", 403);
    }

    try {
        const deactivated = await usersRepository.deactivateUser(id);
        if (!deactivated) throw createError("User is already inactive", 409);

        await writeAuditLogSafely({
            userId: requester.UserID,
            actionType: AUDIT_ACTIONS.USER_DEACTIVATED,
            tableName: "Users",
            recordId: id,
            details: `Deactivated user with role ${existingUser.Roles?.RoleKey || "UNKNOWN"}`
        });

        return deactivated;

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
    getMyProfile,
    getUserById,
    getUsersByRole,
    updateUser,
    deleteUser
};
