const test = require("node:test");
const assert = require("node:assert/strict");

const {
    REQUEST_ID_HEADER,
    requestContextMiddleware,
    getRequestId,
    logRequestError,
    normalizeRequestId,
    normalizeIpAddress
} = require("../src/utils/request-context");

const run = (req) => {
    const headers = {};
    const res = { setHeader: (name, value) => { headers[name] = value; } };
    let context = null;

    requestContextMiddleware(req, res, () => {
        context = { requestId: getRequestId() };
    });

    return { context, headers };
};

test("an inbound request id is reused only when it looks like an id", () => {
    assert.equal(normalizeRequestId("abc12345"), "abc12345");
    assert.equal(normalizeRequestId("  abc-123_45.6:7  "), "abc-123_45.6:7");
    assert.equal(normalizeRequestId("short"), null);
    assert.equal(normalizeRequestId("has space 123456"), null);
    assert.equal(normalizeRequestId("bad;value12345"), null);
    assert.equal(normalizeRequestId(`${"a".repeat(65)}`), null);
    assert.equal(normalizeRequestId(undefined), null);
    assert.equal(normalizeRequestId(12345), null);
});

test("the middleware generates an id, echoes it, and keeps it in the context", () => {
    const generated = run({ ip: "203.0.113.9", get: () => undefined });

    assert.match(generated.context.requestId, /^[0-9a-f-]{36}$/);
    assert.equal(generated.headers[REQUEST_ID_HEADER], generated.context.requestId);

    const reused = run({ ip: "203.0.113.9", get: () => "trace-12345678" });

    assert.equal(reused.context.requestId, "trace-12345678");
    assert.equal(reused.headers[REQUEST_ID_HEADER], "trace-12345678");
});

test("a hostile inbound id is replaced instead of echoed", () => {
    const result = run({ ip: "203.0.113.9", get: () => "evil\r\nX-Injected: 1" });

    assert.notEqual(result.context.requestId, "evil\r\nX-Injected: 1");
    assert.match(result.context.requestId, /^[0-9a-f-]{36}$/);
});

test("the middleware still runs without an Express request", () => {
    const { context } = run({ ip: "203.0.113.9" });

    assert.match(context.requestId, /^[0-9a-f-]{36}$/);
});

test("logRequestError logs one line with the request id and never the error object", () => {
    const original = console.error;
    const lines = [];
    console.error = (...args) => { lines.push(args); };

    try {
        requestContextMiddleware(
            { ip: "203.0.113.9", get: () => "req-abcdefgh" },
            { setHeader: () => {} },
            () => {
                const error = new Error("connection to the database failed");
                error.requestBody = { Password: "super-secret" };
                logRequestError("Server Error", error);
                logRequestError("Server Error", undefined);
            }
        );
    } finally {
        console.error = original;
    }

    assert.equal(lines.length, 2);
    for (const args of lines) {
        assert.equal(args.length, 1);
        assert.equal(typeof args[0], "string");
    }
    assert.equal(lines[0][0], "Server Error [request req-abcdefgh]: connection to the database failed");
    assert.equal(lines[0][0].includes("super-secret"), false);
    assert.equal(lines[0][0].includes("Error: connection"), false);
    assert.equal(lines[1][0], "Server Error [request req-abcdefgh]: unknown error");
});

test("logRequestError reports an unknown request when there is no context", () => {
    const original = console.error;
    const lines = [];
    console.error = (...args) => { lines.push(args[0]); };

    try {
        logRequestError("Auth Controller Error", new Error("boom"));
    } finally {
        console.error = original;
    }

    assert.equal(lines[0], "Auth Controller Error [request unknown]: boom");
});

test("normalizeIpAddress keeps only a plausible address", () => {
    assert.equal(normalizeIpAddress(" 203.0.113.9 "), "203.0.113.9");
    assert.equal(normalizeIpAddress(""), null);
    assert.equal(normalizeIpAddress(undefined), null);
    assert.equal(normalizeIpAddress(`${"1".repeat(60)}`).length, 45);
});
