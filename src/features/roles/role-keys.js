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
    CUSTOMER_DEFAULT_PERMISSIONS
};
