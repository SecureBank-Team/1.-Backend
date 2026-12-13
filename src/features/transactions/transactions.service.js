
const prisma = require("../../../config/prisma");
const { Prisma } = require("@prisma/client");
const { assertAccess } = require("../roles/authorization.guard");
const { isAdmin, getRoleKey } = require("../roles/authorization.policy");
const { ROLE_KEYS } = require("../roles/role-keys");

const MAX_ACCOUNT_BALANCE = new Prisma.Decimal("999999999999999.9999");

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

    if (normalizedAmount.greaterThan("999999999999999.9999")) {
        throw createError(`${operation} amount exceeds the supported maximum`, 400);
    }

    return normalizedAmount;
};

const validateDescription = (description, fallback) => {
    if (description === undefined || description === null || description === "") return fallback;
    if (typeof description !== "string" || description.length > 255) {
        throw createError("Description must be text and cannot exceed 255 characters", 400);
    }
    return description.trim() || fallback;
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

// Financial audit rows are written inside the same Prisma transaction as the
// balance, transaction, and ledger changes. Any audit failure rolls everything back.
const writeFinancialAudit = async (tx, requester, actionType, transaction, details) => {
    await tx.auditLogs.create({
        data: {
            UserID: requester.userId,
            ActionType: actionType,
            TableName: "Transactions",
            RecordID: transaction.TransactionID,
            Details: JSON.stringify(details)
        }
    });
};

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
        if (new Prisma.Decimal(account.Balance).plus(depositAmount).greaterThan(MAX_ACCOUNT_BALANCE)) {
            throw createError("Deposit would exceed the maximum supported account balance", 409);
        }

        // 4. Update balance only if account is still active
        const updateResult = await tx.accounts.updateMany({
            where: {
                AccountID: normalizedAccountId,
                AccountStatus: "Active",
                Balance: { lte: MAX_ACCOUNT_BALANCE.minus(depositAmount) }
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
                Description: validateDescription(description, "Account Deposit")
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

        await writeFinancialAudit(tx, requester, "DEPOSIT", transaction, {
            AccountID: normalizedAccountId.toString(),
            Amount: depositAmount.toString()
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
                Description: validateDescription(description, "Account Withdrawal")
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

        await writeFinancialAudit(tx, requester, "WITHDRAWAL", transaction, {
            AccountID: normalizedAccountId.toString(),
            Amount: withdrawalAmount.toString()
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
        if (new Prisma.Decimal(receiver.Balance).plus(transferAmount).greaterThan(MAX_ACCOUNT_BALANCE)) {
            throw createError("Transfer would exceed the receiver's maximum supported account balance", 409);
        }

        // 8. Check balance
        if (
            new Prisma.Decimal(sender.Balance)
                .lessThan(transferAmount)
        ) {
            throw createError("Insufficient balance", 409);
        }

        // Acquire account update locks in ascending AccountID order. This
        // avoids opposite-direction transfers taking the same two row locks
        // in reverse order. The conditional debit still prevents overdrafts.
        const balanceUpdates = [
            {
                accountId: normalizedFromAccountId,
                kind: "debit",
                where: {
                    AccountID: normalizedFromAccountId,
                    AccountStatus: "Active",
                    Balance: { gte: transferAmount }
                },
                data: { Balance: { decrement: transferAmount } }
            },
            {
                accountId: normalizedToAccountId,
                kind: "credit",
                where: {
                    AccountID: normalizedToAccountId,
                    AccountStatus: "Active",
                    Balance: { lte: MAX_ACCOUNT_BALANCE.minus(transferAmount) }
                },
                data: { Balance: { increment: transferAmount } }
            }
        ].sort((left, right) => left.accountId < right.accountId ? -1 : 1);

        for (const update of balanceUpdates) {
            const result = await tx.accounts.updateMany({
                where: update.where,
                data: update.data
            });
            if (result.count !== 1) {
                throw createError(
                    update.kind === "debit"
                        ? "Insufficient balance or sender account is not active"
                        : "Receiver account is not active or its balance limit would be exceeded",
                    409
                );
            }
        }

        // 11. Create transaction
        const transaction = await tx.transactions.create({
            data: {
                FromAccountID: normalizedFromAccountId,
                ToAccountID: normalizedToAccountId,
                TransactionType: "Transfer",
                Amount: transferAmount,
                Description: validateDescription(description, "Account Transfer")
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

        await writeFinancialAudit(tx, requester, "TRANSFER", transaction, {
            FromAccountID: normalizedFromAccountId.toString(),
            ToAccountID: normalizedToAccountId.toString(),
            Amount: transferAmount.toString()
        });

        // 14. Get updated accounts
        const updatedSender = await tx.accounts.findUnique({
            where: {
                AccountID: normalizedFromAccountId
            }
        });

        // Do not return the recipient's balance, owner ID, or other private data.
        return {
            sender: updatedSender ? {
                AccountID: updatedSender.AccountID,
                AccountNumber: updatedSender.AccountNumber,
                Balance: updatedSender.Balance,
                CurrencyCode: updatedSender.CurrencyCode,
                AccountStatus: updatedSender.AccountStatus
            } : null,
            receiver: {
                AccountID: receiver.AccountID
            },
            transaction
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

    // Customers see only account IDs for counterparties; privileged read roles
    // may see account numbers, but no response exposes another user's UserID.
    const accountProjection = requester.roleKey === ROLE_KEYS.CUSTOMER
        ? { select: { AccountID: true } }
        : { select: { AccountID: true, AccountNumber: true } };

    return await prisma.transactions.findMany({
        where: whereCondition,

        include: {
            Accounts_Transactions_FromAccountIDToAccounts: accountProjection,
            Accounts_Transactions_ToAccountIDToAccounts: accountProjection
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

    const accountProjection = requester.roleKey === ROLE_KEYS.CUSTOMER
        ? { select: { AccountID: true } }
        : { select: { AccountID: true, AccountNumber: true } };

    const transaction = await prisma.transactions.findFirst({
        where: whereCondition,
        include: {
            Accounts_Transactions_FromAccountIDToAccounts: accountProjection,
            Accounts_Transactions_ToAccountIDToAccounts: accountProjection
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
