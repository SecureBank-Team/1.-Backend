const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");

const ACCESS_SECRET = "isolated-route-test-access-secret-over-32-bytes";
const { ROLE_KEYS, CUSTOMER_DEFAULT_PERMISSIONS, AUDITOR_ALLOWED_PERMISSIONS } = require("../src/features/roles/role-keys");
const authMiddlewareModule = require("../src/features/auth/auth.middleware");

const principals = new Map([
    [1, { UserID: 1, FullName: "Admin", Email: "admin@example.invalid", IsActive: true, RoleKey: ROLE_KEYS.ADMIN, permissions: [], matchingRoleCount: 1 }],
    [2, { UserID: 2, FullName: "Customer", Email: "customer@example.invalid", IsActive: true, RoleKey: ROLE_KEYS.CUSTOMER, permissions: [...CUSTOMER_DEFAULT_PERMISSIONS], matchingRoleCount: 1 }],
    [3, { UserID: 3, FullName: "Auditor", Email: "auditor@example.invalid", IsActive: true, RoleKey: ROLE_KEYS.AUDITOR, permissions: [...AUDITOR_ALLOWED_PERMISSIONS], matchingRoleCount: 1 }],
    [4, { UserID: 4, FullName: "No Permissions", Email: "none@example.invalid", IsActive: true, RoleKey: ROLE_KEYS.CUSTOMER, permissions: [], matchingRoleCount: 1 }]
]);

const tokenFor = (userId, extraClaims = {}) => jwt.sign(
    { UserID: userId, tokenType: "access", ...extraClaims },
    ACCESS_SECRET,
    { algorithm: "HS256", expiresIn: "5m" }
);

const routeCases = [
    ["GET", "/api/accounts/my"], ["GET", "/api/accounts/"], ["GET", "/api/accounts/1"],
    ["POST", "/api/accounts/", { AccountTypeID: 1 }], ["PUT", "/api/accounts/1", { AccountTypeID: 1 }],
    ["DELETE", "/api/accounts/1"], ["PATCH", "/api/accounts/1/freeze"], ["PATCH", "/api/accounts/1/unfreeze"],
    ["GET", "/api/account-types/"], ["GET", "/api/account-types/1"],
    ["POST", "/api/account-types/", { TypeName: "Gold" }], ["PUT", "/api/account-types/1", { TypeName: "Gold" }],
    ["PATCH", "/api/account-types/1/deactivate"], ["PATCH", "/api/account-types/1/activate"],
    ["POST", "/api/transactions/deposit", { accountId: 1, amount: "1" }],
    ["POST", "/api/transactions/withdraw", { accountId: 1, amount: "1" }],
    ["POST", "/api/transactions/transfer", { fromAccountId: 1, toAccountId: 2, amount: "1" }],
    ["GET", "/api/transactions/history"], ["GET", "/api/transactions/1"],
    ["GET", "/api/beneficiaries/"], ["GET", "/api/beneficiaries/1"],
    ["POST", "/api/beneficiaries/", { BeneficiaryName: "External", AccountNumber: "EXT-123" }],
    ["PUT", "/api/beneficiaries/1", { Nickname: "Payee" }], ["DELETE", "/api/beneficiaries/1"],
    ["GET", "/api/audit-logs/"], ["GET", "/api/audit-logs/1"],
    ["GET", "/api/users/"], ["POST", "/api/users/", { FullName: "New", Email: "new@example.invalid", Password: "password-123" }],
    ["GET", "/api/users/search?name=Admin"], ["GET", "/api/users/search/email?email=admin%40example.invalid"],
    ["GET", "/api/users/1"], ["GET", "/api/users/role/CUSTOMER"],
    ["PUT", "/api/users/2", { FullName: "Updated" }], ["DELETE", "/api/users/2"],
    ["GET", "/api/roles/"], ["GET", "/api/roles/name/Customer"], ["GET", "/api/roles/1"],
    ["POST", "/api/roles/", { RoleName: "Custom" }], ["PUT", "/api/roles/1", { RoleName: "Custom" }], ["DELETE", "/api/roles/1"],
    ["GET", "/api/notifications/"], ["GET", "/api/notifications/1"],
    ["PATCH", "/api/notifications/read-all"], ["PATCH", "/api/notifications/1/read"]
];

const auditorAllowed = new Set([
    "GET /api/accounts/", "GET /api/accounts/my", "GET /api/accounts/1",
    "GET /api/transactions/history", "GET /api/transactions/1",
    "GET /api/audit-logs/", "GET /api/audit-logs/1"
]);
const customerAllowed = new Set([
    "GET /api/accounts/", "GET /api/accounts/my", "GET /api/accounts/1", "POST /api/accounts/",
    "GET /api/account-types/", "GET /api/account-types/1",
    "POST /api/transactions/deposit", "POST /api/transactions/withdraw", "POST /api/transactions/transfer",
    "GET /api/transactions/history", "GET /api/transactions/1",
    "GET /api/beneficiaries/", "GET /api/beneficiaries/1", "POST /api/beneficiaries/",
    "PUT /api/beneficiaries/1", "DELETE /api/beneficiaries/1"
]);

