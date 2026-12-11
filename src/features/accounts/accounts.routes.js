
const express = require("express");
const router = express.Router();

const accountsController = require("./accounts.controller");

const { authenticateToken } = require("../auth/auth.middleware");
const { authorizePermission } = require("../roles/roles.middleware");

// Get My Accounts
router.get(
    "/my",
    authenticateToken,
    authorizePermission("ViewAccounts"),
    accountsController.getMyAccounts
);

// Get All Accounts
router.get(
    "/",
    authenticateToken,
    authorizePermission("ViewAccounts"),
    accountsController.getAllAccounts
);

// Get Account By ID
router.get(
    "/:id",
    authenticateToken,
    authorizePermission("ViewAccounts"),
    accountsController.getAccountById
);

// Create Account
router.post(
    "/",
    authenticateToken,
    authorizePermission("CreateAccount"),
    accountsController.createAccount
);

// Update Account
router.put(
    "/:id",
    authenticateToken,
    authorizePermission("UpdateAccount"),
    accountsController.updateAccount
);

// Close Account - Admin Only
router.delete(
    "/:id",
    authenticateToken,
    authorizePermission("CloseAccount"),
    accountsController.deleteAccount
);

// Freeze Account
router.patch(
    "/:id/freeze",
    authenticateToken,
    authorizePermission("FreezeAccount"),
    accountsController.freezeAccount
);

// Unfreeze Account
router.patch(
    "/:id/unfreeze",
    authenticateToken,
    authorizePermission("FreezeAccount"),
    accountsController.unfreezeAccount
);

module.exports = router;
