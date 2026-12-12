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

const canAccessOwner = (
    principal,
    ownerUserId,
    { permission, scope, operation, action = "read" } = {}
) => {
    if (isAdmin(principal)) {
        return true;
    }

    const roleKey = getRoleKey(principal);

    if (roleKey === ROLE_KEYS.AUDITOR) {
        return isApprovedAuditorRead(operation, permission, action) &&
            hasPermission(principal, permission);
    }

    if (roleKey === ROLE_KEYS.CUSTOMER) {
        return ownerUserId !== undefined &&
            ownerUserId !== null &&
            principal.userId !== undefined &&
            principal.userId !== null &&
            String(ownerUserId) === String(principal.userId);
    }

    if (roleKey !== ROLE_KEYS.EMPLOYEE || !hasPermission(principal, permission)) {
        return false;
    }

    if (!scope || typeof scope !== "object") {
        return false;
    }

    if (scope.type === "all") {
        return true;
    }

    return scope.type === "owner" &&
        ownerUserId !== undefined &&
        ownerUserId !== null &&
        scope.userId !== undefined &&
        scope.userId !== null &&
        String(ownerUserId) === String(scope.userId);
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

    if (ownerUserId !== undefined ||
        scope !== undefined ||
        getRoleKey(principal) === ROLE_KEYS.CUSTOMER) {
        return canAccessOwner(principal, ownerUserId, {
            permission,
            scope,
            operation,
            action
        });
    }

    return true;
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
    canAccessOwner,
    canAccess
};
