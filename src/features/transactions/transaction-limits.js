const { Prisma } = require("@prisma/client");

// Deliberately conservative defaults; override with MAX_TRANSACTION_AMOUNT,
// MAX_DAILY_OUTFLOW and MAX_DAILY_INFLOW (all in the account currency).
const DEFAULT_MAX_TRANSACTION_AMOUNT = "50000";
const DEFAULT_MAX_DAILY_OUTFLOW = "100000";
// A deposit here is a simulated top-up with no payment behind it, so the daily
// inbound cap is what stops a customer from minting an unbounded balance by
// repeating the request.
const DEFAULT_MAX_DAILY_INFLOW = "50000";

const AMOUNT_PATTERN = /^\d+(\.\d{1,4})?$/;

const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// A misconfigured limit must never widen the limit, so anything unreadable falls
// back to the default and says so.
const readLimit = (name, fallback) => {
    const raw = process.env[name];

    if (raw === undefined || raw === null || raw === "") {
        return new Prisma.Decimal(fallback);
    }

    const value = String(raw).trim();

    if (!AMOUNT_PATTERN.test(value)) {
        console.error(`${name} is not a valid amount; falling back to ${fallback}`);
        return new Prisma.Decimal(fallback);
    }

    const limit = new Prisma.Decimal(value);

    return limit.greaterThan(0) ? limit : new Prisma.Decimal(fallback);
};

const getLimits = () => ({
    maxTransactionAmount: readLimit("MAX_TRANSACTION_AMOUNT", DEFAULT_MAX_TRANSACTION_AMOUNT),
    maxDailyOutflow: readLimit("MAX_DAILY_OUTFLOW", DEFAULT_MAX_DAILY_OUTFLOW),
    maxDailyInflow: readLimit("MAX_DAILY_INFLOW", DEFAULT_MAX_DAILY_INFLOW)
});

// The daily window is the UTC day so every instance agrees on the boundary.
const startOfUtcDay = (now = new Date()) => {
    const start = new Date(now.getTime());
    start.setUTCHours(0, 0, 0, 0);
    return start;
};

const assertWithinTransactionLimit = (amount) => {
    const { maxTransactionAmount } = getLimits();

    if (new Prisma.Decimal(amount).greaterThan(maxTransactionAmount)) {
        throw createError(
            `Amount exceeds the per-transaction limit of ${maxTransactionAmount.toString()}`,
            409
        );
    }
};

// =====================================
// Daily Counters
// =====================================
// Both daily limits are enforced with one row per customer per UTC day instead
// of a sum over Transactions. Reserving an amount is a single conditional
// UPDATE, so two concurrent requests cannot both read the same total and both
// pass: SQL Server serialises the two writers on the counter row itself.
//
// SERIALIZABLE on the whole money transaction gives the same guarantee, but the
// daily total query has no supporting index in this schema, so its range locks
// would fall on a scan of Transactions and block every money write in the
// system. A counter keeps the contention to one row per customer.
const dailyCounterKey = (userId, dateField) => ({
    UserID: Number(userId),
    [dateField]: startOfUtcDay()
});

const dailyLimitExceeded = (label, limit) => createError(
    `${label} limit of ${limit.toString()} would be exceeded`,
    409
);

// Called before the money transaction starts. The row has to exist before the
// amount can be reserved, and creating it outside the money transaction means a
// duplicate key race can never poison a transaction that also moves balances.
const ensureDailyCounter = async (client, delegateName, key) => {
    try {
        await client[delegateName].create({
            data: {
                ...key,
                TotalAmount: new Prisma.Decimal(0)
            }
        });
    } catch (error) {
        // P2002 means the row is already there, either from an earlier request or
        // from a request that raced this one. Nothing to create.
        if (error?.code !== "P2002") throw error;
    }
};

// One statement reserves the amount: the row is only incremented when the new
// total stays inside the limit, and the condition and the increment are applied
// by the same UPDATE.
const reserveDailyTotal = async (tx, { delegateName, key, amount, limit, label }) => {
    const value = new Prisma.Decimal(amount);

    if (value.greaterThan(limit)) {
        throw dailyLimitExceeded(label, limit);
    }

    const reserved = await tx[delegateName].updateMany({
        where: {
            ...key,
            TotalAmount: { lte: limit.minus(value) }
        },
        data: {
            TotalAmount: { increment: value }
        }
    });

    // A missing counter row lands here too, which fails closed: the movement is
    // refused rather than allowed with no limit applied.
    if (reserved.count !== 1) {
        throw dailyLimitExceeded(label, limit);
    }
};

const ensureDailyOutflowCounter = (client, userId) =>
    ensureDailyCounter(client, "dailyOutflowCounters", dailyCounterKey(userId, "OutflowDate"));

const reserveDailyOutflow = (tx, userId, amount) => reserveDailyTotal(tx, {
    delegateName: "dailyOutflowCounters",
    key: dailyCounterKey(userId, "OutflowDate"),
    amount,
    limit: getLimits().maxDailyOutflow,
    label: "Daily outflow"
});

const ensureDailyInflowCounter = (client, userId) =>
    ensureDailyCounter(client, "dailyInflowCounters", dailyCounterKey(userId, "InflowDate"));

const reserveDailyInflow = (tx, userId, amount) => reserveDailyTotal(tx, {
    delegateName: "dailyInflowCounters",
    key: dailyCounterKey(userId, "InflowDate"),
    amount,
    limit: getLimits().maxDailyInflow,
    label: "Daily inflow"
});

module.exports = {
    getLimits,
    startOfUtcDay,
    ensureDailyOutflowCounter,
    reserveDailyOutflow,
    ensureDailyInflowCounter,
    reserveDailyInflow,
    assertWithinTransactionLimit
};
