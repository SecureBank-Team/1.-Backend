
const prisma = require("../../../config/prisma");
const { Prisma } = require("@prisma/client");
const { assertAccess } = require("../roles/authorization.guard");
const { isAdmin, getRoleKey } = require("../roles/authorization.policy");
const { ROLE_KEYS } = require("../roles/role-keys");
const { AUDIT_ACTIONS, writeAuditLog } = require("../audit-logs/audit-log.writer");
const { createNotification } = require("../notifications/notifications.service");
const {
    assertWithinTransactionLimit,
    ensureDailyOutflowCounter,
    reserveDailyOutflow
} = require("./transaction-limits");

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
// Helper: Validate Receiver Account Number
// =====================================
const ACCOUNT_NUMBER_PATTERN = /^\d{1,20}$/;

const normalizeAccountNumber = (accountNumber) => {
    if (typeof accountNumber !== "string") {
        throw createError("Invalid receiver account number", 400);
    }

    const normalized = accountNumber.trim();

    if (!ACCOUNT_NUMBER_PATTERN.test(normalized)) {
        throw createError("Invalid receiver account number", 400);
    }

    return normalized;
};

// Every recipient-side failure answers identically, so the endpoint cannot be
// used to learn which account numbers exist or what state they are in.
const recipientRejected = () => createError(
    "Recipient account cannot receive this transfer",
    404
);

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
// Deadlock Retry
// =====================================
const DEADLOCK_RETRY_ATTEMPTS = 3;

// SQL Server picks a deadlock victim by rolling its transaction back, so a
// retry is safe: the victim made no durable change. Anything else propagates.
const isRetryableTransactionError = (error) => error?.code === "P2034" ||
    /deadlock|write conflict|1205/i.test(String(error?.message || ""));

const runMoneyTransaction = async (work) => {
    let attempt = 0;

    for (;;) {
        attempt += 1;

        try {
            return await prisma.$transaction(work);
        } catch (error) {
            if (attempt >= DEADLOCK_RETRY_ATTEMPTS || !isRetryableTransactionError(error)) {
                throw error;
            }

            // Short jittered backoff so the two transactions do not collide again.
            const backoffMs = 20 * attempt + Math.floor(Math.random() * 30);
            await new Promise((resolve) => setTimeout(resolve, backoffMs));
        }
    }
};

// =====================================
// Idempotency Helpers
// =====================================
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,64}$/;
const IDEMPOTENCY_KEY_COLUMN_LENGTH = 96;

// Field allowlists. The recipient's balance and UserID must never leave the
// transfer response.
const SENDER_ACCOUNT_SELECT = {
    AccountID: true,
    AccountNumber: true,
    Balance: true,
    CurrencyCode: true,
    AccountStatus: true
};

const COUNTERPARTY_ACCOUNT_SELECT = {
    AccountID: true,
    AccountNumber: true,
    AccountStatus: true
};

// Stored as "<UserId>:<client key>", so the filtered unique index on
// Transactions.IdempotencyKey scopes a key to the user that sent it and one
// customer can never collide with another customer's key.
const buildIdempotencyStorageKey = (idempotencyKey, userId) => {
    if (idempotencyKey === undefined || idempotencyKey === null) return null;

    if (typeof idempotencyKey !== "string") {
        throw createError("Idempotency-Key must be a single string header", 400);
    }

    const key = idempotencyKey.trim();

    if (!key) return null;

    if (!IDEMPOTENCY_KEY_PATTERN.test(key)) {
        throw createError(
            "Idempotency-Key must be 8 to 64 characters of letters, digits, dot, colon, underscore or hyphen",
            400
        );
    }

    const storageKey = `${Number(userId)}:${key}`;

    if (storageKey.length > IDEMPOTENCY_KEY_COLUMN_LENGTH) {
        throw createError("Idempotency-Key is too long", 400);
    }

    return storageKey;
};

