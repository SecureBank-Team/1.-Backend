const test = require("node:test");
const assert = require("node:assert/strict");

const cookies = require("../src/features/auth/auth.cookies");
const authController = require("../src/features/auth/auth.controller");
const authService = require("../src/features/auth/auth.service");

const makeRes = () => {
    const state = { cookies: [], cleared: [], status: null, body: null };

    const res = {
        cookie(name, value, options) {
            state.cookies.push({ name, value, options });
            return this;
        },
        clearCookie(name, options) {
            state.cleared.push({ name, options });
            return this;
        },
        status(code) {
            state.status = code;
            return this;
        },
        json(body) {
            state.body = body;
            return this;
        }
    };

    return { res, state };
};

const makeReq = ({ body = {}, cookie, csrfHeader } = {}) => ({
    body,
    headers: cookie === undefined ? {} : { cookie },
    get(name) {
        return name === cookies.CSRF_HEADER_NAME ? csrfHeader : undefined;
    }
});

const withService = async (replacements, callback) => {
    const originals = Object.fromEntries(
        Object.keys(replacements).map((key) => [key, authService[key]])
    );

    Object.assign(authService, replacements);

    try {
        return await callback();
    } finally {
        Object.assign(authService, originals);
    }
};

const withNodeEnv = async (value, callback) => {
    const original = process.env.NODE_ENV;

    if (value === undefined) {
        delete process.env.NODE_ENV;
    } else {
        process.env.NODE_ENV = value;
    }

    try {
        return await callback();
    } finally {
        if (original === undefined) {
            delete process.env.NODE_ENV;
        } else {
            process.env.NODE_ENV = original;
        }
    }
};

test("readCookie reads only the exact cookie name", () => {
    const header = "theme=dark; refreshToken=abc.def; xrefreshToken=no; csrfToken=tok";

    assert.equal(cookies.readCookie({ headers: { cookie: header } }, "refreshToken"), "abc.def");
    assert.equal(cookies.readCookie({ headers: { cookie: header } }, "csrfToken"), "tok");
    assert.equal(cookies.readCookie({ headers: { cookie: header } }, "missing"), null);
    assert.equal(cookies.readCookie({ headers: { cookie: "refreshToken=" } }, "refreshToken"), null);
    assert.equal(cookies.readCookie({ headers: {} }, "refreshToken"), null);
    assert.equal(cookies.readCookie(undefined, "refreshToken"), null);
    assert.equal(cookies.readRefreshCookie({ headers: { cookie: header } }), "abc.def");
});

test("the refresh cookie is httpOnly, scoped to the auth routes, and not Secure in development", async () => {
    await withNodeEnv("development", () => {
        const refresh = cookies.refreshCookieOptions();

        assert.equal(refresh.httpOnly, true);
        assert.equal(refresh.secure, false);
        assert.equal(refresh.sameSite, "lax");
        assert.equal(refresh.path, cookies.REFRESH_COOKIE_PATH);
        assert.equal(refresh.path, "/api/auth");
        assert.equal(refresh.maxAge, cookies.COOKIE_MAX_AGE_MS);
    });
});

test("production cookies are Secure and SameSite=None so the separate SPA origin can send them", async () => {
    await withNodeEnv("production", () => {
        const refresh = cookies.refreshCookieOptions();
        const csrf = cookies.csrfCookieOptions();

        assert.equal(refresh.secure, true);
        assert.equal(refresh.sameSite, "none");
        assert.equal(refresh.httpOnly, true);
        assert.equal(csrf.secure, true);
        assert.equal(csrf.sameSite, "none");
        assert.equal(csrf.httpOnly, true);
        assert.equal(csrf.path, "/");
    });
});

test("tokensMatch accepts only identical tokens", () => {
    assert.equal(cookies.tokensMatch("abc", "abc"), true);
    assert.equal(cookies.tokensMatch("abc", "abd"), false);
    assert.equal(cookies.tokensMatch("abc", "abcd"), false);
    assert.equal(cookies.tokensMatch(undefined, "abc"), false);
    assert.equal(cookies.tokensMatch("abc", undefined), false);
    assert.equal(cookies.tokensMatch(undefined, undefined), false);
});

test("requireCsrfToken refuses a missing, mismatched or cookie-less token", () => {
    const cases = [
        { req: makeReq({ csrfHeader: "abc", cookie: "csrfToken=abc" }), expected: null },
        { req: makeReq({ csrfHeader: undefined, cookie: "csrfToken=abc" }), expected: 403 },
        { req: makeReq({ csrfHeader: "abc", cookie: undefined }), expected: 403 },
        { req: makeReq({ csrfHeader: "abc", cookie: "csrfToken=other" }), expected: 403 },
        { req: makeReq({ csrfHeader: "abc", cookie: "other=abc" }), expected: 403 }
    ];

    for (const { req, expected } of cases) {
        const { res, state } = makeRes();
        let passed = false;

        cookies.requireCsrfToken(req, res, () => { passed = true; });

        if (expected === null) {
            assert.equal(passed, true);
            assert.equal(state.status, null);
        } else {
            assert.equal(passed, false);
            assert.equal(state.status, 403);
            assert.match(state.body.message, /CSRF token/);
        }
    }
});

