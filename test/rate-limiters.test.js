const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const express = require("express");
const { createLimiter } = require("../src/features/auth/auth.limiter");

const repoRoot = path.join(__dirname, "..");
const read = (relative) => fs.readFileSync(path.join(repoRoot, relative), "utf8");

const listen = (limiter) => new Promise((resolve) => {
    const app = express();
    app.get("/limited", limiter, (req, res) => res.json({ ok: true }));
    const server = app.listen(0, "127.0.0.1", () => resolve(server));
});

const request = (server) => new Promise((resolve, reject) => {
    const { port } = server.address();
    http.get({ host: "127.0.0.1", port, path: "/limited" }, (res) => {
        res.resume();
        res.on("end", () => resolve(res.statusCode));
    }).on("error", reject);
});

test("a limiter refuses the request past its budget with 429", async () => {
    const server = await listen(createLimiter({
        windowMs: 60_000,
        limit: 2,
        message: "Too many requests for this test."
    }));

    try {
        assert.equal(await request(server), 200);
        assert.equal(await request(server), 200);
        assert.equal(await request(server), 429);
    } finally {
        server.close();
    }
});

// The limiters are wiring, not logic, so the test checks where they are mounted.
// A limiter that exists but is not on the route protects nothing.
test("every expensive or unauthenticated auth route carries a limiter", () => {
    const routes = read("src/features/auth/auth.routes.js");

    assert.match(routes, /router\.post\("\/register", registerLimiter,/);
    assert.match(routes, /router\.post\("\/login", loginLimiter,/);
    assert.match(routes, /router\.post\("\/refresh-token", refreshLimiter,/);
    assert.match(routes, /router\.post\("\/change-password", changePasswordLimiter,/);
    assert.match(routes, /router\.post\("\/forgot-password", passwordResetLimiter,/);
    assert.match(routes, /router\.post\("\/reset-password", passwordResetLimiter,/);
});

test("money movement routes carry a limiter", () => {
    const routes = read("src/features/transactions/transactions.routes.js");

    for (const path of ["/deposit", "/withdraw", "/transfer"]) {
        const block = routes.split(`"${path}"`)[1] || "";
        assert.match(block.slice(0, 200), /moneyMovementLimiter/, `${path} has no limiter`);
    }
});

test("the whole API has a ceiling limiter", () => {
    assert.match(read("server.js"), /app\.use\("\/api", apiLimiter\)/);
});
