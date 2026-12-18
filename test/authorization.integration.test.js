const test = require("node:test");
const assert = require("node:assert/strict");

const { ROLE_KEYS, CUSTOMER_DEFAULT_PERMISSIONS, AUDITOR_ALLOWED_PERMISSIONS } = require("../src/features/roles/role-keys");
const { authorizeOperation } = require("../src/features/roles/roles.middleware");

const customer = { UserID: 42, roleKey: ROLE_KEYS.CUSTOMER, permissions: [...CUSTOMER_DEFAULT_PERMISSIONS] };
const admin = { UserID: 7, roleKey: ROLE_KEYS.ADMIN, permissions: [] };
const auditor = { UserID: 8, roleKey: ROLE_KEYS.AUDITOR, permissions: [...AUDITOR_ALLOWED_PERMISSIONS] };

const withMethods = async (target, replacements, callback) => {
    const originals = Object.fromEntries(Object.keys(replacements).map((key) => [key, target[key]]));
    Object.assign(target, replacements);
    try {
        return await callback();
    } finally {
        Object.assign(target, originals);
    }
};

// The daily outflow counter row is created on the client, outside the money
// transaction, so these tests replace the delegate on the client itself.
const stubDailyInflowCounter = (prisma) => {
    const original = prisma.dailyInflowCounters;
    const calls = { creates: 0 };
    prisma.dailyInflowCounters = {
        create: async () => { calls.creates += 1; return {}; }
    };
    return { calls, restore: () => { prisma.dailyInflowCounters = original; } };
};

const stubDailyOutflowCounter = (prisma) => {
    const original = prisma.dailyOutflowCounters;
    const calls = { creates: 0 };
    prisma.dailyOutflowCounters = {
        create: async () => { calls.creates += 1; return {}; }
    };
    return { calls, restore: () => { prisma.dailyOutflowCounters = original; } };
};

const invokeMiddleware = (middleware, user) => {
    const result = { status: null, body: null, next: false };
    const res = {
        status(code) { result.status = code; return this; },
        json(body) { result.body = body; return this; }
    };
    middleware({ user }, res, () => { result.next = true; });
    return result;
};

test("route authorization middleware allows only the policy-approved role operations", () => {
    const checks = [
        ["accounts:list", "list", "ViewAccounts", customer, true],
        ["accounts:get", "read", "ViewAccounts", customer, true],
        ["accounts:create", "create", "CreateAccount", customer, true],
        ["transactions:transfer", "transfer", "MakeTransfer", customer, true],
        ["beneficiaries:update", "update", "ManageBeneficiaries", customer, true],
        ["accounts:list", "list", "ViewAccounts", auditor, true],
        ["transactions:get", "read", "ViewTransactions", auditor, true],
        ["audit-logs:list", "list", "ViewAuditLogs", auditor, true],
        ["accounts:freeze", "freeze-account", "FreezeAccount", admin, true],
        ["users:delete", "delete", "ManageUsers", admin, true],
        ["roles:list", "read", "ManageRoles", customer, false],
        ["accounts:freeze", "freeze-account", "FreezeAccount", customer, false],
        ["transactions:deposit", "deposit", "MakeDeposit", auditor, false],
        ["notifications:mark-read", "update", "ViewAccounts", auditor, false],
        ["accounts:list", "list", "ViewAccounts", { ...customer, roleKey: "EMPLOYEE" }, false],
        ["accounts:list", "list", "ViewAccounts", { ...customer, roleKey: undefined, RoleID: 1 }, false]
    ];
    for (const [operation, action, permission, principal, allowed] of checks) {
        const result = invokeMiddleware(authorizeOperation({ operation, action, permission }), principal);
        assert.equal(result.next, allowed, `${principal?.roleKey}:${operation}`);
        if (!allowed) assert.equal(result.status, principal?.roleKey ? 403 : 401);
    }
});

