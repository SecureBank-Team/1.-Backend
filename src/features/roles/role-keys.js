const ROLE_KEYS = Object.freeze({
    ADMIN: "ADMIN",
    EMPLOYEE: "EMPLOYEE",
    CUSTOMER: "CUSTOMER",
    AUDITOR: "AUDITOR"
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
    "roles:list",
    "roles:get-by-name",
    "roles:get-by-id",
    "roles:create",
    "roles:update",
    "roles:delete",
    "users:list",
    "users:search-by-name",
    "users:search-by-email",
    "users:get-by-id",
    "users:list-by-role",
    "users:create",
    "users:update",
    "users:delete",
    "account-types:create",
    "account-types:update",
    "account-types:deactivate",
    "account-types:activate",
    "accounts:close",
    "accounts:freeze",
    "accounts:unfreeze",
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
    AUDITOR_ALLOWED_PERMISSIONS,
    AUDITOR_READ_OPERATIONS,
    ADMIN_ONLY_OPERATIONS,
    CUSTOMER_DEFAULT_PERMISSIONS
};
