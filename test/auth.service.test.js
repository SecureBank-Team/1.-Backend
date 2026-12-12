const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const { createAuthService } = require("../src/features/auth/auth.service");
const { createAuthRepository } = require("../src/features/auth/auth.repository");

const ACCESS_SECRET = "a-test-access-secret-that-is-long-enough-123456";
const REFRESH_SECRET = "a-test-refresh-secret-that-is-long-enough-654321";
const user = {
    UserID: 23,
    FullName: "Customer Example",
    Email: "customer@example.invalid",
    PasswordHash: "hash",
    Phone: null,
    RoleID: 734,
    IsActive: true
};

const makeHarness = (overrides = {}) => {
    const calls = { createdUsers: [], createdRefreshTokens: [], rotations: [], revocations: [] };
    const prisma = {
        users: {
            create: async ({ data, select }) => {
                calls.createdUsers.push({ data, select });
                return { UserID: 24, FullName: data.FullName, Email: data.Email, Phone: data.Phone,
                    RoleID: data.RoleID, IsActive: data.IsActive, CreatedAt: new Date(0) };
            }
        },
        $queryRaw: async () => [{ RemainingMs: 0 }]
    };
    const authRepository = {
        findRolesByNormalizedName: async () => [{ RoleID: 734, RoleName: "Customer" }],
        findUserByEmail: async () => user,
        findUserById: async () => user,
        findAuthenticatedPrincipalByUserId: async () => ({
            ...user, RoleKey: "CUSTOMER", permissions: ["ViewAccounts"], matchingRoleCount: 1
        }),
        createRefreshToken: async (data) => { calls.createdRefreshTokens.push(data); },
        findRefreshTokenByHash: async () => ({
            UserID: user.UserID,
            RevokedAt: null,
            ExpiresAt: new Date(Date.now() + 60_000)
        }),
        rotateRefreshToken: async (oldHash, userId, data) => { calls.rotations.push({ oldHash, userId, data }); },
        revokeRefreshToken: async (hash, userId) => {
            calls.revocations.push({ hash, userId });
            return { count: 1 };
        },
        createLoginAttempt: async () => {},
        ...overrides.authRepository
    };
    const bcrypt = {
        hash: async () => "hashed-password",
        compare: async () => true,
        ...overrides.bcrypt
    };
    const service = createAuthService({ prisma, authRepository, bcrypt, jwt });
    return { service, calls, prisma, authRepository };
};

const setSecrets = () => {
    process.env.ACCESS_TOKEN_SECRET = ACCESS_SECRET;
    process.env.REFRESH_TOKEN_SECRET = REFRESH_SECRET;
};

test("repository registration lookup matches normalized role names without choosing among duplicates", async () => {
    let queryCount = 0;
    const repository = createAuthRepository({
        roles: {
            findMany: async (query) => {
                queryCount += 1;
                assert.deepEqual(query.select, { RoleID: true, RoleName: true });
                return [
                    { RoleID: 734, RoleName: "  CUSTOMER " },
                    { RoleID: 735, RoleName: "Auditor" }
                ];
            }
        }
    });
    assert.deepEqual(await repository.findRolesByNormalizedName(" customer "), [
        { RoleID: 734, RoleName: "  CUSTOMER " }
    ]);
    assert.deepEqual(await repository.findRolesByNormalizedName("missing"), []);
    assert.equal(queryCount, 2);
});

test("registration resolves normalized Customer role and preserves response RoleID", async () => {
    setSecrets();
    const { service, calls, authRepository } = makeHarness({
        authRepository: {
            findRolesByNormalizedName: async (name) => {
                assert.equal(name, "customer");
                return [{ RoleID: 734, RoleName: "  CUSTOMER " }];
            }
        }
    });
    const result = await service.register({
        FullName: " New Customer ", Email: "NEW@example.invalid", Password: "password-123", Phone: " 123 "
    });
    assert.equal(calls.createdUsers.length, 1);
    assert.equal(calls.createdUsers[0].data.RoleID, 734);
    assert.equal(calls.createdUsers[0].data.PasswordHash, "hashed-password");
    assert.equal(result.RoleID, 734);
    assert.equal(typeof authRepository.findRolesByNormalizedName, "function");
});

