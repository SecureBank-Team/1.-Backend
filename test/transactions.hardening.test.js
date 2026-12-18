const test = require("node:test");
const assert = require("node:assert/strict");
const prisma = require("../config/prisma");
const service = require("../src/features/transactions/transactions.service");
const { ROLE_KEYS } = require("../src/features/roles/role-keys");

// These tests cover the rules added in the December hardening pass: the daily
// inbound cap on deposits, the admin debit restriction, the idempotency
// comparison, and the recipient projection. They stub Prisma at the delegate
// level, so what they assert is the rule, not the SQL.
const customer = { UserID: 42, roleKey: ROLE_KEYS.CUSTOMER, permissions: ["MakeDeposit", "MakeWithdrawal", "MakeTransfer"] };
const admin = { UserID: 7, roleKey: ROLE_KEYS.ADMIN, permissions: [] };

const withStubs = async (stubs, run) => {
    const originals = {};
    for (const [name, value] of Object.entries(stubs)) {
        originals[name] = prisma[name];
        prisma[name] = value;
    }
    try {
        return await run();
    } finally {
        for (const [name, original] of Object.entries(originals)) {
            prisma[name] = original;
        }
    }
};

// A single transaction stub that answers every delegate the money services use.
const makeTx = ({
    account = { AccountID: 1n, UserID: 42, AccountStatus: "Active", CurrencyCode: "EGP", Balance: "100" },
    receiver = { AccountID: 2n, UserID: 99, AccountStatus: "Active", CurrencyCode: "EGP", Balance: "10" },
    replay = null,
    inflowReservation = 1,
    outflowReservation = 1
} = {}) => {
    const calls = { accountLookups: [], balanceUpdates: [], creates: [], inflow: 0, outflow: 0 };

    const tx = {
        accounts: {
            findFirst: async (query) => {
                calls.accountLookups.push({ kind: "findFirst", query });
                return account;
            },
            findUnique: async (query) => {
                calls.accountLookups.push({ kind: "findUnique", query });
                if (query.where.AccountNumber !== undefined) return receiver;
                return account;
            },
            updateMany: async (query) => {
                calls.balanceUpdates.push(query);
                return { count: 1 };
            }
        },
        transactions: {
            findFirst: async () => replay,
            create: async () => { calls.creates.push("transaction"); return { TransactionID: 9n }; }
        },
        transactionLedger: { create: async () => { calls.creates.push("ledger"); return {}; } },
        auditLogs: { create: async () => { calls.creates.push("audit"); return {}; } },
        dailyInflowCounters: {
            updateMany: async () => { calls.inflow += 1; return { count: inflowReservation }; }
        },
        dailyOutflowCounters: {
            updateMany: async () => { calls.outflow += 1; return { count: outflowReservation }; }
        }
    };

    return { tx, calls };
};

const counterStubs = () => ({
    dailyInflowCounters: { create: async () => ({}) },
    dailyOutflowCounters: { create: async () => ({}) }
});

const withTransaction = async (tx, run) => {
    const original = prisma.$transaction;
    prisma.$transaction = async (callback) => callback(tx);
    try {
        return await run();
    } finally {
        prisma.$transaction = original;
    }
};

// ---------------------------------------------------------------- inbound cap

test("a deposit past the daily inbound cap is refused before any money moves", async () => {
    const fixture = makeTx({ inflowReservation: 0 });

    await withStubs(counterStubs(), () => withTransaction(fixture.tx, async () => {
        await assert.rejects(
            service.deposit("1", "100", null, customer),
            (error) => error.statusCode === 409 && /Daily inflow limit/.test(error.message)
        );
    }));

    assert.equal(fixture.calls.balanceUpdates.length, 0, "no balance moved");
    assert.equal(fixture.calls.creates.length, 0, "no transaction or ledger row was written");
});

test("a deposit inside the daily inbound cap reserves the amount and moves the money", async () => {
    const fixture = makeTx();

    const result = await withStubs(counterStubs(), () => withTransaction(fixture.tx, () =>
        service.deposit("1", "100", null, customer)
    ));

    assert.equal(result.transaction.TransactionID, 9n);
    assert.equal(fixture.calls.inflow, 1, "the inbound cap is reserved exactly once");
    assert.equal(fixture.calls.balanceUpdates.length, 1);
});

// ------------------------------------------------------------- admin debits

test("an admin cannot withdraw from another user's account", async () => {
    const fixture = makeTx({ account: { AccountID: 1n, UserID: 42, AccountStatus: "Active", Balance: "100" } });

    await withStubs(counterStubs(), () => withTransaction(fixture.tx, async () => {
        await assert.rejects(
            service.withdraw("1", "10", null, admin),
            (error) => error.statusCode === 403 && /another user's account/.test(error.message)
        );
    }));

    assert.equal(fixture.calls.balanceUpdates.length, 0, "no balance moved");
});

