/*
  Read-only structural comparison for the schema created by
  prisma/migrations/0_baseline/migration.sql.

  Run in SSMS with the target database selected (intended target:
  SecureBankDB_MigrationTest). This script reads catalog metadata only. It does
  not read table rows, create permanent objects, or access migration history.
  Adoption is prohibited unless the final result is PASS and every result set
  has been reviewed. A FAIL or SQL error means stop; do not resolve the baseline.
*/
SET NOCOUNT ON;

DECLARE @ExpectedTables TABLE (TableName sysname PRIMARY KEY);
INSERT INTO @ExpectedTables VALUES
(N'Accounts'),(N'AccountTypes'),(N'AuditLogs'),(N'Beneficiaries'),(N'Employees'),
(N'LoginAttempts'),(N'Notifications'),(N'Permissions'),(N'RolePermissions'),
(N'Roles'),(N'TransactionLedger'),(N'Transactions'),(N'Users'),(N'RefreshTokens');

DECLARE @ExpectedColumns TABLE (
  TableName sysname, ColumnName sysname, TypeName sysname, MaxLength smallint,
  PrecisionValue tinyint, ScaleValue tinyint, IsNullable bit, IsIdentity bit,
  IdentitySeed decimal(38,0) NULL, IdentityIncrement decimal(38,0) NULL,
  DefaultName sysname NULL, DefaultExpression nvarchar(400) NULL,
  PRIMARY KEY(TableName,ColumnName)
);
/* MaxLength is sys.columns.max_length in bytes; -1 denotes MAX. */
INSERT INTO @ExpectedColumns VALUES
(N'Accounts',N'AccountID',N'bigint',8,19,0,0,1,1,1,NULL,NULL),
(N'Accounts',N'UserID',N'int',4,10,0,0,0,NULL,NULL,NULL,NULL),
(N'Accounts',N'AccountTypeID',N'int',4,10,0,0,0,NULL,NULL,NULL,NULL),
(N'Accounts',N'AccountNumber',N'varchar',20,0,0,0,0,NULL,NULL,NULL,NULL),
(N'Accounts',N'Balance',N'decimal',9,19,4,0,0,NULL,NULL,N'DF__Accounts__Balanc__6B24EA82',N'0'),
(N'Accounts',N'CurrencyCode',N'char',3,0,0,0,0,NULL,NULL,N'DF__Accounts__Curren__6C190EBB',N'''EGP'''),
(N'Accounts',N'AccountStatus',N'nvarchar',40,0,0,0,0,NULL,NULL,N'DF__Accounts__Accoun__6D0D32F4',N'''Active'''),
(N'Accounts',N'CreatedAt',N'datetime2',8,27,7,0,0,NULL,NULL,N'DF__Accounts__Create__6E01572D',N'sysdatetime()'),
(N'AccountTypes',N'AccountTypeID',N'int',4,10,0,0,1,1,1,NULL,NULL),
(N'AccountTypes',N'TypeName',N'nvarchar',100,0,0,0,0,NULL,NULL,NULL,NULL),
(N'AccountTypes',N'Description',N'nvarchar',510,0,0,1,0,NULL,NULL,NULL,NULL),
(N'AccountTypes',N'IsActive',N'bit',1,1,0,0,0,NULL,NULL,N'DF__AccountTy__IsAct__6EF57B66',N'1'),
(N'AuditLogs',N'LogID',N'bigint',8,19,0,0,1,1,1,NULL,NULL),
(N'AuditLogs',N'UserID',N'int',4,10,0,1,0,NULL,NULL,NULL,NULL),
(N'AuditLogs',N'ActionType',N'nvarchar',200,0,0,0,0,NULL,NULL,NULL,NULL),
(N'AuditLogs',N'TableName',N'nvarchar',200,0,0,1,0,NULL,NULL,NULL,NULL),
(N'AuditLogs',N'RecordID',N'bigint',8,19,0,1,0,NULL,NULL,NULL,NULL),
(N'AuditLogs',N'Details',N'nvarchar',1000,0,0,1,0,NULL,NULL,NULL,NULL),
(N'AuditLogs',N'IPAddress',N'varchar',45,0,0,1,0,NULL,NULL,NULL,NULL),
(N'AuditLogs',N'CreatedAt',N'datetime2',8,27,7,0,0,NULL,NULL,N'DF__AuditLogs__Creat__6FE99F9F',N'sysdatetime()'),
(N'Beneficiaries',N'BeneficiaryID',N'bigint',8,19,0,0,1,1,1,NULL,NULL),
(N'Beneficiaries',N'UserID',N'int',4,10,0,0,0,NULL,NULL,NULL,NULL),
(N'Beneficiaries',N'BeneficiaryName',N'nvarchar',200,0,0,0,0,NULL,NULL,NULL,NULL),
(N'Beneficiaries',N'AccountNumber',N'varchar',20,0,0,0,0,NULL,NULL,NULL,NULL),
(N'Beneficiaries',N'Nickname',N'nvarchar',100,0,0,1,0,NULL,NULL,NULL,NULL),
(N'Beneficiaries',N'CreatedAt',N'datetime2',8,27,7,0,0,NULL,NULL,N'DF__Beneficia__Creat__70DDC3D8',N'sysdatetime()'),
(N'Employees',N'EmployeeID',N'int',4,10,0,0,1,1,1,NULL,NULL),
(N'Employees',N'UserID',N'int',4,10,0,0,0,NULL,NULL,NULL,NULL),
(N'Employees',N'Department',N'nvarchar',200,0,0,1,0,NULL,NULL,NULL,NULL),
(N'Employees',N'JobTitle',N'nvarchar',200,0,0,1,0,NULL,NULL,NULL,NULL),
(N'Employees',N'HireDate',N'date',3,10,0,0,0,NULL,NULL,N'DF__Employees__HireD__71D1E811',N'CONVERT([date],getdate())'),
(N'LoginAttempts',N'AttemptID',N'bigint',8,19,0,0,1,1,1,NULL,NULL),
(N'LoginAttempts',N'UserID',N'int',4,10,0,1,0,NULL,NULL,NULL,NULL),
(N'LoginAttempts',N'Email',N'nvarchar',300,0,0,0,0,NULL,NULL,NULL,NULL),
(N'LoginAttempts',N'IsSuccessful',N'bit',1,1,0,0,0,NULL,NULL,NULL,NULL),
(N'LoginAttempts',N'AttemptTime',N'datetime2',8,27,7,0,0,NULL,NULL,N'DF__LoginAtte__Attem__72C60C4A',N'sysdatetime()'),
(N'Notifications',N'NotificationID',N'bigint',8,19,0,0,1,1,1,NULL,NULL),
(N'Notifications',N'UserID',N'int',4,10,0,0,0,NULL,NULL,NULL,NULL),
(N'Notifications',N'Title',N'nvarchar',200,0,0,0,0,NULL,NULL,NULL,NULL),
(N'Notifications',N'Message',N'nvarchar',1000,0,0,0,0,NULL,NULL,NULL,NULL),
(N'Notifications',N'NotificationType',N'nvarchar',100,0,0,0,0,NULL,NULL,NULL,NULL),
(N'Notifications',N'IsRead',N'bit',1,1,0,0,0,NULL,NULL,N'DF__Notificat__IsRea__73BA3083',N'0'),
(N'Notifications',N'CreatedAt',N'datetime2',8,27,7,0,0,NULL,NULL,N'DF__Notificat__Creat__74AE54BC',N'sysdatetime()'),
(N'Permissions',N'PermissionID',N'int',4,10,0,0,1,1,1,NULL,NULL),
(N'Permissions',N'PermissionName',N'nvarchar',200,0,0,0,0,NULL,NULL,NULL,NULL),
(N'Permissions',N'Description',N'nvarchar',510,0,0,1,0,NULL,NULL,NULL,NULL),
(N'Permissions',N'CreatedAt',N'datetime2',8,27,7,0,0,NULL,NULL,N'DF__Permissio__Creat__75A278F5',N'sysdatetime()'),
(N'RolePermissions',N'RolePermissionID',N'int',4,10,0,0,1,1,1,NULL,NULL),
(N'RolePermissions',N'RoleID',N'int',4,10,0,0,0,NULL,NULL,NULL,NULL),
(N'RolePermissions',N'PermissionID',N'int',4,10,0,0,0,NULL,NULL,NULL,NULL),
(N'Roles',N'RoleID',N'int',4,10,0,0,1,1,1,NULL,NULL),
(N'Roles',N'RoleName',N'nvarchar',60,0,0,0,0,NULL,NULL,NULL,NULL),
(N'TransactionLedger',N'LedgerID',N'bigint',8,19,0,0,1,1,1,NULL,NULL),
(N'TransactionLedger',N'TransactionID',N'bigint',8,19,0,0,0,NULL,NULL,NULL,NULL),
(N'TransactionLedger',N'AccountID',N'bigint',8,19,0,0,0,NULL,NULL,NULL,NULL),
(N'TransactionLedger',N'EntryType',N'nvarchar',20,0,0,0,0,NULL,NULL,NULL,NULL),
(N'TransactionLedger',N'Amount',N'decimal',9,19,4,0,0,NULL,NULL,NULL,NULL),
(N'TransactionLedger',N'CreatedAt',N'datetime2',8,27,7,0,0,NULL,NULL,N'DF__Transacti__Creat__778AC167',N'sysdatetime()'),
(N'Transactions',N'TransactionID',N'bigint',8,19,0,0,1,1,1,NULL,NULL),
(N'Transactions',N'FromAccountID',N'bigint',8,19,0,1,0,NULL,NULL,NULL,NULL),
(N'Transactions',N'ToAccountID',N'bigint',8,19,0,1,0,NULL,NULL,NULL,NULL),
(N'Transactions',N'TransactionType',N'nvarchar',40,0,0,0,0,NULL,NULL,NULL,NULL),
(N'Transactions',N'Amount',N'decimal',9,19,4,0,0,NULL,NULL,NULL,NULL),
(N'Transactions',N'TransactionStatus',N'nvarchar',40,0,0,0,0,NULL,NULL,N'DF__Transacti__Trans__787EE5A0',N'''Completed'''),
(N'Transactions',N'Description',N'nvarchar',510,0,0,1,0,NULL,NULL,NULL,NULL),
(N'Transactions',N'CreatedAt',N'datetime2',8,27,7,0,0,NULL,NULL,N'DF__Transacti__Creat__797309D9',N'sysdatetime()'),
(N'Transactions',N'ReferenceNumber',N'uniqueidentifier',16,0,0,0,0,NULL,NULL,N'DF__Transacti__Refer__7A672E12',N'newid()'),
(N'Users',N'UserID',N'int',4,10,0,0,1,1,1,NULL,NULL),
(N'Users',N'FullName',N'nvarchar',200,0,0,0,0,NULL,NULL,NULL,NULL),
(N'Users',N'Email',N'nvarchar',300,0,0,0,0,NULL,NULL,NULL,NULL),
(N'Users',N'PasswordHash',N'nvarchar',510,0,0,0,0,NULL,NULL,NULL,NULL),
(N'Users',N'Phone',N'nvarchar',40,0,0,1,0,NULL,NULL,NULL,NULL),
(N'Users',N'RoleID',N'int',4,10,0,0,0,NULL,NULL,NULL,NULL),
(N'Users',N'IsActive',N'bit',1,1,0,0,0,NULL,NULL,N'DF__Users__IsActive__7B5B524B',N'1'),
(N'Users',N'CreatedAt',N'datetime2',8,27,7,0,0,NULL,NULL,N'DF__Users__CreatedAt__7C4F7684',N'sysdatetime()'),
(N'RefreshTokens',N'RefreshTokenID',N'bigint',8,19,0,0,1,1,1,NULL,NULL),
(N'RefreshTokens',N'UserID',N'int',4,10,0,0,0,NULL,NULL,NULL,NULL),
(N'RefreshTokens',N'TokenHash',N'varchar',64,0,0,0,0,NULL,NULL,NULL,NULL),
(N'RefreshTokens',N'ExpiresAt',N'datetime2',8,27,7,0,0,NULL,NULL,NULL,NULL),
(N'RefreshTokens',N'CreatedAt',N'datetime2',8,27,7,0,0,NULL,NULL,N'RefreshTokens_CreatedAt_df',N'sysdatetime()'),
(N'RefreshTokens',N'RevokedAt',N'datetime2',8,27,7,1,0,NULL,NULL,NULL,NULL),
(N'RefreshTokens',N'ReplacedByTokenHash',N'varchar',64,0,0,1,0,NULL,NULL,NULL,NULL);

