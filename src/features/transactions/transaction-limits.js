const { Prisma } = require("@prisma/client");

// Deliberately conservative defaults; override with MAX_TRANSACTION_AMOUNT and
// MAX_DAILY_OUTFLOW (both in the account currency).
const DEFAULT_MAX_TRANSACTION_AMOUNT = "50000";
const DEFAULT_MAX_DAILY_OUTFLOW = "100000";

const OUTFLOW_TRANSACTION_TYPES = Object.freeze(["Withdrawal", "Transfer"]);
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
    maxDailyOutflow: readLimit("MAX_DAILY_OUTFLOW", DEFAULT_MAX_DAILY_OUTFLOW)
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

// Sums what the user has already moved out today: withdrawals and outgoing
// transfers from accounts they own.
const sumDailyOutflow = async (tx, userId, since) => {
    const result = await tx.transactions.aggregate({
        _sum: { Amount: true },
        where: {
            TransactionType: { in: [...OUTFLOW_TRANSACTION_TYPES] },
            CreatedAt: { gte: since },
            Accounts_Transactions_FromAccountIDToAccounts: {
                is: { UserID: Number(userId) }
            }
        }
    });

    return new Prisma.Decimal(result?._sum?.Amount ?? 0);
};

const assertDailyOutflowAllowed = async (tx, userId, amount) => {
    const { maxDailyOutflow } = getLimits();
    const movedToday = await sumDailyOutflow(tx, userId, startOfUtcDay());
    const total = movedToday.plus(new Prisma.Decimal(amount));

    if (total.greaterThan(maxDailyOutflow)) {
        throw createError(
            `Daily outflow limit of ${maxDailyOutflow.toString()} would be exceeded`,
            409
        );
    }
};

// =====================================
// Daily Outflow Counter
// =====================================
// The daily limit is enforced with one row per customer per UTC day instead of a
// sum over Transactions. Reserving an amount is a single conditional UPDATE, so
// two concurrent requests cannot both read the same total and both pass: SQL
// Server serialises the two writers on the counter row itself.
//
// SERIALIZABLE on the whole money transaction gives the same guarantee, but the
// daily total query has no supporting index in this schema, so its range locks
// would fall on a scan of Transactions and block every money write in the
// system. The counter keeps the contention to one row per customer.
const dailyOutflowKey = (userId) => ({
    UserID: Number(userId),
    OutflowDate: startOfUtcDay()
});

const dailyOutflowExceeded = (maxDailyOutflow) => createError(
    `Daily outflow limit of ${maxDailyOutflow.toString()} would be exceeded`,
    409
);

// Called before the money transaction starts. The row has to exist before the
// amount can be reserved, and creating it outside the money transaction means a
// duplicate key race can never poison a transaction that also moves balances.
const ensureDailyOutflowCounter = async (client, userId) => {
    try {
        await client.dailyOutflowCounters.create({
            data: {
                ...dailyOutflowKey(userId),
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
const reserveDailyOutflow = async (tx, userId, amount) => {
    const { maxDailyOutflow } = getLimits();
    const value = new Prisma.Decimal(amount);

    if (value.greaterThan(maxDailyOutflow)) {
        throw dailyOutflowExceeded(maxDailyOutflow);
    }

    const reserved = await tx.dailyOutflowCounters.updateMany({
        where: {
            ...dailyOutflowKey(userId),
            TotalAmount: { lte: maxDailyOutflow.minus(value) }
        },
        data: {
            TotalAmount: { increment: value }
        }
    });

    // A missing counter row lands here too, which fails closed: the outflow is
    // refused rather than allowed with no limit applied.
    if (reserved.count !== 1) {
        throw dailyOutflowExceeded(maxDailyOutflow);
    }
};

module.exports = {
    getLimits,
    startOfUtcDay,
    ensureDailyOutflowCounter,
    reserveDailyOutflow,
    sumDailyOutflow,
    assertWithinTransactionLimit,
    assertDailyOutflowAllowed
};
