const { createLimiter } = require("../auth/auth.limiter");

// Money movement is the endpoint family worth hammering: every request locks a
// balance row and writes a ledger entry, so a burst is both a load problem and
// the signature of someone probing limits and balances.
const moneyMovementLimiter = createLimiter({
    windowMs: 60 * 1000,
    limit: 30,
    message: "Too many money movement requests. Please wait a moment and try again."
});

module.exports = {
    moneyMovementLimiter
};