DECLARE @ExpectedIndexes TABLE (TableName sysname, IndexName sysname, IsUnique bit, TypeDescription nvarchar(60), KeyColumns nvarchar(400), PRIMARY KEY(TableName,IndexName));
INSERT INTO @ExpectedIndexes VALUES
(N'Accounts',N'PK__Accounts__349DA586DB8F06CD',1,N'CLUSTERED',N'AccountID'),
(N'Accounts',N'UQ__Accounts__BE2ACD6F1F51AFF0',1,N'NONCLUSTERED',N'AccountNumber'),
(N'AccountTypes',N'PK__AccountT__8F95854F5FB60E1F',1,N'CLUSTERED',N'AccountTypeID'),
(N'AccountTypes',N'UQ__AccountT__D4E7DFA8A4663803',1,N'NONCLUSTERED',N'TypeName'),
(N'AuditLogs',N'PK__AuditLog__5E5499A89BAD0D8A',1,N'CLUSTERED',N'LogID'),
(N'Beneficiaries',N'PK__Benefici__3FBA95D533818C73',1,N'CLUSTERED',N'BeneficiaryID'),
(N'Employees',N'PK__Employee__7AD04FF1DBC3E458',1,N'CLUSTERED',N'EmployeeID'),
(N'Employees',N'UQ__Employee__1788CCADC9FA499B',1,N'NONCLUSTERED',N'UserID'),
(N'LoginAttempts',N'PK__LoginAtt__891A6886A0A3EF03',1,N'CLUSTERED',N'AttemptID'),
(N'Notifications',N'PK__Notifica__20CF2E32AD0260DC',1,N'CLUSTERED',N'NotificationID'),
(N'Permissions',N'PK__Permissi__EFA6FB0F112C06DF',1,N'CLUSTERED',N'PermissionID'),
(N'Permissions',N'UQ__Permissi__0FFDA357C9327C22',1,N'NONCLUSTERED',N'PermissionName'),
(N'RolePermissions',N'PK__RolePerm__120F469AD2BE211D',1,N'CLUSTERED',N'RolePermissionID'),
(N'RolePermissions',N'UQ_RolePermissions',1,N'NONCLUSTERED',N'RoleID,PermissionID'),
(N'Roles',N'PK__Roles__8AFACE3AF4628159',1,N'CLUSTERED',N'RoleID'),
(N'Roles',N'UQ__Roles__8A2B616099ACB423',1,N'NONCLUSTERED',N'RoleName'),
(N'TransactionLedger',N'PK__Transact__AE70E0AFD8034E20',1,N'CLUSTERED',N'LedgerID'),
(N'Transactions',N'PK__Transact__55433A4BE7D1512B',1,N'CLUSTERED',N'TransactionID'),
(N'Transactions',N'IX_Transactions_ReferenceNumber',1,N'NONCLUSTERED',N'ReferenceNumber'),
(N'Users',N'PK__Users__1788CCACBE5F6378',1,N'CLUSTERED',N'UserID'),
(N'Users',N'UQ__Users__A9D10534DB5DB19E',1,N'NONCLUSTERED',N'Email'),
(N'RefreshTokens',N'RefreshTokens_pkey',1,N'CLUSTERED',N'RefreshTokenID'),
(N'RefreshTokens',N'RefreshTokens_TokenHash_key',1,N'NONCLUSTERED',N'TokenHash'),
(N'RefreshTokens',N'RefreshTokens_UserID_idx',0,N'NONCLUSTERED',N'UserID');

