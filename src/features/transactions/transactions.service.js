
const prisma = require("../../../config/prisma");
const { Prisma } = require("@prisma/client");

// =====================================
// Helper: Create Error
// =====================================
const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// =====================================
// Helper: Validate Requester
// =====================================
const validateRequester = (userId, roleId, allowedRoles = [1, 2, 3]) => {
    const normalizedUserId = Number(userId);
    const normalizedRoleId = Number(roleId);

    if (
        !Number.isSafeInteger(normalizedUserId) ||
        normalizedUserId <= 0 ||
        !Number.isInteger(normalizedRoleId)
    ) {
        throw createError("Invalid authenticated user information", 401);
    }

    if (!allowedRoles.includes(normalizedRoleId)) {
        throw createError("You are not allowed to perform this action", 403);
    }

    return {
        userId: normalizedUserId,
        roleId: normalizedRoleId
    };
};

// =====================================
// Helper: Validate Account ID
// =====================================
const validateAccountId = (accountId) => {
    if (
        accountId === undefined ||
        accountId === null ||
        !/^[1-9]\d*$/.test(String(accountId))
    ) {
        throw createError("Invalid account ID", 400);
    }

    try {
        return BigInt(accountId);
    } catch {
        throw createError("Invalid account ID", 400);
    }
};

// =====================================
// Helper: Validate Amount
// =====================================
const validateAmount = (amount, operation) => {
    const amountString = String(amount);

    if (!/^\d+(\.\d{1,4})?$/.test(amountString)) {
        throw createError(`Invalid ${operation} amount`, 400);
    }

    const normalizedAmount = new Prisma.Decimal(amountString);

    if (normalizedAmount.lessThanOrEqualTo(0)) {
        throw createError(
            `${operation.charAt(0).toUpperCase() + operation.slice(1)} amount must be greater than zero`,
            400
        );
    }

    return normalizedAmount;
};

// =====================================
// Helper: Check Account Ownership
// =====================================
const checkAccountOwnership = (account, userId, roleId) => {

    if (![1, 2, 3].includes(Number(roleId))) {
        throw createError(
            "You are not allowed to access this account",
            403
        );
    }

    // Customer can only access their own account
    if (
        Number(roleId) === 3 &&
        Number(account.UserID) !== Number(userId)
    ) {
        throw createError(
            "You are not allowed to access this account",
            403
        );
    }
};

// =====================================
// Deposit Service
// =====================================
const deposit = async (
    accountId,
    amount,
    description,
    userId,
    roleId
) => {

    const requester = validateRequester(userId, roleId, [1, 2, 3]);
    const normalizedAccountId = validateAccountId(accountId);
    const depositAmount = validateAmount(amount, "deposit");

    return await prisma.$transaction(async (tx) => {

        // 1. Find account
        const account = await tx.accounts.findUnique({
            where: {
                AccountID: normalizedAccountId
            }
        });

        if (!account) {
            throw createError("Account not found", 404);
        }

        // 2. Check ownership and role
        checkAccountOwnership(
            account,
            requester.userId,
            requester.roleId
        );

        // 3. Check account status
        if (account.AccountStatus !== "Active") {
            throw createError("Account is not active", 409);
        }

        // 4. Update balance only if account is still active
        const updateResult = await tx.accounts.updateMany({
            where: {
                AccountID: normalizedAccountId,
                AccountStatus: "Active"
            },
            data: {
                Balance: {
                    increment: depositAmount
                }
            }
        });

        if (updateResult.count !== 1) {
            throw createError("Account is not active", 409);
        }

        // 5. Create transaction
        const transaction = await tx.transactions.create({
            data: {
                ToAccountID: normalizedAccountId,
                TransactionType: "Deposit",
                Amount: depositAmount,
                Description: description || "Account Deposit"
            }
        });

        // 6. Create ledger entry
        await tx.transactionLedger.create({
            data: {
                TransactionID: transaction.TransactionID,
                AccountID: normalizedAccountId,
                EntryType: "Credit",
                Amount: depositAmount
            }
        });

        // 7. Get updated account
        const updatedAccount = await tx.accounts.findUnique({
            where: {
                AccountID: normalizedAccountId
            }
        });

        return {
            account: updatedAccount,
            transaction
        };
    });
};

