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

module.exports = {
    getLimits,
    startOfUtcDay,
    sumDailyOutflow,
    assertWithinTransactionLimit,
    assertDailyOutflowAllowed
};
