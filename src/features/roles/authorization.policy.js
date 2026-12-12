const {
    ROLE_KEYS,
    AUDITOR_ALLOWED_PERMISSIONS,
    AUDITOR_READ_OPERATIONS,
    ADMIN_ONLY_OPERATIONS,
    CUSTOMER_DEFAULT_PERMISSIONS
} = require("./role-keys");

const ADMIN_ONLY_ACTIONS = new Set([
    "manage-roles",
    "manage-users",
    "manage-account-types",
    "close-account",
    "freeze-account",
    "unfreeze-account",
    "create-account-for-another-user"
]);
const ADMIN_ONLY_OPERATION_SET = new Set(ADMIN_ONLY_OPERATIONS);
const trustedEmployeeScopes = new WeakMap();

const normalizeRoleKey = (roleKey) => {
    if (typeof roleKey !== "string") {
        return null;
    }

    const normalized = roleKey.trim().toUpperCase();
    return normalized || null;
};

const getRoleKey = (principal) => {
    if (!principal || typeof principal !== "object") {
        return null;
    }

    return normalizeRoleKey(principal.roleKey ?? principal.RoleKey);
};

const normalizeUserId = (userId) => {
    if (typeof userId === "number" && Number.isSafeInteger(userId) && userId > 0) {
        return String(userId);
    }

    if (typeof userId === "string" && /^[1-9]\d*$/.test(userId)) {
        const value = Number(userId);
        return Number.isSafeInteger(value) ? String(value) : null;
    }

    if (typeof userId === "bigint" && userId > 0n) {
        return userId.toString();
    }

    return null;
};

const getAssignedPermissions = (principal) => {
    if (!principal || !Array.isArray(principal.permissions)) {
        return new Set();
    }

    return new Set(
        principal.permissions
            .filter((permission) => typeof permission === "string")
            .map((permission) => permission.trim())
            .filter(Boolean)
    );
};

const isAdmin = (principal) => getRoleKey(principal) === ROLE_KEYS.ADMIN;
const isAuditor = (principal) => getRoleKey(principal) === ROLE_KEYS.AUDITOR;

const hasPermission = (principal, permissionName) => {
    if (typeof permissionName !== "string" || !permissionName.trim()) {
        return false;
    }

    if (isAdmin(principal)) {
        return true;
    }

    const roleKey = getRoleKey(principal);
    const permission = permissionName.trim();
    const assignedPermissions = getAssignedPermissions(principal);

    if (roleKey === ROLE_KEYS.AUDITOR) {
        return AUDITOR_ALLOWED_PERMISSIONS.includes(permission) &&
            assignedPermissions.has(permission);
    }

    if (roleKey === ROLE_KEYS.CUSTOMER) {
        return CUSTOMER_DEFAULT_PERMISSIONS.includes(permission) &&
            assignedPermissions.has(permission);
    }

    if (roleKey === ROLE_KEYS.EMPLOYEE) {
        return assignedPermissions.has(permission);
    }

    return false;
};

const isApprovedAuditorRead = (operation, permission, action) => {
    if (typeof operation !== "string") {
        return false;
    }

    const approvedPermission = AUDITOR_READ_OPERATIONS[operation.trim()];
    if (!approvedPermission || approvedPermission !== permission) {
        return false;
    }

    return action === undefined ||
        (typeof action === "string" &&
            ["read", "list"].includes(action.trim().toLowerCase()));
};

const canPerformAction = (principal, action, operation, permission) => {
    if (isAdmin(principal)) {
        return typeof action === "string" && Boolean(action.trim());
    }

    if (isAuditor(principal)) {
        return isApprovedAuditorRead(operation, permission, action) &&
            hasPermission(principal, permission);
    }

    if (typeof action !== "string" || !action.trim()) {
        return false;
    }

    const roleKey = getRoleKey(principal);
    return roleKey === ROLE_KEYS.EMPLOYEE || roleKey === ROLE_KEYS.CUSTOMER;
};

const isAdminOnlyAction = (action) =>
    typeof action === "string" &&
    ADMIN_ONLY_ACTIONS.has(action.trim().toLowerCase());

