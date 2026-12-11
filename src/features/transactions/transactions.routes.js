
const express = require("express");
const router = express.Router();

const { authenticateToken } = require("../auth/auth.middleware");
const { authorizePermission } = require("../roles/roles.middleware");

const {
    depositController,
    withdrawController,
    transferController,
    getTransactionsController,
    getTransactionByIdController
} = require("./transactions.controller");

// Deposit
router.post(
    "/deposit",
    authenticateToken,
    authorizePermission("MakeDeposit"),
    depositController
);

// Withdrawal
router.post(
    "/withdraw",
    authenticateToken,
    authorizePermission("MakeWithdrawal"),
    withdrawController
);

// Transfer Route
router.post(
    "/transfer",
    authenticateToken,
    authorizePermission("MakeTransfer"),
    transferController
);

// Get Transactions History
router.get(
    "/history",
    authenticateToken,
    authorizePermission("ViewTransactions"),
    getTransactionsController
);


// Get Transaction By ID
router.get(
    "/:id",
    authenticateToken,
    authorizePermission("ViewTransactions"),
    getTransactionByIdController
);

module.exports = router;

