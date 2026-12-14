const test = require("node:test");
const assert = require("node:assert/strict");

const { deliverPasswordResetToken } = require("../src/features/auth/password-reset.delivery");

const DELIVERY_ENV = [
    "PASSWORD_RESET_DELIVERY_URL",
    "PASSWORD_RESET_DELIVERY_API_KEY",
    "PASSWORD_RESET_URL"
];

const withEnvironment = async (values, callback) => {
    const saved = Object.fromEntries(DELIVERY_ENV.map((name) => [name, process.env[name]]));

    for (const name of DELIVERY_ENV) {
        delete process.env[name];
    }

    Object.assign(process.env, values);

    try {
        return await callback();
    } finally {
        for (const name of DELIVERY_ENV) {
            if (saved[name] === undefined) {
                delete process.env[name];
            } else {
                process.env[name] = saved[name];
            }
        }
    }
};

const withFetch = async (replacement, callback) => {
    const original = globalThis.fetch;
    globalThis.fetch = replacement;

    try {
        return await callback();
    } finally {
        globalThis.fetch = original;
    }
};

const captureErrors = async (callback) => {
    const original = console.error;
    const lines = [];
    console.error = (...args) => { lines.push(args.map(String).join(" ")); };

    try {
        const result = await callback();
        return { result, lines };
    } finally {
        console.error = original;
    }
};

const user = { UserID: 42, Email: "customer@example.com", PasswordHash: "hash-that-must-not-leave" };
const token = "reset-token-that-must-never-be-logged";
const expiresAt = new Date("2026-12-12T22:00:00.000Z");

test("an unconfigured provider sends nothing and keeps the token out of the log", async () => {
    let fetches = 0;

    const { result, lines } = await withEnvironment({}, () => withFetch(
        async () => { fetches += 1; return { ok: true, status: 200 }; },
        () => captureErrors(() => deliverPasswordResetToken({ user, token, expiresAt }))
    ));

    assert.deepEqual(result, { delivered: false });
    assert.equal(fetches, 0);
    assert.equal(lines.length, 1);
    assert.match(lines[0], /no delivery channel is configured/);
    assert.match(lines[0], /42/);
    assert.equal(lines.join(" ").includes(token), false);
    assert.equal(JSON.stringify(result).includes(token), false);
});

test("a configured provider receives the token in the request body only", async () => {
    const requests = [];

    const { result, lines } = await withEnvironment(
        {
            PASSWORD_RESET_DELIVERY_URL: "https://mail.example.com/send",
            PASSWORD_RESET_DELIVERY_API_KEY: "provider-key",
            PASSWORD_RESET_URL: "https://app.example.com/reset-password"
        },
        () => withFetch(
            async (url, options) => {
                requests.push({ url, options });
                return { ok: true, status: 202 };
            },
            () => captureErrors(() => deliverPasswordResetToken({ user, token, expiresAt }))
        )
    );

    assert.deepEqual(result, { delivered: true });
    assert.deepEqual(lines, []);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, "https://mail.example.com/send");
    assert.equal(requests[0].options.method, "POST");
    assert.equal(requests[0].options.headers["content-type"], "application/json");
    assert.equal(requests[0].options.headers.authorization, "Bearer provider-key");
    // The token travels in the body only, never in a header or the URL.
    assert.equal(Object.values(requests[0].options.headers).join(" ").includes(token), false);
    assert.equal(requests[0].url.includes(token), false);

    const body = JSON.parse(requests[0].options.body);
    assert.deepEqual(body, {
        template: "password_reset",
        to: "customer@example.com",
        token,
        expiresAt: "2026-12-12T22:00:00.000Z",
        resetUrl: "https://app.example.com/reset-password?token=reset-token-that-must-never-be-logged"
    });
    assert.equal(JSON.stringify(result).includes(token), false);
});

test("a provider rejection is reported without the token or the response body", async () => {
    const { result, lines } = await withEnvironment(
        {
            PASSWORD_RESET_DELIVERY_URL: "https://mail.example.com/send",
            PASSWORD_RESET_DELIVERY_API_KEY: "provider-key"
        },
        () => withFetch(
            async () => ({ ok: false, status: 503, text: async () => `echo ${token}` }),
            () => captureErrors(() => deliverPasswordResetToken({ user, token, expiresAt }))
        )
    );

    assert.deepEqual(result, { delivered: false });
    assert.equal(lines.length, 1);
    assert.match(lines[0], /HTTP status 503/);
    assert.equal(lines.join(" ").includes(token), false);
});

test("a transport failure is reported without the token", async () => {
    const { result, lines } = await withEnvironment(
        {
            PASSWORD_RESET_DELIVERY_URL: "https://mail.example.com/send",
            PASSWORD_RESET_DELIVERY_API_KEY: "provider-key"
        },
        () => withFetch(
            async () => {
                const error = new TypeError(`request to https://mail.example.com/send failed with body ${token}`);
                throw error;
            },
            () => captureErrors(() => deliverPasswordResetToken({ user, token, expiresAt }))
        )
    );

    assert.deepEqual(result, { delivered: false });
    assert.equal(lines.length, 1);
    assert.match(lines[0], /with error TypeError/);
    assert.equal(lines.join(" ").includes(token), false);
});

test("a malformed reset page URL still delivers the token and says why there is no link", async () => {
    const requests = [];

    const { result, lines } = await withEnvironment(
        {
            PASSWORD_RESET_DELIVERY_URL: "https://mail.example.com/send",
            PASSWORD_RESET_DELIVERY_API_KEY: "provider-key",
            PASSWORD_RESET_URL: "not a url"
        },
        () => withFetch(
            async (url, options) => {
                requests.push({ url, options });
                return { ok: true, status: 200 };
            },
            () => captureErrors(() => deliverPasswordResetToken({ user, token, expiresAt }))
        )
    );

    assert.deepEqual(result, { delivered: true });
    assert.equal(lines.length, 1);
    assert.match(lines[0], /PASSWORD_RESET_URL is not a valid URL/);
    assert.equal(lines.join(" ").includes(token), false);
    assert.equal(JSON.parse(requests[0].options.body).resetUrl, null);
    assert.equal(JSON.parse(requests[0].options.body).token, token);
});
