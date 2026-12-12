const test = require("node:test");
const assert = require("node:assert/strict");

const {
    ROLE_KEYS,
    AUDITOR_ALLOWED_PERMISSIONS,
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
    canPerformAdminOnlyAction,
    canAccessOwner,
    canAccess
} = require("../src/features/roles/authorization.policy");

test("canonical role keys are nonnumeric and normalized", () => {
    assert.deepEqual(ROLE_KEYS, {
        ADMIN: "ADMIN",
        EMPLOYEE: "EMPLOYEE",
        CUSTOMER: "CUSTOMER",
        AUDITOR: "AUDITOR"
    });
    assert.equal(normalizeRoleKey(" admin "), ROLE_KEYS.ADMIN);
    assert.equal(normalizeRoleKey(1), null);
    assert.equal(normalizeRoleKey("  "), null);
});

test("role identity is read from a canonical roleKey property", () => {
    assert.equal(getRoleKey({ roleKey: "employee" }), ROLE_KEYS.EMPLOYEE);
    assert.equal(getRoleKey({ RoleKey: "AUDITOR" }), ROLE_KEYS.AUDITOR);
    assert.equal(getRoleKey({ RoleID: 1 }), null);
    assert.equal(getRoleKey(null), null);
});

test("Admin has all permissions and may perform Admin-only actions", () => {
    const admin = { roleKey: ROLE_KEYS.ADMIN, permissions: [] };

    assert.equal(isAdmin(admin), true);
    assert.equal(hasPermission(admin, "ManageRoles"), true);
    assert.equal(canPerformAction(admin, "transfer"), true);
    assert.equal(canPerformAdminOnlyAction(admin), true);
});

test("Employee permissions require explicit assignment", () => {
    const employee = {
        roleKey: ROLE_KEYS.EMPLOYEE,
        permissions: ["ViewAccounts"]
    };

    assert.equal(hasPermission(employee, "ViewAccounts"), true);
    assert.equal(hasPermission(employee, "MakeTransfer"), false);
    assert.equal(canPerformAdminOnlyAction(employee), false);
});

test("Customer receives only the approved default permissions", () => {
    const customer = {
        roleKey: ROLE_KEYS.CUSTOMER,
        userId: 42,
        permissions: [...CUSTOMER_DEFAULT_PERMISSIONS, "UpdateAccount"]
    };

    assert.equal(hasPermission(customer, "MakeTransfer"), true);
    assert.equal(hasPermission(customer, "UpdateAccount"), false);
    assert.equal(hasPermission(customer, "ViewAuditLogs"), false);
    assert.equal(hasPermission({ roleKey: ROLE_KEYS.CUSTOMER }, "ViewAccounts"), true);
});

test("Customer resource access is limited to owned records", () => {
    const customer = {
        roleKey: ROLE_KEYS.CUSTOMER,
        userId: 42
    };

    assert.equal(canAccessOwner(customer, 42), true);
    assert.equal(canAccessOwner(customer, "42"), true);
    assert.equal(canAccessOwner(customer, 9), false);
    assert.equal(canAccessOwner(customer, undefined), false);
    assert.equal(canAccess(customer, {
        permission: "ViewAccounts",
        action: "read",
        ownerUserId: 9
    }), false);
    assert.equal(canAccess(customer, {
        permission: "ViewAccounts",
        action: "read",
        ownerUserId: 42
    }), true);
});

test("Auditor is limited to assigned approved reads and cannot write", () => {
    const auditor = {
        roleKey: ROLE_KEYS.AUDITOR,
        userId: 88,
        permissions: [...AUDITOR_ALLOWED_PERMISSIONS, "ManageUsers"]
    };

    assert.equal(isAuditor(auditor), true);
    assert.equal(hasPermission(auditor, "ViewAccounts"), true);
    assert.equal(hasPermission(auditor, "ManageUsers"), false);
    assert.equal(hasPermission({ roleKey: ROLE_KEYS.AUDITOR, permissions: [] }, "ViewAccounts"), false);
    assert.equal(canPerformAction(auditor, "read"), true);
    assert.equal(canPerformAction(auditor, "list"), true);
    assert.equal(canPerformAction(auditor, "update"), false);
    assert.equal(canPerformAction(auditor, "mark-read"), false);
    assert.equal(canPerformAdminOnlyAction(auditor), false);
});

test("Auditor may read globally without owner filtering, but never write", () => {
    const auditor = {
        roleKey: ROLE_KEYS.AUDITOR,
        permissions: ["ViewTransactions"]
    };

    assert.equal(canAccessOwner(auditor, 123, "read"), true);
    assert.equal(canAccessOwner(auditor, 123, "update"), false);
    assert.equal(canAccess(auditor, {
        permission: "ViewTransactions",
        action: "read"
    }), true);
    assert.equal(canAccess(auditor, {
        permission: "ViewTransactions",
        action: "delete"
    }), false);
});

test("Admin-only action labels are recognized and fail closed for non-Admins", () => {
    const employee = {
        roleKey: ROLE_KEYS.EMPLOYEE,
        permissions: ["ManageRoles"]
    };

    assert.equal(isAdminOnlyAction("close-account"), true);
    assert.equal(isAdminOnlyAction("freeze-account"), true);
    assert.equal(isAdminOnlyAction("create-account-for-another-user"), true);
    assert.equal(isAdminOnlyAction("view-account"), false);
    assert.equal(isAdminOnlyAction("manage-roles"), true);
    assert.equal(canAccess(employee, {
        permission: "ManageRoles",
        action: "manage-roles"
    }), false);
});

test("unknown roles, malformed permissions, and missing policy inputs fail closed", () => {
    assert.equal(isAdmin({ roleKey: "1" }), false);
    assert.equal(hasPermission({ roleKey: "UNKNOWN", permissions: ["ViewAccounts"] }, "ViewAccounts"), false);
    assert.equal(hasPermission({ roleKey: ROLE_KEYS.EMPLOYEE, permissions: "ViewAccounts" }, "ViewAccounts"), false);
    assert.equal(hasPermission({ roleKey: ROLE_KEYS.EMPLOYEE, permissions: ["ViewAccounts"] }, "  "), false);
    assert.equal(canPerformAction({ roleKey: ROLE_KEYS.AUDITOR }, ""), false);
    assert.equal(canAccess(null, { permission: "ViewAccounts" }), false);
});
