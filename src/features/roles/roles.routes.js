
const express = require("express");
const router = express.Router();

const rolesController = require("./roles.controller");

const { authenticateToken } = require("../auth/auth.middleware");
const { authorizeOperation, authorizeAdmin } = require("./roles.middleware");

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
    authorizeAdmin(),
    rolesController.createRole
);

// Update role
router.put(
    "/:id",
    authenticateToken,
    authorizeAdmin(),
    rolesController.updateRole
);

// Delete role
router.delete(
    "/:id",
    authenticateToken,
    authorizeAdmin(),
    rolesController.deleteRole
);

module.exports = router;
