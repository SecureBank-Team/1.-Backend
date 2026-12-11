
const express = require("express");
const router = express.Router();

const auditLogsController = require("./audit-logs.controller");

const { authenticateToken } = require("../auth/auth.middleware");
const { authorizePermission } = require("../roles/roles.middleware");

// =====================================
// Authentication
// =====================================
router.use(authenticateToken);

// =====================================
// View Audit Logs
// Admin Permission Only
// =====================================
router.use(authorizePermission("ViewAuditLogs"));

// Get All Audit Logs
router.get("/", auditLogsController.getAllAuditLogs);

// Get Audit Log By ID
router.get("/:id", auditLogsController.getAuditLogById);

module.exports = router;
