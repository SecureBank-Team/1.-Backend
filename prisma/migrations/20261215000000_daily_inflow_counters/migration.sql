SET NOCOUNT ON;
SET XACT_ABORT ON;
SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;

BEGIN TRY
    BEGIN TRANSACTION;

    IF SCHEMA_ID(N'dbo') IS NULL
        THROW 51700, 'Daily inflow migration requires the dbo schema.', 1;

    IF OBJECT_ID(N'dbo.Users', N'U') IS NULL
        THROW 51701, 'Daily inflow migration requires dbo.Users.', 1;

    IF OBJECT_ID(N'dbo.Accounts', N'U') IS NULL
        THROW 51702, 'Daily inflow migration requires dbo.Accounts.', 1;

    IF OBJECT_ID(N'dbo.Transactions', N'U') IS NULL
        THROW 51703, 'Daily inflow migration requires dbo.Transactions.', 1;

    IF OBJECT_ID(N'dbo.DailyInflowCounters', N'U') IS NOT NULL
        THROW 51704, 'dbo.DailyInflowCounters already exists; inspect and reconcile it manually before retrying.', 1;

    -- One row per customer per UTC day for money coming in.
    --
    -- A deposit in this project is a simulated top-up: there is no payment
    -- provider behind it, so without a daily cap a customer can repeat the
    -- request and mint an unbounded balance. The cap is reserved with a single
    -- conditional UPDATE against this row, so concurrent requests cannot both
    -- read the same total and both pass.
    CREATE TABLE [dbo].[DailyInflowCounters] (
        [UserID] INT NOT NULL,
        [InflowDate] DATE NOT NULL,
        [TotalAmount] DECIMAL(19,4) NOT NULL CONSTRAINT [DF_DailyInflowCounters_TotalAmount] DEFAULT 0,
        [UpdatedAt] DATETIME2 NOT NULL CONSTRAINT [DF_DailyInflowCounters_UpdatedAt] DEFAULT sysdatetime(),
        CONSTRAINT [PK_DailyInflowCounters] PRIMARY KEY CLUSTERED ([UserID], [InflowDate]),
        CONSTRAINT [FK_DailyInflowCounters_Users] FOREIGN KEY ([UserID]) REFERENCES [dbo].[Users] ([UserID])
    );

    -- Seed the day the migration runs on, so deploying this does not hand every
    -- customer a second full daily allowance.
    INSERT INTO [dbo].[DailyInflowCounters] ([UserID], [InflowDate], [TotalAmount])
    SELECT [Account].[UserID], CAST(SYSUTCDATETIME() AS DATE), SUM([Transaction].[Amount])
    FROM [dbo].[Transactions] AS [Transaction]
    INNER JOIN [dbo].[Accounts] AS [Account] ON [Account].[AccountID] = [Transaction].[ToAccountID]
    WHERE [Transaction].[TransactionType] = N'Deposit'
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
