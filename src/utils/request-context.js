const { AsyncLocalStorage } = require("async_hooks");

const requestContext = new AsyncLocalStorage();

const MAX_IP_LENGTH = 45;

const normalizeIpAddress = (value) => {
    if (typeof value !== "string") return null;

    const trimmed = value.trim();

    return trimmed ? trimmed.slice(0, MAX_IP_LENGTH) : null;
};

// Keeps per-request audit facts (currently the client IP) available to services
// without threading another argument through every controller and service.
// req.ip is whatever Express resolved for this request; behind a proxy it is
// only the real client address once `trust proxy` is configured.
const requestContextMiddleware = (req, _res, next) => {
    requestContext.run(
        { ipAddress: normalizeIpAddress(req.ip) },
        next
    );
};

const getRequestContext = () => requestContext.getStore() || {};

const getAuditContext = () => ({
    ipAddress: getRequestContext().ipAddress || null
});

module.exports = {
    requestContextMiddleware,
    getRequestContext,
    getAuditContext,
    normalizeIpAddress
};
