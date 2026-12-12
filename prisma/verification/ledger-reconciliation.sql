/*
    Ledger reconciliation report.

    Read-only. It never writes, never locks tables exclusively, and is safe to run
    against a live database. Run it in a quiet window: a transaction that is
    committing while the script reads can show up as a transient difference, so
    re-run before acting on a result.

    What it checks
      1. Accounts whose stored Balance does not equal the sum of their ledger
         entries (Credit adds, Debit subtracts).
      2. Transactions whose ledger legs do not match their type and amount:
         a Transfer needs one Debit and one Credit leg that both equal Amount,
         a Withdrawal needs one Debit leg equal to Amount,
         a Deposit needs one Credit leg equal to Amount.
      3. A summary so a clean run is obviously clean.

    A healthy database returns no rows for result sets 1 and 2, and zeros in
    every count of result set 3.
*/
SET NOCOUNT ON;

IF OBJECT_ID(N'dbo.Accounts', N'U') IS NULL
   OR OBJECT_ID(N'dbo.Transactions', N'U') IS NULL
   OR OBJECT_ID(N'dbo.TransactionLedger', N'U') IS NULL
    THROW 51300, 'Ledger reconciliation needs dbo.Accounts, dbo.Transactions and dbo.TransactionLedger.', 1;

-- 1. Stored balance versus ledger
SELECT
    a.AccountID,
    a.AccountNumber,
    a.UserID,
    a.AccountStatus,
    a.Balance AS StoredBalance,
    ISNULL(l.LedgerBalance, 0) AS LedgerBalance,
    a.Balance - ISNULL(l.LedgerBalance, 0) AS Difference,
    ISNULL(l.EntryCount, 0) AS LedgerEntries
FROM dbo.Accounts AS a
LEFT JOIN (
    SELECT
        AccountID,
        SUM(CASE WHEN EntryType = N'Credit' THEN Amount ELSE -Amount END) AS LedgerBalance,
        COUNT_BIG(*) AS EntryCount
    FROM dbo.TransactionLedger
    GROUP BY AccountID
) AS l ON l.AccountID = a.AccountID
WHERE a.Balance <> ISNULL(l.LedgerBalance, 0)
ORDER BY ABS(a.Balance - ISNULL(l.LedgerBalance, 0)) DESC, a.AccountID;

-- 2. Transactions whose legs do not match their type and amount
SELECT
    t.TransactionID,
    t.TransactionType,
    t.Amount,
    t.TransactionStatus,
    COUNT_BIG(l.LedgerID) AS LegCount,
    SUM(CASE WHEN l.EntryType = N'Debit' THEN l.Amount ELSE 0 END) AS DebitTotal,
    SUM(CASE WHEN l.EntryType = N'Credit' THEN l.Amount ELSE 0 END) AS CreditTotal
FROM dbo.Transactions AS t
LEFT JOIN dbo.TransactionLedger AS l ON l.TransactionID = t.TransactionID
GROUP BY t.TransactionID, t.TransactionType, t.Amount, t.TransactionStatus
HAVING
    (t.TransactionType = N'Transfer'
        AND (COUNT_BIG(l.LedgerID) <> 2
             OR SUM(CASE WHEN l.EntryType = N'Debit' THEN l.Amount ELSE 0 END) <> t.Amount
             OR SUM(CASE WHEN l.EntryType = N'Credit' THEN l.Amount ELSE 0 END) <> t.Amount))
    OR (t.TransactionType = N'Withdrawal'
        AND (COUNT_BIG(l.LedgerID) <> 1
             OR SUM(CASE WHEN l.EntryType = N'Debit' THEN l.Amount ELSE 0 END) <> t.Amount))
    OR (t.TransactionType = N'Deposit'
        AND (COUNT_BIG(l.LedgerID) <> 1
             OR SUM(CASE WHEN l.EntryType = N'Credit' THEN l.Amount ELSE 0 END) <> t.Amount))
ORDER BY t.TransactionID;

-- 3. Summary: every count below must be zero on a healthy database
SELECT
    (SELECT COUNT_BIG(*) FROM dbo.Accounts) AS AccountsChecked,
    (
        SELECT COUNT_BIG(*)
        FROM dbo.Accounts AS a
        LEFT JOIN (
            SELECT
                AccountID,
                SUM(CASE WHEN EntryType = N'Credit' THEN Amount ELSE -Amount END) AS LedgerBalance
            FROM dbo.TransactionLedger
            GROUP BY AccountID
        ) AS l ON l.AccountID = a.AccountID
        WHERE a.Balance <> ISNULL(l.LedgerBalance, 0)
    ) AS AccountsWithDrift,
    (SELECT COUNT_BIG(*) FROM dbo.Transactions) AS TransactionsChecked,
    (
        SELECT COUNT_BIG(*)
        FROM (
            SELECT t.TransactionID
            FROM dbo.Transactions AS t
            LEFT JOIN dbo.TransactionLedger AS l ON l.TransactionID = t.TransactionID
            GROUP BY t.TransactionID, t.TransactionType, t.Amount
            HAVING
                (t.TransactionType = N'Transfer'
                    AND (COUNT_BIG(l.LedgerID) <> 2
                         OR SUM(CASE WHEN l.EntryType = N'Debit' THEN l.Amount ELSE 0 END) <> t.Amount
                         OR SUM(CASE WHEN l.EntryType = N'Credit' THEN l.Amount ELSE 0 END) <> t.Amount))
                OR (t.TransactionType = N'Withdrawal'
                    AND (COUNT_BIG(l.LedgerID) <> 1
                         OR SUM(CASE WHEN l.EntryType = N'Debit' THEN l.Amount ELSE 0 END) <> t.Amount))
                OR (t.TransactionType = N'Deposit'
                    AND (COUNT_BIG(l.LedgerID) <> 1
                         OR SUM(CASE WHEN l.EntryType = N'Credit' THEN l.Amount ELSE 0 END) <> t.Amount))
        ) AS mismatched
    ) AS TransactionsWithBrokenLegs;