test("customer account service scopes collection and detail reads to the database owner filter", async () => {
    const repository = require("../src/features/accounts/accounts.repository");
    const service = require("../src/features/accounts/accounts.service");
    const calls = [];
    await withMethods(repository, {
        getMyAccounts: async (userId) => { calls.push(["list", userId]); return []; },
        getAccountByIdForOwner: async (accountId, userId) => {
            calls.push(["detail", accountId, userId]);
            return null;
        }
    }, async () => {
        await service.getAllAccounts(customer);
        await assert.rejects(service.getAccountById("123", customer), { statusCode: 404 });
    });
    assert.deepEqual(calls, [["list", 42], ["detail", "123", 42]]);
});

test("account close and account-type mutations are blocked in services for non-Admin principals", async () => {
    const accountRepository = require("../src/features/accounts/accounts.repository");
    const accountService = require("../src/features/accounts/accounts.service");
    const accountTypeRepository = require("../src/features/account-types/account-types.repository");
    const accountTypeService = require("../src/features/account-types/account-types.service");
    let repositoryCalls = 0;
    await withMethods(accountRepository, {
        getAccountById: async () => { repositoryCalls += 1; return { AccountStatus: "Active" }; },
        freezeAccount: async () => { repositoryCalls += 1; }
    }, async () => {
        await assert.rejects(accountService.freezeAccount("1", customer), { statusCode: 403 });
    });
    await withMethods(accountTypeRepository, {
        createAccountType: async () => { repositoryCalls += 1; },
        findAllAccountTypes: async () => { repositoryCalls += 1; return []; }
    }, async () => {
        await assert.rejects(accountTypeService.createAccountType({ TypeName: "Gold" }, customer), { statusCode: 403 });
        await assert.rejects(accountTypeService.getAllAccountTypes(auditor), { statusCode: 403 });
        assert.deepEqual(await accountTypeService.getAllAccountTypes(customer), []);
    });
    assert.equal(repositoryCalls, 1, "only the permitted Customer reference read reaches a repository");
});

test("transaction collections use relation ownership filters and unauthorized writes never start a transaction", async () => {
    const prisma = require("../config/prisma");
    const service = require("../src/features/transactions/transactions.service");
    const calls = [];
    const originalFindMany = prisma.transactions.findMany;
    const originalTransaction = prisma.$transaction;
    prisma.transactions.findMany = async (query) => { calls.push(query); return []; };
    const originalCount = prisma.transactions.count;
    prisma.transactions.count = async () => 0;
    let transactionCalls = 0;
    prisma.$transaction = async (callback) => {
        transactionCalls += 1;
        return callback({});
    };
    try {
        await service.getTransactions(customer);
        await service.getTransactions(auditor);
        assert.deepEqual(calls[0].where.OR, [
            { Accounts_Transactions_FromAccountIDToAccounts: { is: { UserID: 42 } } },
            { Accounts_Transactions_ToAccountIDToAccounts: { is: { UserID: 42 } } }
        ]);
        assert.deepEqual(calls[1].where, {});
        await assert.rejects(service.deposit("11", "1", null, { ...customer, permissions: [] }), { statusCode: 403 });
        assert.equal(transactionCalls, 0);
    } finally {
        prisma.transactions.findMany = originalFindMany;
        prisma.transactions.count = originalCount;
        prisma.$transaction = originalTransaction;
    }
});