DECLARE @ExpectedForeignKeys TABLE (FkName sysname PRIMARY KEY, SourceTable sysname, SourceColumn sysname, TargetTable sysname, TargetColumn sysname, DeleteAction nvarchar(60), UpdateAction nvarchar(60));
INSERT INTO @ExpectedForeignKeys VALUES
(N'FK_Accounts_AccountTypes',N'Accounts',N'AccountTypeID',N'AccountTypes',N'AccountTypeID',N'NO_ACTION',N'NO_ACTION'),
(N'FK_Accounts_Users',N'Accounts',N'UserID',N'Users',N'UserID',N'NO_ACTION',N'NO_ACTION'),
(N'FK_AuditLogs_Users',N'AuditLogs',N'UserID',N'Users',N'UserID',N'NO_ACTION',N'NO_ACTION'),
(N'FK_Beneficiaries_Users',N'Beneficiaries',N'UserID',N'Users',N'UserID',N'NO_ACTION',N'NO_ACTION'),
(N'FK_Employees_Users',N'Employees',N'UserID',N'Users',N'UserID',N'NO_ACTION',N'NO_ACTION'),
(N'FK_LoginAttempts_Users',N'LoginAttempts',N'UserID',N'Users',N'UserID',N'NO_ACTION',N'NO_ACTION'),
(N'FK_Notifications_Users',N'Notifications',N'UserID',N'Users',N'UserID',N'NO_ACTION',N'NO_ACTION'),
(N'FK_RolePermissions_Permissions',N'RolePermissions',N'PermissionID',N'Permissions',N'PermissionID',N'NO_ACTION',N'NO_ACTION'),
(N'FK_RolePermissions_Roles',N'RolePermissions',N'RoleID',N'Roles',N'RoleID',N'NO_ACTION',N'NO_ACTION'),
(N'FK_Ledger_Accounts',N'TransactionLedger',N'AccountID',N'Accounts',N'AccountID',N'NO_ACTION',N'NO_ACTION'),
(N'FK_Ledger_Transactions',N'TransactionLedger',N'TransactionID',N'Transactions',N'TransactionID',N'NO_ACTION',N'NO_ACTION'),
(N'FK_Transactions_FromAccount',N'Transactions',N'FromAccountID',N'Accounts',N'AccountID',N'NO_ACTION',N'NO_ACTION'),
(N'FK_Transactions_ToAccount',N'Transactions',N'ToAccountID',N'Accounts',N'AccountID',N'NO_ACTION',N'NO_ACTION'),
(N'FK_Users_Roles',N'Users',N'RoleID',N'Roles',N'RoleID',N'NO_ACTION',N'NO_ACTION'),
(N'RefreshTokens_UserID_fkey',N'RefreshTokens',N'UserID',N'Users',N'UserID',N'NO_ACTION',N'NO_ACTION');

