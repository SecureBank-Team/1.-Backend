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
    CUSTOMER_DEFAULT_PERMISSIONS
};
