
const express = require("express");
const router = express.Router();

const accountsController = require("./accounts.controller");

const { authenticateToken } = require("../auth/auth.middleware");
const { authorizeOperation } = require("../roles/roles.middleware");

// Get My Accounts
router.get(
    "/my",
    authenticateToken,
    authorizeOperation({ operation: "accounts:list", action: "list", permission: "ViewAccounts" }),
    accountsController.getMyAccounts
);

// Get All Accounts
router.get(
    "/",
    authenticateToken,
    authorizeOperation({ operation: "accounts:list", action: "list", permission: "ViewAccounts" }),
    accountsController.getAllAccounts
);

// Get Account By ID
router.get(
    "/:id",
    authenticateToken,
    authorizeOperation({ operation: "accounts:get", action: "read", permission: "ViewAccounts" }),
    accountsController.getAccountById
);

// Create Account
router.post(
    "/",
    authenticateToken,
    authorizeOperation({ operation: "accounts:create", action: "create", permission: "CreateAccount" }),
    accountsController.createAccount
);

// Update Account
router.put(
    "/:id",
    authenticateToken,
    authorizeOperation({ operation: "accounts:update", action: "update", permission: "UpdateAccount" }),
    accountsController.updateAccount
);

// Close Account - Admin Only
router.delete(
    "/:id",
    authenticateToken,
    authorizeOperation({ operation: "accounts:close", action: "close-account", permission: "CloseAccount" }),
    accountsController.deleteAccount
);

// Freeze Account
router.patch(
    "/:id/freeze",
    authenticateToken,
    authorizeOperation({ operation: "accounts:freeze", action: "freeze-account", permission: "FreezeAccount" }),
    accountsController.freezeAccount
);

// Unfreeze Account
router.patch(
    "/:id/unfreeze",
    authenticateToken,
    authorizeOperation({ operation: "accounts:unfreeze", action: "unfreeze-account", permission: "FreezeAccount" }),
    accountsController.unfreezeAccount
);

module.exports = router;
