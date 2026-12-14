SET NOCOUNT ON;
SET XACT_ABORT ON;

-- The lockout path counts failed attempts for one email inside a short window
-- and orders them by AttemptTime. Without an index, every login attempt scans
-- and sorts all of dbo.LoginAttempts, which only ever grows. This index serves
-- both the count (Email, IsSuccessful, AttemptTime range) and the latest-attempt
-- lookup (same prefix, AttemptTime descending).

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID(N'dbo.LoginAttempts', N'U') IS NULL
        THROW 51500, 'Login attempt index migration requires dbo.LoginAttempts.', 1;

    IF NOT EXISTS (
        SELECT 1
        FROM sys.indexes
        WHERE [name] = N'IX_LoginAttempts_Email_IsSuccessful_AttemptTime'
          AND [object_id] = OBJECT_ID(N'dbo.LoginAttempts')
    )
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_LoginAttempts_Email_IsSuccessful_AttemptTime]
            ON [dbo].[LoginAttempts] ([Email] ASC, [IsSuccessful] ASC, [AttemptTime] DESC);
    END;

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0
        ROLLBACK TRANSACTION;

    THROW;
END CATCH;
