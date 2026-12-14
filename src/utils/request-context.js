const { AsyncLocalStorage } = require("async_hooks");
const crypto = require("crypto");

const requestContext = new AsyncLocalStorage();

const MAX_IP_LENGTH = 45;
const REQUEST_ID_HEADER = "X-Request-Id";
const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{8,64}$/;

const normalizeIpAddress = (value) => {
    if (typeof value !== "string") return null;

    const trimmed = value.trim();

    return trimmed ? trimmed.slice(0, MAX_IP_LENGTH) : null;
};

// An inbound id is reused only when it looks like an id. Anything else would let a
// caller inject arbitrary text into every log line for its request.
const normalizeRequestId = (value) => {
    if (typeof value !== "string") return null;

    const trimmed = value.trim();

    return REQUEST_ID_PATTERN.test(trimmed) ? trimmed : null;
};

// Keeps per-request audit facts (the client IP and the request id) available to
// services without threading another argument through every controller and
// service. req.ip is whatever Express resolved for this request; behind a proxy it
// is only the real client address once `trust proxy` is configured.
const requestContextMiddleware = (req, res, next) => {
    const inbound = typeof req.get === "function" ? req.get(REQUEST_ID_HEADER) : null;
    const requestId = normalizeRequestId(inbound) || crypto.randomUUID();

    // Echoed so a failure can be tied to the exact request that produced it.
    if (res && typeof res.setHeader === "function") {
        res.setHeader(REQUEST_ID_HEADER, requestId);
    }

    requestContext.run(
        { ipAddress: normalizeIpAddress(req.ip), requestId },
        next
    );
};

const getRequestContext = () => requestContext.getStore() || {};

const getAuditContext = () => ({
    ipAddress: getRequestContext().ipAddress || null
});

const getRequestId = () => getRequestContext().requestId || null;

// One line per failure: the label, the request id, and the message. Logging the
// error object instead would print a stack per request and can carry request
// bodies or credentials that were attached to the error.
const logRequestError = (label, error) => {
    const message = typeof error?.message === "string" && error.message
        ? error.message
        : "unknown error";

    console.error(`${label} [request ${getRequestId() || "unknown"}]: ${message}`);
};

module.exports = {
    REQUEST_ID_HEADER,
    requestContextMiddleware,
    getRequestContext,
    getAuditContext,
    getRequestId,
    logRequestError,
    normalizeIpAddress,
    normalizeRequestId
};