// =====================================
// Withdrawal Service
// =====================================
const withdraw = async (
    accountId,
    amount,
    description,
    userId,
    roleId
) => {

    const requester = validateRequester(userId, roleId, [1, 2, 3]);
    const normalizedAccountId = validateAccountId(accountId);
    const withdrawalAmount = validateAmount(amount, "withdrawal");

    return await prisma.$transaction(async (tx) => {

        // 1. Find account
        const account = await tx.accounts.findUnique({
            where: {
                AccountID: normalizedAccountId
            }
        });

        if (!account) {
            throw createError("Account not found", 404);
        }

        // 2. Check ownership and role
        checkAccountOwnership(
            account,
            requester.userId,
            requester.roleId
        );

        // 3. Check account status
        if (account.AccountStatus !== "Active") {
            throw createError("Account is not active", 409);
        }

        // 4. Check balance
        if (
            new Prisma.Decimal(account.Balance)
                .lessThan(withdrawalAmount)
        ) {
            throw createError("Insufficient balance", 409);
        }

        // 5. Atomically deduct balance
        // The balance condition prevents concurrent overdrafts
        const updateResult = await tx.accounts.updateMany({
            where: {
                AccountID: normalizedAccountId,
                AccountStatus: "Active",
                Balance: {
                    gte: withdrawalAmount
                }
            },
            data: {
                Balance: {
                    decrement: withdrawalAmount
                }
            }
        });

        if (updateResult.count !== 1) {
            throw createError(
                "Insufficient balance or account is not active",
                409
            );
        }

        // 6. Create transaction
        const transaction = await tx.transactions.create({
            data: {
                FromAccountID: normalizedAccountId,
                TransactionType: "Withdrawal",
                Amount: withdrawalAmount,
                Description: description || "Account Withdrawal"
            }
        });

        // 7. Create ledger entry
        await tx.transactionLedger.create({
            data: {
                TransactionID: transaction.TransactionID,
                AccountID: normalizedAccountId,
                EntryType: "Debit",
                Amount: withdrawalAmount
            }
        });

        // 8. Get updated account
        const updatedAccount = await tx.accounts.findUnique({
            where: {
                AccountID: normalizedAccountId
            }
        });

        return {
            account: updatedAccount,
            transaction
        };
    });
};

// =====================================
// Transfer Service
// =====================================
const transfer = async (
    fromAccountId,
    toAccountId,
    amount,
    description,
    userId,
    roleId
) => {

    // Only Admin and Customer can transfer
    const requester = validateRequester(userId, roleId, [1, 3]);

    // 1. Validate account IDs
    const normalizedFromAccountId = validateAccountId(fromAccountId);
    const normalizedToAccountId = validateAccountId(toAccountId);

    if (normalizedFromAccountId === normalizedToAccountId) {
        throw createError(
            "Cannot transfer to the same account",
            400
        );
    }

    // 2. Validate amount
    const transferAmount = validateAmount(amount, "transfer");

    return await prisma.$transaction(async (tx) => {

        // 3. Find sender
        const sender = await tx.accounts.findUnique({
            where: {
                AccountID: normalizedFromAccountId
            }
        });

        if (!sender) {
            throw createError("Sender account not found", 404);
        }

        // 4. Check sender ownership
        checkAccountOwnership(
            sender,
            requester.userId,
            requester.roleId
        );

        // 5. Find receiver
        const receiver = await tx.accounts.findUnique({
            where: {
                AccountID: normalizedToAccountId
            }
        });

        if (!receiver) {
            throw createError("Receiver account not found", 404);
        }

        // 6. Check account status
        if (
            sender.AccountStatus !== "Active" ||
            receiver.AccountStatus !== "Active"
        ) {
            throw createError(
                "Both accounts must be active",
                409
            );
        }

        // 7. Check currency
        if (sender.CurrencyCode !== receiver.CurrencyCode) {
            throw createError("Currency mismatch", 400);
        }

        // 8. Check balance
        if (
            new Prisma.Decimal(sender.Balance)
                .lessThan(transferAmount)
        ) {
            throw createError("Insufficient balance", 409);
        }

        // 9. Deduct from sender atomically
        const senderUpdate = await tx.accounts.updateMany({
            where: {
                AccountID: normalizedFromAccountId,
                AccountStatus: "Active",
                Balance: {
                    gte: transferAmount
                }
            },
            data: {
                Balance: {
                    decrement: transferAmount
                }
            }
        });

        if (senderUpdate.count !== 1) {
            throw createError(
                "Insufficient balance or sender account is not active",
                409
            );
        }

        // 10. Add to receiver only if still active
        const receiverUpdate = await tx.accounts.updateMany({
            where: {
                AccountID: normalizedToAccountId,
                AccountStatus: "Active"
            },
            data: {
                Balance: {
                    increment: transferAmount
                }
            }
        });

        if (receiverUpdate.count !== 1) {
            throw createError(
                "Receiver account is not active",
                409
            );
        }

        // 11. Create transaction
        const transaction = await tx.transactions.create({
            data: {
                FromAccountID: normalizedFromAccountId,
                ToAccountID: normalizedToAccountId,
                TransactionType: "Transfer",
                Amount: transferAmount,
                Description: description || "Account Transfer"
            }
        });

        // 12. Sender ledger entry
        await tx.transactionLedger.create({
            data: {
                TransactionID: transaction.TransactionID,
                AccountID: normalizedFromAccountId,
                EntryType: "Debit",
                Amount: transferAmount
            }
        });

        // 13. Receiver ledger entry
        await tx.transactionLedger.create({
            data: {
                TransactionID: transaction.TransactionID,
                AccountID: normalizedToAccountId,
                EntryType: "Credit",
                Amount: transferAmount
            }
        });

        // 14. Get updated accounts
        const updatedSender = await tx.accounts.findUnique({
            where: {
                AccountID: normalizedFromAccountId
            }
        });

        const updatedReceiver = await tx.accounts.findUnique({
            where: {
                AccountID: normalizedToAccountId
            }
        });

        return {
            sender: updatedSender,
            receiver: updatedReceiver,
            transaction
        };
    });
};

