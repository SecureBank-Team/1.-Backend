const test = require("node:test");
const assert = require("node:assert/strict");
const { createAuthService } = require("../src/features/auth/auth.service");
const authService = require("../src/features/auth/auth.service");
const authController = require("../src/features/auth/auth.controller");
const { requestContextMiddleware } = require("../src/utils/request-context");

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

const makeRes = () => {
    const out = { statusCode: null, body: null, headers: {} };
    const res = {
        status(code) { out.statusCode = code; return res; },
        json(body) { out.body = body; return res; },
        cookie() { return res; },
        clearCookie() { return res; },
        setHeader(name, value) { out.headers[name] = value; return res; }
    };
    return { res, out };
};

// ------------------------------------------------------ registration answers

test("registration answers the same way whether or not the address was free", async () => {
    const original = authService.register;
    const responses = [];

    try {
        for (const outcome of [
            async () => ({ UserID: 24, FullName: "New", Email: "new@example.invalid" }),
            async () => null
        ]) {
            authService.register = outcome;
            const { res, out } = makeRes();
            await authController.register({ body: { Email: "new@example.invalid", Password: "copper-lantern-42" } }, res);
            responses.push({ status: out.statusCode, body: out.body });
        }
    } finally {
        authService.register = original;
    }

    assert.equal(responses[0].status, 201);
    assert.equal(responses[1].status, 201);
    assert.deepEqual(responses[0].body, responses[1].body);
    assert.equal(JSON.stringify(responses[0].body).includes("UserID"), false);
    assert.equal(JSON.stringify(responses[1].body).includes("already"), false);
});

// --------------------------------------------------------- lockout keying

const makeService = () => {
    process.env.ACCESS_TOKEN_SECRET = ACCESS_SECRET;
    process.env.REFRESH_TOKEN_SECRET = REFRESH_SECRET;

    const captured = { queries: [], attempts: [] };

    const prisma = {
        users: { create: async () => user },
        $queryRaw: async (strings, ...values) => {
            captured.queries.push({ sql: strings.join(" ? "), values });
            return [{ RemainingMs: 0 }];
        }
    };

    const authRepository = {
        findRolesByNormalizedName: async () => [{ RoleID: 734, RoleName: "Customer", RoleKey: "CUSTOMER" }],
        findUserByEmail: async () => user,
        findUserById: async () => user,
        findAuthenticatedPrincipalByUserId: async () => ({
            ...user, RoleKey: "CUSTOMER", permissions: ["ViewAccounts"], matchingRoleCount: 1
        }),
        createRefreshToken: async () => {},
        createLoginAttempt: async (data) => { captured.attempts.push(data); }
    };

    const service = createAuthService({
        prisma,
        authRepository,
        bcrypt: { hash: async () => "hashed", compare: async () => true },
        jwt: require("jsonwebtoken"),
        crypto: require("crypto")
    });

    return { service, captured };
};

test("the lockout query counts an email and address pair, not an email alone", async () => {
    const { service, captured } = makeService();

    await service.login({ Email: user.Email, Password: "copper-lantern-42", IpAddress: "203.0.113.9" });

    assert.equal(captured.queries.length, 1, "the lockout was checked once");
    assert.match(captured.queries[0].sql, /LoginAttempts\.IpAddress/);
    assert.ok(captured.queries[0].values.includes("203.0.113.9"), "the attempt's address is part of the count");
    assert.ok(captured.queries[0].values.includes(user.Email));
});

test("a successful login records the address it came from", async () => {
    const { service, captured } = makeService();

    await service.login({ Email: user.Email, Password: "copper-lantern-42", IpAddress: "203.0.113.9" });

    assert.equal(captured.attempts.length, 1);
    assert.equal(captured.attempts[0].ipAddress, "203.0.113.9");
    assert.equal(captured.attempts[0].isSuccessful, true);
});

test("a login without a resolved address still records the attempt", async () => {
    const { service, captured } = makeService();

    await service.login({ Email: user.Email, Password: "copper-lantern-42" });

    assert.equal(captured.attempts.length, 1);
    assert.equal(captured.attempts[0].ipAddress, null);
});

test("the login controller passes the request address to the service", async () => {
    const original = authService.login;
    const seen = [];

    try {
        authService.login = async (payload) => {
            seen.push(payload);
            return {
                accessToken: "access",
                refreshToken: "refresh",
                user: { UserID: 23, Email: user.Email }
            };
        };

        const { res } = makeRes();
        const req = { ip: "198.51.100.7", body: { Email: user.Email, Password: "copper-lantern-42" }, get: () => null };

        await new Promise((resolve, reject) => {
            requestContextMiddleware(req, res, () => {
                authController.login(req, res).then(resolve, reject);
            });
        });
    } finally {
        authService.login = original;
    }

    assert.equal(seen.length, 1);
    assert.equal(seen[0].IpAddress, "198.51.100.7");
});
