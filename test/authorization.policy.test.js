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

test("role identity is read from a canonical roleKey property only", () => {
    assert.equal(getRoleKey({ roleKey: "employee" }), ROLE_KEYS.EMPLOYEE);
    assert.equal(getRoleKey({ RoleKey: "AUDITOR" }), ROLE_KEYS.AUDITOR);
    assert.equal(getRoleKey({ RoleID: 1 }), null);
    assert.equal(getRoleKey(null), null);
});

test("Admin has full access and is the only role allowed Admin-only actions", () => {
    const admin = { roleKey: ROLE_KEYS.ADMIN, permissions: [] };
    const employee = {
        roleKey: ROLE_KEYS.EMPLOYEE,
        permissions: ["ManageRoles", "ManageUsers", "ManageAccountTypes"]
    };

    assert.equal(isAdmin(admin), true);
    assert.equal(hasPermission(admin, "ManageRoles"), true);
    assert.equal(canPerformAction(admin, "update"), true);
    assert.equal(canPerformAdminOnlyAction(admin), true);
    assert.equal(canPerformAdminOnlyAction(employee), false);
    assert.equal(canAccess(employee, {
        permission: "ManageRoles",
        action: "manage-roles"
    }), false);
});

test("every approved Admin-only operation is covered", () => {
    const adminOnlyActions = [
        "manage-roles",
        "manage-users",
        "manage-account-types",
        "close-account",
        "freeze-account",
        "unfreeze-account",
        "create-account-for-another-user"
    ];
    const employee = {
        roleKey: ROLE_KEYS.EMPLOYEE,
        permissions: [
            "ManageRoles",
            "ManageUsers",
            "ManageAccountTypes",
            "CloseAccount",
            "FreezeAccount",
            "CreateAccount"
        ]
    };

    for (const action of adminOnlyActions) {
        assert.equal(isAdminOnlyAction(action), true, `${action} is marked Admin-only`);
        assert.equal(canAccess(employee, {
            permission: "ManageRoles",
            action
        }), false, `${action} cannot be granted to Employee by a permission`);
        assert.equal(canAccess({ roleKey: ROLE_KEYS.ADMIN }, {
            permission: "unseeded-permission",
            action
        }), true, `${action} is allowed to Admin`);
    }

    assert.equal(isAdminOnlyAction("update-account"), false);

    for (const operation of ADMIN_ONLY_OPERATIONS) {
        assert.equal(isAdminOnlyOperation(operation), true, `${operation} is Admin-only`);
        assert.equal(canAccess(employee, {
            permission: "ManageRoles",
            action: "create",
            operation
        }), false, `${operation} cannot be bypassed with a generic action`);
        assert.equal(canAccess({ roleKey: ROLE_KEYS.ADMIN }, {
            permission: "unseeded-permission",
            action: "create",
            operation
        }), true, `${operation} is allowed to Admin`);
    }
    assert.equal(isAdminOnlyOperation("accounts:create"), false);
});

test("Employee permissions require explicit database-assignment data", () => {
    const employee = {
        roleKey: ROLE_KEYS.EMPLOYEE,
        permissions: ["ViewAccounts"]
    };

    assert.equal(hasPermission(employee, "ViewAccounts"), true);
    assert.equal(hasPermission(employee, "MakeTransfer"), false);
    assert.equal(hasPermission({ roleKey: ROLE_KEYS.EMPLOYEE }, "ViewAccounts"), false);
    assert.equal(hasPermission({
        roleKey: ROLE_KEYS.EMPLOYEE,
        permissions: "ViewAccounts"
    }, "ViewAccounts"), false);
});

test("Customer defaults are a cap and assigned permissions remain required", () => {
    const customer = {
        roleKey: ROLE_KEYS.CUSTOMER,
        userId: 42,
        permissions: [...CUSTOMER_DEFAULT_PERMISSIONS, "UpdateAccount"]
    };

    assert.equal(hasPermission(customer, "MakeTransfer"), true);
    assert.equal(hasPermission(customer, "UpdateAccount"), false);
    assert.equal(hasPermission(customer, "ViewAuditLogs"), false);
    assert.equal(hasPermission({ roleKey: ROLE_KEYS.CUSTOMER }, "ViewAccounts"), false);
    assert.equal(hasPermission({
        roleKey: ROLE_KEYS.CUSTOMER,
        permissions: ["UpdateAccount"]
    }, "UpdateAccount"), false);
});

test("Customer access requires an assigned permission and matching resource owner", () => {
    const customer = {
        roleKey: ROLE_KEYS.CUSTOMER,
        userId: 42,
        permissions: ["ViewAccounts"]
    };

    assert.equal(canAccessOwner(customer, 42), true);
    assert.equal(canAccessOwner(customer, "42"), true);
    assert.equal(canAccessOwner(customer, 9), false);
    assert.equal(canAccessOwner(customer, undefined), false);
    assert.equal(canAccess(customer, {
        permission: "ViewAccounts",
        ownerUserId: 9
    }), false);
    assert.equal(canAccess(customer, {
        permission: "ViewAccounts",
        ownerUserId: 42
    }), true);
    assert.equal(canAccess({
        roleKey: ROLE_KEYS.CUSTOMER,
        userId: 42
    }, {
        permission: "ViewAccounts",
        ownerUserId: 42
    }), false);
});

