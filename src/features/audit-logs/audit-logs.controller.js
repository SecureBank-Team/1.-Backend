
const auditLogsService = require("./audit-logs.service");
const { serializeData } = require("../../utils/serialize");

// =====================================
// Handle Errors
// =====================================
const handleError = (res, error) => {
    console.error("Audit Logs Error:", error.message);

    res.status(error.statusCode || 500).json({
        success: false,
        message:
            error.statusCode
                ? error.message
                : "Internal server error"
    });
};

// =====================================
// Get All Audit Logs
// =====================================
const getAllAuditLogs = async (req, res) => {
    try {
        const result = await auditLogsService.getAllAuditLogs(req.user, req.query);

        res.status(200).json({
            success: true,
            ...serializeData(result)
        });

    } catch (error) {
        handleError(res, error);
    }
};

// =====================================
// Get Audit Log By ID
// =====================================
const getAuditLogById = async (req, res) => {
    try {
        const log = await auditLogsService.getAuditLogById(req.user, req.params.id);

        res.status(200).json({
            success: true,
            log: serializeData(log)
        });

    } catch (error) {
        handleError(res, error);
    }
};

module.exports = {
    getAllAuditLogs,
    getAuditLogById
};
