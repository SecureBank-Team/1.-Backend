const {
    ROLE_KEYS,
    AUDITOR_ALLOWED_PERMISSIONS,
    AUDITOR_READ_OPERATIONS,
    ADMIN_ONLY_OPERATIONS,
    CUSTOMER_DEFAULT_PERMISSIONS
} = require("./role-keys");

const ADMIN_ONLY_ACTIONS = new Set([
    "manage-roles", "manage-users", "manage-account-types", "close-account",
    "freeze-account", "unfreeze-account", "create-account-for-another-user"
]);
const ADMIN_ONLY_OPERATION_SET = new Set(ADMIN_ONLY_OPERATIONS);

// Customer operations are limited to approved Customer capabilities.
// canAccessOwner separately enforces ownership for each allowed operation.
const CUSTOMER_OPERATIONS = Object.freeze({
    "accounts:list": { action: "list", permission: "ViewAccounts" },
    "accounts:get": { action: "read", permission: "ViewAccounts" },
    "accounts:create": { action: "create", permission: "CreateAccount" },
    "account-types:list": { action: "list", permission: "ViewAccounts", ownerRequired: false },
    "account-types:get": { action: "read", permission: "ViewAccounts", ownerRequired: false },
    "transactions:list": { action: "list", permission: "ViewTransactions" },
    "transactions:get": { action: "read", permission: "ViewTransactions" },
    "transactions:deposit": { action: "deposit", permission: "MakeDeposit" },
    "transactions:withdraw": { action: "withdraw", permission: "MakeWithdrawal" },
    "transactions:transfer": { action: "transfer", permission: "MakeTransfer" },
    "beneficiaries:list": { action: "list", permission: "ManageBeneficiaries" },
    "beneficiaries:get": { action: "read", permission: "ManageBeneficiaries" },
    "beneficiaries:create": { action: "create", permission: "ManageBeneficiaries" },
    "beneficiaries:update": { action: "update", permission: "ManageBeneficiaries" },
    "beneficiaries:delete": { action: "delete", permission: "ManageBeneficiaries" }
});

const CANONICAL_ROLE_KEY_SET = new Set(Object.values(ROLE_KEYS));

const getRoleKey = (principal) => {
    if (!principal || typeof principal !== "object") return null;
    const roleKey = principal.roleKey !== undefined
        ? principal.roleKey
        : principal.RoleKey;
    return typeof roleKey === "string" && CANONICAL_ROLE_KEY_SET.has(roleKey)
        ? roleKey
        : null;
};

const normalizeUserId = (userId) => {
    if (typeof userId === "number" && Number.isSafeInteger(userId) && userId > 0) {
        return String(userId);
    }
    if (typeof userId === "string" && /^[1-9]\d*$/.test(userId)) {
        const value = Number(userId);
        return Number.isSafeInteger(value) ? String(value) : null;
    }
    if (typeof userId === "bigint" && userId > 0n) return userId.toString();
    return null;
};

const getAssignedPermissions = (principal) => {
    if (!principal || !Array.isArray(principal.permissions)) return new Set();
    return new Set(principal.permissions
        .filter((permission) => typeof permission === "string")
        .map((permission) => permission.trim())
        .filter(Boolean));
};

const isAdmin = (principal) => getRoleKey(principal) === ROLE_KEYS.ADMIN;
const isAuditor = (principal) => getRoleKey(principal) === ROLE_KEYS.AUDITOR;

const hasPermission = (principal, permissionName) => {
    if (typeof permissionName !== "string" || !permissionName.trim()) return false;
    if (isAdmin(principal)) return true;

    const roleKey = getRoleKey(principal);
    const permission = permissionName.trim();
    const assigned = getAssignedPermissions(principal);

    if (roleKey === ROLE_KEYS.AUDITOR) {
        return AUDITOR_ALLOWED_PERMISSIONS.includes(permission) && assigned.has(permission);
    }
    if (roleKey === ROLE_KEYS.CUSTOMER) {
        return CUSTOMER_DEFAULT_PERMISSIONS.includes(permission) && assigned.has(permission);
    }
    return false;
};

const isApprovedAuditorRead = (operation, permission, action) => {
    if (typeof operation !== "string" || typeof permission !== "string") return false;
    const expectedPermission = AUDITOR_READ_OPERATIONS[operation.trim()];
    if (!expectedPermission || expectedPermission !== permission.trim()) return false;
    const expectedAction = operation.trim().endsWith(":list") ? "list" : "read";
    return typeof action === "string" && action.trim().toLowerCase() === expectedAction;
};

const isApprovedCustomerOperation = (operation, permission, action) => {
    if (typeof operation !== "string" || typeof permission !== "string" || typeof action !== "string") {
        return false;
    }
    const approved = CUSTOMER_OPERATIONS[operation.trim()];
    return Boolean(approved) &&
        approved.permission === permission.trim() &&
        approved.action === action.trim().toLowerCase();
};

const isCustomerOwnerRequired = (operation) => {
    const approved = typeof operation === "string"
        ? CUSTOMER_OPERATIONS[operation.trim()]
        : null;
    return !approved || approved.ownerRequired !== false;
};

const canPerformAction = (principal, action, operation, permission) => {
    if (isAdmin(principal)) return typeof action === "string" && Boolean(action.trim());
    if (isAuditor(principal)) {
        return isApprovedAuditorRead(operation, permission, action) &&
            hasPermission(principal, permission);
    }
    return getRoleKey(principal) === ROLE_KEYS.CUSTOMER &&
        isApprovedCustomerOperation(operation, permission, action);
};

const isAdminOnlyAction = (action) => typeof action === "string" &&
    ADMIN_ONLY_ACTIONS.has(action.trim().toLowerCase());
const isAdminOnlyOperation = (operation) => typeof operation === "string" &&
    ADMIN_ONLY_OPERATION_SET.has(operation.trim());
const canPerformAdminOnlyAction = (principal) => isAdmin(principal);

const canAccessOwner = (principal, ownerUserId, { permission, operation, action } = {}) => {
    if (!hasPermission(principal, permission)) return false;
    if (isAdmin(principal)) return true;
    if (isAuditor(principal)) return isApprovedAuditorRead(operation, permission, action);
    if (getRoleKey(principal) !== ROLE_KEYS.CUSTOMER ||
        !isApprovedCustomerOperation(operation, permission, action)) return false;

    const ownerId = normalizeUserId(ownerUserId);
    const customerId = normalizeUserId(principal.userId ?? principal.UserID);
    return ownerId !== null && customerId !== null && ownerId === customerId;
};

const canAccess = (principal, {
    permission,
    action,
    operation,
    ownerUserId
} = {}) => {
    if ((isAdminOnlyAction(action) || isAdminOnlyOperation(operation)) && !isAdmin(principal)) {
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
    if (isAdmin(principal)) return true;
    if (getRoleKey(principal) === ROLE_KEYS.CUSTOMER &&
        !isCustomerOwnerRequired(operation)) return true;
    return canAccessOwner(principal, ownerUserId, { permission, operation, action });
};

module.exports = {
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
};
