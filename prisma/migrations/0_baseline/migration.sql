BEGIN TRY

BEGIN TRAN;

-- CreateSchema
IF NOT EXISTS (SELECT * FROM sys.schemas WHERE name = N'dbo') EXEC sp_executesql N'CREATE SCHEMA [dbo];';

-- CreateTable
CREATE TABLE [dbo].[Accounts] (
    [AccountID] BIGINT NOT NULL IDENTITY(1,1),
    [UserID] INT NOT NULL,
    [AccountTypeID] INT NOT NULL,
    [AccountNumber] VARCHAR(20) NOT NULL,
    [Balance] DECIMAL(19,4) NOT NULL CONSTRAINT [DF__Accounts__Balanc__6B24EA82] DEFAULT 0,
    [CurrencyCode] CHAR(3) NOT NULL CONSTRAINT [DF__Accounts__Curren__6C190EBB] DEFAULT 'EGP',
    [AccountStatus] NVARCHAR(20) NOT NULL CONSTRAINT [DF__Accounts__Accoun__6D0D32F4] DEFAULT 'Active',
    [CreatedAt] DATETIME2 NOT NULL CONSTRAINT [DF__Accounts__Create__6E01572D] DEFAULT sysdatetime(),
    CONSTRAINT [PK__Accounts__349DA586DB8F06CD] PRIMARY KEY CLUSTERED ([AccountID]),
    CONSTRAINT [UQ__Accounts__BE2ACD6F1F51AFF0] UNIQUE NONCLUSTERED ([AccountNumber])
);

-- CreateTable
CREATE TABLE [dbo].[AccountTypes] (
    [AccountTypeID] INT NOT NULL IDENTITY(1,1),
    [TypeName] NVARCHAR(50) NOT NULL,
    [Description] NVARCHAR(255),
    [IsActive] BIT NOT NULL CONSTRAINT [DF__AccountTy__IsAct__6EF57B66] DEFAULT 1,
    CONSTRAINT [PK__AccountT__8F95854F5FB60E1F] PRIMARY KEY CLUSTERED ([AccountTypeID]),
    CONSTRAINT [UQ__AccountT__D4E7DFA8A4663803] UNIQUE NONCLUSTERED ([TypeName])
);

-- CreateTable
CREATE TABLE [dbo].[AuditLogs] (
    [LogID] BIGINT NOT NULL IDENTITY(1,1),
    [UserID] INT,
    [ActionType] NVARCHAR(100) NOT NULL,
    [TableName] NVARCHAR(100),
    [RecordID] BIGINT,
    [Details] NVARCHAR(500),
    [IPAddress] VARCHAR(45),
    [CreatedAt] DATETIME2 NOT NULL CONSTRAINT [DF__AuditLogs__Creat__6FE99F9F] DEFAULT sysdatetime(),
    CONSTRAINT [PK__AuditLog__5E5499A89BAD0D8A] PRIMARY KEY CLUSTERED ([LogID])
);

-- CreateTable
CREATE TABLE [dbo].[Beneficiaries] (
    [BeneficiaryID] BIGINT NOT NULL IDENTITY(1,1),
    [UserID] INT NOT NULL,
    [BeneficiaryName] NVARCHAR(100) NOT NULL,
    [AccountNumber] VARCHAR(20) NOT NULL,
    [Nickname] NVARCHAR(50),
    [CreatedAt] DATETIME2 NOT NULL CONSTRAINT [DF__Beneficia__Creat__70DDC3D8] DEFAULT sysdatetime(),
    CONSTRAINT [PK__Benefici__3FBA95D533818C73] PRIMARY KEY CLUSTERED ([BeneficiaryID])
);