test("transfer failure inside the transaction rolls back earlier balance changes", async () => {
    const prisma = require("../config/prisma");
    const service = require("../src/features/transactions/transactions.service");
    const originalTransaction = prisma.$transaction;
    const counter = stubDailyOutflowCounter(prisma);
    const state = { senderBalance: 100, receiverBalance: 10 };
    let transactionCalls = 0;
    prisma.$transaction = async (callback) => {
        transactionCalls += 1;
        const snapshot = { ...state };
        const tx = {
            accounts: {
                findFirst: async () => ({ AccountID: 1n, UserID: 42, AccountStatus: "Active", CurrencyCode: "USD", Balance: state.senderBalance }),
                findUnique: async ({ where }) => where.AccountID === 1n
                    ? { AccountID: 1n, UserID: 42, AccountStatus: "Active", CurrencyCode: "USD", Balance: state.senderBalance }
                    : { AccountID: 2n, UserID: 99, AccountStatus: "Active", CurrencyCode: "USD", Balance: state.receiverBalance },
                updateMany: async ({ where, data }) => {
                    if (where.AccountID === 1n) {
                        state.senderBalance -= Number(data.Balance.decrement);
                        return { count: 1 };
                    }
                    return { count: 0 };
                }
            },
            transactions: {
                create: async () => ({ TransactionID: 3n }),
                aggregate: async () => ({ _sum: { Amount: null } })
            },
            dailyOutflowCounters: { updateMany: async () => ({ count: 1 }) },
            transactionLedger: { create: async () => ({}) }
        };
        try {
            return await callback(tx);
        } catch (error) {
            Object.assign(state, snapshot);
            throw error;
        }
    };
    try {
        await assert.rejects(service.transfer("1", "2", "20", null, customer), { statusCode: 409 });
        assert.equal(transactionCalls, 1);
        assert.deepEqual(state, { senderBalance: 100, receiverBalance: 10 });
    } finally {
        prisma.$transaction = originalTransaction;
        counter.restore();
    }
});

test("beneficiary reads and writes are owner-scoped while external bank account numbers remain valid", async () => {
    const repository = require("../src/features/beneficiaries/beneficiaries.repository");
    const service = require("../src/features/beneficiaries/beneficiaries.service");
    const calls = [];
    const created = { BeneficiaryID: 15n, UserID: 42, AccountNumber: "EXT-001-ABC" };
    await withMethods(repository, {
        findAllBeneficiaries: async (userId) => { calls.push(["list", userId]); return []; },
        findBeneficiaryByIdForOwner: async (id, userId) => { calls.push(["get", id, userId]); return null; },
        findByAccountNumber: async (userId, accountNumber) => { calls.push(["duplicate", userId, accountNumber]); return null; },
        createBeneficiary: async (data) => { calls.push(["create", data]); return created; }
    }, async () => {
        await service.getAllBeneficiaries(customer);
        await assert.rejects(service.getBeneficiaryById("15", customer), { statusCode: 404 });
        assert.equal((await service.createBeneficiary({
            BeneficiaryName: "External Payee", AccountNumber: "EXT-001-ABC"
        }, customer)).AccountNumber, "EXT-001-ABC");
    });
    assert.equal(calls[0][1], 42);
    assert.deepEqual(calls[1], ["get", 15n, 42]);
    assert.deepEqual(calls[2], ["duplicate", 42, "EXT-001-ABC"]);
    assert.equal(calls[3][1].UserID, 42);
});

test("beneficiary detail query methods enforce owner ID in their Prisma filters", async () => {
    const prisma = require("../config/prisma");
    const repository = require("../src/features/beneficiaries/beneficiaries.repository");
    let query;
    const originalFindFirst = prisma.beneficiaries.findFirst;
    prisma.beneficiaries.findFirst = async (input) => { query = input; return null; };
    try {
        await repository.findBeneficiaryByIdForOwner(12n, 42);
    } finally {
        prisma.beneficiaries.findFirst = originalFindFirst;
    }
    assert.deepEqual(query.where, { BeneficiaryID: 12n, UserID: 42 });
});

