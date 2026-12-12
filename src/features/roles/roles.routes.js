
const express = require("express");
const router = express.Router();

const rolesController = require("./roles.controller");

const { authenticateToken } = require("../auth/auth.middleware");
const { authorizeOperation, denyRoleMutation } = require("./roles.middleware");

// Get all roles
router.get(
    "/",
    authenticateToken,
    authorizeOperation({ operation: "roles:list", action: "read", permission: "ManageRoles" }),
    rolesController.getAllRoles
);

// Get role by name
router.get(
    "/name/:name",
    authenticateToken,
    authorizeOperation({ operation: "roles:get-by-name", action: "read", permission: "ManageRoles" }),
    rolesController.getRoleByName
);

// Get role by ID
router.get(
    "/:id",
    authenticateToken,
    authorizeOperation({ operation: "roles:get-by-id", action: "read", permission: "ManageRoles" }),
    rolesController.getRoleById
);

// Create role
router.post(
    "/",
    authenticateToken,
    denyRoleMutation
);

// Update role
router.put(
    "/:id",
    authenticateToken,
    denyRoleMutation
);

// Delete role
router.delete(
    "/:id",
    authenticateToken,
    denyRoleMutation
);

module.exports = router;
