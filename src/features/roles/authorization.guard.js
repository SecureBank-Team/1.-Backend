const { canAccess, isAdmin } = require("./authorization.policy");

const createAuthorizationError = (message = "You are not allowed to perform this action") => {
    const error = new Error(message);
    error.statusCode = 403;
    return error;
};

const assertAccess = (principal, {
    operation,
    action,
    permission,
    ownerUserId
} = {}) => {
    const effectiveOwnerId = ownerUserId ?? principal?.UserID ?? principal?.userId;
    if (!canAccess(principal, { operation, action, permission, ownerUserId: effectiveOwnerId })) {
        throw createAuthorizationError();
    }
    return true;
};

const assertAdmin = (principal) => {
    if (!isAdmin(principal)) throw createAuthorizationError("Admin access is required");
    return true;
};

module.exports = { assertAccess, assertAdmin, createAuthorizationError };
