
const prisma = require("../../../config/prisma");

// =====================================
// Common Audit Log Include
// =====================================
const auditLogInclude = {
    Users: {
        select: {
            UserID: true,
            FullName: true,
            Email: true
        }
    }
};

// =====================================
// Get All Audit Logs
// =====================================
const findAllAuditLogs = async (where, skip, take) => {
    const [logs, total] = await Promise.all([
        prisma.auditLogs.findMany({
            where,
            include: auditLogInclude,
            orderBy: {
                CreatedAt: "desc"
            },
            skip,
            take
        }),

        prisma.auditLogs.count({ where })
    ]);

    return {
        logs,
        total
    };
};

// =====================================
// Get Audit Log By ID
// =====================================
const findAuditLogById = async (id) => {
    return await prisma.auditLogs.findUnique({
        where: {
            LogID: id
        },
        include: auditLogInclude
    });
};

// =====================================
// Create Audit Log (Internal Use)
// =====================================
const createAuditLog = async (data) => {
    return await prisma.auditLogs.create({
        data
    });
};

module.exports = {
    findAllAuditLogs,
    findAuditLogById,
    createAuditLog
};
