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
    normalizeRoleKey,
    getRoleKey,
    isAdmin,
    isAuditor,
    hasPermission,
    canPerformAction,
    isAdminOnlyAction,
    isAdminOnlyOperation,
    canPerformAdminOnlyAction,
    canAccessOwner,
    canAccess
} = require("../src/features/roles/authorization.policy");

test("only canonical nonnumeric application roles are supported", () => {
    assert.deepEqual(ROLE_KEYS, { ADMIN: "ADMIN", CUSTOMER: "CUSTOMER", AUDITOR: "AUDITOR" });
    assert.equal(normalizeRoleKey(" admin "), ROLE_KEYS.ADMIN);
    assert.equal(normalizeRoleKey(1), null);
    assert.equal(getRoleKey({ RoleID: 1, role: "Admin" }), null);
    assert.equal(getRoleKey({ RoleKey: "CUSTOMER" }), ROLE_KEYS.CUSTOMER);
    assert.equal(getRoleKey({ roleKey: "EMPLOYEE" }), "EMPLOYEE");
    assert.equal(hasPermission({ roleKey: "EMPLOYEE", permissions: ["ViewAccounts"] }, "ViewAccounts"), false);
});

test("Admin is unrestricted by assigned permission lists and alone passes admin-only checks", () => {
    const admin = { roleKey: ROLE_KEYS.ADMIN, permissions: [] };
    const customer = { roleKey: ROLE_KEYS.CUSTOMER, permissions: ["ManageUsers"] };
    assert.equal(isAdmin(admin), true);
    assert.equal(hasPermission(admin, "ManageRoles"), true);
    assert.equal(canPerformAction(admin, "update"), true);
    assert.equal(canPerformAdminOnlyAction(admin), true);
    assert.equal(canPerformAdminOnlyAction(customer), false);
    for (const action of ["manage-roles", "manage-users", "manage-account-types", "close-account", "freeze-account", "unfreeze-account", "create-account-for-another-user"]) {
        assert.equal(isAdminOnlyAction(action), true);
        assert.equal(canAccess(customer, { permission: "ManageUsers", action }), false);
    }
    for (const operation of ADMIN_ONLY_OPERATIONS) {
        assert.equal(isAdminOnlyOperation(operation), true);
        assert.equal(canAccess(customer, { permission: "ViewAccounts", operation, action: "read", ownerUserId: 7 }), false);
    }
    assert.equal(canAccess(admin, { permission: "unseeded", operation: "roles:create", action: "create" }), true);
});

test("Customer permissions require verified assignment and stay within approved defaults", () => {
    assert.ok(CUSTOMER_DEFAULT_PERMISSIONS.includes("CreateAccount"));
    assert.ok(!CUSTOMER_DEFAULT_PERMISSIONS.includes("UpdateAccount"));
    const customer = { roleKey: ROLE_KEYS.CUSTOMER, userId: 42, permissions: [...CUSTOMER_DEFAULT_PERMISSIONS, "UpdateAccount"] };
    assert.equal(hasPermission(customer, "CreateAccount"), true);
    assert.equal(hasPermission(customer, "UpdateAccount"), false);
    assert.equal(hasPermission(customer, "ViewAuditLogs"), false);
    assert.equal(hasPermission({ roleKey: ROLE_KEYS.CUSTOMER }, "ViewAccounts"), false);
});

test("Customer owner access requires both permission and matching established owner", () => {
    const customer = { roleKey: ROLE_KEYS.CUSTOMER, userId: 42, permissions: ["ViewAccounts"] };
    assert.equal(canAccessOwner(customer, 42, { permission: "ViewAccounts" }), true);
    assert.equal(canAccessOwner(customer, 9, { permission: "ViewAccounts" }), false);
    assert.equal(canAccessOwner(customer, 42, { permission: "MakeTransfer" }), false);
    assert.equal(canAccessOwner({ roleKey: ROLE_KEYS.CUSTOMER, userId: 42 }, 42, { permission: "ViewAccounts" }), false);
    assert.equal(canAccessOwner({ roleKey: ROLE_KEYS.CUSTOMER, userId: {} }, 42, { permission: "ViewAccounts" }), false);
    assert.equal(canAccessOwner(customer, {}, { permission: "ViewAccounts" }), false);
    assert.equal(canAccess(customer, { permission: "ViewAccounts", action: "list" }), false);
    assert.equal(canAccess(customer, { permission: "ViewAccounts", action: "list", ownerUserId: 42 }), true);
    assert.equal(canAccess(customer, { permission: "ViewAccounts", action: "read", ownerUserId: 9 }), false);
});

