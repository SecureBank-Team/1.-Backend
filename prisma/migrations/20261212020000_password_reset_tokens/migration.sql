SET NOCOUNT ON;
SET XACT_ABORT ON;
SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;

BEGIN TRY
    BEGIN TRANSACTION;

    IF SCHEMA_ID(N'dbo') IS NULL
        THROW 51200, 'Password reset migration requires the dbo schema.', 1;

    IF OBJECT_ID(N'dbo.Users', N'U') IS NULL
        THROW 51201, 'Password reset migration requires dbo.Users.', 1;

    IF OBJECT_ID(N'dbo.PasswordResetTokens', N'U') IS NOT NULL
        THROW 51202, 'dbo.PasswordResetTokens already exists; inspect and reconcile it manually before retrying.', 1;

    IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UQ_PasswordResetTokens_TokenHash')
        THROW 51203, 'The target reset token index name already exists; inspect it manually.', 1;

    -- Only the SHA-256 hash of a reset token is stored, so a database read cannot
    -- be replayed as a working reset link.
    CREATE TABLE [dbo].[PasswordResetTokens] (
        [ResetTokenID] BIGINT IDENTITY(1,1) NOT NULL,
        [UserID] INT NOT NULL,
        [TokenHash] VARCHAR(64) NOT NULL,
        [ExpiresAt] DATETIME2 NOT NULL,
        [CreatedAt] DATETIME2 NOT NULL CONSTRAINT [DF_PasswordResetTokens_CreatedAt] DEFAULT sysdatetime(),
        [UsedAt] DATETIME2 NULL,
        CONSTRAINT [PK_PasswordResetTokens] PRIMARY KEY CLUSTERED ([ResetTokenID]),
        CONSTRAINT [UQ_PasswordResetTokens_TokenHash] UNIQUE ([TokenHash]),
        CONSTRAINT [FK_PasswordResetTokens_Users] FOREIGN KEY ([UserID]) REFERENCES [dbo].[Users] ([UserID])
    );

    CREATE INDEX [IX_PasswordResetTokens_UserID] ON [dbo].[PasswordResetTokens] ([UserID]);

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