test("account detail and transaction detail repositories issue exact owner-scoped Prisma filters", async () => {
    const prisma = require("../config/prisma");
    const accountsRepository = require("../src/features/accounts/accounts.repository");
    const transactionService = require("../src/features/transactions/transactions.service");
    const accountQueries = [];
    const transactionQueries = [];
    await withMethods(prisma.accounts, {
        findFirst: async (query) => { accountQueries.push(query); return null; }
    }, async () => {
        assert.equal(await accountsRepository.getAccountByIdForOwner("77", 42), null);
    });
    await withMethods(prisma.transactions, {
        findFirst: async (query) => { transactionQueries.push(query); return null; }
    }, async () => {
        await assert.rejects(transactionService.getTransactionById("88", customer), { statusCode: 404 });
    });
    assert.deepEqual(accountQueries[0].where, { AccountID: 77n, UserID: 42 });
    assert.deepEqual(transactionQueries[0].where, {
        AND: [
            { TransactionID: 88n },
            { OR: [
                { Accounts_Transactions_FromAccountIDToAccounts: { is: { UserID: 42 } } },
                { Accounts_Transactions_ToAccountIDToAccounts: { is: { UserID: 42 } } }
            ] }
        ]
    });
});

test("beneficiary list, get, update, and delete Prisma filters all include the Customer owner", async () => {
    const prisma = require("../config/prisma");
    const repository = require("../src/features/beneficiaries/beneficiaries.repository");
    const queries = [];
    await withMethods(prisma.beneficiaries, {
        findMany: async (query) => { queries.push(["list", query]); return []; },
        findFirst: async (query) => { queries.push(["get-or-refetch", query]); return { BeneficiaryID: 5n, UserID: 42 }; },
        updateMany: async (query) => { queries.push(["update", query]); return { count: 1 }; },
        deleteMany: async (query) => { queries.push(["delete", query]); return { count: 1 }; }
    }, async () => {
        await repository.findAllBeneficiaries(42);
        await repository.findBeneficiaryByIdForOwner(5n, 42);
        await repository.updateBeneficiary(5n, { Nickname: "safe" }, 42);
        await repository.deleteBeneficiary(5n, 42);
    });
    assert.deepEqual(queries[0][1].where, { UserID: 42 });
    assert.deepEqual(queries[1][1].where, { BeneficiaryID: 5n, UserID: 42 });
    assert.deepEqual(queries[2][1].where, { BeneficiaryID: 5n, UserID: 42 });
    assert.deepEqual(queries[3][1].where, { BeneficiaryID: 5n, UserID: 42 });
    assert.deepEqual(queries[4][1].where, { BeneficiaryID: 5n, UserID: 42 });
});

const makeTransferTransaction = ({
    sender = { AccountID: 1n, UserID: 42, AccountStatus: "Active", CurrencyCode: "EGP", Balance: "100" },
    receiver = { AccountID: 2n, UserID: 99, AccountStatus: "Active", CurrencyCode: "EGP", Balance: "10" },
    senderUpdateCount = 1,
    receiverUpdateCount = 1,
    failLedger = false
} = {}) => {
    const calls = [];
    const tx = {
        accounts: {
            findFirst: async (query) => { calls.push(["find-source", query]); return sender; },
            findUnique: async ({ where }) => where.AccountNumber !== undefined ? receiver : sender,
            updateMany: async ({ where }) => {
                calls.push(["balance-update", where]);
                return { count: calls.filter(([kind]) => kind === "balance-update").length === 1
                    ? senderUpdateCount : receiverUpdateCount };
            }
        },
        transactions: {
            create: async () => { calls.push(["transaction-create"]); return { TransactionID: 9n }; },
            aggregate: async () => ({ _sum: { Amount: null } })
        },
        dailyOutflowCounters: { updateMany: async () => ({ count: 1 }) },
        auditLogs: { create: async () => ({}) },
        transactionLedger: { create: async ({ data }) => {
            calls.push(["ledger-create", data]);
            if (failLedger) throw new Error("mock ledger failure");
            return {};
        } }
    };
    return { tx, calls };
};

