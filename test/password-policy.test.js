const test = require("node:test");
const assert = require("node:assert/strict");
const { validatePassword, MIN_PASSWORD_LENGTH } = require("../src/features/auth/password-policy");

// The policy is shared by registration, the admin user form, change-password and
// reset, so it is tested on its own rather than through one of those flows.
test("a password shorter than the minimum is refused", () => {
    assert.equal(MIN_PASSWORD_LENGTH, 12);
    assert.throws(() => validatePassword("short1!A"), { statusCode: 400 });
});

test("a long passphrase that is not a known password is accepted", () => {
    assert.doesNotThrow(() => validatePassword("copper-lantern-harbour-42"));
});

test("a commonly used password is refused even when it is long enough", () => {
    assert.throws(() => validatePassword("password1234"), { statusCode: 400 });
    assert.throws(() => validatePassword("Welcome1234"), { statusCode: 400 });
});

test("a password made of one repeated character is refused", () => {
    assert.throws(() => validatePassword("aaaaaaaaaaaa"), { statusCode: 400 });
});

test("a password built from the account's own email or name is refused", () => {
    assert.throws(
        () => validatePassword("customer@example.invalid", { email: "customer@example.invalid" }),
        { statusCode: 400 }
    );
    assert.throws(
        () => validatePassword("copperlantern", { email: "copperlantern@example.invalid" }),
        { statusCode: 400 }
    );
    assert.throws(
        () => validatePassword("omargalal", { fullName: "Omar Galal" }),
        { statusCode: 400 }
    );
});

test("a password past bcrypt's 72 byte limit is refused", () => {
    assert.throws(() => validatePassword("a1".repeat(40)), { statusCode: 400 });
});

test("a non-string password is refused", () => {
    assert.throws(() => validatePassword(undefined), { statusCode: 400 });
    assert.throws(() => validatePassword(12345678901234), { statusCode: 400 });
});
