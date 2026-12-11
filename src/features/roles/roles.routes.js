
const express = require("express");
const router = express.Router();

const rolesController = require("./roles.controller");

const { authenticateToken } = require("../auth/auth.middleware");
const { authorizePermission } = require("./roles.middleware");

// Get all roles
router.get(
    "/",
    authenticateToken,
    authorizePermission("ManageRoles"),
    rolesController.getAllRoles
);

// Get role by name
router.get(
    "/name/:name",
    authenticateToken,
    authorizePermission("ManageRoles"),
    rolesController.getRoleByName
);

// Get role by ID
router.get(
    "/:id",
    authenticateToken,
    authorizePermission("ManageRoles"),
    rolesController.getRoleById
);

// Create role
router.post(
    "/",
    authenticateToken,
    authorizePermission("ManageRoles"),
    rolesController.createRole
);

// Update role
router.put(
    "/:id",
    authenticateToken,
    authorizePermission("ManageRoles"),
    rolesController.updateRole
);

// Delete role
router.delete(
    "/:id",
    authenticateToken,
    authorizePermission("ManageRoles"),
    rolesController.deleteRole
);

module.exports = router;