test("transfer rejects a transfer to the sender's own account number before any write", async () => {
    const prisma = require("../config/prisma");
    const service = require("../src/features/transactions/transactions.service");
    const original = prisma.$transaction;
    const ownAccount = { AccountID: 1n, UserID: 42, AccountStatus: "Active", CurrencyCode: "EGP", Balance: "100" };
    const counter = stubDailyOutflowCounter(prisma);
    const fixture = makeTransferTransaction({ receiver: ownAccount });
    prisma.$transaction = async (callback) => callback(fixture.tx);
    try {
        await assert.rejects(service.transfer("1", "1000000001", "10", null, customer), { statusCode: 400 });
        assert.equal(fixture.calls.some(([kind]) => kind === "balance-update" || kind === "transaction-create"), false);
    } finally {
        prisma.$transaction = original;
        counter.restore();
    }
});

test("Customer cannot use another owner's source account and no transfer writes follow", async () => {
    const prisma = require("../config/prisma");
    const service = require("../src/features/transactions/transactions.service");
    const original = prisma.$transaction;
    const counter = stubDailyOutflowCounter(prisma);
    const fixture = makeTransferTransaction({ sender: null });
    prisma.$transaction = async (callback) => callback(fixture.tx);
    try {
        await assert.rejects(service.transfer("1", "2", "10", null, customer), { statusCode: 404 });
        assert.deepEqual(fixture.calls, [["find-source", { where: { AccountID: 1n, UserID: 42 } }]]);
    } finally {
        prisma.$transaction = original;
        counter.restore();
    }
});

test("transfer status, currency, and balance validation stop writes", async () => {
    const prisma = require("../config/prisma");
    const service = require("../src/features/transactions/transactions.service");
    const original = prisma.$transaction;
    const cases = [
        { sender: { AccountID: 1n, UserID: 42, AccountStatus: "Frozen", CurrencyCode: "EGP", Balance: "100" }, receiver: { AccountID: 2n, UserID: 99, AccountStatus: "Active", CurrencyCode: "EGP", Balance: "10" }, amount: "10", statusCode: 409 },
        { sender: { AccountID: 1n, UserID: 42, AccountStatus: "Closed", CurrencyCode: "EGP", Balance: "100" }, receiver: { AccountID: 2n, UserID: 99, AccountStatus: "Active", CurrencyCode: "EGP", Balance: "10" }, amount: "10", statusCode: 409 },
        { sender: { AccountID: 1n, UserID: 42, AccountStatus: "Active", CurrencyCode: "EGP", Balance: "5" }, receiver: { AccountID: 2n, UserID: 99, AccountStatus: "Active", CurrencyCode: "EGP", Balance: "10" }, amount: "10", statusCode: 409 },
        { sender: { AccountID: 1n, UserID: 42, AccountStatus: "Active", CurrencyCode: "USD", Balance: "100" }, receiver: { AccountID: 2n, UserID: 99, AccountStatus: "Active", CurrencyCode: "EGP", Balance: "10" }, amount: "10", statusCode: 404 }
    ];
    const counter = stubDailyOutflowCounter(prisma);
    try {
        for (const scenario of cases) {
            const fixture = makeTransferTransaction(scenario);
            prisma.$transaction = async (callback) => callback(fixture.tx);
            await assert.rejects(service.transfer("1", "2", scenario.amount, null, customer), { statusCode: scenario.statusCode });
            assert.equal(fixture.calls.some(([kind]) => kind === "balance-update" || kind === "transaction-create" || kind === "ledger-create"), false);
        }
    } finally {
        prisma.$transaction = original;
        counter.restore();
    }
});

test("ledger-write failures propagate and stop later transfer writes", async () => {
    const prisma = require("../config/prisma");
    const service = require("../src/features/transactions/transactions.service");
    const original = prisma.$transaction;
    const counter = stubDailyOutflowCounter(prisma);
    const fixture = makeTransferTransaction({ failLedger: true });
    prisma.$transaction = async (callback) => callback(fixture.tx);
    try {
        await assert.rejects(service.transfer("1", "2", "10", null, customer), /mock ledger failure/);
        assert.equal(fixture.calls.filter(([kind]) => kind === "ledger-create").length, 1);
        assert.equal(fixture.calls.some(([kind]) => kind === "transaction-create"), true);
    } finally {
        prisma.$transaction = original;
        counter.restore();
    }
});