DECLARE @ExpectedChecks TABLE (CheckName sysname PRIMARY KEY, TableName sysname, Definition nvarchar(500));
INSERT INTO @ExpectedChecks VALUES
(N'CK_Accounts_Balance',N'Accounts',N'[Balance] >= 0'),
(N'CK_Accounts_Status',N'Accounts',N'[AccountStatus] = N''Closed'' OR [AccountStatus] = N''Frozen'' OR [AccountStatus] = N''Active'''),
(N'CK_Ledger_Amount',N'TransactionLedger',N'[Amount] > 0'),
(N'CK_Ledger_EntryType',N'TransactionLedger',N'[EntryType] = N''Debit'' OR [EntryType] = N''Credit'''),
(N'CK_Transactions_Amount',N'Transactions',N'[Amount] > 0'),
(N'CK_Transactions_Status',N'Transactions',N'[TransactionStatus] = N''Failed'' OR [TransactionStatus] = N''Completed'' OR [TransactionStatus] = N''Pending'''),
(N'CK_Transactions_Type',N'Transactions',N'[TransactionType] = N''Transfer'' OR [TransactionType] = N''Withdrawal'' OR [TransactionType] = N''Deposit'');

DECLARE @Mismatches TABLE (Category nvarchar(40), ObjectName nvarchar(300), Expected nvarchar(1000), Actual nvarchar(1000));

/* Tables: exact set in dbo. */
INSERT INTO @Mismatches
SELECT N'TABLE', COALESCE(e.TableName,a.TableName), IIF(e.TableName IS NULL,N'<absent>',N'<present>'), IIF(a.TableName IS NULL,N'<absent>',N'<present>')
FROM (SELECT TableName FROM @ExpectedTables) e
FULL JOIN (SELECT t.name TableName FROM sys.tables t JOIN sys.schemas s ON s.schema_id=t.schema_id WHERE s.name=N'dbo' AND t.is_ms_shipped=0) a ON a.TableName=e.TableName
WHERE e.TableName IS NULL OR a.TableName IS NULL;

/* Columns: exact set and SQL Server type metadata, nullability, identity and default constraint. */
;WITH ActualColumns AS (
 SELECT t.name TableName,c.name ColumnName,ty.name TypeName,c.max_length MaxLength,c.precision PrecisionValue,c.scale ScaleValue,c.is_nullable IsNullable,
        CONVERT(bit,CASE WHEN ic.object_id IS NULL THEN 0 ELSE 1 END) IsIdentity,
        TRY_CONVERT(decimal(38,0),ic.seed_value) IdentitySeed,TRY_CONVERT(decimal(38,0),ic.increment_value) IdentityIncrement,
        dc.name DefaultName,dc.definition DefaultExpression
 FROM sys.tables t JOIN sys.schemas s ON s.schema_id=t.schema_id JOIN sys.columns c ON c.object_id=t.object_id
 JOIN sys.types ty ON ty.user_type_id=c.user_type_id LEFT JOIN sys.identity_columns ic ON ic.object_id=c.object_id AND ic.column_id=c.column_id
 LEFT JOIN sys.default_constraints dc ON dc.parent_object_id=c.object_id AND dc.parent_column_id=c.column_id
 WHERE s.name=N'dbo' AND t.is_ms_shipped=0
)
INSERT INTO @Mismatches
SELECT N'COLUMN',CONCAT(COALESCE(e.TableName,a.TableName),N'.',COALESCE(e.ColumnName,a.ColumnName)),
 CASE WHEN e.ColumnName IS NULL THEN N'<absent>' ELSE CONCAT(e.TypeName,N'|len=',e.MaxLength,N'|p=',e.PrecisionValue,N'|s=',e.ScaleValue,N'|null=',e.IsNullable,N'|identity=',e.IsIdentity,N'|seed=',COALESCE(CONVERT(nvarchar(40),e.IdentitySeed),N'-'),N'|inc=',COALESCE(CONVERT(nvarchar(40),e.IdentityIncrement),N'-'),N'|default=',COALESCE(e.DefaultName,N'-'),N':',COALESCE(e.DefaultExpression,N'-')) END,
 CASE WHEN a.ColumnName IS NULL THEN N'<absent>' ELSE CONCAT(a.TypeName,N'|len=',a.MaxLength,N'|p=',a.PrecisionValue,N'|s=',a.ScaleValue,N'|null=',a.IsNullable,N'|identity=',a.IsIdentity,N'|seed=',COALESCE(CONVERT(nvarchar(40),a.IdentitySeed),N'-'),N'|inc=',COALESCE(CONVERT(nvarchar(40),a.IdentityIncrement),N'-'),N'|default=',COALESCE(a.DefaultName,N'-'),N':',COALESCE(a.DefaultExpression,N'-')) END
FROM @ExpectedColumns e FULL JOIN ActualColumns a ON a.TableName=e.TableName AND a.ColumnName=e.ColumnName
WHERE e.ColumnName IS NULL OR a.ColumnName IS NULL OR e.TypeName<>a.TypeName OR e.MaxLength<>a.MaxLength OR e.PrecisionValue<>a.PrecisionValue OR e.ScaleValue<>a.ScaleValue OR e.IsNullable<>a.IsNullable OR e.IsIdentity<>a.IsIdentity OR ISNULL(e.IdentitySeed,-999)<>ISNULL(a.IdentitySeed,-999) OR ISNULL(e.IdentityIncrement,-999)<>ISNULL(a.IdentityIncrement,-999) OR ISNULL(e.DefaultName,N'')<>ISNULL(a.DefaultName,N'') OR
 (e.DefaultExpression IS NULL AND a.DefaultExpression IS NOT NULL) OR (e.DefaultExpression IS NOT NULL AND a.DefaultExpression IS NULL) OR
 (e.DefaultExpression IS NOT NULL AND a.DefaultExpression IS NOT NULL AND UPPER(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(a.DefaultExpression,N'[',N''),N']',N''),N'(',N''),N')',N''),N' ',N''))<>UPPER(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(e.DefaultExpression,N'[',N''),N']',N''),N'(',N''),N')',N''),N' ',N'')));

