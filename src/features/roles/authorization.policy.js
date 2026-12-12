const {
    ROLE_KEYS,
    AUDITOR_ALLOWED_PERMISSIONS,
    CUSTOMER_DEFAULT_PERMISSIONS
} = require("./role-keys");

const READ_ACTIONS = new Set(["read", "list"]);
const ADMIN_ONLY_ACTIONS = new Set([
    "manage-roles",
    "manage-users",
    "manage-account-types",
    "close-account",
    "freeze-account",
    "unfreeze-account",
    "create-account-for-another-user"
]);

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
        return CUSTOMER_DEFAULT_PERMISSIONS.includes(permission);
    }

    if (roleKey === ROLE_KEYS.EMPLOYEE) {
        return assignedPermissions.has(permission);
    }

    return false;
};

const canPerformAction = (principal, action) => {
    if (typeof action !== "string" || !action.trim()) {
        return false;
    }

    if (isAdmin(principal)) {
        return true;
    }

    if (isAuditor(principal)) {
        return READ_ACTIONS.has(action.trim().toLowerCase());
    }

    const roleKey = getRoleKey(principal);
    return roleKey === ROLE_KEYS.EMPLOYEE || roleKey === ROLE_KEYS.CUSTOMER;
};

const isAdminOnlyAction = (action) =>
    typeof action === "string" &&
    ADMIN_ONLY_ACTIONS.has(action.trim().toLowerCase());

const canPerformAdminOnlyAction = (principal) => isAdmin(principal);

const canAccessOwner = (principal, ownerUserId, action = "read") => {
    if (isAdmin(principal)) {
        return true;
    }

    if (isAuditor(principal)) {
        return READ_ACTIONS.has(String(action).trim().toLowerCase());
    }

    if (getRoleKey(principal) === ROLE_KEYS.CUSTOMER) {
        return ownerUserId !== undefined &&
            ownerUserId !== null &&
            principal.userId !== undefined &&
            principal.userId !== null &&
            String(ownerUserId) === String(principal.userId);
    }

    // Employee access is determined by explicit permission checks elsewhere.
    return getRoleKey(principal) === ROLE_KEYS.EMPLOYEE;
};

const canAccess = (principal, { permission, action = "read", ownerUserId } = {}) => {
    if (isAdminOnlyAction(action) && !canPerformAdminOnlyAction(principal)) {
        return false;
    }

    if (!canPerformAction(principal, action) || !hasPermission(principal, permission)) {
        return false;
    }

    if (getRoleKey(principal) === ROLE_KEYS.CUSTOMER) {
        return canAccessOwner(principal, ownerUserId, action);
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
    canPerformAdminOnlyAction,
    canAccessOwner,
    canAccess
};