const isAdminOnlyOperation = (operation) =>
    typeof operation === "string" &&
    ADMIN_ONLY_OPERATION_SET.has(operation.trim());

const canPerformAdminOnlyAction = (principal) => isAdmin(principal);

// Call only from trusted server code after deriving scope from verified policy
// and database state. Never pass request body, query, or header data here.
const createTrustedEmployeeScope = (principal, permission, definition) => {
    if (
        getRoleKey(principal) !== ROLE_KEYS.EMPLOYEE ||
        !normalizeUserId(principal.userId) ||
        !hasPermission(principal, permission) ||
        !definition ||
        typeof definition !== "object"
    ) {
        return null;
    }

    let scope;

    if (definition.type === "all") {
        scope = Object.freeze({ type: "all" });
    } else if (definition.type === "owner") {
        const userId = normalizeUserId(definition.userId);
        if (!userId) {
            return null;
        }
        scope = Object.freeze({ type: "owner", userId });
    } else {
        return null;
    }

    trustedEmployeeScopes.set(scope, {
        employeeUserId: normalizeUserId(principal.userId),
        permission: permission.trim()
    });

    return scope;
};

const isTrustedEmployeeScope = (principal, permission, scope) => {
    if (!scope || typeof scope !== "object") {
        return false;
    }

    const grant = trustedEmployeeScopes.get(scope);
    return Boolean(
        grant &&
        grant.employeeUserId === normalizeUserId(principal?.userId) &&
        grant.permission === permission &&
        hasPermission(principal, permission)
    );
};

const canAccessOwner = (
    principal,
    ownerUserId,
    { permission, scope, operation, action = "read" } = {}
) => {
    if (!hasPermission(principal, permission)) {
        return false;
    }

    const roleKey = getRoleKey(principal);

    if (roleKey === ROLE_KEYS.ADMIN) {
        return true;
    }

    if (roleKey === ROLE_KEYS.AUDITOR) {
        return isApprovedAuditorRead(operation, permission, action);
    }

    const normalizedOwnerId = normalizeUserId(ownerUserId);

    if (roleKey === ROLE_KEYS.CUSTOMER) {
        const customerUserId = normalizeUserId(principal.userId);
        return normalizedOwnerId !== null &&
            customerUserId !== null &&
            normalizedOwnerId === customerUserId;
    }

    if (
        roleKey !== ROLE_KEYS.EMPLOYEE ||
        !isTrustedEmployeeScope(principal, permission, scope)
    ) {
        return false;
    }

    if (scope.type === "all") {
        // Collections may be global; detail access still needs a known owner.
        return action === "list" || normalizedOwnerId !== null;
    }

    if (scope.type === "owner") {
        const scopeOwnerId = normalizeUserId(scope.userId);
        if (!scopeOwnerId) {
            return false;
        }

        if (action === "list" && normalizedOwnerId === null) {
            return true;
        }

        return normalizedOwnerId !== null && normalizedOwnerId === scopeOwnerId;
    }

    return false;
};

const canAccess = (
    principal,
    { permission, action = "read", operation, ownerUserId, scope } = {}
) => {
    if ((isAdminOnlyAction(action) || isAdminOnlyOperation(operation)) &&
        !canPerformAdminOnlyAction(principal)) {
        return false;
    }

    if (isAuditor(principal)) {
        return isApprovedAuditorRead(operation, permission, action) &&
            hasPermission(principal, permission);
    }

    if (!canPerformAction(principal, action, operation, permission) ||
        !hasPermission(principal, permission)) {
        return false;
    }

    const roleKey = getRoleKey(principal);
    if (roleKey === ROLE_KEYS.ADMIN) {
        return true;
    }

    // Customer and Employee access is always scope checked. For list calls,
    // an Employee scope may itself constrain the query to one owner or all.
    return canAccessOwner(principal, ownerUserId, {
        permission,
        scope,
        operation,
        action
    });
};

module.exports = {
    normalizeRoleKey,
    getRoleKey,
    isAdmin,
    isAuditor,
    hasPermission,
    canPerformAction,
    isAdminOnlyAction,
    isAdminOnlyOperation,
    canPerformAdminOnlyAction,
    createTrustedEmployeeScope,
    canAccessOwner,
    canAccess
};