-- CreateTable
CREATE TABLE [dbo].[Employees] (
    [EmployeeID] INT NOT NULL IDENTITY(1,1),
    [UserID] INT NOT NULL,
    [Department] NVARCHAR(100),
    [JobTitle] NVARCHAR(100),
    [HireDate] DATE NOT NULL CONSTRAINT [DF__Employees__HireD__71D1E811] DEFAULT CONVERT([date],getdate()),
    CONSTRAINT [PK__Employee__7AD04FF1DBC3E458] PRIMARY KEY CLUSTERED ([EmployeeID]),
    CONSTRAINT [UQ__Employee__1788CCADC9FA499B] UNIQUE NONCLUSTERED ([UserID])
);

-- CreateTable
CREATE TABLE [dbo].[LoginAttempts] (
    [AttemptID] BIGINT NOT NULL IDENTITY(1,1),
    [UserID] INT,
    [Email] NVARCHAR(150) NOT NULL,
    [IsSuccessful] BIT NOT NULL,
    [AttemptTime] DATETIME2 NOT NULL CONSTRAINT [DF__LoginAtte__Attem__72C60C4A] DEFAULT sysdatetime(),
    CONSTRAINT [PK__LoginAtt__891A6886A0A3EF03] PRIMARY KEY CLUSTERED ([AttemptID])
);

-- CreateTable
CREATE TABLE [dbo].[Notifications] (
    [NotificationID] BIGINT NOT NULL IDENTITY(1,1),
    [UserID] INT NOT NULL,
    [Title] NVARCHAR(100) NOT NULL,
    [Message] NVARCHAR(500) NOT NULL,
    [NotificationType] NVARCHAR(50) NOT NULL,
    [IsRead] BIT NOT NULL CONSTRAINT [DF__Notificat__IsRea__73BA3083] DEFAULT 0,
    [CreatedAt] DATETIME2 NOT NULL CONSTRAINT [DF__Notificat__Creat__74AE54BC] DEFAULT sysdatetime(),
    CONSTRAINT [PK__Notifica__20CF2E32AD0260DC] PRIMARY KEY CLUSTERED ([NotificationID])
);

-- CreateTable
CREATE TABLE [dbo].[Permissions] (
    [PermissionID] INT NOT NULL IDENTITY(1,1),
    [PermissionName] NVARCHAR(100) NOT NULL,
    [Description] NVARCHAR(255),
    [CreatedAt] DATETIME2 NOT NULL CONSTRAINT [DF__Permissio__Creat__75A278F5] DEFAULT sysdatetime(),
    CONSTRAINT [PK__Permissi__EFA6FB0F112C06DF] PRIMARY KEY CLUSTERED ([PermissionID]),
    CONSTRAINT [UQ__Permissi__0FFDA357C9327C22] UNIQUE NONCLUSTERED ([PermissionName])
);

-- CreateTable
CREATE TABLE [dbo].[RolePermissions] (
    [RolePermissionID] INT NOT NULL IDENTITY(1,1),
    [RoleID] INT NOT NULL,
    [PermissionID] INT NOT NULL,
    CONSTRAINT [PK__RolePerm__120F469AD2BE211D] PRIMARY KEY CLUSTERED ([RolePermissionID]),
    CONSTRAINT [UQ_RolePermissions] UNIQUE NONCLUSTERED ([RoleID],[PermissionID])
);

-- CreateTable
CREATE TABLE [dbo].[Roles] (
    [RoleID] INT NOT NULL IDENTITY(1,1),
    [RoleName] NVARCHAR(30) NOT NULL,
    CONSTRAINT [PK__Roles__8AFACE3AF4628159] PRIMARY KEY CLUSTERED ([RoleID]),
    CONSTRAINT [UQ__Roles__8A2B616099ACB423] UNIQUE NONCLUSTERED ([RoleName])
);

-- CreateTable
CREATE TABLE [dbo].[TransactionLedger] (
    [LedgerID] BIGINT NOT NULL IDENTITY(1,1),
    [TransactionID] BIGINT NOT NULL,
    [AccountID] BIGINT NOT NULL,
    [EntryType] NVARCHAR(10) NOT NULL,
    [Amount] DECIMAL(19,4) NOT NULL,
    [CreatedAt] DATETIME2 NOT NULL CONSTRAINT [DF__Transacti__Creat__778AC167] DEFAULT sysdatetime(),
    CONSTRAINT [PK__Transact__AE70E0AFD8034E20] PRIMARY KEY CLUSTERED ([LedgerID])
);

