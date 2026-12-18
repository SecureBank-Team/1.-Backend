
const {
    deposit,
    withdraw,
    transfer,
    getTransactions,
    getTransactionById
} = require("./transactions.service");

const { serializeData } = require("../../utils/serialize");
const { logRequestError } = require("../../utils/request-context");

// =====================================
// Helper: Handle Controller Errors
// =====================================
const handleError = (res, error, operation) => {
    const statusCode = error.statusCode || 500;

    if (statusCode === 500) {
        logRequestError(`${operation} Error`, error);
    }

    return res.status(statusCode).json({
        success: false,
        message: statusCode === 500
            ? `Something went wrong while processing ${operation.toLowerCase()}`
            : error.message
    });
};

// =====================================
// Deposit Controller
// =====================================
const depositController = async (req, res) => {
    try {
        const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
        const { accountId, amount, description } = body;

        if (
            accountId === undefined ||
            accountId === null ||
            !/^[1-9]\d*$/.test(String(accountId))
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid account ID is required"
            });
        }

        if (amount === undefined || amount === null || amount === "") {
            return res.status(400).json({
                success: false,
                message: "Deposit amount is required"
            });
        }

        const result = await deposit(
            accountId,
            amount,
            description,
            req.user,
            req.get("Idempotency-Key")
        );

        return res.status(201).json({
            success: true,
            message: "Deposit completed successfully",
            data: serializeData(result)
        });

    } catch (error) {
        return handleError(res, error, "Deposit");
    }
};

// =====================================
// Withdrawal Controller
// =====================================
const withdrawController = async (req, res) => {
    try {
        const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
        const { accountId, amount, description } = body;

        if (
            accountId === undefined ||
            accountId === null ||
            !/^[1-9]\d*$/.test(String(accountId))
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid account ID is required"
            });
        }

        if (amount === undefined || amount === null || amount === "") {
            return res.status(400).json({
                success: false,
                message: "Withdrawal amount is required"
            });
        }

        const result = await withdraw(
            accountId,
            amount,
            description,
            req.user,
            req.get("Idempotency-Key")
        );

        return res.status(200).json({
            success: true,
            message: "Withdrawal completed successfully",
            data: serializeData(result)
        });

    } catch (error) {
        return handleError(res, error, "Withdrawal");
    }
};

// =====================================
// Transfer Controller
// =====================================
const transferController = async (req, res) => {
    try {
        const {
            fromAccountId,
            toAccountNumber,
            toAccountId,
            amount,
            description
        } = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};

        if (
            fromAccountId === undefined ||
            fromAccountId === null ||
            !/^[1-9]\d*$/.test(String(fromAccountId))
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid sender account ID is required"
            });
        }

        // Internal account IDs are no longer accepted as a transfer target:
        // customers address the recipient by account number.
        if (toAccountId !== undefined && toAccountNumber === undefined) {
            return res.status(400).json({
                success: false,
                message: "toAccountId is not accepted; send toAccountNumber instead"
            });
        }

        if (
            toAccountNumber === undefined ||
            toAccountNumber === null ||
            !/^\d{1,20}$/.test(String(toAccountNumber).trim())
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid receiver account number is required"
            });
        }

        if (amount === undefined || amount === null || amount === "") {
            return res.status(400).json({
                success: false,
                message: "Transfer amount is required"
            });
        }

        const result = await transfer(
            fromAccountId,
            String(toAccountNumber).trim(),
            amount,
            description,
            req.user,
            req.get("Idempotency-Key")
        );

        return res.status(200).json({
            success: true,
            message: "Transfer completed successfully",
            data: serializeData(result)
        });

    } catch (error) {
        return handleError(res, error, "Transfer");
    }
};

// =====================================
// Get Transactions Controller
// =====================================
const getTransactionsController = async (req, res) => {
    try {
        const { transactions, pagination } = await getTransactions(req.user, {
            page: req.query ? req.query.page : undefined,
            limit: req.query ? req.query.limit : undefined
        });

        return res.status(200).json({
            success: true,
            message: "Transactions retrieved successfully",
            count: transactions.length,
            pagination,
            data: serializeData(transactions)
        });

    } catch (error) {
        return handleError(res, error, "Get Transactions");
    }
};

// =====================================
// Get Transaction By ID Controller
// =====================================
const getTransactionByIdController = async (req, res) => {
    try {
        const transaction = await getTransactionById(
            req.params.id,
            req.user
        );

        return res.status(200).json({
            success: true,
            message: "Transaction retrieved successfully",
            data: serializeData(transaction)
        });

    } catch (error) {
        return handleError(res, error, "Get Transaction By ID");
    }
};

// =====================================
// Export Controllers
// =====================================
module.exports = {
    depositController,
    withdrawController,
    transferController,
    getTransactionsController,
    getTransactionByIdController
};
