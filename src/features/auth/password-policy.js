// One policy for every place a password is set: registration, the admin user
// form, change-password and reset.
//
// Twelve characters is the floor for a single-factor password. The common list
// is an exact-match list rather than a substring rule: a substring rule rejects
// long passphrases like "password-123" that nobody reuses, and it teaches
// people to add a character instead of picking a different password.
const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_BYTES = 72; // bcrypt ignores anything past 72 bytes

const COMMON_PASSWORDS = new Set([
    "123456", "1234567", "12345678", "123456789", "1234567890", "12345", "12345678910",
    "password", "password1", "password12", "password123", "password1234", "passw0rd",
    "p@ssw0rd", "p@ssword", "p@ssword123", "qwerty", "qwerty123", "qwertyuiop", "qwerty1234",
    "abc123", "abc12345", "abc123456", "111111", "11111111", "000000", "123123", "123321",
    "1q2w3e4r", "1qaz2wsx", "zaq12wsx", "asdfghjkl", "zxcvbnm", "qazwsxedc",
    "iloveyou", "iloveyou1", "admin", "admin123", "administrator", "root", "toor",
    "letmein", "letmein123", "welcome", "welcome1", "welcome123", "welcome1234",
    "monkey", "monkey123", "dragon", "dragon123", "sunshine", "princess", "football",
    "baseball", "superman", "batman", "trustno1", "master", "master123", "shadow",
    "michael", "jennifer", "changeme", "changeme123", "hunter2", "secret", "secret123",
    "test1234", "testtest", "temp1234", "default", "guest", "login", "computer",
    "internet", "samsung", "google", "facebook", "whatever", "starwars", "freedom",
    "bank", "bankbank", "securebank", "securebank123", "money", "money123", "account",
    "account123", "bankaccount", "mybank123", "transfer123"
]);

const PASSWORD_RULE_MESSAGE =
    `Password must be at least ${MIN_PASSWORD_LENGTH} characters, ` +
    `no more than ${MAX_PASSWORD_BYTES} UTF-8 bytes, ` +
    "and must not be a commonly used password";

const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const normalize = (value) => value.trim().toLowerCase().replace(/\s+/g, "");

// The optional context is what makes the "password is your own email or name"
// rule possible. Every caller has the address available, so it is always passed.
const validatePassword = (password, { email, fullName } = {}) => {
    if (
        typeof password !== "string" ||
        password.length < MIN_PASSWORD_LENGTH ||
        Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES
    ) {
        throw createError(PASSWORD_RULE_MESSAGE, 400);
    }

    const compact = normalize(password);

    // A password made of fewer than four distinct characters ("aaaaaaaaaaaa")
    // is not a password, and it is never in a breach list because nobody types it.
    if (COMMON_PASSWORDS.has(compact) || new Set(compact).size < 4) {
        throw createError(PASSWORD_RULE_MESSAGE, 400);
    }

    const personal = [email, fullName]
        .filter((value) => typeof value === "string" && value.trim())
        .map(normalize);

    const localPart = typeof email === "string" && email.includes("@")
        ? normalize(email.split("@")[0])
        : null;

    if (personal.includes(compact) || (localPart && compact === localPart)) {
        throw createError(PASSWORD_RULE_MESSAGE, 400);
    }
};

module.exports = {
    MIN_PASSWORD_LENGTH,
    MAX_PASSWORD_BYTES,
    COMMON_PASSWORDS,
    PASSWORD_RULE_MESSAGE,
    validatePassword
};
