const ROLE_KEYS = Object.freeze({
    ADMIN: "ADMIN",
    CUSTOMER: "CUSTOMER",
    AUDITOR: "AUDITOR"
});

// The database keeps an EMPLOYEE role: the RoleKey migration seeds its seven
// permissions, preserves existing assignments, and the preflight requires
// exactly one. The application deliberately does not authenticate or authorize
// employees - no operation is granted to EMPLOYEE and login rejects it as an
// unsupported principal. Listing it here makes that retirement explicit instead
// of leaving it to look like an omission, and keeps it out of ROLE_KEYS, which
// is the set of roles the application accepts.
const RETIRED_ROLE_KEYS = Object.freeze({
    EMPLOYEE: "EMPLOYEE"
});

const AUDITOR_ALLOWED_PERMISSIONS = Object.freeze([
    "ViewAccounts",
    "ViewTransactions",
    "ViewAuditLogs"
]);

const AUDITOR_READ_OPERATIONS = Object.freeze({
    "accounts:list": "ViewAccounts",
    "accounts:get": "ViewAccounts",
    "transactions:list": "ViewTransactions",
    "transactions:get": "ViewTransactions",
    "audit-logs:list": "ViewAuditLogs",
    "audit-logs:get": "ViewAuditLogs"
});

const ADMIN_ONLY_OPERATIONS = Object.freeze([
    "roles:list", "roles:get-by-name", "roles:get-by-id", "roles:create",
    "roles:update", "roles:delete", "users:list", "users:search-by-name",
    "users:search-by-email", "users:get-by-id", "users:list-by-role",
    "users:create", "users:update", "users:delete", "account-types:create",
    "account-types:update", "account-types:deactivate", "account-types:activate",
    "accounts:close", "accounts:freeze", "accounts:unfreeze",
    "accounts:create-for-another-user"
]);

const CUSTOMER_DEFAULT_PERMISSIONS = Object.freeze([
    "ViewAccounts",
    "CreateAccount",
    "MakeDeposit",
    "MakeWithdrawal",
    "MakeTransfer",
    "ViewTransactions",
    "ManageBeneficiaries"
]);

module.exports = {
    ROLE_KEYS,
    RETIRED_ROLE_KEYS,
    AUDITOR_ALLOWED_PERMISSIONS,
    AUDITOR_READ_OPERATIONS,
    ADMIN_ONLY_OPERATIONS,
    CUSTOMER_DEFAULT_PERMISSIONS
};