/* PK, unique constraints and indexes: names, uniqueness, type and ordered key columns. */
;WITH ActualIndexes AS (
 SELECT t.name TableName,i.name IndexName,i.is_unique IsUnique,i.type_desc TypeDescription,
        STUFF((SELECT N','+c2.name FROM sys.index_columns ic2 JOIN sys.columns c2 ON c2.object_id=ic2.object_id AND c2.column_id=ic2.column_id WHERE ic2.object_id=i.object_id AND ic2.index_id=i.index_id AND ic2.key_ordinal>0 ORDER BY ic2.key_ordinal FOR XML PATH(''),TYPE).value('.','nvarchar(max)'),1,1,N'') KeyColumns,
        STUFF((SELECT N','+c2.name FROM sys.index_columns ic2 JOIN sys.columns c2 ON c2.object_id=ic2.object_id AND c2.column_id=ic2.column_id WHERE ic2.object_id=i.object_id AND ic2.index_id=i.index_id AND ic2.is_included_column=1 ORDER BY ic2.index_column_id FOR XML PATH(''),TYPE).value('.','nvarchar(max)'),1,1,N'') IncludeColumns,
        i.is_primary_key IsPrimaryKey,i.is_unique_constraint IsUniqueConstraint,i.is_disabled IsDisabled,i.has_filter HasFilter,i.filter_definition FilterDefinition
 FROM sys.indexes i JOIN sys.tables t ON t.object_id=i.object_id JOIN sys.schemas s ON s.schema_id=t.schema_id
 WHERE s.name=N'dbo' AND t.is_ms_shipped=0 AND i.index_id>0 AND i.is_hypothetical=0
)
INSERT INTO @Mismatches
SELECT N'INDEX',CONCAT(COALESCE(e.TableName,a.TableName),N'.',COALESCE(e.IndexName,a.IndexName)),
 CASE WHEN e.IndexName IS NULL THEN N'<absent>' ELSE CONCAT(e.IsUnique,N'|',e.TypeDescription,N'|',e.KeyColumns,N'|includes=<none>|PK=',CASE WHEN e.IndexName LIKE N'PK[_]%' OR e.IndexName=N'RefreshTokens_pkey' THEN 1 ELSE 0 END,N'|UQconstraint=',CASE WHEN e.IndexName IN (N'UQ__Accounts__BE2ACD6F1F51AFF0',N'UQ__AccountT__D4E7DFA8A4663803',N'UQ__Employee__1788CCADC9FA499B',N'UQ__Permissi__0FFDA357C9327C22',N'UQ_RolePermissions',N'UQ__Roles__8A2B616099ACB423',N'UQ__Users__A9D10534DB5DB19E') THEN 1 WHEN e.IndexName LIKE N'PK[_]%' OR e.IndexName=N'RefreshTokens_pkey' THEN 0 ELSE 0 END,N'|filter=<none>|enabled') END,
 CASE WHEN a.IndexName IS NULL THEN N'<absent>' ELSE CONCAT(a.IsUnique,N'|',a.TypeDescription,N'|',a.KeyColumns,N'|includes=',COALESCE(a.IncludeColumns,N'<none>'),N'|PK=',a.IsPrimaryKey,N'|UQconstraint=',a.IsUniqueConstraint,N'|filter=',COALESCE(a.FilterDefinition,N'<none>'),N'|disabled=',a.IsDisabled) END
