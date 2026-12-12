
const express = require("express");
const router = express.Router();

const accountTypesController =
    require("./account-types.controller");

const { authenticateToken } =
    require("../auth/auth.middleware");

const { authorizeOperation } =
    require("../roles/roles.middleware");

// =====================================
// Get All Account Types
// =====================================
router.get(
    "/",
    authenticateToken,
    authorizeOperation({ operation: "account-types:list", action: "list", permission: "ViewAccounts" }),
    accountTypesController.getAllAccountTypes
);

// =====================================
// Get Account Type By ID
// =====================================
router.get(
    "/:id",
    authenticateToken,
    authorizeOperation({ operation: "account-types:get", action: "read", permission: "ViewAccounts" }),
    accountTypesController.getAccountTypeById
);

// =====================================
// Create Account Type
// =====================================
router.post(
    "/",
    authenticateToken,
    authorizeOperation({ operation: "account-types:create", action: "create", permission: "ManageAccountTypes" }),
    accountTypesController.createAccountType
);

// =====================================
// Update Account Type
// =====================================
router.put(
    "/:id",
    authenticateToken,
    authorizeOperation({ operation: "account-types:update", action: "update", permission: "ManageAccountTypes" }),
    accountTypesController.updateAccountType
);

// =====================================
// Deactivate Account Type
// =====================================
router.patch(
    "/:id/deactivate",
    authenticateToken,
    authorizeOperation({ operation: "account-types:deactivate", action: "deactivate", permission: "ManageAccountTypes" }),
    accountTypesController.deactivateAccountType
);

// =====================================
// Activate Account Type
// =====================================
router.patch(
    "/:id/activate",
    authenticateToken,
    authorizeOperation({ operation: "account-types:activate", action: "activate", permission: "ManageAccountTypes" }),
    accountTypesController.activateAccountType
);

module.exports = router;
