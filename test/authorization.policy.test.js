const test = require("node:test");
const assert = require("node:assert/strict");

const {
    ROLE_KEYS,
    AUDITOR_ALLOWED_PERMISSIONS,
    AUDITOR_READ_OPERATIONS,
    ADMIN_ONLY_OPERATIONS,
    CUSTOMER_DEFAULT_PERMISSIONS
} = require("../src/features/roles/role-keys");
const {
    getRoleKey,
    isAdmin,
    isAuditor,
    hasPermission,
    canPerformAction,
    isAdminOnlyAction,
    isAdminOnlyOperation,
    canPerformAdminOnlyAction,
    canAccessOwner,
    isCustomerOwnerRequired,
    canAccess
} = require("../src/features/roles/authorization.policy");

test("only canonical nonnumeric application roles are supported", () => {
    assert.deepEqual(ROLE_KEYS, { ADMIN: "ADMIN", CUSTOMER: "CUSTOMER", AUDITOR: "AUDITOR" });
    assert.equal(getRoleKey({ RoleID: 1, role: "Admin" }), null);
    assert.equal(getRoleKey({ RoleKey: "CUSTOMER" }), ROLE_KEYS.CUSTOMER);
    assert.equal(hasPermission({ roleKey: "EMPLOYEE", permissions: ["ViewAccounts"] }, "ViewAccounts"), false);
});

test("authorization requires an exact canonical RoleKey in policy and Admin guard", () => {
    const { assertAdmin } = require("../src/features/roles/authorization.guard");
    for (const roleKey of [" admin ", "Admin", "customer", "AUDITOR ", null, undefined, "EMPLOYEE", "1"]) {
        const principal = { UserID: 1, roleKey, RoleKey: roleKey, permissions: ["ManageUsers", ...CUSTOMER_DEFAULT_PERMISSIONS] };
        assert.equal(getRoleKey(principal), null, String(roleKey));
        assert.equal(isAdmin(principal), false, String(roleKey));
        assert.equal(canAccess(principal, { operation: "users:list", action: "list", permission: "ManageUsers" }), false, String(roleKey));
        assert.throws(() => assertAdmin(principal), { statusCode: 403 }, String(roleKey));
    }
    assert.throws(() => assertAdmin({ roleKey: null, RoleKey: ROLE_KEYS.ADMIN }), { statusCode: 403 });
    assert.equal(assertAdmin({ roleKey: ROLE_KEYS.ADMIN }), true);
});

test("Admin receives full access and alone passes Admin-only checks", () => {
    const admin = { roleKey: ROLE_KEYS.ADMIN, permissions: [] };
    const customer = { roleKey: ROLE_KEYS.CUSTOMER, permissions: ["ManageUsers", ...CUSTOMER_DEFAULT_PERMISSIONS] };
    assert.equal(isAdmin(admin), true);
    assert.equal(hasPermission(admin, "ManageRoles"), true);
    assert.equal(canPerformAction(admin, "update"), true);
    assert.equal(canPerformAdminOnlyAction(admin), true);
    assert.equal(canPerformAdminOnlyAction(customer), false);
    for (const action of ["manage-roles", "manage-users", "manage-account-types", "close-account", "freeze-account", "unfreeze-account", "create-account-for-another-user"]) {
        assert.equal(isAdminOnlyAction(action), true);
        assert.equal(canAccess(customer, { permission: "ManageUsers", action, operation: "users:update", ownerUserId: 7 }), false);
    }
    for (const operation of ADMIN_ONLY_OPERATIONS) {
        assert.equal(isAdminOnlyOperation(operation), true);
        assert.equal(canAccess(customer, { permission: "ViewAccounts", operation, action: "read", ownerUserId: 7 }), false);
    }
    assert.equal(canAccess(admin, { permission: "unseeded", operation: "roles:create", action: "create" }), true);
});