FROM @ExpectedIndexes e FULL JOIN ActualIndexes a ON a.TableName=e.TableName AND a.IndexName=e.IndexName
WHERE e.IndexName IS NULL OR a.IndexName IS NULL OR e.IsUnique<>a.IsUnique OR e.TypeDescription<>a.TypeDescription OR e.KeyColumns<>a.KeyColumns
 OR a.IncludeColumns IS NOT NULL OR a.IsDisabled=1 OR a.HasFilter=1
 OR a.IsPrimaryKey<>CASE WHEN e.IndexName LIKE N'PK[_]%' OR e.IndexName=N'RefreshTokens_pkey' THEN 1 ELSE 0 END
 OR a.IsUniqueConstraint<>CASE WHEN e.IndexName IN (N'UQ__Accounts__BE2ACD6F1F51AFF0',N'UQ__AccountT__D4E7DFA8A4663803',N'UQ__Employee__1788CCADC9FA499B',N'UQ__Permissi__0FFDA357C9327C22',N'UQ_RolePermissions',N'UQ__Roles__8A2B616099ACB423',N'UQ__Users__A9D10534DB5DB19E') THEN 1 ELSE 0 END;

/* Foreign keys: exact names, endpoints, actions, enabled and trusted state. */
;WITH ActualFks AS (
 SELECT fk.name FkName,st.name SourceTable,sc.name SourceColumn,tt.name TargetTable,tc.name TargetColumn,
        fk.delete_referential_action_desc DeleteAction,fk.update_referential_action_desc UpdateAction,fk.is_disabled,fk.is_not_trusted
 FROM sys.foreign_keys fk JOIN sys.foreign_key_columns fkc ON fkc.constraint_object_id=fk.object_id
 JOIN sys.tables st ON st.object_id=fkc.parent_object_id JOIN sys.schemas ss ON ss.schema_id=st.schema_id
 JOIN sys.columns sc ON sc.object_id=fkc.parent_object_id AND sc.column_id=fkc.parent_column_id
 JOIN sys.tables tt ON tt.object_id=fkc.referenced_object_id JOIN sys.columns tc ON tc.object_id=fkc.referenced_object_id AND tc.column_id=fkc.referenced_column_id
 WHERE ss.name=N'dbo'
)
INSERT INTO @Mismatches
SELECT N'FOREIGN KEY',COALESCE(e.FkName,a.FkName),
 CASE WHEN e.FkName IS NULL THEN N'<absent>' ELSE CONCAT(e.SourceTable,N'.',e.SourceColumn,N' -> ',e.TargetTable,N'.',e.TargetColumn,N'|',e.DeleteAction,N'|',e.UpdateAction,N'|enabled|trusted') END,
 CASE WHEN a.FkName IS NULL THEN N'<absent>' ELSE CONCAT(a.SourceTable,N'.',a.SourceColumn,N' -> ',a.TargetTable,N'.',a.TargetColumn,N'|',a.DeleteAction,N'|',a.UpdateAction,N'|disabled=',a.is_disabled,N'|untrusted=',a.is_not_trusted) END
