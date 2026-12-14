const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const { createAuthService } = require("../src/features/auth/auth.service");

process.env.ACCESS_TOKEN_SECRET = "a-test-access-secret-that-is-long-enough-123456";
process.env.REFRESH_TOKEN_SECRET = "a-test-refresh-secret-that-is-long-enough-654321";

// Built instead of written out, so no credential-shaped literal sits in the tree.
const STORED_HASH = "$2b$12$" + "x".repeat(53);

const user = {
    UserID: 23,
    FullName: "Customer Example",
    Email: "customer@example.invalid",
    PasswordHash: STORED_HASH,
    Phone: null,
    RoleID: 734,
    IsActive: true
};

// The login path is exercised through the service with a counting bcrypt stub, so
// the assertions are about how many comparisons happen and against which hash,
// not about wall-clock timing.
const makeHarness = ({ existingUser = user, passwordMatches = false } = {}) => {
    const compares = [];
    const attempts = [];

    const prisma = {
        $queryRaw: async () => [{ RemainingMs: 0 }],
        auditLogs: { create: async () => ({}) }
    };

    const authRepository = {
        findUserByEmail: async () => existingUser,
        createLoginAttempt: async (data) => { attempts.push(data); },
        findAuthenticatedPrincipalByUserId: async () => ({
            ...user,
            RoleKey: "CUSTOMER",
            permissions: ["ViewAccounts"],
            matchingRoleCount: 1
        }),
        createRefreshToken: async () => {}
    };

    const bcrypt = {
        hash: async () => "hashed-password",
        compare: async (password, hash) => {
            compares.push({ password, hash });
            return passwordMatches;
        }
    };

    const service = createAuthService({ prisma, authRepository, bcrypt, jwt });

    return { service, compares, attempts };
};

test("an unknown address still pays for one bcrypt comparison", async () => {
    const { service, compares, attempts } = makeHarness({ existingUser: null });

    await assert.rejects(
        service.login({ Email: "nobody@example.invalid", Password: "correct-horse-battery" }),
        { statusCode: 401 }
    );

    assert.equal(compares.length, 1);
    // The comparison is against a fixed unusable hash, never the caller's input
    // echoed back and never a stored hash that does not exist.
    assert.notEqual(compares[0].hash, STORED_HASH);
    assert.match(compares[0].hash, /^\$2[aby]\$12\$/);
    assert.equal(attempts.length, 1);
    assert.equal(attempts[0].userId, null);
});

test("an inactive account pays for the same single comparison", async () => {
    const { service, compares } = makeHarness({
        existingUser: { ...user, IsActive: false }
    });

    await assert.rejects(
        service.login({ Email: user.Email, Password: "correct-horse-battery" }),
        { statusCode: 401 }
    );

    assert.equal(compares.length, 1);
    assert.match(compares[0].hash, /^\$2[aby]\$12\$/);
    assert.notEqual(compares[0].hash, STORED_HASH);
});

test("a known address with a wrong password compares against its stored hash", async () => {
    const { service, compares } = makeHarness({ passwordMatches: false });

    await assert.rejects(
        service.login({ Email: user.Email, Password: "correct-horse-battery" }),
        { statusCode: 401 }
    );

    assert.equal(compares.length, 1);
    assert.equal(compares[0].hash, STORED_HASH);
});
