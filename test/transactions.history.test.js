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
        findFirst: async (args) => { queries.push(args); return { TransactionID: 11n }; },
        count: async (args) => { queries.push(args); return 0; }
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
            if (!query.include) continue;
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

// The history endpoint used to return every row a customer ever had. It now
// always pages, so the page size has to be on the query and capped.
test("history pages with a bounded page size", async () => {
    await captureQueries(async (queries) => {
        const result = await transactionsService.getTransactions(customer, { page: "2", limit: "25" });
        const query = queries.find((entry) => entry.take !== undefined);

        assert.equal(query.take, 25);
        assert.equal(query.skip, 25);
        assert.equal(result.pagination.page, 2);
        assert.equal(result.pagination.limit, 25);
    });
});

test("history never asks for more than the maximum page size", async () => {
    await captureQueries(async (queries) => {
        const result = await transactionsService.getTransactions(customer, { limit: "5000" });
        const query = queries.find((entry) => entry.take !== undefined);

        assert.equal(query.take, transactionsService.MAX_HISTORY_PAGE_SIZE);
        assert.equal(result.pagination.limit, transactionsService.MAX_HISTORY_PAGE_SIZE);
    });
});

test("history pages by default so the query is always bounded", async () => {
    await captureQueries(async (queries) => {
        await transactionsService.getTransactions(customer);
        const query = queries.find((entry) => entry.take !== undefined);

        assert.equal(query.take, transactionsService.DEFAULT_HISTORY_PAGE_SIZE);
        assert.equal(query.skip, 0);
    });
});

test("a page or limit that is not a whole number is refused", async () => {
    await captureQueries(async () => {
        await assert.rejects(
            transactionsService.getTransactions(customer, { limit: "abc" }),
            { statusCode: 400 }
        );
        await assert.rejects(
            transactionsService.getTransactions(customer, { page: "0" }),
            { statusCode: 400 }
        );
    });
});