// =====================================
// Get Transactions Service
// =====================================
const getTransactions = async (userId, roleId) => {

    const requester = validateRequester(userId, roleId, [1, 2, 3]);

    let whereCondition = {};

    // Customer can only see transactions related to their accounts
    if (requester.roleId === 3) {
        whereCondition = {
            OR: [
                {
                    Accounts_Transactions_FromAccountIDToAccounts: {
                        is: {
                            UserID: requester.userId
                        }
                    }
                },
                {
                    Accounts_Transactions_ToAccountIDToAccounts: {
                        is: {
                            UserID: requester.userId
                        }
                    }
                }
            ]
        };
    }

    // Admin and Employee can see all transactions
    return await prisma.transactions.findMany({
        where: whereCondition,

        include: {
            Accounts_Transactions_FromAccountIDToAccounts: {
                select: {
                    AccountID: true,
                    AccountNumber: true,
                    UserID: true
                }
            },

            Accounts_Transactions_ToAccountIDToAccounts: {
                select: {
                    AccountID: true,
                    AccountNumber: true,
                    UserID: true
                }
            }
        },

        orderBy: {
            CreatedAt: "desc"
        }
    });
};

// =====================================
// Get Transaction By ID Service
// =====================================
const getTransactionById = async (
    transactionId,
    userId,
    roleId
) => {

    const requester = validateRequester(userId, roleId, [1, 2, 3]);

    // 1. Validate transaction ID
    if (
        transactionId === undefined ||
        transactionId === null ||
        !/^[1-9]\d*$/.test(String(transactionId))
    ) {
        throw createError("Invalid transaction ID", 400);
    }

    let normalizedTransactionId;

    try {
        normalizedTransactionId = BigInt(transactionId);
    } catch {
        throw createError("Invalid transaction ID", 400);
    }

    let whereCondition = {
        TransactionID: normalizedTransactionId
    };

    // Customer can only access transactions related to their accounts
    if (requester.roleId === 3) {
        whereCondition = {
            AND: [
                {
                    TransactionID: normalizedTransactionId
                },
                {
                    OR: [
                        {
                            Accounts_Transactions_FromAccountIDToAccounts: {
                                is: {
                                    UserID: requester.userId
                                }
                            }
                        },
                        {
                            Accounts_Transactions_ToAccountIDToAccounts: {
                                is: {
                                    UserID: requester.userId
                                }
                            }
                        }
                    ]
                }
            ]
        };
    }

    const transaction = await prisma.transactions.findFirst({
        where: whereCondition,

        include: {
            Accounts_Transactions_FromAccountIDToAccounts: {
                select: {
                    AccountID: true,
                    AccountNumber: true,
                    UserID: true
                }
            },

            Accounts_Transactions_ToAccountIDToAccounts: {
                select: {
                    AccountID: true,
                    AccountNumber: true,
                    UserID: true
                }
            }
        }
    });

    if (!transaction) {
        throw createError("Transaction not found", 404);
    }

    return transaction;
};

// =====================================
// Export Services
// =====================================
module.exports = {
    deposit,
    withdraw,
    transfer,
    getTransactions,
    getTransactionById
};
