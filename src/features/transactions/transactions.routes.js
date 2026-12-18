
const express = require("express");
const router = express.Router();

const { authenticateToken } = require("../auth/auth.middleware");
const { moneyMovementLimiter } = require("./transactions.limiter");
const { authorizeOperation } = require("../roles/roles.middleware");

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
    moneyMovementLimiter,
    authenticateToken,
    authorizeOperation({ operation: "transactions:deposit", action: "deposit", permission: "MakeDeposit" }),
    depositController
);

// Withdrawal
router.post(
    "/withdraw",
    moneyMovementLimiter,
    authenticateToken,
    authorizeOperation({ operation: "transactions:withdraw", action: "withdraw", permission: "MakeWithdrawal" }),
    withdrawController
);

// Transfer Route
router.post(
    "/transfer",
    moneyMovementLimiter,
    authenticateToken,
    authorizeOperation({ operation: "transactions:transfer", action: "transfer", permission: "MakeTransfer" }),
    transferController
);

// Get Transactions History
router.get(
    "/history",
    authenticateToken,
    authorizeOperation({ operation: "transactions:list", action: "list", permission: "ViewTransactions" }),
    getTransactionsController
);


// Get Transaction By ID
router.get(
    "/:id",
    authenticateToken,
    authorizeOperation({ operation: "transactions:get", action: "read", permission: "ViewTransactions" }),
    getTransactionByIdController
);

module.exports = router;