-- CreateTable
CREATE TABLE [dbo].[Transactions] (
    [TransactionID] BIGINT NOT NULL IDENTITY(1,1),
    [FromAccountID] BIGINT,
    [ToAccountID] BIGINT,
    [TransactionType] NVARCHAR(20) NOT NULL,
    [Amount] DECIMAL(19,4) NOT NULL,
    [TransactionStatus] NVARCHAR(20) NOT NULL CONSTRAINT [DF__Transacti__Trans__787EE5A0] DEFAULT 'Completed',
    [Description] NVARCHAR(255),
    [CreatedAt] DATETIME2 NOT NULL CONSTRAINT [DF__Transacti__Creat__797309D9] DEFAULT sysdatetime(),
    [ReferenceNumber] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [DF__Transacti__Refer__7A672E12] DEFAULT newid(),
    CONSTRAINT [PK__Transact__55433A4BE7D1512B] PRIMARY KEY CLUSTERED ([TransactionID]),
    CONSTRAINT [IX_Transactions_ReferenceNumber] UNIQUE NONCLUSTERED ([ReferenceNumber])
);

-- CreateTable
CREATE TABLE [dbo].[Users] (
    [UserID] INT NOT NULL IDENTITY(1,1),
    [FullName] NVARCHAR(100) NOT NULL,
    [Email] NVARCHAR(150) NOT NULL,
    [PasswordHash] NVARCHAR(255) NOT NULL,
    [Phone] NVARCHAR(20),
    [RoleID] INT NOT NULL,
    [IsActive] BIT NOT NULL CONSTRAINT [DF__Users__IsActive__7B5B524B] DEFAULT 1,
    [CreatedAt] DATETIME2 NOT NULL CONSTRAINT [DF__Users__CreatedAt__7C4F7684] DEFAULT sysdatetime(),
    CONSTRAINT [PK__Users__1788CCACBE5F6378] PRIMARY KEY CLUSTERED ([UserID]),
    CONSTRAINT [UQ__Users__A9D10534DB5DB19E] UNIQUE NONCLUSTERED ([Email])
);

-- CreateTable
CREATE TABLE [dbo].[RefreshTokens] (
    [RefreshTokenID] BIGINT NOT NULL IDENTITY(1,1),
    [UserID] INT NOT NULL,
    [TokenHash] VARCHAR(64) NOT NULL,
    [ExpiresAt] DATETIME2 NOT NULL,
    [CreatedAt] DATETIME2 NOT NULL CONSTRAINT [RefreshTokens_CreatedAt_df] DEFAULT sysdatetime(),
    [RevokedAt] DATETIME2,
    [ReplacedByTokenHash] VARCHAR(64),
    CONSTRAINT [RefreshTokens_pkey] PRIMARY KEY CLUSTERED ([RefreshTokenID]),
    CONSTRAINT [RefreshTokens_TokenHash_key] UNIQUE NONCLUSTERED ([TokenHash])
);

-- CreateIndex
CREATE NONCLUSTERED INDEX [RefreshTokens_UserID_idx] ON [dbo].[RefreshTokens]([UserID]);

