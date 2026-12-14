SET NOCOUNT ON;
SET XACT_ABORT ON;
SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;

BEGIN TRY
    BEGIN TRANSACTION;

    IF SCHEMA_ID(N'dbo') IS NULL
        THROW 51100, 'Idempotency migration requires the dbo schema.', 1;

    IF OBJECT_ID(N'dbo.Transactions', N'U') IS NULL
        THROW 51101, 'Idempotency migration requires dbo.Transactions.', 1;

    IF COL_LENGTH(N'dbo.Transactions', N'IdempotencyKey') IS NOT NULL
        THROW 51102, 'Transactions.IdempotencyKey already exists; inspect and reconcile it manually before retrying.', 1;

    IF EXISTS (
        SELECT 1
        FROM sys.indexes AS i
        WHERE i.name = N'UX_Transactions_IdempotencyKey'
    )
        THROW 51103, 'The target idempotency index name already exists; inspect it manually.', 1;

    -- Stores "<UserId>:<client supplied key>". Namespacing by the acting user
    -- means the unique index below enforces one key per user without a second
    -- table, and a key can never collide with another customer's key.
    ALTER TABLE [dbo].[Transactions] ADD [IdempotencyKey] VARCHAR(96) NULL;

    -- Filtered so the many NULL rows (requests without an Idempotency-Key) are
    -- not part of the index.
    CREATE UNIQUE INDEX [UX_Transactions_IdempotencyKey]
        ON [dbo].[Transactions] ([IdempotencyKey])
        WHERE [IdempotencyKey] IS NOT NULL;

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