const findReplayTransaction = async (tx, storageKey) => {
    if (!storageKey) return null;

    return await tx.transactions.findFirst({
        where: { IdempotencyKey: storageKey }
    });
};

// Two concurrent requests can pass the replay check together. The unique index
// then rejects the second insert, so the winner's transaction is returned
// instead of an error.
const replayAfterIdempotencyConflict = async (error, storageKey, buildResponse) => {
    if (!storageKey || error?.code !== "P2002") return null;

    return await prisma.$transaction(async (tx) => {
        const replay = await findReplayTransaction(tx, storageKey);

        return replay ? await buildResponse(tx, replay) : null;
    });
};

const buildDepositResponse = async (tx, transaction) => ({
    account: await tx.accounts.findUnique({
        where: { AccountID: transaction.ToAccountID }
    }),
    transaction
});

const buildWithdrawalResponse = async (tx, transaction) => ({
    account: await tx.accounts.findUnique({
        where: { AccountID: transaction.FromAccountID }
    }),
    transaction
});

const buildTransferResponse = async (tx, transaction) => ({
    sender: await tx.accounts.findUnique({
        where: { AccountID: transaction.FromAccountID },
        select: SENDER_ACCOUNT_SELECT
    }),
    receiver: await tx.accounts.findUnique({
        where: { AccountID: transaction.ToAccountID },
        select: COUNTERPARTY_ACCOUNT_SELECT
    }),
    transaction
});

// =====================================
// Helper: Notify After Money Movement
// =====================================
// Notifications are best effort and start only after the money transaction has
// committed, so a notification failure can never fail, roll back, or delay a
// movement that already happened.
const notifyMoneyMoved = (notification) => {
    Promise.resolve()
        .then(() => createNotification(notification))
        .catch(() => {});
};

// =====================================
// Deposit Service
// =====================================
const deposit = async (
    accountId,
    amount,
    description,
    principal,
    idempotencyKey
) => {

    const requester = validateRequester(principal);
    assertAccess(principal, { operation: "transactions:deposit", action: "deposit", permission: "MakeDeposit" });
    const normalizedAccountId = validateAccountId(accountId);
    const depositAmount = validateAmount(amount, "deposit");
    const storageKey = buildIdempotencyStorageKey(idempotencyKey, requester.userId);

    try {
        return await runMoneyTransaction(async (tx) => {

            // 0. A retried request returns the transaction its key already created
            const replay = await findReplayTransaction(tx, storageKey);

            if (replay) {
                return await buildDepositResponse(tx, replay);
            }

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

            // The balance ceiling is checked here and again inside the
            // conditional update, so a concurrent deposit cannot cross it.
            if (new Prisma.Decimal(account.Balance).plus(depositAmount).greaterThan(MAX_ACCOUNT_BALANCE)) {
                throw createError("Deposit would exceed the maximum supported account balance", 409);
            }

            // Limits are enforced before any money moves
            assertWithinTransactionLimit(depositAmount);

            // 4. Update balance only if the account is still active and under the ceiling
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
                    Description: validateDescription(description, "Account Deposit"),
                    IdempotencyKey: storageKey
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

            // 8. Return the stored transaction and the caller's account
            return await buildDepositResponse(tx, transaction);
        });
    } catch (error) {
        const replay = await replayAfterIdempotencyConflict(error, storageKey, buildDepositResponse);

        if (replay) return replay;

        throw error;
    }
};

