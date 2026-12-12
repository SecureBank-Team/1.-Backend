
const prisma = require("../../../config/prisma");
const { Prisma } = require("@prisma/client");
const { assertAccess } = require("../roles/authorization.guard");
const { isAdmin, getRoleKey } = require("../roles/authorization.policy");
const { ROLE_KEYS } = require("../roles/role-keys");
const { AUDIT_ACTIONS, writeAuditLog } = require("../audit-logs/audit-log.writer");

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
const validateRequester = (principal) => {
    const userId = Number(principal?.UserID);
    if (!Number.isSafeInteger(userId) || userId <= 0 || !getRoleKey(principal)) {
        throw createError("Invalid authenticated user information", 401);
    }
    return { userId, roleKey: getRoleKey(principal) };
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
const checkAccountOwnership = (account, principal, permission, operation, action) => {
    assertAccess(principal, {
        permission,
        operation,
        action,
        ownerUserId: account?.UserID
    });
};

const findAccountForPrincipal = (tx, accountId, principal) => isAdmin(principal)
    ? tx.accounts.findUnique({ where: { AccountID: accountId } })
    : tx.accounts.findFirst({ where: { AccountID: accountId, UserID: principal.UserID } });

// =====================================
// Deposit Service
// =====================================
const deposit = async (
    accountId,
    amount,
    description,
    principal
) => {

    const requester = validateRequester(principal);
    assertAccess(principal, { operation: "transactions:deposit", action: "deposit", permission: "MakeDeposit" });
    const normalizedAccountId = validateAccountId(accountId);
    const depositAmount = validateAmount(amount, "deposit");

    return await prisma.$transaction(async (tx) => {

        // 1. Find account
        const account = await findAccountForPrincipal(tx, normalizedAccountId, principal);

        if (!account) {
            throw createError("Account not found", 404);
        }

        // 2. Check ownership and role
        checkAccountOwnership(
            account,
            principal,
            "MakeDeposit", "transactions:deposit", "deposit"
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

        // 7. Audit entry inside the same transaction as the money movement
        await writeAuditLog(tx, {
            userId: requester.userId,
            actionType: AUDIT_ACTIONS.DEPOSIT,
            tableName: "Transactions",
            recordId: transaction.TransactionID,
            details: `Deposit of ${depositAmount.toString()} to account ${normalizedAccountId.toString()}`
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
// Withdrawal Service
// =====================================
const withdraw = async (
    accountId,
    amount,
    description,
    principal
) => {

    const requester = validateRequester(principal);
    assertAccess(principal, { operation: "transactions:withdraw", action: "withdraw", permission: "MakeWithdrawal" });
    const normalizedAccountId = validateAccountId(accountId);
    const withdrawalAmount = validateAmount(amount, "withdrawal");

    return await prisma.$transaction(async (tx) => {

        // 1. Find account
        const account = await findAccountForPrincipal(tx, normalizedAccountId, principal);

        if (!account) {
            throw createError("Account not found", 404);
        }

        // 2. Check ownership and role
        checkAccountOwnership(
            account,
            principal,
            "MakeWithdrawal", "transactions:withdraw", "withdraw"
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

        // 8. Audit entry inside the same transaction as the money movement
        await writeAuditLog(tx, {
            userId: requester.userId,
            actionType: AUDIT_ACTIONS.WITHDRAWAL,
            tableName: "Transactions",
            recordId: transaction.TransactionID,
            details: `Withdrawal of ${withdrawalAmount.toString()} from account ${normalizedAccountId.toString()}`
        });

        // 9. Get updated account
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
    principal
) => {

    const requester = validateRequester(principal);
    assertAccess(principal, { operation: "transactions:transfer", action: "transfer", permission: "MakeTransfer" });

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
        const sender = await findAccountForPrincipal(tx, normalizedFromAccountId, principal);

        if (!sender) {
            throw createError("Sender account not found", 404);
        }

        // 4. Check sender ownership
        checkAccountOwnership(
            sender,
            principal,
            "MakeTransfer", "transactions:transfer", "transfer"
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

        // 14. Audit entry inside the same transaction as the money movement
        await writeAuditLog(tx, {
            userId: requester.userId,
            actionType: AUDIT_ACTIONS.TRANSFER,
            tableName: "Transactions",
            recordId: transaction.TransactionID,
            details: `Transfer of ${transferAmount.toString()} from account ${normalizedFromAccountId.toString()} to account ${normalizedToAccountId.toString()}`
        });

        // 15. Re-read both accounts with an explicit field allowlist.
        // The recipient's balance and UserID must never leave this response:
        // the sender only needs to know which account was credited.
        const updatedSender = await tx.accounts.findUnique({
            where: {
                AccountID: normalizedFromAccountId
            },
            select: {
                AccountID: true,
                AccountNumber: true,
                Balance: true,
                CurrencyCode: true,
                AccountStatus: true
            }
        });

        const updatedReceiver = await tx.accounts.findUnique({
            where: {
                AccountID: normalizedToAccountId
            },
            select: {
                AccountID: true,
                AccountNumber: true,
                AccountStatus: true
            }
        });

        // 16. Build the response from an explicit allowlist
        return {
            sender: updatedSender,
            receiver: updatedReceiver,
            transaction: {
                TransactionID: transaction.TransactionID,
                ReferenceNumber: transaction.ReferenceNumber,
                TransactionType: transaction.TransactionType,
                TransactionStatus: transaction.TransactionStatus,
                Amount: transaction.Amount,
                Description: transaction.Description,
                CreatedAt: transaction.CreatedAt
            }
        };
    });
};

// =====================================
// Get Transactions Service
// =====================================
const getTransactions = async (principal) => {

    const requester = validateRequester(principal);
    assertAccess(principal, { operation: "transactions:list", action: "list", permission: "ViewTransactions" });

    let whereCondition = {};

    // Customer can only see transactions related to their accounts
    if (requester.roleKey === ROLE_KEYS.CUSTOMER) {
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

    // Admin and Auditor can see all transactions; Customer queries are owner-filtered.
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
    principal
) => {

    const requester = validateRequester(principal);
    assertAccess(principal, { operation: "transactions:get", action: "read", permission: "ViewTransactions" });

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
    if (requester.roleKey === ROLE_KEYS.CUSTOMER) {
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
