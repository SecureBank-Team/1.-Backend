
const auditLogsRepository = require("./audit-logs.repository");
const { assertAccess } = require("../roles/authorization.guard");

// =====================================
// Validate Log ID
// =====================================
const validateLogId = (id) => {
    if (!/^\d+$/.test(String(id))) {
        const error = new Error("Invalid audit log ID");
        error.statusCode = 400;
        throw error;
    }

    try {
        const logId = BigInt(id);

        if (logId <= 0n) {
            throw new Error();
        }

        return logId;
    } catch {
        const error = new Error("Invalid audit log ID");
        error.statusCode = 400;
        throw error;
    }
};

// =====================================
// Get All Audit Logs
// =====================================
const getAllAuditLogs = async (principal, query) => {
    assertAccess(principal, { operation: "audit-logs:list", action: "list", permission: "ViewAuditLogs" });
    const page = Number(query.page || 1);
    const limit = Number(query.limit || 20);

    if (
        !Number.isSafeInteger(page) ||
        page < 1 ||
        !Number.isSafeInteger(limit) ||
        limit < 1 ||
        limit > 100
    ) {
        const error = new Error(
            "Page must be positive and limit must be between 1 and 100"
        );
        error.statusCode = 400;
        throw error;
    }

    const where = {};

    if (query.actionType) {
        const actionType = String(query.actionType).trim();

        if (actionType.length > 100) {
            const error = new Error("ActionType cannot exceed 100 characters");
            error.statusCode = 400;
            throw error;
        }

        where.ActionType = {
            equals: actionType
        };
    }

    if (query.tableName) {
        const tableName = String(query.tableName).trim();

        if (tableName.length > 100) {
            const error = new Error("TableName cannot exceed 100 characters");
            error.statusCode = 400;
            throw error;
        }

        where.TableName = {
            equals: tableName
        };
    }

    if (query.userId !== undefined) {
        const userId = Number(query.userId);

        if (!Number.isSafeInteger(userId) || userId <= 0) {
            const error = new Error("Invalid UserID");
            error.statusCode = 400;
            throw error;
        }

        where.UserID = userId;
    }

    const skip = (page - 1) * limit;

    const result = await auditLogsRepository.findAllAuditLogs(
        where,
        skip,
        limit
    );

    return {
        logs: result.logs,
        pagination: {
            total: result.total,
            page,
            limit,
            totalPages: Math.ceil(result.total / limit)
        }
    };
};

// =====================================
// Get Audit Log By ID
// =====================================
const getAuditLogById = async (principal, id) => {
    assertAccess(principal, { operation: "audit-logs:get", action: "read", permission: "ViewAuditLogs" });
    const logId = validateLogId(id);

    const log = await auditLogsRepository.findAuditLogById(logId);

    if (!log) {
        const error = new Error("Audit log not found");
        error.statusCode = 404;
        throw error;
    }

    return log;
};

// =====================================
// Create Audit Log (Internal Use Only)
// =====================================
const createAuditLog = async ({
    userId = null,
    actionType,
    tableName = null,
    recordId = null,
    details = null,
    ipAddress = null
}) => {
    try {
        if (
            typeof actionType !== "string" ||
            !actionType.trim() ||
            actionType.trim().length > 100
        ) {
            throw new Error("Invalid ActionType");
        }

        if (
            tableName !== null &&
            (typeof tableName !== "string" || tableName.length > 100)
        ) {
            throw new Error("Invalid TableName");
        }

        if (
            details !== null &&
            (typeof details !== "string" || details.length > 500)
        ) {
            throw new Error("Invalid Details");
        }

        if (
            ipAddress !== null &&
            (typeof ipAddress !== "string" || ipAddress.length > 45)
        ) {
            throw new Error("Invalid IPAddress");
        }

        if (
            userId !== null &&
            (!Number.isSafeInteger(userId) || userId <= 0)
        ) {
            throw new Error("Invalid UserID");
        }

        let parsedRecordId = null;

        if (recordId !== null) {
            parsedRecordId = validateLogId(recordId);
        }

        return await auditLogsRepository.createAuditLog({
            UserID: userId,
            ActionType: actionType.trim(),
            TableName: tableName,
            RecordID: parsedRecordId,
            Details: details,
            IPAddress: ipAddress
        });

    } catch (error) {
        // Audit logging should not break an operation
        // that has already been completed.
        console.error("Audit Log Creation Error:", error.message);
        return null;
    }
};

module.exports = {
    getAllAuditLogs,
    getAuditLogById,
    createAuditLog
};