// =====================================
// Withdrawal Service
// =====================================
const withdraw = async (
    accountId,
    amount,
    description,
    principal,
    idempotencyKey
) => {

    const requester = validateRequester(principal);
    assertAccess(principal, { operation: "transactions:withdraw", action: "withdraw", permission: "MakeWithdrawal" });
    const normalizedAccountId = validateAccountId(accountId);
    const withdrawalAmount = validateAmount(amount, "withdrawal");
    const storageKey = buildIdempotencyStorageKey(idempotencyKey, requester.userId);

    // The daily counter row has to exist before the amount can be reserved, and
    // creating it outside the money transaction keeps a duplicate key race away
    // from a transaction that also moves balances.
    await ensureDailyOutflowCounter(prisma, requester.userId);

    try {
        const result = await runMoneyTransaction(async (tx) => {

            // 0. A retried request returns the transaction its key already created
            const replay = await findReplayTransaction(tx, storageKey);

            if (replay) {
                return await buildWithdrawalResponse(tx, replay);
            }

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

            // Limits are enforced before any money moves
            assertWithinTransactionLimit(withdrawalAmount);
            await reserveDailyOutflow(tx, requester.userId, withdrawalAmount);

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
                    Description: validateDescription(description, "Account Withdrawal"),
                    IdempotencyKey: storageKey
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

            // 9. Return the stored transaction and the caller's account
            return await buildWithdrawalResponse(tx, transaction);
        });

        notifyMoneyMoved({
            userId: requester.userId,
            title: "Withdrawal completed",
            message: `A withdrawal of ${withdrawalAmount.toString()} was made from your account.`,
            notificationType: "TRANSACTION"
        });

        return result;
    } catch (error) {
        const replay = await replayAfterIdempotencyConflict(error, storageKey, buildWithdrawalResponse);

        if (replay) return replay;

        throw error;
    }
};