test("Auditor is restricted to six assigned read operations and three permissions", () => {
    assert.deepEqual(AUDITOR_ALLOWED_PERMISSIONS, ["ViewAccounts", "ViewTransactions", "ViewAuditLogs"]);
    assert.deepEqual(AUDITOR_READ_OPERATIONS, {
        "accounts:list": "ViewAccounts", "accounts:get": "ViewAccounts",
        "transactions:list": "ViewTransactions", "transactions:get": "ViewTransactions",
        "audit-logs:list": "ViewAuditLogs", "audit-logs:get": "ViewAuditLogs"
    });
    const auditor = { roleKey: ROLE_KEYS.AUDITOR, permissions: [...AUDITOR_ALLOWED_PERMISSIONS, "CreateAccount", "ManageUsers"] };
    assert.equal(isAuditor(auditor), true);
    for (const [operation, permission] of Object.entries(AUDITOR_READ_OPERATIONS)) {
        assert.equal(canAccess(auditor, { operation, permission, action: "list" }), true);
    }
    assert.equal(hasPermission(auditor, "CreateAccount"), false);
    assert.equal(hasPermission(auditor, "ManageUsers"), false);
    assert.equal(canAccess({ roleKey: ROLE_KEYS.AUDITOR, permissions: ["ViewAccounts"] }, {
        operation: "accounts:list", permission: "ViewAccounts", action: "list"
    }), true);
    assert.equal(canAccess({ roleKey: ROLE_KEYS.AUDITOR, permissions: [] }, {
        operation: "accounts:list", permission: "ViewAccounts", action: "list"
    }), false);
});

test("Auditor rejects writes, notifications, generic reads, and mismatched permissions", () => {
    const auditor = { roleKey: ROLE_KEYS.AUDITOR, permissions: [...AUDITOR_ALLOWED_PERMISSIONS] };
    assert.equal(canPerformAction(auditor, "read"), false);
    assert.equal(canAccess(auditor, { permission: "ViewAccounts", action: "read" }), false);
    assert.equal(canAccess(auditor, { operation: "accounts:list", permission: "ViewTransactions", action: "list" }), false);
    for (const operation of ["accounts:create", "accounts:update", "accounts:close", "accounts:freeze", "accounts:unfreeze", "transactions:deposit", "transactions:withdraw", "transactions:transfer", "notifications:list", "notifications:mark-read", "notifications:mark-all-read", "roles:create", "users:update"]) {
        assert.equal(canAccess(auditor, { operation, permission: "ViewAccounts", action: "update" }), false, operation);
    }
    assert.equal(canAccess(auditor, { operation: "accounts:list", permission: "ViewAccounts", action: "update" }), false);
});

test("unknown, unsupported, and malformed principals fail closed", () => {
    for (const principal of [null, {}, { roleKey: "UNKNOWN", permissions: ["ViewAccounts"] }, { RoleID: 1, permissions: ["ViewAccounts"] }]) {
        assert.equal(hasPermission(principal, "ViewAccounts"), false);
        assert.equal(canAccess(principal, { permission: "ViewAccounts", action: "list", ownerUserId: 1 }), false);
    }
    assert.equal(isAdmin({ roleKey: "1" }), false);
    assert.equal(canAccessOwner({ roleKey: ROLE_KEYS.CUSTOMER, userId: {}, permissions: ["ViewAccounts"] }, 1, { permission: "ViewAccounts" }), false);
});
