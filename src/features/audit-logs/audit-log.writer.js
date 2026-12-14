
const prisma = require("../../../config/prisma");
const { getAuditContext } = require("../../utils/request-context");

// Closed set of action types. Auditors filter on these values, so new events
// must be added here rather than passed as free text.
const AUDIT_ACTIONS = Object.freeze({
    LOGIN_SUCCESS: "LOGIN_SUCCESS",
    LOGIN_FAILED: "LOGIN_FAILED",
    LOGIN_LOCKED: "LOGIN_LOCKED",
    LOGOUT: "LOGOUT",
    PASSWORD_CHANGED: "PASSWORD_CHANGED",
    PASSWORD_CHANGE_FAILED: "PASSWORD_CHANGE_FAILED",
    PASSWORD_RESET_REQUESTED: "PASSWORD_RESET_REQUESTED",
    PASSWORD_RESET_COMPLETED: "PASSWORD_RESET_COMPLETED",
    REFRESH_TOKEN_REUSE: "REFRESH_TOKEN_REUSE",
    USER_CREATED: "USER_CREATED",
    USER_UPDATED: "USER_UPDATED",
    USER_DELETED: "USER_DELETED",
    USER_DEACTIVATED: "USER_DEACTIVATED",
    ACCOUNT_CREATED: "ACCOUNT_CREATED",
    ACCOUNT_UPDATED: "ACCOUNT_UPDATED",
    ACCOUNT_CLOSED: "ACCOUNT_CLOSED",
    ACCOUNT_FROZEN: "ACCOUNT_FROZEN",
    ACCOUNT_UNFROZEN: "ACCOUNT_UNFROZEN",
    ACCOUNT_TYPE_CREATED: "ACCOUNT_TYPE_CREATED",
    ACCOUNT_TYPE_UPDATED: "ACCOUNT_TYPE_UPDATED",
    ACCOUNT_TYPE_DEACTIVATED: "ACCOUNT_TYPE_DEACTIVATED",
    ACCOUNT_TYPE_ACTIVATED: "ACCOUNT_TYPE_ACTIVATED",
    DEPOSIT: "DEPOSIT",
    WITHDRAWAL: "WITHDRAWAL",
    TRANSFER: "TRANSFER"
});

// Column widths from prisma/schema.prisma. Details are clipped instead of
// failing the write, so an oversized message can never roll back a money
// movement.
const MAX_ACTION_TYPE_LENGTH = 100;
const MAX_TABLE_NAME_LENGTH = 100;
const MAX_DETAILS_LENGTH = 500;
const MAX_IP_LENGTH = 45;

const clip = (value, maxLength) => {
    if (typeof value !== "string") return null;

    const trimmed = value.trim();

    return trimmed ? trimmed.slice(0, maxLength) : null;
};

const toUserId = (value) => {
    const userId = Number(value);

    return Number.isSafeInteger(userId) && userId > 0 ? userId : null;
};

const toRecordId = (value) => {
    if (value === undefined || value === null) return null;

    try {
        const recordId = BigInt(value);

        return recordId > 0n ? recordId : null;
    } catch {
        return null;
    }
};

// Builds the audit row from an explicit allowlist so a caller can never widen
// the shape of what gets written.
const buildAuditLogData = ({
    userId = null,
    actionType,
    tableName = null,
    recordId = null,
    details = null,
    ipAddress
}) => {
    if (typeof actionType !== "string" || !actionType.trim()) {
        throw new Error("Audit log actionType is required");
    }

    return {
        UserID: toUserId(userId),
        ActionType: clip(actionType, MAX_ACTION_TYPE_LENGTH),
        TableName: clip(tableName, MAX_TABLE_NAME_LENGTH),
        RecordID: toRecordId(recordId),
        Details: clip(details, MAX_DETAILS_LENGTH),
        IPAddress: clip(ipAddress, MAX_IP_LENGTH)
    };
};

// Writes an audit row using the caller's client. Money movements pass the
// transaction client so the row commits or rolls back with the money.
const writeAuditLog = async (client, entry) => {
    const target = client && typeof client.auditLogs?.create === "function"
        ? client
        : prisma;

    return await target.auditLogs.create({
        data: buildAuditLogData({
            ...entry,
            ipAddress: entry.ipAddress ?? getAuditContext().ipAddress
        })
    });
};

// Best effort for non-financial events: a logging failure must not break the
// caller's flow, but it is reported so the gap stays visible.
const writeAuditLogSafely = async (entry) => {
    try {
        return await writeAuditLog(prisma, entry);
    } catch (error) {
        console.error("Audit log write failed:", error.message);

        return null;
    }
};

module.exports = {
    AUDIT_ACTIONS,
    buildAuditLogData,
    writeAuditLog,
    writeAuditLogSafely
};