test("Customer permissions require an approved assigned permission", () => {
    assert.ok(CUSTOMER_DEFAULT_PERMISSIONS.includes("CreateAccount"));
    assert.ok(!CUSTOMER_DEFAULT_PERMISSIONS.includes("UpdateAccount"));
    const customer = { roleKey: ROLE_KEYS.CUSTOMER, userId: 42, permissions: [...CUSTOMER_DEFAULT_PERMISSIONS, "UpdateAccount"] };
    assert.equal(hasPermission(customer, "CreateAccount"), true);
    assert.equal(hasPermission(customer, "UpdateAccount"), false);
    assert.equal(hasPermission(customer, "ViewAuditLogs"), false);
    assert.equal(hasPermission({ roleKey: ROLE_KEYS.CUSTOMER }, "ViewAccounts"), false);
});

const customer = {
    roleKey: ROLE_KEYS.CUSTOMER,
    userId: 42,
    permissions: [...CUSTOMER_DEFAULT_PERMISSIONS]
};

const CUSTOMER_CASES = [
    ["accounts:list", "list", "ViewAccounts"],
    ["accounts:get", "read", "ViewAccounts"],
    ["accounts:create", "create", "CreateAccount"],
    ["account-types:list", "list", "ViewAccounts"],
    ["account-types:get", "read", "ViewAccounts"],
    ["transactions:list", "list", "ViewTransactions"],
    ["transactions:get", "read", "ViewTransactions"],
    ["transactions:deposit", "deposit", "MakeDeposit"],
    ["transactions:withdraw", "withdraw", "MakeWithdrawal"],
    ["transactions:transfer", "transfer", "MakeTransfer"],
    ["beneficiaries:list", "list", "ManageBeneficiaries"],
    ["beneficiaries:get", "read", "ManageBeneficiaries"],
    ["beneficiaries:create", "create", "ManageBeneficiaries"],
    ["beneficiaries:update", "update", "ManageBeneficiaries"],
    ["beneficiaries:delete", "delete", "ManageBeneficiaries"]
];

test("Customer allows only explicit operation/action/permission combinations", () => {
    for (const [operation, action, permission] of CUSTOMER_CASES) {
        assert.equal(canAccess(customer, { operation, action, permission, ownerUserId: 42 }), true, operation);
        assert.equal(canPerformAction(customer, action, operation, permission), true, operation);
    }
});

test("Customer denies arbitrary, missing, and mismatched operation inputs", () => {
    const invalidCases = [
        { action: "list", permission: "ViewAccounts" },
        { operation: "made-up:list", action: "list", permission: "ViewAccounts" },
        { operation: "accounts:delete", action: "delete", permission: "ViewAccounts" },
        { operation: "accounts:list", action: "delete", permission: "ViewAccounts" },
        { operation: "accounts:list", permission: "ViewAccounts" },
        { operation: "accounts:list", action: "list" },
        { operation: "accounts:list", action: "list", permission: "MakeTransfer" },
        { operation: "transactions:deposit", action: "deposit", permission: "MakeWithdrawal" }
    ];
    for (const args of invalidCases) {
        assert.equal(canAccess(customer, { ...args, ownerUserId: 42 }), false, JSON.stringify(args));
        assert.equal(canPerformAction(customer, args.action, args.operation, args.permission), false, JSON.stringify(args));
    }
});

test("Customer operations require matching ownership, including list and detail", () => {
    for (const [operation, action, permission] of CUSTOMER_CASES) {
        if (!isCustomerOwnerRequired(operation)) continue;
        assert.equal(canAccess(customer, { operation, action, permission, ownerUserId: 9 }), false, operation);
        assert.equal(canAccess(customer, { operation, action, permission }), false, `${operation} missing owner`);
        assert.equal(canAccessOwner(customer, 9, { operation, action, permission }), false, operation);
    }
    assert.equal(canAccessOwner(customer, 42, { operation: "accounts:get", action: "read", permission: "ViewAccounts" }), true);
    assert.equal(canAccessOwner({ ...customer, permissions: [] }, 42, { operation: "accounts:get", action: "read", permission: "ViewAccounts" }), false);
    assert.equal(canAccessOwner({ ...customer, userId: {} }, 42, { operation: "accounts:get", action: "read", permission: "ViewAccounts" }), false);
});

