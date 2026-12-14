
const express = require("express");
const router = express.Router();

const {
    getAllUsers,
    createUser,
    getUserByName,
    getUserByEmail,
    getMyProfile,
    getUserById,
    getUsersByRole,
    updateUser,
    deleteUser
} = require("./users.controller");

const { authenticateToken } = require("../auth/auth.middleware");
const { authorizeOperation } = require("../roles/roles.middleware");

// =====================================
// GET All Users
// =====================================
router.get(
    "/",
    authenticateToken,
    authorizeOperation({ operation: "users:list", action: "list", permission: "ManageUsers" }),
    getAllUsers
);

// =====================================
// POST Create User
// =====================================
router.post(
    "/",
    authenticateToken,
    authorizeOperation({ operation: "users:create", action: "create", permission: "ManageUsers" }),
    createUser
);

// =====================================
// GET Search Users
// =====================================
router.get(
    "/search",
    authenticateToken,
    authorizeOperation({ operation: "users:search-by-name", action: "read", permission: "ManageUsers" }),
    getUserByName
);

// =====================================
// GET User By Email
// =====================================
router.get(
    "/search/email",
    authenticateToken,
    authorizeOperation({ operation: "users:search-by-email", action: "read", permission: "ManageUsers" }),
    getUserByEmail
);

// =====================================
// GET Current Authenticated User
// =====================================
router.get("/me", authenticateToken, getMyProfile);

// =====================================
// GET User By ID
// =====================================
router.get(
    "/:id",
    authenticateToken,
    authorizeOperation({ operation: "users:get-by-id", action: "read", permission: "ManageUsers" }),
    getUserById
);

// =====================================
// GET Users By Role
// =====================================
router.get(
    "/role/:roleKey",
    authenticateToken,
    authorizeOperation({ operation: "users:list-by-role", action: "read", permission: "ManageUsers" }),
    getUsersByRole
);

// =====================================
// PUT Update User
// =====================================
router.put(
    "/:id",
    authenticateToken,
    authorizeOperation({ operation: "users:update", action: "update", permission: "ManageUsers" }),
    updateUser
);

// =====================================
// DELETE User
// =====================================
router.delete(
    "/:id",
    authenticateToken,
    authorizeOperation({ operation: "users:delete", action: "delete", permission: "ManageUsers" }),
    deleteUser
);

module.exports = router;

