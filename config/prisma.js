
const { PrismaClient } = require("@prisma/client");

// A serverless deployment runs many short-lived instances, and a hot reload in
// development re-evaluates this module. Caching the client on globalThis means one
// client, and one connection pool, per process instead of one per module copy.
const globalForPrisma = globalThis;
const CLIENT_CACHE_KEY = "__secureBankPrismaClient";

const createClient = () => {
    const client = new PrismaClient({
        // Query and info logs would print every statement and its parameters,
        // which for this schema means account numbers and balances. Only failures
        // and warnings are surfaced.
        log: [
            { emit: "event", level: "error" },
            { emit: "event", level: "warn" }
        ]
    });

    // The message is logged on its own line: an error event carries a stack and,
    // for a failed write, the statement that produced it.
    client.$on("error", (event) => {
        console.error(`Prisma error: ${event.message}`);
    });

    client.$on("warn", (event) => {
        console.error(`Prisma warning: ${event.message}`);
    });

    return client;
};

const prisma = globalForPrisma[CLIENT_CACHE_KEY] || createClient();

globalForPrisma[CLIENT_CACHE_KEY] = prisma;

module.exports = prisma;