test("Auditor accepts exactly each read operation with its corresponding action", () => {
    assert.deepEqual(AUDITOR_ALLOWED_PERMISSIONS, ["ViewAccounts", "ViewTransactions", "ViewAuditLogs"]);
    assert.deepEqual(AUDITOR_READ_OPERATIONS, {
        "accounts:list": "ViewAccounts", "accounts:get": "ViewAccounts",
        "transactions:list": "ViewTransactions", "transactions:get": "ViewTransactions",
        "audit-logs:list": "ViewAuditLogs", "audit-logs:get": "ViewAuditLogs"
    });
    const auditor = { roleKey: ROLE_KEYS.AUDITOR, permissions: AUDITOR_ALLOWED_PERMISSIONS };
    assert.equal(isAuditor(auditor), true);
    for (const [operation, permission] of Object.entries(AUDITOR_READ_OPERATIONS)) {
        const action = operation.endsWith(":list") ? "list" : "read";
        assert.equal(canAccess(auditor, { operation, permission, action }), true, operation);
    }
});

test("Auditor denies every mismatched or missing action and permission", () => {
    const auditor = { roleKey: ROLE_KEYS.AUDITOR, permissions: [...AUDITOR_ALLOWED_PERMISSIONS] };
    for (const [operation, permission] of Object.entries(AUDITOR_READ_OPERATIONS)) {
        const correctAction = operation.endsWith(":list") ? "list" : "read";
        const wrongAction = correctAction === "list" ? "read" : "list";
        assert.equal(canAccess(auditor, { operation, permission, action: wrongAction }), false, `${operation}/${wrongAction}`);
        assert.equal(canAccess(auditor, { operation, permission }), false, `${operation} missing action`);
        assert.equal(canAccess(auditor, { operation, permission: "MakeTransfer", action: correctAction }), false, `${operation} mismatched permission`);
    }
});

test("Auditor rejects writes, notification access, and unapproved operations", () => {
    const auditor = { roleKey: ROLE_KEYS.AUDITOR, permissions: [...AUDITOR_ALLOWED_PERMISSIONS, "CreateAccount", "ManageUsers"] };
    const denied = [
        ["accounts:create", "create", "CreateAccount"], ["accounts:update", "update", "UpdateAccount"],
        ["accounts:close", "close-account", "CloseAccount"], ["accounts:freeze", "freeze-account", "FreezeAccount"],
        ["accounts:unfreeze", "unfreeze-account", "FreezeAccount"], ["transactions:deposit", "deposit", "MakeDeposit"],
        ["transactions:withdraw", "withdraw", "MakeWithdrawal"], ["transactions:transfer", "transfer", "MakeTransfer"],
        ["notifications:list", "list", "ViewAccounts"], ["notifications:mark-read", "update", "ViewAccounts"],
        ["notifications:mark-all-read", "update", "ViewAccounts"], ["roles:create", "manage-roles", "ManageRoles"],
        ["users:update", "manage-users", "ManageUsers"]
    ];
    for (const [operation, action, permission] of denied) {
        assert.equal(canAccess(auditor, { operation, action, permission }), false, operation);
    }
    assert.equal(hasPermission(auditor, "CreateAccount"), false);
    assert.equal(hasPermission(auditor, "ManageUsers"), false);
});

test("unknown, unsupported, missing, and malformed principals fail closed", () => {
    for (const principal of [null, {}, { roleKey: "UNKNOWN", permissions: ["ViewAccounts"] }, { roleKey: "EMPLOYEE", permissions: ["ViewAccounts"] }, { RoleID: 1, permissions: ["ViewAccounts"] }]) {
        assert.equal(hasPermission(principal, "ViewAccounts"), false);
        assert.equal(canAccess(principal, { operation: "accounts:list", action: "list", permission: "ViewAccounts", ownerUserId: 1 }), false);
    }
    assert.equal(isAdmin({ roleKey: "1" }), false);
    assert.equal(canAccessOwner({ roleKey: ROLE_KEYS.CUSTOMER, userId: {}, permissions: ["ViewAccounts"] }, 1, {
        operation: "accounts:get", action: "read", permission: "ViewAccounts"
    }), false);
});
