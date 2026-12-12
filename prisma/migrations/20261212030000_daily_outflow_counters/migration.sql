SET NOCOUNT ON;
SET XACT_ABORT ON;
SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;

BEGIN TRY
    BEGIN TRANSACTION;

    IF SCHEMA_ID(N'dbo') IS NULL
        THROW 51300, 'Daily outflow migration requires the dbo schema.', 1;

    IF OBJECT_ID(N'dbo.Users', N'U') IS NULL
        THROW 51301, 'Daily outflow migration requires dbo.Users.', 1;

    IF OBJECT_ID(N'dbo.Accounts', N'U') IS NULL
        THROW 51302, 'Daily outflow migration requires dbo.Accounts.', 1;

    IF OBJECT_ID(N'dbo.Transactions', N'U') IS NULL
        THROW 51303, 'Daily outflow migration requires dbo.Transactions.', 1;

    IF OBJECT_ID(N'dbo.DailyOutflowCounters', N'U') IS NOT NULL
        THROW 51304, 'dbo.DailyOutflowCounters already exists; inspect and reconcile it manually before retrying.', 1;

    -- One row per customer per UTC day.
    --
    -- The daily limit used to be enforced by summing Transactions inside the
    -- money transaction, so two concurrent requests could both read the same
    -- total and both pass. A single conditional UPDATE against this row closes
    -- that window, and it keeps the contention on one row per customer instead
    -- of on the Transactions table.
    CREATE TABLE [dbo].[DailyOutflowCounters] (
        [UserID] INT NOT NULL,
        [OutflowDate] DATE NOT NULL,
        [TotalAmount] DECIMAL(19,4) NOT NULL CONSTRAINT [DF_DailyOutflowCounters_TotalAmount] DEFAULT 0,
        [UpdatedAt] DATETIME2 NOT NULL CONSTRAINT [DF_DailyOutflowCounters_UpdatedAt] DEFAULT sysdatetime(),
        CONSTRAINT [PK_DailyOutflowCounters] PRIMARY KEY CLUSTERED ([UserID], [OutflowDate]),
        CONSTRAINT [FK_DailyOutflowCounters_Users] FOREIGN KEY ([UserID]) REFERENCES [dbo].[Users] ([UserID])
    );

    -- Seed the day the migration runs on, so deploying this does not hand every
    -- customer a second full daily allowance.
    INSERT INTO [dbo].[DailyOutflowCounters] ([UserID], [OutflowDate], [TotalAmount])
    SELECT [Account].[UserID], CAST(SYSUTCDATETIME() AS DATE), SUM([Transaction].[Amount])
    FROM [dbo].[Transactions] AS [Transaction]
    INNER JOIN [dbo].[Accounts] AS [Account] ON [Account].[AccountID] = [Transaction].[FromAccountID]
    WHERE [Transaction].[TransactionType] IN (N'Withdrawal', N'Transfer')
      AND [Transaction].[CreatedAt] >= CAST(SYSUTCDATETIME() AS DATE)
    GROUP BY [Account].[UserID];

    COMMIT TRANSACTION;
    SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
    SET XACT_ABORT OFF;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0
        ROLLBACK TRANSACTION;
    SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
    SET XACT_ABORT OFF;
    THROW;
END CATCH;