test("daily outflow is reserved with one conditional update and no transaction sum", async () => {
    const prisma = require("../config/prisma");
    const service = require("../src/features/transactions/transactions.service");
    const original = prisma.$transaction;
    const counter = stubDailyOutflowCounter(prisma);
    const fixture = makeTransferTransaction();
    const reservations = [];
    let aggregates = 0;
    fixture.tx.transactions.aggregate = async () => {
        aggregates += 1;
        return { _sum: { Amount: null } };
    };
    fixture.tx.dailyOutflowCounters = {
        updateMany: async ({ where, data }) => {
            reservations.push({ where, data });
            return { count: 1 };
        }
    };
    prisma.$transaction = async (callback) => callback(fixture.tx);
    try {
        await service.transfer("1", "1000000001", "25.5", null, customer);
        assert.equal(aggregates, 0);
        assert.equal(counter.calls.creates, 1);
        assert.equal(reservations.length, 1);
        assert.equal(reservations[0].where.UserID, 42);
        assert.equal(reservations[0].where.OutflowDate.toISOString(), `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
        assert.equal(reservations[0].where.TotalAmount.lte.toString(), "99974.5");
        assert.equal(reservations[0].data.TotalAmount.increment.toString(), "25.5");
    } finally {
        prisma.$transaction = original;
        counter.restore();
    }
});

test("a transfer refused by the daily counter moves no money", async () => {
    const prisma = require("../config/prisma");
    const service = require("../src/features/transactions/transactions.service");
    const original = prisma.$transaction;
    const counter = stubDailyOutflowCounter(prisma);
    const fixture = makeTransferTransaction();
    let reservations = 0;
    fixture.tx.dailyOutflowCounters = {
        updateMany: async () => {
            reservations += 1;
            return { count: 0 };
        }
    };
    prisma.$transaction = async (callback) => callback(fixture.tx);
    try {
        await assert.rejects(
            service.transfer("1", "1000000001", "10", null, customer),
            { statusCode: 409, message: /Daily outflow limit/ }
        );
        assert.equal(reservations, 1);
        assert.equal(
            fixture.calls.some(([kind]) => kind === "balance-update" || kind === "transaction-create" || kind === "ledger-create"),
            false
        );
    } finally {
        prisma.$transaction = original;
        counter.restore();
    }
});

test("a deposit consumes the daily inbound allowance and not the outflow one", async () => {
    const prisma = require("../config/prisma");
    const service = require("../src/features/transactions/transactions.service");
    const original = prisma.$transaction;
    const outflowCounter = stubDailyOutflowCounter(prisma);
    const inflowCounter = stubDailyInflowCounter(prisma);
    const fixture = makeTransferTransaction();
    let outflowReservations = 0;
    let inflowReservations = 0;
    fixture.tx.dailyOutflowCounters = {
        updateMany: async () => {
            outflowReservations += 1;
            return { count: 1 };
        }
    };
    fixture.tx.dailyInflowCounters = {
        updateMany: async () => {
            inflowReservations += 1;
            return { count: 1 };
        }
    };
    prisma.$transaction = async (callback) => callback(fixture.tx);
    try {
        const result = await service.deposit("11", "5", null, customer);
        assert.equal(result.transaction.TransactionID, 9n);
        assert.equal(inflowReservations, 1, "a deposit reserves the daily inbound cap");
        assert.equal(outflowReservations, 0, "a deposit does not consume the outflow allowance");
        assert.equal(inflowCounter.calls.creates, 1, "the inbound counter row is created before the money moves");
        assert.equal(outflowCounter.calls.creates, 0);
    } finally {
        prisma.$transaction = original;
        outflowCounter.restore();
        inflowCounter.restore();
    }
});

test("Auditor can read audit logs but notification APIs require Admin at service layer", async () => {
    const auditRepository = require("../src/features/audit-logs/audit-logs.repository");
    const auditService = require("../src/features/audit-logs/audit-logs.service");
    const notificationRepository = require("../src/features/notifications/notifications.repository");
    const notificationService = require("../src/features/notifications/notifications.service");
    let auditListCalls = 0;
    let notificationCalls = 0;
    await withMethods(auditRepository, {
        findAllAuditLogs: async () => { auditListCalls += 1; return { logs: [], total: 0 }; }
    }, async () => {
        await auditService.getAllAuditLogs(auditor, {});
        await assert.rejects(auditService.getAllAuditLogs(customer, {}), { statusCode: 403 });
    });
    await withMethods(notificationRepository, {
        findAllNotifications: async () => { notificationCalls += 1; return { notifications: [], total: 0 }; }
    }, async () => {
        await assert.rejects(notificationService.getAllNotifications(auditor, {}), { statusCode: 403 });
        await assert.rejects(notificationService.markAllNotificationsAsRead(auditor), { statusCode: 403 });
    });
    assert.equal(auditListCalls, 1);
    assert.equal(notificationCalls, 0);
});

test("Admin user creation resolves one canonical Customer role and rejects ambiguity or unsupported roles", async () => {
    const usersRepository = require("../src/features/users/users.repository");
    const rolesRepository = require("../src/features/roles/roles.repository");
    const usersService = require("../src/features/users/users.service");
    const calls = [];
    await withMethods(usersRepository, {
        findUserByEmail: async () => null,
        createUser: async (data) => { calls.push(data); return data; }
    }, async () => {
        await withMethods(rolesRepository, {
            findRolesByNormalizedName: async () => [{ RoleID: 73, RoleName: " customer ", RoleKey: "CUSTOMER" }]
        }, async () => {
            await usersService.createUser({ FullName: "Customer", Email: "c@example.invalid", Password: "password-123" }, admin);
        });
        assert.equal(calls[0].RoleID, 73);
        for (const matches of [
            [],
            [{ RoleID: 73, RoleName: "Customer", RoleKey: "CUSTOMER" }, { RoleID: 74, RoleName: " customer ", RoleKey: "CUSTOMER" }],
            [{ RoleID: 75, RoleName: "Employee", RoleKey: null }]
        ]) {
            await withMethods(rolesRepository, {
                findRolesByNormalizedName: async () => matches
            }, async () => {
                await assert.rejects(usersService.createUser({
                    FullName: "Another", Email: "another@example.invalid", Password: "password-123"
                }, admin), { statusCode: 500 });
            });
        }
    });
    assert.equal(calls.length, 1, "no user record is created for missing, duplicate, or unsupported roles");
});

test("role management reads require Admin and role mutations remain disabled", async () => {
    const rolesRepository = require("../src/features/roles/roles.repository");
    const rolesService = require("../src/features/roles/roles.service");
    let readCalls = 0;
    await withMethods(rolesRepository, {
        getAllRoles: async () => { readCalls += 1; return []; }
    }, async () => {
        assert.deepEqual(await rolesService.getAllRoles(admin), []);
        await assert.rejects(rolesService.getAllRoles(customer), { statusCode: 403 });
    });
    assert.equal(readCalls, 1);
    await assert.rejects(rolesService.createRole({ RoleName: "NewRole" }), { statusCode: 403 });
    await assert.rejects(rolesService.updateRole("1", {}), { statusCode: 403 });
    await assert.rejects(rolesService.deleteRole("1"), { statusCode: 403 });
});

test("user management service rejects non-Admin access before repository calls", async () => {
    const repository = require("../src/features/users/users.repository");
    const service = require("../src/features/users/users.service");
    let calls = 0;
    await withMethods(repository, {
        getAllUsers: async () => { calls += 1; return []; }
    }, async () => {
        await assert.rejects(service.getAllUsers(customer), { statusCode: 403 });
        assert.deepEqual(await service.getAllUsers(admin), []);
    });
    assert.equal(calls, 1);
});
