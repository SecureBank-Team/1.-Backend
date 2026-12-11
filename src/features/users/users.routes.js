
const express = require("express");
const router = express.Router();

const {
    getAllUsers,
    createUser,
    getUserByName,
    getUserByEmail,
    getUserById,
    getUsersByRole,
    updateUser,
    deleteUser
} = require("./users.controller");

const { authenticateToken } = require("../auth/auth.middleware");
const { authorizePermission } = require("../roles/roles.middleware");

// =====================================
// GET All Users
// =====================================
router.get(
    "/",
    authenticateToken,
    authorizePermission("ManageUsers"),
    getAllUsers
);

// =====================================
// POST Create User
// =====================================
router.post(
    "/",
    authenticateToken,
    authorizePermission("ManageUsers"),
    createUser
);

// =====================================
// GET Search Users
// =====================================
router.get(
    "/search",
    authenticateToken,
    authorizePermission("ManageUsers"),
    getUserByName
);

// =====================================
// GET User By Email
// =====================================
router.get(
    "/search/email",
    authenticateToken,
    authorizePermission("ManageUsers"),
    getUserByEmail
);

// =====================================
// GET User By ID
// =====================================
router.get(
    "/:id",
    authenticateToken,
    authorizePermission("ManageUsers"),
    getUserById
);

// =====================================
// GET Users By Role
// =====================================
router.get(
    "/role/:roleId",
    authenticateToken,
    authorizePermission("ManageUsers"),
    getUsersByRole
);

// =====================================
// PUT Update User
// =====================================
router.put(
    "/:id",
    authenticateToken,
    authorizePermission("ManageUsers"),
    updateUser
);

// =====================================
// DELETE User
// =====================================
router.delete(
    "/:id",
    authenticateToken,
    authorizePermission("ManageUsers"),
    deleteUser
);

module.exports = router;

