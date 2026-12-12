
const express = require("express");
const router = express.Router();

const auditLogsController = require("./audit-logs.controller");

const { authenticateToken } = require("../auth/auth.middleware");
const { authorizeOperation } = require("../roles/roles.middleware");

// =====================================
// Authentication
// =====================================
router.use(authenticateToken);

// =====================================
// Get All Audit Logs
router.get(
    "/",
    authorizeOperation({ operation: "audit-logs:list", action: "list", permission: "ViewAuditLogs" }),
    auditLogsController.getAllAuditLogs
);

// Get Audit Log By ID
router.get(
    "/:id",
    authorizeOperation({ operation: "audit-logs:get", action: "read", permission: "ViewAuditLogs" }),
    auditLogsController.getAuditLogById
);

module.exports = router;
