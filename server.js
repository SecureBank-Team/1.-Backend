
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const prisma = require("./config/prisma");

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

// =====================================
// Server Configuration
// =====================================
const PORT = Number(process.env.PORT) || 5000;

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
    throw new Error("Invalid PORT configuration");
}

// =====================================
// Security Middleware
// =====================================
app.disable("x-powered-by");

app.use(cors({
    origin: process.env.FRONTEND_URL || false,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"]
}));

app.use(express.json({
    limit: "10kb"
}));

// =====================================
// API Routes
// =====================================
app.use("/api/auth", authRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/roles", rolesRoutes);
app.use("/api/accounts", accountsRoutes);
app.use("/api/transactions", transactionsRoutes);
app.use("/api/account-types", accountTypesRoutes);
app.use("/api/beneficiaries", beneficiariesRoutes);
app.use("/api/audit-logs", auditLogsRoutes);
app.use("/api/notifications", notificationsRoutes);

// =====================================
// Home Route
// =====================================
app.get("/", (req, res) => {
    return res.status(200).json({
        message: "Welcome to SecureBank API",
        status: "Server is running"
    });
});

// =====================================
// Not Found Handler
// =====================================
app.use((req, res) => {
    return res.status(404).json({
        success: false,
        message: "Route not found"
    });
});

// =====================================
// Global Error Handler
// =====================================
app.use((error, req, res, next) => {
    console.error("Server Error:", error.message);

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

// =====================================
// Start Server
// =====================================
let server;

async function startServer() {
    try {
        await prisma.$connect();

        console.log("Prisma Database Connected Successfully!");

        server = app.listen(PORT, () => {
            console.log(
                `SecureBank API is running on port ${PORT}`
            );
        });

    } catch (error) {
        console.error("Database Connection Failed!");
        console.error(error.message);

        await prisma.$disconnect().catch(() => { });
        process.exit(1);
    }
}

// =====================================
// Graceful Shutdown
// =====================================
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

// =====================================
// Start Application
// =====================================
startServer();