FROM @ExpectedForeignKeys e FULL JOIN ActualFks a ON a.FkName=e.FkName
WHERE e.FkName IS NULL OR a.FkName IS NULL OR e.SourceTable<>a.SourceTable OR e.SourceColumn<>a.SourceColumn OR e.TargetTable<>a.TargetTable OR e.TargetColumn<>a.TargetColumn OR e.DeleteAction<>a.DeleteAction OR e.UpdateAction<>a.UpdateAction OR a.is_disabled=1 OR a.is_not_trusted=1;

/* CHECK constraints: exact names, table, normalized expression, enabled and trusted. */
;WITH ActualChecks AS (
 SELECT cc.name CheckName,t.name TableName,cc.definition Definition,cc.is_disabled,cc.is_not_trusted
 FROM sys.check_constraints cc JOIN sys.tables t ON t.object_id=cc.parent_object_id JOIN sys.schemas s ON s.schema_id=t.schema_id WHERE s.name=N'dbo'
), Normalized AS (
 SELECT *, UPPER(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(Definition,N'[',N''),N']',N''),N'(',N''),N')',N''),N' ',N'')) NormalizedDefinition FROM ActualChecks
)
INSERT INTO @Mismatches
SELECT N'CHECK',COALESCE(e.CheckName,a.CheckName),
 CASE WHEN e.CheckName IS NULL THEN N'<absent>' ELSE CONCAT(e.TableName,N'|',UPPER(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(e.Definition,N'[',N''),N']',N''),N'(',N''),N')',N''),N' ',N'')),N'|enabled|trusted') END,
 CASE WHEN a.CheckName IS NULL THEN N'<absent>' ELSE CONCAT(a.TableName,N'|',a.NormalizedDefinition,N'|disabled=',a.is_disabled,N'|untrusted=',a.is_not_trusted) END
