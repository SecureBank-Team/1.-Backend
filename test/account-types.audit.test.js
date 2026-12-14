const test = require("node:test");
const assert = require("node:assert/strict");

const { ROLE_KEYS } = require("../src/features/roles/role-keys");
const accountTypesRepository = require("../src/features/account-types/account-types.repository");
const accountTypesService = require("../src/features/account-types/account-types.service");
const { AUDIT_ACTIONS } = require("../src/features/audit-logs/audit-log.writer");
const prisma = require("../config/prisma");

const admin = { UserID: 7, roleKey: ROLE_KEYS.ADMIN, permissions: [] };
const customer = { UserID: 42, roleKey: ROLE_KEYS.CUSTOMER, permissions: [] };

const withHarness = async (overrides, callback) => {
    const originalAuditLogs = prisma.auditLogs;
    const originals = {
        findAccountTypeById: accountTypesRepository.findAccountTypeById,
        findAccountTypeByName: accountTypesRepository.findAccountTypeByName,
        createAccountType: accountTypesRepository.createAccountType,
        updateAccountType: accountTypesRepository.updateAccountType,
        deactivateAccountType: accountTypesRepository.deactivateAccountType,
        activateAccountType: accountTypesRepository.activateAccountType
    };
    const rows = [];

    prisma.auditLogs = {
        create: async ({ data }) => {
            rows.push(data);
            return data;
        }
    };

    accountTypesRepository.findAccountTypeById = async () => ({ AccountTypeID: 3, TypeName: "Savings", IsActive: true });
    accountTypesRepository.findAccountTypeByName = async () => null;
    accountTypesRepository.createAccountType = async (data) => ({ AccountTypeID: 9, ...data });
    accountTypesRepository.updateAccountType = async (id, data) => ({ AccountTypeID: id, ...data });
    accountTypesRepository.deactivateAccountType = async (id) => ({ AccountTypeID: id, IsActive: false });
    accountTypesRepository.activateAccountType = async (id) => ({ AccountTypeID: id, IsActive: true });

    Object.assign(accountTypesRepository, overrides || {});

    try {
        return await callback(rows);
    } finally {
        prisma.auditLogs = originalAuditLogs;
        Object.assign(accountTypesRepository, originals);
    }
};

test("creating an account type writes one audit row with the new record id", async () => {
    await withHarness({}, async (rows) => {
        await accountTypesService.createAccountType({ TypeName: "Fixed Deposit" }, admin);

        assert.equal(rows.length, 1);
        assert.equal(rows[0].ActionType, AUDIT_ACTIONS.ACCOUNT_TYPE_CREATED);
        assert.equal(rows[0].TableName, "AccountTypes");
        assert.equal(rows[0].RecordID, 9n);
        assert.equal(rows[0].UserID, 7);
        assert.match(rows[0].Details, /Fixed Deposit/);
    });
});

test("updating an account type audits the fields that moved, never their values", async () => {
    await withHarness({}, async (rows) => {
        await accountTypesService.updateAccountType(3, { TypeName: "Premium Savings", Description: "Higher rate" }, admin);

        assert.equal(rows.length, 1);
        assert.equal(rows[0].ActionType, AUDIT_ACTIONS.ACCOUNT_TYPE_UPDATED);
        assert.equal(rows[0].RecordID, 3n);
        assert.equal(rows[0].Details, "Changed Description, TypeName");
        assert.equal(rows[0].Details.includes("Premium"), false);
    });
});

test("deactivate and activate are audited separately", async () => {
    await withHarness(
        { findAccountTypeById: async () => ({ AccountTypeID: 3, TypeName: "Savings", IsActive: false }) },
        async (rows) => {
            await accountTypesService.activateAccountType(3, admin);

            assert.equal(rows.length, 1);
            assert.equal(rows[0].ActionType, AUDIT_ACTIONS.ACCOUNT_TYPE_ACTIVATED);
            assert.equal(rows[0].RecordID, 3n);
        }
    );

    await withHarness({}, async (rows) => {
        await accountTypesService.deactivateAccountType(3, admin);

        assert.equal(rows.length, 1);
        assert.equal(rows[0].ActionType, AUDIT_ACTIONS.ACCOUNT_TYPE_DEACTIVATED);
        assert.equal(rows[0].RecordID, 3n);
    });
});

test("a refused mutation writes no audit row", async () => {
    await withHarness({}, async (rows) => {
        await assert.rejects(
            accountTypesService.createAccountType({ TypeName: "Fixed Deposit" }, customer),
            { statusCode: 403 }
        );

        await assert.rejects(
            accountTypesService.updateAccountType(3, { Unknown: "x" }, admin),
            { statusCode: 400 }
        );

        assert.deepEqual(rows, []);
    });
});

test("a duplicate name is refused before anything is audited", async () => {
    await withHarness(
        { findAccountTypeByName: async () => ({ AccountTypeID: 4, TypeName: "Savings" }) },
        async (rows) => {
            await assert.rejects(
                accountTypesService.createAccountType({ TypeName: "Savings" }, admin),
                { statusCode: 409 }
            );

            assert.deepEqual(rows, []);
        }
    );
});
