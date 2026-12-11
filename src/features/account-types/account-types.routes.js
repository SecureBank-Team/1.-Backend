
const express = require("express");
const router = express.Router();

const accountTypesController =
    require("./account-types.controller");

const { authenticateToken } =
    require("../auth/auth.middleware");

const { authorizePermission } =
    require("../roles/roles.middleware");

// =====================================
// Get All Account Types
// =====================================
router.get(
    "/",
    authenticateToken,
    authorizePermission("ViewAccounts"),
    accountTypesController.getAllAccountTypes
);

// =====================================
// Get Account Type By ID
// =====================================
router.get(
    "/:id",
    authenticateToken,
    authorizePermission("ViewAccounts"),
    accountTypesController.getAccountTypeById
);

// =====================================
// Create Account Type
// =====================================
router.post(
    "/",
    authenticateToken,
    authorizePermission("ManageAccountTypes"),
    accountTypesController.createAccountType
);

// =====================================
// Update Account Type
// =====================================
router.put(
    "/:id",
    authenticateToken,
    authorizePermission("ManageAccountTypes"),
    accountTypesController.updateAccountType
);

// =====================================
// Deactivate Account Type
// =====================================
router.patch(
    "/:id/deactivate",
    authenticateToken,
    authorizePermission("ManageAccountTypes"),
    accountTypesController.deactivateAccountType
);

// =====================================
// Activate Account Type
// =====================================
router.patch(
    "/:id/activate",
    authenticateToken,
    authorizePermission("ManageAccountTypes"),
    accountTypesController.activateAccountType
);

module.exports = router;
