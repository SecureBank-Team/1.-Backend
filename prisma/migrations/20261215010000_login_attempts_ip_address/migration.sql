SET NOCOUNT ON;
SET XACT_ABORT ON;

-- The lockout used to count failed attempts for an email alone, so anyone could
-- lock any account out of the product by sending five wrong passwords for it.
-- Counting an email and address pair means an attacker only locks their own
-- address out, and this column plus its index is what makes that count cheap.

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID(N'dbo.LoginAttempts', N'U') IS NULL
        THROW 51800, 'Login attempt address migration requires dbo.LoginAttempts.', 1;

    IF COL_LENGTH(N'dbo.LoginAttempts', N'IpAddress') IS NULL
    BEGIN
        -- 45 characters holds an IPv6 address with a scope id.
        ALTER TABLE [dbo].[LoginAttempts] ADD [IpAddress] NVARCHAR(45) NULL;
    END;

    IF NOT EXISTS (
        SELECT 1
        FROM sys.indexes
        WHERE [name] = N'IX_LoginAttempts_Email_IpAddress_IsSuccessful_AttemptTime'
          AND [object_id] = OBJECT_ID(N'dbo.LoginAttempts')
    )
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_LoginAttempts_Email_IpAddress_IsSuccessful_AttemptTime]
            ON [dbo].[LoginAttempts] ([Email] ASC, [IpAddress] ASC, [IsSuccessful] ASC, [AttemptTime] DESC);
    END;

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0
        ROLLBACK TRANSACTION;

    THROW;
END CATCH;