test("registration does not create a user when Customer role lookup is absent or ambiguous", async () => {
    setSecrets();
    for (const matches of [[], [{ RoleID: 734, RoleName: "Customer" }, { RoleID: 735, RoleName: " customer " }]]) {
        const { service, calls } = makeHarness({
            authRepository: { findRolesByNormalizedName: async () => matches }
        });
        await assert.rejects(service.register({
            FullName: "New Customer", Email: "new@example.invalid", Password: "password-123"
        }), { statusCode: 500 });
        assert.equal(calls.createdUsers.length, 0);
    }
});

test("registration lookup errors fail closed without user creation", async () => {
    setSecrets();
    const { service, calls } = makeHarness({
        authRepository: { findRolesByNormalizedName: async () => { throw new Error("lookup failed"); } }
    });
    await assert.rejects(service.register({
        FullName: "New Customer", Email: "new@example.invalid", Password: "password-123"
    }));
    assert.equal(calls.createdUsers.length, 0);
});

test("new access tokens omit role claims while login response retains RoleID", async () => {
    setSecrets();
    const { service } = makeHarness();
    const result = await service.login({ Email: user.Email, Password: "password-123" });
    const access = jwt.decode(result.accessToken, { complete: true });
    const refresh = jwt.decode(result.refreshToken, { complete: true });

    assert.equal(access.header.alg, "HS256");
    assert.equal(access.payload.UserID, user.UserID);
    assert.equal(access.payload.tokenType, "access");
    assert.equal("RoleID" in access.payload, false);
    assert.equal("RoleKey" in access.payload, false);
    assert.equal("role" in access.payload, false);
    assert.equal("permissions" in access.payload, false);
    assert.ok(access.payload.exp - access.payload.iat <= 300);
    assert.equal(refresh.header.alg, "HS256");
    assert.equal(refresh.payload.UserID, user.UserID);
    assert.equal(refresh.payload.tokenType, "refresh");
    assert.equal(typeof refresh.payload.jti, "string");
    assert.ok(refresh.payload.exp - refresh.payload.iat <= 7 * 24 * 60 * 60);
    assert.equal(result.user.RoleID, user.RoleID);
});

test("login refuses to issue tokens for unsupported or ambiguous current roles", async () => {
    setSecrets();
    for (const currentPrincipal of [
        { ...user, RoleKey: "EMPLOYEE", permissions: [], matchingRoleCount: 1, IsActive: true },
        { ...user, RoleKey: "CUSTOMER", permissions: [], matchingRoleCount: 2, IsActive: true },
        { ...user, RoleKey: "CUSTOMER", permissions: [], matchingRoleCount: 1, IsActive: "true" },
        null
    ]) {
        const harness = makeHarness({
            authRepository: { findAuthenticatedPrincipalByUserId: async () => currentPrincipal }
        });
        await assert.rejects(harness.service.login({ Email: user.Email, Password: "password-123" }), {
            statusCode: 403
        });
        assert.equal(harness.calls.createdRefreshTokens.length, 0);
    }
});

test("refresh validates and rotates the stored hashed token without role claims", async () => {
    setSecrets();
    const { service, calls } = makeHarness();
    const oldRefresh = jwt.sign({ UserID: user.UserID, tokenType: "refresh", jti: "refresh-test-id" },
        REFRESH_SECRET, { algorithm: "HS256", expiresIn: "7d" });
    const result = await service.refreshAccessToken(oldRefresh);
    const claims = jwt.decode(result.accessToken);
    assert.equal(claims.UserID, user.UserID);
    assert.equal(claims.tokenType, "access");
    assert.equal("RoleID" in claims, false);
    assert.equal(calls.rotations.length, 1);
    assert.match(calls.rotations[0].oldHash, /^[a-f0-9]{64}$/);
    assert.equal(calls.rotations[0].userId, user.UserID);
    assert.match(calls.rotations[0].data.TokenHash, /^[a-f0-9]{64}$/);
});