test("Employee owner access requires explicit permission and resource scope", () => {
    const employee = {
        roleKey: ROLE_KEYS.EMPLOYEE,
        userId: 7,
        permissions: ["ViewAccounts"]
    };

    assert.equal(canAccessOwner(employee, 42), false);
    assert.equal(canAccessOwner(employee, 42, {
        permission: "ViewAccounts"
    }), false);
    assert.equal(canAccessOwner(employee, 42, {
        permission: "ViewAccounts",
        scope: { type: "owner", userId: 42 }
    }), true);
    assert.equal(canAccessOwner(employee, 42, {
        permission: "ViewAccounts",
        scope: { type: "owner", userId: 9 }
    }), false);
    assert.equal(canAccessOwner(employee, 42, {
        permission: "ManageUsers",
        scope: { type: "all" }
    }), false);
    assert.equal(canAccessOwner(employee, undefined, {
        permission: "ViewAccounts",
        scope: { type: "owner", userId: 42 }
    }), false);
    assert.equal(canAccessOwner(employee, undefined, {
        permission: "ViewAccounts",
        scope: { type: "all" }
    }), true);
    assert.equal(canAccess(employee, {
        permission: "ViewAccounts",
        ownerUserId: 42
    }), false);
    assert.equal(canAccess(employee, {
        permission: "ViewAccounts",
        ownerUserId: 42,
        scope: { type: "owner", userId: 42 }
    }), true);
});

test("Auditor read access is limited to named operations and matching permissions", () => {
    const auditor = {
        roleKey: ROLE_KEYS.AUDITOR,
        permissions: [...AUDITOR_ALLOWED_PERMISSIONS, "ManageUsers"]
    };

    assert.deepEqual(AUDITOR_READ_OPERATIONS, {
        "accounts:list": "ViewAccounts",
        "accounts:get": "ViewAccounts",
        "transactions:list": "ViewTransactions",
        "transactions:get": "ViewTransactions",
        "audit-logs:list": "ViewAuditLogs",
        "audit-logs:get": "ViewAuditLogs"
    });

    assert.equal(isAuditor(auditor), true);
    assert.equal(canAccess(auditor, {
        operation: "accounts:list",
        permission: "ViewAccounts"
    }), true);
    assert.equal(canAccess(auditor, {
        operation: "transactions:get",
        permission: "ViewTransactions"
    }), true);
    assert.equal(canAccess(auditor, {
        operation: "audit-logs:list",
        permission: "ViewAuditLogs"
    }), true);
    assert.equal(hasPermission(auditor, "ManageUsers"), false);
    assert.equal(canAccess({ roleKey: ROLE_KEYS.AUDITOR }, {
        operation: "accounts:list",
        permission: "ViewAccounts"
    }), false);
});

test("Auditor rejects generic reads, wrong permissions, and unapproved read endpoints", () => {
    const auditor = {
        roleKey: ROLE_KEYS.AUDITOR,
        permissions: [...AUDITOR_ALLOWED_PERMISSIONS]
    };

    assert.equal(canPerformAction(auditor, "read"), false);
    assert.equal(canPerformAction(auditor, "list"), false);
    assert.equal(canAccess(auditor, {
        action: "read",
        permission: "ViewAccounts"
    }), false);
    assert.equal(canAccess(auditor, {
        operation: "accounts:list",
        permission: "ViewTransactions"
    }), false);
    assert.equal(canAccess(auditor, {
        operation: "account-types:list",
        permission: "ViewAccounts"
    }), false);
    assert.equal(canAccess(auditor, {
        operation: "notifications:list",
        permission: "ViewAccounts"
    }), false);
});

test("Auditor rejects every state change, including notification read status", () => {
    const auditor = {
        roleKey: ROLE_KEYS.AUDITOR,
        permissions: [...AUDITOR_ALLOWED_PERMISSIONS, "ManageUsers"]
    };
    const writes = [
        ["accounts:create", "CreateAccount", "create"],
        ["accounts:update", "UpdateAccount", "update"],
        ["accounts:close", "CloseAccount", "close-account"],
        ["accounts:freeze", "FreezeAccount", "freeze-account"],
        ["accounts:unfreeze", "FreezeAccount", "unfreeze-account"],
        ["transactions:deposit", "MakeDeposit", "deposit"],
        ["transactions:withdraw", "MakeWithdrawal", "withdraw"],
        ["transactions:transfer", "MakeTransfer", "transfer"],
        ["notifications:mark-read", "ViewAccounts", "update"],
        ["notifications:mark-all-read", "ViewAccounts", "update"],
        ["roles:create", "ManageRoles", "manage-roles"],
        ["users:update", "ManageUsers", "manage-users"],
        ["beneficiaries:delete", "ManageBeneficiaries", "delete"]
    ];

    for (const [operation, permission, action] of writes) {
        assert.equal(canAccess(auditor, { operation, permission, action }), false, operation);
    }

    assert.equal(canAccess(auditor, {
        operation: "accounts:list",
        permission: "ViewAccounts",
        action: "update"
    }), false);
});

test("unknown roles, malformed permissions, and missing inputs fail closed", () => {
    assert.equal(isAdmin({ roleKey: "1" }), false);
    assert.equal(hasPermission({
        roleKey: "UNKNOWN",
        permissions: ["ViewAccounts"]
    }, "ViewAccounts"), false);
    assert.equal(canPerformAction({ roleKey: "UNKNOWN" }, "read"), false);
    assert.equal(canAccess(null, { permission: "ViewAccounts" }), false);
    assert.equal(canAccess({ roleKey: ROLE_KEYS.EMPLOYEE, permissions: ["ViewAccounts"] }, {
        permission: "ViewAccounts",
        ownerUserId: 42,
        scope: { type: "unknown" }
    }), false);
});