test("an admin cannot transfer out of another user's account", async () => {
    const fixture = makeTx({ account: { AccountID: 1n, UserID: 42, AccountStatus: "Active", CurrencyCode: "EGP", Balance: "100" } });

    await withStubs(counterStubs(), () => withTransaction(fixture.tx, async () => {
        await assert.rejects(
            service.transfer("1", "2000000002", "10", null, admin),
            (error) => error.statusCode === 403 && /another user's account/.test(error.message)
        );
    }));

    assert.equal(fixture.calls.balanceUpdates.length, 0, "no balance moved");
});

test("an admin can still credit another user's account with a deposit", async () => {
    const fixture = makeTx({ account: { AccountID: 1n, UserID: 42, AccountStatus: "Active", Balance: "100" } });

    const result = await withStubs(counterStubs(), () => withTransaction(fixture.tx, () =>
        service.deposit("1", "10", null, admin)
    ));

    assert.equal(result.transaction.TransactionID, 9n);
    assert.equal(fixture.calls.balanceUpdates.length, 1);
});

test("an admin can still move money out of an account they own", async () => {
    const fixture = makeTx({ account: { AccountID: 1n, UserID: 7, AccountStatus: "Active", Balance: "100" } });

    const result = await withStubs(counterStubs(), () => withTransaction(fixture.tx, () =>
        service.withdraw("1", "10", null, admin)
    ));

    assert.equal(result.transaction.TransactionID, 9n);
});

// -------------------------------------------------------------- idempotency

const KEY = "order-key-1234";

test("replaying a key with a different amount is refused with 422", async () => {
    const replay = { TransactionID: 8n, TransactionType: "Deposit", ToAccountID: 1n, FromAccountID: null, Amount: "999" };
    const fixture = makeTx({ replay });

    await withStubs(counterStubs(), () => withTransaction(fixture.tx, async () => {
        await assert.rejects(
            service.deposit("1", "10", null, customer, KEY),
            (error) => error.statusCode === 422 && /already used for a different request/.test(error.message)
        );
    }));

    assert.equal(fixture.calls.balanceUpdates.length, 0, "the different request moved no money");
});

test("replaying a key with a different account is refused with 422", async () => {
    const replay = { TransactionID: 8n, TransactionType: "Deposit", ToAccountID: 55n, FromAccountID: null, Amount: "10" };
    const fixture = makeTx({ replay });

    await withStubs(counterStubs(), () => withTransaction(fixture.tx, async () => {
        await assert.rejects(
            service.deposit("1", "10", null, customer, KEY),
            (error) => error.statusCode === 422
        );
    }));
});

test("replaying a key with a different transaction type is refused with 422", async () => {
    const replay = { TransactionID: 8n, TransactionType: "Withdrawal", ToAccountID: null, FromAccountID: 1n, Amount: "10" };
    const fixture = makeTx({ replay });

    await withStubs(counterStubs(), () => withTransaction(fixture.tx, async () => {
        await assert.rejects(
            service.deposit("1", "10", null, customer, KEY),
            (error) => error.statusCode === 422
        );
    }));
});

test("an identical replay still returns the original transaction", async () => {
    const replay = { TransactionID: 8n, TransactionType: "Deposit", ToAccountID: 1n, FromAccountID: null, Amount: "10" };
    const fixture = makeTx({ replay });

    const result = await withStubs(counterStubs(), () => withTransaction(fixture.tx, () =>
        service.deposit("1", "10", null, customer, KEY)
    ));

    assert.equal(result.transaction.TransactionID, 8n);
    assert.equal(fixture.calls.balanceUpdates.length, 0, "a replay never moves money twice");
});

test("a transfer replay sent to a different account number is refused with 422", async () => {
    const replay = { TransactionID: 8n, TransactionType: "Transfer", FromAccountID: 1n, ToAccountID: 2n, Amount: "10" };
    const fixture = makeTx({
        replay,
        receiver: { AccountID: 3n, UserID: 99, AccountStatus: "Active", CurrencyCode: "EGP", Balance: "10" }
    });

    await withStubs(counterStubs(), () => withTransaction(fixture.tx, async () => {
        await assert.rejects(
            service.transfer("1", "3000000003", "10", null, customer, KEY),
            (error) => error.statusCode === 422
        );
    }));
});

// -------------------------------------------------------- recipient payload

test("the transfer response never selects the recipient's internal account ID", async () => {
    const fixture = makeTx();

    await withStubs(counterStubs(), () => withTransaction(fixture.tx, () =>
        service.transfer("1", "2000000002", "10", null, customer)
    ));

    // The response projection is the lookup by the recipient's AccountID after the
    // money moved; the sender's own projection is the one that carries a balance.
    const projections = fixture.calls.accountLookups
        .filter((call) => call.query.select !== undefined)
        .map((call) => call.query.select);

    const recipientProjection = projections
        .find((select) => select.Balance === undefined && select.AccountNumber === true);

    assert.ok(recipientProjection, "the transfer response projected the recipient by account number");
    assert.deepEqual(recipientProjection, { AccountNumber: true, AccountStatus: true });
    assert.equal(JSON.stringify(recipientProjection).includes("AccountID"), false);
});
