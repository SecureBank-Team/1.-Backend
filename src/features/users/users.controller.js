
const usersService = require("./users.service");

// =====================================
// Get All Users
// =====================================
const getAllUsers = async (req, res) => {
    try {
        const users = await usersService.getAllUsers(req.user);

        res.status(200).json({
            success: true,
            count: users.length,
            users: users
        });

    } catch (error) {
        console.error("Get Users Error:", error.message);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve users"
        });
    }
};

// =====================================
// Create New User
// =====================================
const createUser = async (req, res) => {
    try {
        const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
        const { FullName, Email, Password, Phone } = body;

        const user = await usersService.createUser({
            FullName,
            Email,
            Password,
            Phone
        }, req.user);

        res.status(201).json({
            success: true,
            message: "User created successfully",
            user: user
        });

    } catch (error) {
        console.error("Create User Error:", error.message);

        res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Failed to create user"
        });
    }
};

// =====================================
// Get User By Name
// =====================================
const getUserByName = async (req, res) => {
    try {
        const { name } = req.query;

        const users = await usersService.getUserByName(name, req.user);

        res.status(200).json({
            success: true,
            count: users.length,
            users: users
        });

    } catch (error) {
        console.error("Get User By Name Error:", error.message);

        res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Failed to search users"
        });
    }
};

// =====================================
// Get User By Email
// =====================================
const getUserByEmail = async (req, res) => {
    try {
        const { email } = req.query;

        const users = await usersService.getUserByEmail(email, req.user);

        res.status(200).json({
            success: true,
            count: users.length,
            users: users
        });

    } catch (error) {
        console.error("Get User By Email Error:", error.message);

        res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Failed to search users"
        });
    }
};

// =====================================
// Get Current Authenticated User
// =====================================
const getMyProfile = async (req, res) => {
    try {
        const user = await usersService.getMyProfile(req.user);
        return res.status(200).json({ success: true, user });
    } catch (error) {
        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode ? error.message : "Failed to retrieve your profile"
        });
    }
};

// =====================================
// Get User By ID
// =====================================
const getUserById = async (req, res) => {
    try {
        const { id } = req.params;

        const user = await usersService.getUserById(id, req.user);

        res.status(200).json({
            success: true,
            user: user
        });

    } catch (error) {
        console.error("Get User By ID Error:", error.message);

        res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Failed to retrieve user"
        });
    }
};

// =====================================
// Get Users By Role
// =====================================
const getUsersByRole = async (req, res) => {
    try {
        const { roleKey } = req.params;

        const users = await usersService.getUsersByRole(roleKey, req.user);

        res.status(200).json({
            success: true,
            count: users.length,
            users: users
        });

    } catch (error) {
        console.error("Get Users By Role Error:", error.message);

        res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Failed to retrieve users by role"
        });
    }
};

// =====================================
// Update User
// =====================================
const updateUser = async (req, res) => {
    try {
        const { id } = req.params;

        const user = await usersService.updateUser(
            id,
            req.body,
            req.user
        );

        res.status(200).json({
            success: true,
            message: "User updated successfully",
            user: user
        });

    } catch (error) {
        console.error("Update User Error:", error.message);

        res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Failed to update user"
        });
    }
};

// =====================================
// Delete User
// =====================================
const deleteUser = async (req, res) => {
    try {
        const { id } = req.params;

        await usersService.deleteUser(id, req.user);

        res.status(200).json({
            success: true,
            message: "User deactivated successfully"
        });

    } catch (error) {
        console.error("Delete User Error:", error.message);

        res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Failed to delete user"
        });
    }
};

// =====================================
// Export Controllers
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