FROM @ExpectedChecks e FULL JOIN Normalized a ON a.CheckName=e.CheckName
WHERE e.CheckName IS NULL OR a.CheckName IS NULL OR e.TableName<>a.TableName OR
 UPPER(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(e.Definition,N'[',N''),N']',N''),N'(',N''),N')',N''),N' ',N''))<>a.NormalizedDefinition OR a.is_disabled=1 OR a.is_not_trusted=1;

/* A baseline-target schema must not contain user tables outside dbo or extras in dbo. */
INSERT INTO @Mismatches
SELECT N'EXTRA TABLE',CONCAT(s.name,N'.',t.name),N'<no extra tables>',N'<present>'
FROM sys.tables t JOIN sys.schemas s ON s.schema_id=t.schema_id
WHERE t.is_ms_shipped=0 AND (s.name<>N'dbo' OR NOT EXISTS(SELECT 1 FROM @ExpectedTables e WHERE e.TableName=t.name));

IF EXISTS(SELECT 1 FROM @Mismatches)
BEGIN
 SELECT N'FAIL' AS Result,COUNT_BIG(*) AS MismatchCount FROM @Mismatches;
 SELECT Category,ObjectName,Expected,Actual FROM @Mismatches ORDER BY Category,ObjectName;
END
ELSE
 SELECT N'PASS' AS Result,CONVERT(bigint,0) AS MismatchCount,
        N'Catalog structure matches the baseline manifest. No table data was read.' AS Detail;
