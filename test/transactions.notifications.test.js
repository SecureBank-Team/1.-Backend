const test = require("node:test");
const assert = require("node:assert/strict");
const { Prisma } = require("@prisma/client");
const prisma = require("../config/prisma");
const transactionsService = require("../src/features/transactions/transactions.service");
const { ROLE_KEYS } = require("../src/features/roles/role-keys");

const customer = {
    UserID: 23,
    roleKey: ROLE_KEYS.CUSTOMER,
    permissions: ["MakeDeposit", "MakeWithdrawal", "MakeTransfer", "ViewTransactions"]
};

const senderAccount = {
    AccountID: 5n,
    UserID: 23,
    AccountNumber: "1000000005",
    Balance: new Prisma.Decimal("1000"),
    CurrencyCode: "USD",
    AccountStatus: "Active"
};

const receiverAccount = {
    AccountID: 6n,
    UserID: 99,
    AccountNumber: "1000000006",
    Balance: new Prisma.Decimal("10"),
    CurrencyCode: "USD",
    AccountStatus: "Active"
};

// The service reaches for the shared Prisma client directly, so the harness
// replaces the models it touches and restores them afterwards. Notifications are
// recorded instead of written.
const withHarness = async ({ notificationFails = false } = {}, callback) => {
    const originals = {
        $transaction: prisma.$transaction,
        accounts: prisma.accounts,
        transactions: prisma.transactions,
        transactionLedger: prisma.transactionLedger,
        auditLogs: prisma.auditLogs,
        notifications: prisma.notifications,
        dailyOutflowCounters: prisma.dailyOutflowCounters
    };

    const notifications = [];

    prisma.$transaction = async (work) => work(prisma);
    prisma.dailyOutflowCounters = {
        create: async () => ({}),
        updateMany: async () => ({ count: 1 })
    };
    prisma.accounts = {
        findFirst: async () => senderAccount,
        findUnique: async ({ where }) => (
            where.AccountNumber === receiverAccount.AccountNumber ? receiverAccount : senderAccount
        ),
        updateMany: async () => ({ count: 1 })
    };
    prisma.transactions = {
        create: async ({ data }) => ({ TransactionID: 11n, ...data })
    };
    prisma.transactionLedger = { create: async () => ({}) };
    prisma.auditLogs = { create: async () => ({}) };
    prisma.notifications = {
        create: async ({ data }) => {
            if (notificationFails) throw new Error("notification store is unavailable");
            notifications.push(data);
            return data;
        }
    };

    try {
        return await callback({ notifications });
    } finally {
        prisma.$transaction = originals.$transaction;
        prisma.accounts = originals.accounts;
        prisma.transactions = originals.transactions;
        prisma.transactionLedger = originals.transactionLedger;
        prisma.auditLogs = originals.auditLogs;
        prisma.notifications = originals.notifications;
        prisma.dailyOutflowCounters = originals.dailyOutflowCounters;
    }
};

// Notifications are started after the money transaction commits, so give the
// fire-and-forget write one turn of the event loop to land.
const settle = () => new Promise((resolve) => setImmediate(resolve));

test("a completed withdrawal notifies the account owner", async () => {
    await withHarness({}, async ({ notifications }) => {
        const result = await transactionsService.withdraw("5", "100", "Rent", customer, null);

        assert.equal(result.transaction.TransactionType, "Withdrawal");

        await settle();

        assert.equal(notifications.length, 1);
        assert.equal(notifications[0].UserID, 23);
        assert.equal(notifications[0].Title, "Withdrawal completed");
        assert.match(notifications[0].Message, /100/);
        assert.equal(notifications[0].NotificationType, "TRANSACTION");
    });
});

test("a completed outgoing transfer notifies the sender", async () => {
    await withHarness({}, async ({ notifications }) => {
        await transactionsService.transfer("5", receiverAccount.AccountNumber, "25", "Split", customer, null);

        await settle();

        assert.equal(notifications.length, 1);
        assert.equal(notifications[0].UserID, 23);
        assert.equal(notifications[0].Title, "Transfer sent");
    });
});

test("a notification failure never fails the money movement", async () => {
    await withHarness({ notificationFails: true }, async ({ notifications }) => {
        const result = await transactionsService.withdraw("5", "100", "Rent", customer, null);

        await settle();

        assert.equal(result.transaction.TransactionType, "Withdrawal");
        assert.equal(notifications.length, 0);
    });
});

test("a refused withdrawal sends no notification", async () => {
    await withHarness({}, async ({ notifications }) => {
        prisma.accounts.findFirst = async () => ({ ...senderAccount, AccountStatus: "Frozen" });

        await assert.rejects(
            transactionsService.withdraw("5", "100", "Rent", customer, null),
            { statusCode: 409 }
        );

        await settle();

        assert.equal(notifications.length, 0);
    });
});