// =====================================
// Transfer Service
// =====================================
const transfer = async (
    fromAccountId,
    toAccountNumber,
    amount,
    description,
    principal,
    idempotencyKey
) => {

    const requester = validateRequester(principal);
    assertAccess(principal, { operation: "transactions:transfer", action: "transfer", permission: "MakeTransfer" });

    // 1. Validate the sender account ID and the receiver account number
    const normalizedFromAccountId = validateAccountId(fromAccountId);
    const normalizedToAccountNumber = normalizeAccountNumber(toAccountNumber);

    // 2. Validate amount
    const transferAmount = validateAmount(amount, "transfer");
    const storageKey = buildIdempotencyStorageKey(idempotencyKey, requester.userId);

    // The daily counter row has to exist before the amount can be reserved, and
    // creating it outside the money transaction keeps a duplicate key race away
    // from a transaction that also moves balances.
    await ensureDailyOutflowCounter(prisma, requester.userId);

    try {
        const result = await runMoneyTransaction(async (tx) => {

            // 3. A retried request returns the transaction its key already created
            const replay = await findReplayTransaction(tx, storageKey);

            if (replay) {
                return await buildTransferResponse(tx, replay);
            }

            // 4. Find sender
            const sender = await findAccountForPrincipal(tx, normalizedFromAccountId, principal);

            if (!sender) {
                throw createError("Sender account not found", 404);
            }

            // 5. Check sender ownership
            checkAccountOwnership(
                sender,
                principal,
                "MakeTransfer", "transactions:transfer", "transfer"
            );

            // 6. Find the receiver by account number. Customers never handle
            // internal account IDs, and a miss answers generically.
            const receiver = await tx.accounts.findUnique({
                where: {
                    AccountNumber: normalizedToAccountNumber
                }
            });

            if (!receiver) {
                throw recipientRejected();
            }

            if (receiver.AccountID === sender.AccountID) {
                throw createError(
                    "Cannot transfer to the same account",
                    400
                );
            }

            // 7. Check account status
            if (sender.AccountStatus !== "Active") {
                throw createError("Sender account is not active", 409);
            }

            if (receiver.AccountStatus !== "Active") {
                throw recipientRejected();
            }

            // 8. Check currency
            if (sender.CurrencyCode !== receiver.CurrencyCode) {
                throw recipientRejected();
            }

            // 9. Check balance
            if (
                new Prisma.Decimal(sender.Balance)
                    .lessThan(transferAmount)
            ) {
                throw createError("Insufficient balance", 409);
            }

            // A credit that would push the receiver past the balance ceiling is
            // a recipient-side failure, so it answers like every other one.
            if (new Prisma.Decimal(receiver.Balance).plus(transferAmount).greaterThan(MAX_ACCOUNT_BALANCE)) {
                throw recipientRejected();
            }

            // Limits are enforced before any money moves
            assertWithinTransactionLimit(transferAmount);
            await reserveDailyOutflow(tx, requester.userId, transferAmount);

            // 10. Move the money in a fixed order: always touch the lower
            // AccountID first, so A -> B and B -> A cannot deadlock each other.
            const transferLegs = [
                {
                    accountId: normalizedFromAccountId,
                    direction: "debit"
                },
                {
                    accountId: receiver.AccountID,
                    direction: "credit"
                }
            ].sort((left, right) => (
                left.accountId < right.accountId ? -1 : left.accountId > right.accountId ? 1 : 0
            ));

            for (const leg of transferLegs) {
                const isDebit = leg.direction === "debit";

                const legUpdate = await tx.accounts.updateMany({
                    where: isDebit
                        ? {
                            AccountID: leg.accountId,
                            AccountStatus: "Active",
                            Balance: {
                                gte: transferAmount
                            }
                        }
                        : {
                            AccountID: leg.accountId,
                            AccountStatus: "Active",
                            Balance: {
                                lte: MAX_ACCOUNT_BALANCE.minus(transferAmount)
                            }
                        },
                    data: isDebit
                        ? { Balance: { decrement: transferAmount } }
                        : { Balance: { increment: transferAmount } }
                });

                if (legUpdate.count !== 1) {
                    throw createError(
                        isDebit
                            ? "Insufficient balance or sender account is not active"
                            : "Receiver account is not active or its balance limit would be exceeded",
                        409
                    );
                }
            }

            // 12. Create transaction
            const transaction = await tx.transactions.create({
                data: {
                    FromAccountID: normalizedFromAccountId,
                    ToAccountID: receiver.AccountID,
                    TransactionType: "Transfer",
                    Amount: transferAmount,
                    Description: validateDescription(description, "Account Transfer"),
                    IdempotencyKey: storageKey
                }
            });

            // 13. Sender ledger entry
            await tx.transactionLedger.create({
                data: {
                    TransactionID: transaction.TransactionID,
                    AccountID: normalizedFromAccountId,
                    EntryType: "Debit",
                    Amount: transferAmount
                }
            });

            // 14. Receiver ledger entry
            await tx.transactionLedger.create({
                data: {
                    TransactionID: transaction.TransactionID,
                    AccountID: receiver.AccountID,
                    EntryType: "Credit",
                    Amount: transferAmount
                }
            });

            // 15. Audit entry inside the same transaction as the money movement
            await writeAuditLog(tx, {
                userId: requester.userId,
                actionType: AUDIT_ACTIONS.TRANSFER,
                tableName: "Transactions",
                recordId: transaction.TransactionID,
                details: `Transfer of ${transferAmount.toString()} from account ${normalizedFromAccountId.toString()} to account ${receiver.AccountID.toString()}`
            });

            // 16. Return the stored transaction and both accounts
            return await buildTransferResponse(tx, transaction);
        });

        notifyMoneyMoved({
            userId: requester.userId,
            title: "Transfer sent",
            message: `A transfer of ${transferAmount.toString()} was sent from your account.`,
            notificationType: "TRANSACTION"
        });

        return result;
    } catch (error) {
        const replay = await replayAfterIdempotencyConflict(error, storageKey, buildTransferResponse);

        if (replay) return replay;

        throw error;
    }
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

    // A counterparty is identified by its account number, never by an internal
    // AccountID or another user's UserID. Privileged read roles also get the
    // AccountID because audit work needs to join rows; customers do not.
    const accountProjection = requester.roleKey === ROLE_KEYS.CUSTOMER
        ? { select: { AccountNumber: true } }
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
        ? { select: { AccountNumber: true } }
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
