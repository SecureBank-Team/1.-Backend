
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const prisma = require("./config/prisma");
const { requestContextMiddleware, logRequestError } = require("./src/utils/request-context");
const { apiLimiter } = require("./src/features/auth/auth.limiter");

const usersRoutes = require("./src/features/users/users.routes");
const authRoutes = require("./src/features/auth/auth.routes");
const rolesRoutes = require("./src/features/roles/roles.routes");
const accountsRoutes = require("./src/features/accounts/accounts.routes");
const transactionsRoutes = require("./src/features/transactions/transactions.routes");
const accountTypesRoutes = require("./src/features/account-types/account-types.routes");
const beneficiariesRoutes = require("./src/features/beneficiaries/beneficiaries.routes");
const auditLogsRoutes = require("./src/features/audit-logs/audit-logs.routes");
const notificationsRoutes = require("./src/features/notifications/notifications.routes");

const app = express();

const PORT = Number(process.env.PORT) || 5000;
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
    throw new Error("Invalid PORT configuration");
}

app.disable("x-powered-by");

// The app runs behind exactly one proxy hop (the Vercel edge). Trusting that
// single hop makes req.ip the client address instead of the proxy address, which
// is what the audit log and the login rate limiter key on. X-Forwarded-For is
// only honoured for that one hop, so a client cannot spoof its own address.
app.set("trust proxy", 1);

// Security headers for a JSON API. Kept as explicit headers rather than the
// helmet dependency so the dependency graph and lockfile stay unchanged; this is
// the same header set helmet applies, minus a document CSP, because this service
// never returns HTML.
app.use((req, res, next) => {
    res.setHeader("Strict-Transport-Security", "max-age=15552000; includeSubDomains");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    // Account data must never be stored by a browser or an intermediary cache.
    res.setHeader("Cache-Control", "no-store");
    return next();
});

// Per-request context (client IP) used by audit logging.
app.use(requestContextMiddleware);

// The refresh token travels in an httpOnly cookie, so the browser only sends it
// cross-origin when the response allows credentials. X-CSRF-Token is the header
// that proves a refresh came from our own page rather than another site.
app.use(cors({
    origin: process.env.FRONTEND_URL || false,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization", "X-CSRF-Token"],
    credentials: true
}));

app.use(express.json({ limit: "10kb" }));

// A ceiling for the whole API. Per-route limiters stay on the expensive and
// unauthenticated endpoints; this one makes sure no route is left with none.
app.use("/api", apiLimiter);

app.use("/api/auth", authRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/roles", rolesRoutes);
app.use("/api/accounts", accountsRoutes);
app.use("/api/transactions", transactionsRoutes);
app.use("/api/account-types", accountTypesRoutes);
app.use("/api/beneficiaries", beneficiariesRoutes);
app.use("/api/audit-logs", auditLogsRoutes);
app.use("/api/notifications", notificationsRoutes);

app.get("/", (req, res) => {
    return res.status(200).json({
        message: "Welcome to SecureBank API",
        status: "Server is running"
    });
});

app.use((req, res) => {
    return res.status(404).json({
        success: false,
        message: "Route not found"
    });
});

app.use((error, req, res, next) => {
    logRequestError("Server Error", error);

    if (res.headersSent) {
        return next(error);
    }

    if (error.type === "entity.parse.failed") {
        return res.status(400).json({
            success: false,
            message: "Invalid JSON request body"
        });
    }

    if (error.type === "entity.too.large") {
        return res.status(413).json({
            success: false,
            message: "Request body is too large"
        });
    }

    return res.status(500).json({
        success: false,
        message: "Internal server error"
    });
});

// Export Express app for Vercel
module.exports = app;

// Local server startup
let server;

async function startServer() {
    try {
        await prisma.$connect();

        console.log("Prisma Database Connected Successfully!");

        server = app.listen(PORT, () => {
            console.log(`SecureBank API is running on port ${PORT}`);
        });

    } catch (error) {
        console.error("Database Connection Failed!");
        console.error(error.message);

        await prisma.$disconnect().catch(() => { });
        process.exit(1);
    }
}

// Run listener only in local development
if (!process.env.VERCEL) {
    startServer();

    async function shutdown(signal) {
        console.log(`${signal} received. Shutting down...`);

        if (server) {
            server.close(async () => {
                await prisma.$disconnect();
                process.exit(0);
            });
        } else {
            await prisma.$disconnect();
            process.exit(0);
        }
    }

    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));
}
