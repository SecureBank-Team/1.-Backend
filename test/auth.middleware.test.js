const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const { createAuthenticateToken } = require("../src/features/auth/auth.middleware");
const { createAuthRepository } = require("../src/features/auth/auth.repository");

const SECRET = "a-test-access-secret-that-is-long-enough-123456";
const principal = (overrides = {}) => ({
    UserID: 17,
    FullName: "Test User",
    Email: "test@example.invalid",
    RoleID: 991,
    IsActive: true,
    RoleKey: "CUSTOMER",
    permissions: ["ViewAccounts", "CreateAccount"],
    matchingRoleCount: 1,
    ...overrides
});

const response = () => ({
    statusCode: null,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
});

const invoke = async (t, token, resolvePrincipal) => {
    process.env.ACCESS_TOKEN_SECRET = SECRET;
    let nextCount = 0;
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = response();
    const middleware = createAuthenticateToken({
        resolvePrincipal,
        logger: { error() {} }
    });
    await middleware(req, res, () => { nextCount += 1; });
    return { req, res, nextCount };
};

const accessToken = (claims = {}, options = {}) => jwt.sign({
    UserID: 17,
    tokenType: "access",
    ...claims
}, SECRET, { algorithm: "HS256", expiresIn: "5m", ...options });

test("loads the current database principal on every authenticated request", async (t) => {
    let lookups = 0;
    const resolver = async (userId) => {
        lookups += 1;
        assert.equal(userId, 17);
        return principal({ RoleKey: lookups === 1 ? "CUSTOMER" : "AUDITOR", permissions: ["ViewAuditLogs"] });
    };

    const first = await invoke(t, accessToken(), resolver);
    const second = await invoke(t, accessToken(), resolver);

    assert.equal(lookups, 2);
    assert.equal(first.nextCount, 1);
    assert.equal(first.req.user.roleKey, "CUSTOMER");
    assert.deepEqual(first.req.user.permissions, ["ViewAuditLogs"]);
    assert.equal(second.req.user.roleKey, "AUDITOR");
    assert.equal(second.req.user.RoleID, 991); // Compatibility only.
});

test("repository principal resolution selects current role permissions and detects ambiguity", async (t) => {
    let userQueries = 0;
    const fakePrisma = {
        users: {
            findUnique: async (args) => {
                userQueries += 1;
                assert.equal(args.where.UserID, 17);
                assert.equal(args.select.Roles.select.RoleKey, true);
                assert.equal(args.select.Roles.select.RolePermissions.select.Permissions.select.PermissionName, true);
                return {
                    UserID: 17, FullName: "Test User", Email: "test@example.invalid", RoleID: 991,
                    IsActive: true,
                    Roles: {
                        RoleKey: "CUSTOMER",
                        RolePermissions: [{ Permissions: { PermissionName: "ViewAccounts" } }]
                    }
                };
            }
        },
        roles: { findMany: async () => [{ RoleKey: "CUSTOMER" }] }
    };
    const repository = createAuthRepository(fakePrisma);
    const middleware = createAuthenticateToken({
        resolvePrincipal: repository.findAuthenticatedPrincipalByUserId,
        logger: { error() {} }
    });
    process.env.ACCESS_TOKEN_SECRET = SECRET;

    for (let index = 0; index < 2; index += 1) {
        const req = { headers: { authorization: `Bearer ${accessToken()}` } };
        const res = response();
        let nextCount = 0;
        await middleware(req, res, () => { nextCount += 1; });
        assert.equal(nextCount, 1);
        assert.equal(req.user.roleKey, "CUSTOMER");
        assert.deepEqual(req.user.permissions, ["ViewAccounts"]);
    }
    assert.equal(userQueries, 2);

    const ambiguousRepository = createAuthRepository({
        users: fakePrisma.users,
        roles: { findMany: async () => [{ RoleKey: "CUSTOMER" }, { RoleKey: "CUSTOMER" }] }
    });
    const denied = await invoke(t, accessToken(), ambiguousRepository.findAuthenticatedPrincipalByUserId);
    assert.equal(denied.nextCount, 0);
    assert.equal(denied.res.statusCode, 403);

    const malformedRepository = createAuthRepository({
        users: {
            findUnique: async () => ({
                UserID: 17, FullName: "Test User", Email: "test@example.invalid", RoleID: 991,
                IsActive: true,
                Roles: { RoleKey: " customer ", RolePermissions: [{ Permissions: { PermissionName: "ViewAccounts" } }] }
            })
        },
        roles: { findMany: async () => [{ RoleKey: " customer " }] }
    });
    const malformed = await invoke(t, accessToken(), malformedRepository.findAuthenticatedPrincipalByUserId);
    assert.equal(malformed.nextCount, 0);
    assert.equal(malformed.res.statusCode, 403);
});