test("refresh rejects invalid, expired, revoked, mismatched, and rejected-rotation tokens", async () => {
    setSecrets();
    const invalidHarness = makeHarness();
    await assert.rejects(invalidHarness.service.refreshAccessToken("invalid"), { statusCode: 401 });

    const invalidClaims = [
        jwt.sign({ UserID: user.UserID, tokenType: "refresh", jti: "bad" }, "wrong-secret", { algorithm: "HS256", expiresIn: "7d" }),
        jwt.sign({ UserID: user.UserID, tokenType: "refresh", jti: "bad" }, REFRESH_SECRET, { algorithm: "HS384", expiresIn: "7d" }),
        jwt.sign({ UserID: user.UserID, tokenType: "refresh", jti: "bad" }, REFRESH_SECRET, { algorithm: "HS256", expiresIn: -1 }),
        jwt.sign({ UserID: user.UserID, tokenType: "access", jti: "bad" }, REFRESH_SECRET, { algorithm: "HS256", expiresIn: "7d" }),
        jwt.sign({ UserID: 0, tokenType: "refresh", jti: "bad" }, REFRESH_SECRET, { algorithm: "HS256", expiresIn: "7d" }),
        jwt.sign({ UserID: 1.5, tokenType: "refresh", jti: "bad" }, REFRESH_SECRET, { algorithm: "HS256", expiresIn: "7d" }),
        jwt.sign({ UserID: user.UserID, tokenType: "refresh" }, REFRESH_SECRET, { algorithm: "HS256", expiresIn: "7d" }),
        jwt.sign({ UserID: user.UserID, tokenType: "refresh", jti: "no-exp" }, REFRESH_SECRET, { algorithm: "HS256" })
    ];
    for (const token of invalidClaims) {
        await assert.rejects(invalidHarness.service.refreshAccessToken(token), { statusCode: 401 });
    }

    const refresh = jwt.sign({ UserID: user.UserID, tokenType: "refresh", jti: "jti" },
        REFRESH_SECRET, { algorithm: "HS256", expiresIn: "7d" });
    for (const stored of [
        null,
        { UserID: user.UserID, RevokedAt: new Date(), ExpiresAt: new Date(Date.now() + 60_000) },
        { UserID: user.UserID, RevokedAt: null, ExpiresAt: new Date(Date.now() - 60_000) },
        { UserID: user.UserID + 1, RevokedAt: null, ExpiresAt: new Date(Date.now() + 60_000) }
    ]) {
        const harness = makeHarness({ authRepository: { findRefreshTokenByHash: async () => stored } });
        await assert.rejects(harness.service.refreshAccessToken(refresh), { statusCode: 401 });
    }

    const unsupported = makeHarness({
        authRepository: {
            findAuthenticatedPrincipalByUserId: async () => ({
                ...user, RoleKey: "EMPLOYEE", permissions: [], matchingRoleCount: 1, IsActive: true
            })
        }
    });
    await assert.rejects(unsupported.service.refreshAccessToken(refresh), { statusCode: 403 });
    assert.equal(unsupported.calls.rotations.length, 0);

    const rejected = makeHarness({
        authRepository: {
            rotateRefreshToken: async () => {
                const error = new Error("Rejected");
                error.code = "REFRESH_TOKEN_REJECTED";
                throw error;
            }
        }
    });
    await assert.rejects(rejected.service.refreshAccessToken(refresh), { statusCode: 401 });
});

test("logout verifies the refresh token and revokes its stored hash", async () => {
    setSecrets();
    const { service, calls } = makeHarness();
    const refresh = jwt.sign({ UserID: user.UserID, tokenType: "refresh", jti: "logout-jti" },
        REFRESH_SECRET, { algorithm: "HS256", expiresIn: "7d" });
    assert.deepEqual(await service.logout(refresh), { message: "Logout successful" });
    assert.equal(calls.revocations.length, 1);
    assert.match(calls.revocations[0].hash, /^[a-f0-9]{64}$/);
    assert.equal(calls.revocations[0].userId, user.UserID);
});