test("login sets the refresh cookie and never returns the refresh token in the body", async () => {
    const { res, state } = makeRes();

    await withService(
        {
            login: async () => ({
                accessToken: "access-token",
                refreshToken: "refresh-token",
                user: { UserID: 42, Email: "customer@example.com" }
            })
        },
        () => authController.login(makeReq({ body: { Email: "customer@example.com", Password: "secret" } }), res)
    );

    assert.equal(state.status, 200);
    assert.equal(state.body.accessToken, "access-token");
    assert.equal(state.body.refreshToken, undefined);
    assert.equal(JSON.stringify(state.body).includes("refresh-token"), false);
    assert.equal(typeof state.body.csrfToken, "string");

    const refreshCookie = state.cookies.find((cookie) => cookie.name === cookies.REFRESH_COOKIE_NAME);
    const csrfCookie = state.cookies.find((cookie) => cookie.name === cookies.CSRF_COOKIE_NAME);

    assert.equal(refreshCookie.value, "refresh-token");
    assert.equal(refreshCookie.options.httpOnly, true);
    assert.equal(csrfCookie.value, state.body.csrfToken);
    assert.equal(csrfCookie.options.httpOnly, true);
});

test("refresh reads the cookie, rotates both cookies, and answers 401 without one", async () => {
    const presented = [];
    const { res, state } = makeRes();

    await withService(
        {
            refreshAccessToken: async (token) => {
                presented.push(token);
                return { accessToken: "new-access", refreshToken: "new-refresh" };
            }
        },
        () => authController.refreshToken(
            makeReq({ cookie: "refreshToken=old-refresh; csrfToken=old-csrf" }),
            res
        )
    );

    assert.deepEqual(presented, ["old-refresh"]);
    assert.equal(state.status, 200);
    assert.equal(state.body.accessToken, "new-access");
    assert.equal(state.body.refreshToken, undefined);
    assert.equal(state.cookies.find((cookie) => cookie.name === cookies.REFRESH_COOKIE_NAME).value, "new-refresh");
    assert.notEqual(state.body.csrfToken, "old-csrf");

    const empty = makeRes();
    await withService(
        { refreshAccessToken: async () => { throw new Error("must not be called"); } },
        () => authController.refreshToken(makeReq({}), empty.res)
    );

    assert.equal(empty.state.status, 401);
    assert.match(empty.state.body.message, /cookie is missing/);
    assert.equal(empty.state.cleared.length, 2);
});

test("logout revokes the cookie session and always clears both cookies", async () => {
    const revoked = [];
    const { res, state } = makeRes();

    await withService(
        {
            logout: async (token) => {
                revoked.push(token);
                return { message: "Logout successful" };
            }
        },
        () => authController.logout(makeReq({ cookie: "refreshToken=live-refresh" }), res)
    );

    assert.deepEqual(revoked, ["live-refresh"]);
    assert.equal(state.status, 200);
    assert.deepEqual(state.cleared.map((entry) => entry.name).sort(), ["csrfToken", "refreshToken"]);

    const anonymous = makeRes();
    await withService(
        { logout: async () => { throw new Error("must not be called"); } },
        () => authController.logout(makeReq({}), anonymous.res)
    );

    assert.equal(anonymous.state.status, 200);
    assert.match(anonymous.state.body.message, /No session cookie/);
    assert.equal(anonymous.state.cleared.length, 2);
});

test("a failed logout still clears the cookies", async () => {
    const { res, state } = makeRes();

    await withService(
        {
            logout: async () => {
                const error = new Error("Refresh token not found or already revoked");
                error.statusCode = 401;
                throw error;
            }
        },
        () => authController.logout(makeReq({ cookie: "refreshToken=stale" }), res)
    );

    assert.equal(state.status, 401);
    assert.equal(state.cleared.length, 2);
});

test("the CSRF endpoint returns the same token it sets as a cookie", () => {
    const { res, state } = makeRes();

    authController.issueCsrfToken(makeReq({}), res);

    const csrfCookie = state.cookies.find((cookie) => cookie.name === cookies.CSRF_COOKIE_NAME);

    assert.equal(state.status, 200);
    assert.equal(typeof state.body.csrfToken, "string");
    assert.equal(state.body.csrfToken.length >= 32, true);
    assert.equal(csrfCookie.value, state.body.csrfToken);
});