const makeServiceStubs = () => ({
    accounts: { getAllAccounts: async () => [], getAccountById: async () => ({}), getMyAccounts: async () => [], createAccount: async () => ({}), updateAccount: async () => ({}), deleteAccount: async () => ({}), freezeAccount: async () => ({}), unfreezeAccount: async () => ({}) },
    accountTypes: { getAllAccountTypes: async () => [], getAccountTypeById: async () => ({}), createAccountType: async () => ({}), updateAccountType: async () => ({}), deactivateAccountType: async () => ({}), activateAccountType: async () => ({}) },
    beneficiaries: { getAllBeneficiaries: async () => [], getBeneficiaryById: async () => ({}), createBeneficiary: async () => ({}), updateBeneficiary: async () => ({}), deleteBeneficiary: async () => ({}) },
    auditLogs: { getAllAuditLogs: async () => ({ logs: [], pagination: { total: 0 } }), getAuditLogById: async () => ({}) },
    notifications: { getAllNotifications: async () => ({ notifications: [], pagination: { total: 0 } }), getNotificationById: async () => ({}), markNotificationAsRead: async () => ({}), markAllNotificationsAsRead: async () => ({ updatedCount: 0 }) },
    roles: { getAllRoles: async () => [], getRoleByName: async () => ({}), getRoleById: async () => ({}) },
    users: { getAllUsers: async () => [], createUser: async () => ({}), getUserByName: async () => [], getUserByEmail: async () => [], getUserById: async () => ({}), getUsersByRole: async () => [], updateUser: async () => ({}), deleteUser: async () => ({}) },
    transactions: { deposit: async () => ({}), withdraw: async () => ({}), transfer: async () => ({}), getTransactions: async () => [], getTransactionById: async () => ({}) }
});

test("mounted feature routers require authentication and enforce the declared role policy", async (t) => {
    process.env.ACCESS_TOKEN_SECRET = ACCESS_SECRET;
    const serviceStubs = makeServiceStubs();
    const serviceModules = {
        accounts: require("../src/features/accounts/accounts.service"),
        accountTypes: require("../src/features/account-types/account-types.service"),
        beneficiaries: require("../src/features/beneficiaries/beneficiaries.service"),
        auditLogs: require("../src/features/audit-logs/audit-logs.service"),
        notifications: require("../src/features/notifications/notifications.service"),
        roles: require("../src/features/roles/roles.service"),
        users: require("../src/features/users/users.service"),
        transactions: require("../src/features/transactions/transactions.service")
    };
    const originals = new Map();
    for (const [moduleName, module] of Object.entries(serviceModules)) {
        originals.set(module, Object.fromEntries(Object.keys(serviceStubs[moduleName]).map((name) => [name, module[name]])));
        Object.assign(module, serviceStubs[moduleName]);
    }

    const previousAuth = authMiddlewareModule.authenticateToken;
    authMiddlewareModule.authenticateToken = authMiddlewareModule.createAuthenticateToken({
        resolvePrincipal: async (userId) => principals.get(userId) || null,
        logger: { error() {} }
    });

    let server;
    try {
        const app = express();
        app.use(express.json());
        for (const [mount, file] of [
            ["/api/accounts", "accounts"], ["/api/account-types", "account-types"],
            ["/api/transactions", "transactions"], ["/api/beneficiaries", "beneficiaries"],
            ["/api/audit-logs", "audit-logs"], ["/api/users", "users"],
            ["/api/roles", "roles"], ["/api/notifications", "notifications"]
        ]) app.use(mount, require(`../src/features/${file}/${file}.routes`));

        server = await new Promise((resolve) => {
            const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
        });
        const baseUrl = `http://127.0.0.1:${server.address().port}`;
        const request = async ([method, path, body], userId, extraClaims = {}) => {
            const headers = {};
            if (userId !== null) headers.Authorization = `Bearer ${tokenFor(userId, extraClaims)}`;
            if (body) headers["Content-Type"] = "application/json";
            return fetch(`${baseUrl}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
        };

        for (const routeCase of routeCases) {
            const response = await request(routeCase, null);
            assert.equal(response.status, 401, `unauthenticated ${routeCase[0]} ${routeCase[1]}`);
        }

        for (const routeCase of routeCases) {
            const key = `${routeCase[0]} ${routeCase[1]}`;
            const roleMutation = key.startsWith("POST /api/roles/") || key.startsWith("PUT /api/roles/") || key.startsWith("DELETE /api/roles/");
            const adminResponse = await request(routeCase, 1);
            assert.equal(adminResponse.status < 300 && !roleMutation, !roleMutation, `Admin ${key}`);
            if (roleMutation) {
                assert.ok(
                    adminResponse.status >= 400,
                    `role mutation ${key} must be rejected`
                );
            }

            const customerResponse = await request(routeCase, 2);
            assert.equal(customerResponse.status < 300, customerAllowed.has(key), `Customer ${key}`);

            const auditorResponse = await request(routeCase, 3);
            assert.equal(auditorResponse.status < 300, auditorAllowed.has(key), `Auditor ${key}`);
        }

        const noPermission = await request(["GET", "/api/accounts/"], 4);
        assert.equal(noPermission.status, 403);
        const forgedRole = await request(["GET", "/api/users/"], 2, { roleKey: ROLE_KEYS.ADMIN, RoleID: 1, RoleName: "Admin" });
        assert.equal(forgedRole.status, 403);
    } finally {
        if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
        authMiddlewareModule.authenticateToken = previousAuth;
        for (const [module, methods] of originals) Object.assign(module, methods);
    }
});
