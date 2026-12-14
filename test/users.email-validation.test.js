const test = require("node:test");
const assert = require("node:assert/strict");

const { ROLE_KEYS } = require("../src/features/roles/role-keys");
const usersRepository = require("../src/features/users/users.repository");
const rolesRepository = require("../src/features/roles/roles.repository");
const usersService = require("../src/features/users/users.service");
const prisma = require("../config/prisma");
const bcrypt = require("bcrypt");

const admin = { UserID: 7, roleKey: ROLE_KEYS.ADMIN, permissions: [] };
const existingUser = { UserID: 42, Email: "old@example.com", Roles: { RoleKey: ROLE_KEYS.CUSTOMER } };

// Audit writes are best effort and go through the client, so the client is stubbed
// instead of leaving the service to reach for a database.
const withHarness = async (callback) => {
    const originalAuditLogs = prisma.auditLogs;
    const originals = {
        findUserById: usersRepository.findUserById,
        findUserByEmail: usersRepository.findUserByEmail,
        updateUser: usersRepository.updateUser,
        createUser: usersRepository.createUser,
        findRolesByNormalizedName: rolesRepository.findRolesByNormalizedName,
        hash: bcrypt.hash
    };

    const calls = { updates: [], creates: [] };

    prisma.auditLogs = { create: async () => ({}) };
    usersRepository.findUserById = async () => existingUser;
    usersRepository.findUserByEmail = async () => null;
    usersRepository.updateUser = async (id, data) => {
        calls.updates.push(data);
        return { ...existingUser, ...data };
    };
    usersRepository.createUser = async (data) => {
        calls.creates.push(data);
        return { UserID: 43, ...data };
    };
    rolesRepository.findRolesByNormalizedName = async () => [
        { RoleID: 2, RoleKey: ROLE_KEYS.CUSTOMER }
    ];
    bcrypt.hash = async () => "hashed";

    try {
        return await callback(calls);
    } finally {
        prisma.auditLogs = originalAuditLogs;
        usersRepository.findUserById = originals.findUserById;
        usersRepository.findUserByEmail = originals.findUserByEmail;
        usersRepository.updateUser = originals.updateUser;
        usersRepository.createUser = originals.createUser;
        rolesRepository.findRolesByNormalizedName = originals.findRolesByNormalizedName;
        bcrypt.hash = originals.hash;
    }
};

const invalidEmails = [
    "not-an-email",
    "missing@tld",
    "@example.com",
    "user@.com",
    "user name@example.com",
    "user@exa mple.com",
    "user@@example.com",
    `${"a".repeat(140)}@example.com`,
    42,
    null
];

test("updating a user rejects an address that is not a valid email", async () => {
    await withHarness(async (calls) => {
        for (const Email of invalidEmails) {
            await assert.rejects(
                usersService.updateUser(42, { Email }, admin),
                { statusCode: 400, message: "Invalid email" }
            );
        }

        assert.deepEqual(calls.updates, []);
    });
});

// createUser checks that the address is a non-empty string of at most 150
// characters before it validates the format, so a non-string, an empty value or
// an over-long one stops at the required-field check.
const invalidEmailStrings = invalidEmails.filter((value) => typeof value === "string");
const overlongEmail = invalidEmailStrings.find((value) => value.length > 150);
const invalidFormatStrings = invalidEmailStrings.filter((value) => value.length <= 150);

test("creating a user rejects the same addresses", async () => {
    await withHarness(async (calls) => {
        for (const Email of invalidFormatStrings) {
            await assert.rejects(
                usersService.createUser({ FullName: "New User", Email, Password: "correct-horse-battery" }, admin),
                { statusCode: 400, message: "Invalid email" }
            );
        }

        // The length bound sits in the required-field guard, ahead of format validation.
        await assert.rejects(
            usersService.createUser({ FullName: "New User", Email: overlongEmail, Password: "correct-horse-battery" }, admin),
            { statusCode: 400, message: "FullName, Email and Password are required" }
        );

        // A missing address is still caught by the required-field check first.
        for (const Email of [undefined, null, "", 42]) {
            await assert.rejects(
                usersService.createUser({ FullName: "New User", Email, Password: "correct-horse-battery" }, admin),
                { statusCode: 400, message: "FullName, Email and Password are required" }
            );
        }

        assert.deepEqual(calls.creates, []);
    });
});

test("a valid address is trimmed and stored on update and create", async () => {
    await withHarness(async (calls) => {
        await usersService.updateUser(42, { Email: "  customer@example.com  " }, admin);
        await usersService.createUser(
            { FullName: "New User", Email: " new.customer+bank@example.co.uk ", Password: "correct-horse-battery" },
            admin
        );

        assert.equal(calls.updates[0].Email, "customer@example.com");
        assert.equal(calls.creates[0].Email, "new.customer+bank@example.co.uk");
    });
});

test("an address already used by another user is still refused with 409", async () => {
    await withHarness(async () => {
        usersRepository.findUserByEmail = async () => ({ UserID: 99, Email: "taken@example.com" });

        await assert.rejects(
            usersService.updateUser(42, { Email: "taken@example.com" }, admin),
            { statusCode: 409, message: "Email already exists" }
        );
    });
});
