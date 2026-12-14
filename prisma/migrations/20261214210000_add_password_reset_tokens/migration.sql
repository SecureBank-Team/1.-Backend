CREATE TABLE [dbo].[PasswordResetTokens] (
    [PasswordResetTokenID] BIGINT IDENTITY(1,1) NOT NULL,
    [UserID] INT NOT NULL,
    [TokenHash] VARCHAR(64) NOT NULL,
    [ExpiresAt] DATETIME2 NOT NULL,
    [UsedAt] DATETIME2 NULL,
    [CreatedAt] DATETIME2 NOT NULL
        CONSTRAINT [DF_PasswordResetTokens_CreatedAt]
        DEFAULT (SYSDATETIME()),

    CONSTRAINT [PK_PasswordResetTokens]
        PRIMARY KEY CLUSTERED ([PasswordResetTokenID])
);

CREATE UNIQUE INDEX [PasswordResetTokens_TokenHash_key]
ON [dbo].[PasswordResetTokens] ([TokenHash]);

CREATE INDEX [PasswordResetTokens_UserID_idx]
ON [dbo].[PasswordResetTokens] ([UserID]);

ALTER TABLE [dbo].[PasswordResetTokens]
ADD CONSTRAINT [PasswordResetTokens_UserID_fkey]
FOREIGN KEY ([UserID])
REFERENCES [dbo].[Users] ([UserID])
ON DELETE NO ACTION
ON UPDATE NO ACTION;