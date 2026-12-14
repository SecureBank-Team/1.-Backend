const test = require("node:test");
const assert = require("node:assert/strict");
const prisma = require("../config/prisma");
const transactionsService = require("../src/features/transactions/transactions.service");
const { ROLE_KEYS } = require("../src/features/roles/role-keys");

const customer = {
    UserID: 23,
    roleKey: ROLE_KEYS.CUSTOMER,
    permissions: ["ViewTransactions"]
};

const auditor = {
    UserID: 40,
    roleKey: ROLE_KEYS.AUDITOR,
    permissions: ["ViewTransactions"]
};

// Both history queries go through prisma.transactions, so the harness captures
// the arguments instead of returning rows.
const captureQueries = async (callback) => {
    const originalTransactions = prisma.transactions;
    const queries = [];

    prisma.transactions = {
        findMany: async (args) => { queries.push(args); return []; },
        findFirst: async (args) => { queries.push(args); return { TransactionID: 11n }; }
    };

    try {
        return await callback(queries);
    } finally {
        prisma.transactions = originalTransactions;
    }
};

test("a customer's transaction history exposes account numbers, not internal IDs", async () => {
    await captureQueries(async (queries) => {
        await transactionsService.getTransactions(customer);

        const include = queries[0].include;

        assert.deepEqual(include.Accounts_Transactions_FromAccountIDToAccounts, {
            select: { AccountNumber: true }
        });
        assert.deepEqual(include.Accounts_Transactions_ToAccountIDToAccounts, {
            select: { AccountNumber: true }
        });
    });
});

test("a customer's single transaction exposes account numbers, not internal IDs", async () => {
    await captureQueries(async (queries) => {
        await transactionsService.getTransactionById("11", customer);

        const include = queries[0].include;

        assert.deepEqual(include.Accounts_Transactions_FromAccountIDToAccounts, {
            select: { AccountNumber: true }
        });
        assert.deepEqual(include.Accounts_Transactions_ToAccountIDToAccounts, {
            select: { AccountNumber: true }
        });
    });
});

test("no history projection returns another user's UserID", async () => {
    await captureQueries(async (queries) => {
        await transactionsService.getTransactions(customer);
        await transactionsService.getTransactions(auditor);

        for (const query of queries) {
            assert.equal(JSON.stringify(query.include).includes("UserID"), false);
        }
    });
});

test("a customer's history carries no internal account ID", async () => {
    await captureQueries(async (queries) => {
        await transactionsService.getTransactions(customer);

        const { include } = queries[0];

        assert.deepEqual(Object.keys(include.Accounts_Transactions_FromAccountIDToAccounts.select), ["AccountNumber"]);
        assert.deepEqual(Object.keys(include.Accounts_Transactions_ToAccountIDToAccounts.select), ["AccountNumber"]);
    });
});

test("an auditor still gets the account ID it needs to join audit rows", async () => {
    await captureQueries(async (queries) => {
        await transactionsService.getTransactions(auditor);

        assert.deepEqual(queries[0].include.Accounts_Transactions_FromAccountIDToAccounts, {
            select: { AccountID: true, AccountNumber: true }
        });
    });
});