-- AddForeignKey
ALTER TABLE [dbo].[Accounts] ADD CONSTRAINT [FK_Accounts_AccountTypes] FOREIGN KEY ([AccountTypeID]) REFERENCES [dbo].[AccountTypes]([AccountTypeID]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Accounts] ADD CONSTRAINT [FK_Accounts_Users] FOREIGN KEY ([UserID]) REFERENCES [dbo].[Users]([UserID]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[AuditLogs] ADD CONSTRAINT [FK_AuditLogs_Users] FOREIGN KEY ([UserID]) REFERENCES [dbo].[Users]([UserID]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Beneficiaries] ADD CONSTRAINT [FK_Beneficiaries_Users] FOREIGN KEY ([UserID]) REFERENCES [dbo].[Users]([UserID]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Employees] ADD CONSTRAINT [FK_Employees_Users] FOREIGN KEY ([UserID]) REFERENCES [dbo].[Users]([UserID]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[LoginAttempts] ADD CONSTRAINT [FK_LoginAttempts_Users] FOREIGN KEY ([UserID]) REFERENCES [dbo].[Users]([UserID]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Notifications] ADD CONSTRAINT [FK_Notifications_Users] FOREIGN KEY ([UserID]) REFERENCES [dbo].[Users]([UserID]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[RolePermissions] ADD CONSTRAINT [FK_RolePermissions_Permissions] FOREIGN KEY ([PermissionID]) REFERENCES [dbo].[Permissions]([PermissionID]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[RolePermissions] ADD CONSTRAINT [FK_RolePermissions_Roles] FOREIGN KEY ([RoleID]) REFERENCES [dbo].[Roles]([RoleID]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[TransactionLedger] ADD CONSTRAINT [FK_Ledger_Accounts] FOREIGN KEY ([AccountID]) REFERENCES [dbo].[Accounts]([AccountID]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[TransactionLedger] ADD CONSTRAINT [FK_Ledger_Transactions] FOREIGN KEY ([TransactionID]) REFERENCES [dbo].[Transactions]([TransactionID]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Transactions] ADD CONSTRAINT [FK_Transactions_FromAccount] FOREIGN KEY ([FromAccountID]) REFERENCES [dbo].[Accounts]([AccountID]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Transactions] ADD CONSTRAINT [FK_Transactions_ToAccount] FOREIGN KEY ([ToAccountID]) REFERENCES [dbo].[Accounts]([AccountID]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Users] ADD CONSTRAINT [FK_Users_Roles] FOREIGN KEY ([RoleID]) REFERENCES [dbo].[Roles]([RoleID]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[RefreshTokens] ADD CONSTRAINT [RefreshTokens_UserID_fkey] FOREIGN KEY ([UserID]) REFERENCES [dbo].[Users]([UserID]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddCheckConstraint: Preserve existing SQL Server checks not represented in Prisma Schema Language.
ALTER TABLE [dbo].[Accounts] WITH CHECK ADD CONSTRAINT [CK_Accounts_Balance] CHECK ([Balance] >= 0);
ALTER TABLE [dbo].[Accounts] WITH CHECK ADD CONSTRAINT [CK_Accounts_Status] CHECK ([AccountStatus] = N'Closed' OR [AccountStatus] = N'Frozen' OR [AccountStatus] = N'Active');
ALTER TABLE [dbo].[TransactionLedger] WITH CHECK ADD CONSTRAINT [CK_Ledger_Amount] CHECK ([Amount] > 0);
ALTER TABLE [dbo].[TransactionLedger] WITH CHECK ADD CONSTRAINT [CK_Ledger_EntryType] CHECK ([EntryType] = N'Debit' OR [EntryType] = N'Credit');
ALTER TABLE [dbo].[Transactions] WITH CHECK ADD CONSTRAINT [CK_Transactions_Amount] CHECK ([Amount] > 0);
ALTER TABLE [dbo].[Transactions] WITH CHECK ADD CONSTRAINT [CK_Transactions_Status] CHECK ([TransactionStatus] = N'Failed' OR [TransactionStatus] = N'Completed' OR [TransactionStatus] = N'Pending');
ALTER TABLE [dbo].[Transactions] WITH CHECK ADD CONSTRAINT [CK_Transactions_Type] CHECK ([TransactionType] = N'Transfer' OR [TransactionType] = N'Withdrawal' OR [TransactionType] = N'Deposit');

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