test("ignores forged JWT role and permission claims", async (t) => {
    const token = accessToken({
        RoleID: 1,
        role: "ADMIN",
        roleKey: "ADMIN",
        permissions: ["ManageUsers"]
    });
    const result = await invoke(t, token, async () => principal());
    assert.equal(result.req.user.roleKey, "CUSTOMER");
    assert.deepEqual(result.req.user.permissions, ["ViewAccounts", "CreateAccount"]);
    assert.equal(result.req.user.RoleID, 991);
    assert.equal(result.nextCount, 1);
});

test("rejects missing, inactive, malformed, unsupported, and ambiguous principal data", async (t) => {
    const invalidPrincipals = [
        null,
        principal({ IsActive: false }),
        principal({ IsActive: "true" }),
        principal({ RoleKey: null }),
        principal({ RoleKey: "" }),
        principal({ RoleKey: " customer " }),
        principal({ RoleKey: "EMPLOYEE" }),
        principal({ RoleKey: "UNKNOWN" }),
        principal({ matchingRoleCount: 0 }),
        principal({ matchingRoleCount: 2 }),
        principal({ permissions: "ViewAccounts" }),
        principal({ permissions: ["ViewAccounts", null] }),
        principal({ UserID: 0 })
    ];

    for (const value of invalidPrincipals) {
        const result = await invoke(t, accessToken(), async () => value);
        assert.equal(result.nextCount, 0);
        assert.ok([401, 403].includes(result.res.statusCode));
    }
});

test("rejects JWT signature, algorithm, expiry, type, timestamp, and UserID failures", async (t) => {
    const resolver = async () => principal();
    const invalidTokens = [
        jwt.sign({ UserID: 17, tokenType: "access" }, "wrong-secret", { algorithm: "HS256", expiresIn: "5m" }),
        jwt.sign({ UserID: 17, tokenType: "access" }, SECRET, { algorithm: "HS384", expiresIn: "5m" }),
        accessToken({}, { expiresIn: -1 }),
        accessToken({ tokenType: "refresh" }),
        accessToken({ UserID: 0 }),
        accessToken({ UserID: 1.5 }),
        jwt.sign({ UserID: 17, tokenType: "access" }, SECRET, { algorithm: "HS256" }),
        jwt.sign({ UserID: 17, tokenType: "access" }, SECRET, { algorithm: "HS256", noTimestamp: true, expiresIn: "5m" })
    ];
    for (const token of invalidTokens) {
        const result = await invoke(t, token, resolver);
        assert.equal(result.nextCount, 0);
        assert.equal(result.res.statusCode, 401);
    }
});

test("fails closed on principal lookup errors and missing users", async (t) => {
    const failed = await invoke(t, accessToken(), async () => { throw new Error("lookup failed"); });
    assert.equal(failed.nextCount, 0);
    assert.equal(failed.res.statusCode, 500);

    const missing = await invoke(t, accessToken(), async () => null);
    assert.equal(missing.nextCount, 0);
    assert.equal(missing.res.statusCode, 401);
});

test("rejects missing bearer credentials and missing or weak access secrets", async (t) => {
    const middleware = createAuthenticateToken({
        resolvePrincipal: async () => principal(),
        logger: { error() {} }
    });
    const noHeader = response();
    await middleware({ headers: {} }, noHeader, () => assert.fail("next must not run"));
    assert.equal(noHeader.statusCode, 401);

    process.env.ACCESS_TOKEN_SECRET = "short";
    const weakSecret = response();
    await middleware({ headers: { authorization: `Bearer ${accessToken()}` } }, weakSecret,
        () => assert.fail("next must not run"));
    assert.equal(weakSecret.statusCode, 500);
    process.env.ACCESS_TOKEN_SECRET = SECRET;
});

test("verifies access tokens with the existing HS256 allowlist", async (t) => {
    const result = await invoke(t, accessToken(), async () => principal());
    assert.equal(result.nextCount, 1);
});
