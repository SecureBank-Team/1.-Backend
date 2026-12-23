/*
  Read-only structural comparison for the schema created by
  prisma/migrations/0_baseline/migration.sql.

  This script is restricted to db87008 and reads catalog metadata only. It does
  not read table rows, create permanent objects, or access migration history.
  Adoption is prohibited unless the final result is PASS and every result set
  has been reviewed. A FAIL or SQL error means stop; do not resolve the baseline.
*/
SET NOCOUNT ON;

IF CONVERT(varbinary(256),DB_NAME()) <> CONVERT(varbinary(256),N'db87008')
    THROW 51220, 'Baseline equivalence is restricted to db87008.', 1;
IF DATABASEPROPERTYEX(DB_NAME(),N'Collation') IS NULL
    THROW 51221, 'Database collation metadata is unavailable; equivalence cannot be established.', 1;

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
(N'Accounts',N'Balance',N'decimal',9,19,4,0,0,NULL,NULL,N'DF__Accounts__Balanc__6B24EA82',N'(0)'),
(N'Accounts',N'CurrencyCode',N'char',3,0,0,0,0,NULL,NULL,N'DF__Accounts__Curren__6C190EBB',N'(''EGP'')'),
(N'Accounts',N'AccountStatus',N'nvarchar',40,0,0,0,0,NULL,NULL,N'DF__Accounts__Accoun__6D0D32F4',N'(''Active'')'),
(N'Accounts',N'CreatedAt',N'datetime2',8,27,7,0,0,NULL,NULL,N'DF__Accounts__Create__6E01572D',N'(sysdatetime())'),
(N'AccountTypes',N'AccountTypeID',N'int',4,10,0,0,1,1,1,NULL,NULL),
(N'AccountTypes',N'TypeName',N'nvarchar',100,0,0,0,0,NULL,NULL,NULL,NULL),
(N'AccountTypes',N'Description',N'nvarchar',510,0,0,1,0,NULL,NULL,NULL,NULL),
(N'AccountTypes',N'IsActive',N'bit',1,1,0,0,0,NULL,NULL,N'DF__AccountTy__IsAct__6EF57B66',N'(1)'),
(N'AuditLogs',N'LogID',N'bigint',8,19,0,0,1,1,1,NULL,NULL),
(N'AuditLogs',N'UserID',N'int',4,10,0,1,0,NULL,NULL,NULL,NULL),
(N'AuditLogs',N'ActionType',N'nvarchar',200,0,0,0,0,NULL,NULL,NULL,NULL),
(N'AuditLogs',N'TableName',N'nvarchar',200,0,0,1,0,NULL,NULL,NULL,NULL),
(N'AuditLogs',N'RecordID',N'bigint',8,19,0,1,0,NULL,NULL,NULL,NULL),
(N'AuditLogs',N'Details',N'nvarchar',1000,0,0,1,0,NULL,NULL,NULL,NULL),
(N'AuditLogs',N'IPAddress',N'varchar',45,0,0,1,0,NULL,NULL,NULL,NULL),
(N'AuditLogs',N'CreatedAt',N'datetime2',8,27,7,0,0,NULL,NULL,N'DF__AuditLogs__Creat__6FE99F9F',N'(sysdatetime())'),
(N'Beneficiaries',N'BeneficiaryID',N'bigint',8,19,0,0,1,1,1,NULL,NULL),
(N'Beneficiaries',N'UserID',N'int',4,10,0,0,0,NULL,NULL,NULL,NULL),
(N'Beneficiaries',N'BeneficiaryName',N'nvarchar',200,0,0,0,0,NULL,NULL,NULL,NULL),
(N'Beneficiaries',N'AccountNumber',N'varchar',20,0,0,0,0,NULL,NULL,NULL,NULL),
(N'Beneficiaries',N'Nickname',N'nvarchar',100,0,0,1,0,NULL,NULL,NULL,NULL),
(N'Beneficiaries',N'CreatedAt',N'datetime2',8,27,7,0,0,NULL,NULL,N'DF__Beneficia__Creat__70DDC3D8',N'(sysdatetime())'),
(N'Employees',N'EmployeeID',N'int',4,10,0,0,1,1,1,NULL,NULL),
(N'Employees',N'UserID',N'int',4,10,0,0,0,NULL,NULL,NULL,NULL),
(N'Employees',N'Department',N'nvarchar',200,0,0,1,0,NULL,NULL,NULL,NULL),
(N'Employees',N'JobTitle',N'nvarchar',200,0,0,1,0,NULL,NULL,NULL,NULL),
(N'Employees',N'HireDate',N'date',3,10,0,0,0,NULL,NULL,N'DF__Employees__HireD__71D1E811',N'(CONVERT([date],getdate()))'),
(N'LoginAttempts',N'AttemptID',N'bigint',8,19,0,0,1,1,1,NULL,NULL),
(N'LoginAttempts',N'UserID',N'int',4,10,0,1,0,NULL,NULL,NULL,NULL),
(N'LoginAttempts',N'Email',N'nvarchar',300,0,0,0,0,NULL,NULL,NULL,NULL),
(N'LoginAttempts',N'IsSuccessful',N'bit',1,1,0,0,0,NULL,NULL,NULL,NULL),
(N'LoginAttempts',N'AttemptTime',N'datetime2',8,27,7,0,0,NULL,NULL,N'DF__LoginAtte__Attem__72C60C4A',N'(sysdatetime())'),
(N'Notifications',N'NotificationID',N'bigint',8,19,0,0,1,1,1,NULL,NULL),
(N'Notifications',N'UserID',N'int',4,10,0,0,0,NULL,NULL,NULL,NULL),
(N'Notifications',N'Title',N'nvarchar',200,0,0,0,0,NULL,NULL,NULL,NULL),
(N'Notifications',N'Message',N'nvarchar',1000,0,0,0,0,NULL,NULL,NULL,NULL),
(N'Notifications',N'NotificationType',N'nvarchar',100,0,0,0,0,NULL,NULL,NULL,NULL),
(N'Notifications',N'IsRead',N'bit',1,1,0,0,0,NULL,NULL,N'DF__Notificat__IsRea__73BA3083',N'(0)'),
(N'Notifications',N'CreatedAt',N'datetime2',8,27,7,0,0,NULL,NULL,N'DF__Notificat__Creat__74AE54BC',N'(sysdatetime())'),
(N'Permissions',N'PermissionID',N'int',4,10,0,0,1,1,1,NULL,NULL),
(N'Permissions',N'PermissionName',N'nvarchar',200,0,0,0,0,NULL,NULL,NULL,NULL),
(N'Permissions',N'Description',N'nvarchar',510,0,0,1,0,NULL,NULL,NULL,NULL),
(N'Permissions',N'CreatedAt',N'datetime2',8,27,7,0,0,NULL,NULL,N'DF__Permissio__Creat__75A278F5',N'(sysdatetime())'),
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
(N'TransactionLedger',N'CreatedAt',N'datetime2',8,27,7,0,0,NULL,NULL,N'DF__Transacti__Creat__778AC167',N'(sysdatetime())'),
(N'Transactions',N'TransactionID',N'bigint',8,19,0,0,1,1,1,NULL,NULL),
(N'Transactions',N'FromAccountID',N'bigint',8,19,0,1,0,NULL,NULL,NULL,NULL),
(N'Transactions',N'ToAccountID',N'bigint',8,19,0,1,0,NULL,NULL,NULL,NULL),
(N'Transactions',N'TransactionType',N'nvarchar',40,0,0,0,0,NULL,NULL,NULL,NULL),
(N'Transactions',N'Amount',N'decimal',9,19,4,0,0,NULL,NULL,NULL,NULL),
(N'Transactions',N'TransactionStatus',N'nvarchar',40,0,0,0,0,NULL,NULL,N'DF__Transacti__Trans__787EE5A0',N'(''Completed'')'),
(N'Transactions',N'Description',N'nvarchar',510,0,0,1,0,NULL,NULL,NULL,NULL),
(N'Transactions',N'CreatedAt',N'datetime2',8,27,7,0,0,NULL,NULL,N'DF__Transacti__Creat__797309D9',N'(sysdatetime())'),
(N'Transactions',N'ReferenceNumber',N'uniqueidentifier',16,0,0,0,0,NULL,NULL,N'DF__Transacti__Refer__7A672E12',N'(newid())'),
(N'Users',N'UserID',N'int',4,10,0,0,1,1,1,NULL,NULL),
(N'Users',N'FullName',N'nvarchar',200,0,0,0,0,NULL,NULL,NULL,NULL),
(N'Users',N'Email',N'nvarchar',300,0,0,0,0,NULL,NULL,NULL,NULL),
(N'Users',N'PasswordHash',N'nvarchar',510,0,0,0,0,NULL,NULL,NULL,NULL),
(N'Users',N'Phone',N'nvarchar',40,0,0,1,0,NULL,NULL,NULL,NULL),
(N'Users',N'RoleID',N'int',4,10,0,0,0,NULL,NULL,NULL,NULL),
(N'Users',N'IsActive',N'bit',1,1,0,0,0,NULL,NULL,N'DF__Users__IsActive__7B5B524B',N'(1)'),
(N'Users',N'CreatedAt',N'datetime2',8,27,7,0,0,NULL,NULL,N'DF__Users__CreatedAt__7C4F7684',N'(sysdatetime())'),
(N'RefreshTokens',N'RefreshTokenID',N'bigint',8,19,0,0,1,1,1,NULL,NULL),
(N'RefreshTokens',N'UserID',N'int',4,10,0,0,0,NULL,NULL,NULL,NULL),
(N'RefreshTokens',N'TokenHash',N'varchar',64,0,0,0,0,NULL,NULL,NULL,NULL),
(N'RefreshTokens',N'ExpiresAt',N'datetime2',8,27,7,0,0,NULL,NULL,NULL,NULL),
(N'RefreshTokens',N'CreatedAt',N'datetime2',8,27,7,0,0,NULL,NULL,N'RefreshTokens_CreatedAt_df',N'(sysdatetime())'),
(N'RefreshTokens',N'RevokedAt',N'datetime2',8,27,7,1,0,NULL,NULL,NULL,NULL),
(N'RefreshTokens',N'ReplacedByTokenHash',N'varchar',64,0,0,1,0,NULL,NULL,NULL,NULL);

DECLARE @ExpectedIndexes TABLE (TableName sysname, IndexName sysname, IsUnique bit, TypeDescription nvarchar(60), KeyColumns nvarchar(400), IsPrimaryKey bit, IsUniqueConstraint bit, PRIMARY KEY(TableName,IndexName));
INSERT INTO @ExpectedIndexes VALUES
(N'Accounts',N'PK__Accounts__349DA586DB8F06CD',1,N'CLUSTERED',N'AccountID',1,0),
(N'Accounts',N'UQ__Accounts__BE2ACD6F1F51AFF0',1,N'NONCLUSTERED',N'AccountNumber',0,1),
(N'AccountTypes',N'PK__AccountT__8F95854F5FB60E1F',1,N'CLUSTERED',N'AccountTypeID',1,0),
(N'AccountTypes',N'UQ__AccountT__D4E7DFA8A4663803',1,N'NONCLUSTERED',N'TypeName',0,1),
(N'AuditLogs',N'PK__AuditLog__5E5499A89BAD0D8A',1,N'CLUSTERED',N'LogID',1,0),
(N'Beneficiaries',N'PK__Benefici__3FBA95D533818C73',1,N'CLUSTERED',N'BeneficiaryID',1,0),
(N'Employees',N'PK__Employee__7AD04FF1DBC3E458',1,N'CLUSTERED',N'EmployeeID',1,0),
(N'Employees',N'UQ__Employee__1788CCADC9FA499B',1,N'NONCLUSTERED',N'UserID',0,1),
(N'LoginAttempts',N'PK__LoginAtt__891A6886A0A3EF03',1,N'CLUSTERED',N'AttemptID',1,0),
(N'Notifications',N'PK__Notifica__20CF2E32AD0260DC',1,N'CLUSTERED',N'NotificationID',1,0),
(N'Permissions',N'PK__Permissi__EFA6FB0F112C06DF',1,N'CLUSTERED',N'PermissionID',1,0),
(N'Permissions',N'UQ__Permissi__0FFDA357C9327C22',1,N'NONCLUSTERED',N'PermissionName',0,1),
(N'RolePermissions',N'PK__RolePerm__120F469AD2BE211D',1,N'CLUSTERED',N'RolePermissionID',1,0),
(N'RolePermissions',N'UQ_RolePermissions',1,N'NONCLUSTERED',N'RoleID,PermissionID',0,1),
(N'Roles',N'PK__Roles__8AFACE3AF4628159',1,N'CLUSTERED',N'RoleID',1,0),
(N'Roles',N'UQ__Roles__8A2B616099ACB423',1,N'NONCLUSTERED',N'RoleName',0,1),
(N'TransactionLedger',N'PK__Transact__AE70E0AFD8034E20',1,N'CLUSTERED',N'LedgerID',1,0),
(N'Transactions',N'PK__Transact__55433A4BE7D1512B',1,N'CLUSTERED',N'TransactionID',1,0),
(N'Transactions',N'IX_Transactions_ReferenceNumber',1,N'NONCLUSTERED',N'ReferenceNumber',0,1),
(N'Users',N'PK__Users__1788CCACBE5F6378',1,N'CLUSTERED',N'UserID',1,0),
(N'Users',N'UQ__Users__A9D10534DB5DB19E',1,N'NONCLUSTERED',N'Email',0,1),
(N'RefreshTokens',N'RefreshTokens_pkey',1,N'CLUSTERED',N'RefreshTokenID',1,0),
(N'RefreshTokens',N'RefreshTokens_TokenHash_key',1,N'NONCLUSTERED',N'TokenHash',0,1),
(N'RefreshTokens',N'RefreshTokens_UserID_idx',0,N'NONCLUSTERED',N'UserID',0,0);

DECLARE @ExpectedForeignKeys TABLE (FkName sysname PRIMARY KEY, SourceTable sysname, ColumnMapping nvarchar(400), TargetTable sysname, DeleteAction nvarchar(60), UpdateAction nvarchar(60));
INSERT INTO @ExpectedForeignKeys VALUES
(N'FK_Accounts_AccountTypes',N'Accounts',N'AccountTypeID>AccountTypeID',N'AccountTypes',N'NO_ACTION',N'NO_ACTION'),
(N'FK_Accounts_Users',N'Accounts',N'UserID>UserID',N'Users',N'NO_ACTION',N'NO_ACTION'),
(N'FK_AuditLogs_Users',N'AuditLogs',N'UserID>UserID',N'Users',N'NO_ACTION',N'NO_ACTION'),
(N'FK_Beneficiaries_Users',N'Beneficiaries',N'UserID>UserID',N'Users',N'NO_ACTION',N'NO_ACTION'),
(N'FK_Employees_Users',N'Employees',N'UserID>UserID',N'Users',N'NO_ACTION',N'NO_ACTION'),
(N'FK_LoginAttempts_Users',N'LoginAttempts',N'UserID>UserID',N'Users',N'NO_ACTION',N'NO_ACTION'),
(N'FK_Notifications_Users',N'Notifications',N'UserID>UserID',N'Users',N'NO_ACTION',N'NO_ACTION'),
(N'FK_RolePermissions_Permissions',N'RolePermissions',N'PermissionID>PermissionID',N'Permissions',N'NO_ACTION',N'NO_ACTION'),
(N'FK_RolePermissions_Roles',N'RolePermissions',N'RoleID>RoleID',N'Roles',N'NO_ACTION',N'NO_ACTION'),
(N'FK_Ledger_Accounts',N'TransactionLedger',N'AccountID>AccountID',N'Accounts',N'NO_ACTION',N'NO_ACTION'),
(N'FK_Ledger_Transactions',N'TransactionLedger',N'TransactionID>TransactionID',N'Transactions',N'NO_ACTION',N'NO_ACTION'),
(N'FK_Transactions_FromAccount',N'Transactions',N'FromAccountID>AccountID',N'Accounts',N'NO_ACTION',N'NO_ACTION'),
(N'FK_Transactions_ToAccount',N'Transactions',N'ToAccountID>AccountID',N'Accounts',N'NO_ACTION',N'NO_ACTION'),
(N'FK_Users_Roles',N'Users',N'RoleID>RoleID',N'Roles',N'NO_ACTION',N'NO_ACTION'),
(N'RefreshTokens_UserID_fkey',N'RefreshTokens',N'UserID>UserID',N'Users',N'NO_ACTION',N'NO_ACTION');

DECLARE @ExpectedChecks TABLE (
    CheckName sysname PRIMARY KEY,
    TableName sysname,
    Definition nvarchar(500)
);

INSERT INTO @ExpectedChecks VALUES
(N'CK_Accounts_Status', N'Accounts',N'([AccountStatus]=''Closed'' OR [AccountStatus]=''Frozen'' OR [AccountStatus]=''Active'')'),

(N'CK_Accounts_Balance', N'Accounts',N'([Balance]>=(0))'),

(N'CK_Ledger_EntryType', N'TransactionLedger',N'([EntryType]=''Debit'' OR [EntryType]=''Credit'')'),

(N'CK_Ledger_Amount', N'TransactionLedger',N'([Amount]>(0))'),

(N'CK_Transactions_Status', N'Transactions',N'([TransactionStatus]=''Failed'' OR [TransactionStatus]=''Completed'' OR [TransactionStatus]=''Pending'')'),

(N'CK_Transactions_Type', N'Transactions',N'([TransactionType]=''Transfer'' OR [TransactionType]=''Withdrawal'' OR [TransactionType]=''Deposit'')'),

(N'CK_Transactions_Amount', N'Transactions',N'([Amount]>(0))');

DECLARE @Mismatches TABLE (Category nvarchar(40), ObjectName nvarchar(300), Expected nvarchar(1000), Actual nvarchar(1000));
DECLARE @DiagnosticMode bit=1;

/* Expression normalization removes only surrounding whitespace and redundant outer parentheses. */
DECLARE @ExpressionPairs TABLE (
  PairId int IDENTITY(1,1) PRIMARY KEY, ExpressionKind nvarchar(16), ObjectKey nvarchar(300),
  ExpectedExpression nvarchar(max), ActualExpression nvarchar(max),
  NormalizedExpected nvarchar(max) NULL, NormalizedActual nvarchar(max) NULL
);
INSERT INTO @ExpressionPairs(ExpressionKind,ObjectKey,ExpectedExpression,ActualExpression)
SELECT N'DEFAULT',CONCAT(e.TableName,N'.',e.ColumnName),e.DefaultExpression,dc.definition
FROM @ExpectedColumns e
JOIN sys.tables t ON t.name COLLATE DATABASE_DEFAULT=e.TableName COLLATE DATABASE_DEFAULT
JOIN sys.schemas s ON s.schema_id=t.schema_id AND s.name COLLATE DATABASE_DEFAULT=N'dbo'
JOIN sys.columns c ON c.object_id=t.object_id AND c.name COLLATE DATABASE_DEFAULT=e.ColumnName COLLATE DATABASE_DEFAULT
LEFT JOIN sys.default_constraints dc ON dc.parent_object_id=c.object_id AND dc.parent_column_id=c.column_id
WHERE e.DefaultExpression IS NOT NULL;
INSERT INTO @ExpressionPairs(ExpressionKind,ObjectKey,ExpectedExpression,ActualExpression)
SELECT N'CHECK',e.CheckName,e.Definition,cc.definition
FROM @ExpectedChecks e
LEFT JOIN sys.check_constraints cc
    ON CONVERT(varbinary(256),cc.name)=CONVERT(varbinary(256),e.CheckName)
   AND cc.parent_object_id = OBJECT_ID(
       QUOTENAME(N'dbo') + N'.' + QUOTENAME(e.TableName)
   );
DECLARE @PairId int,@Side tinyint,@Expression nvarchar(max),@ExpressionLength int,
        @Position int,@Depth int,@InString bit,@InBracket bit,@InDoubleQuote bit,@IsWrapped bit,@Character nchar(1);
SELECT @PairId=MIN(PairId) FROM @ExpressionPairs;
WHILE @PairId IS NOT NULL
BEGIN
  SET @Side=1;
  WHILE @Side<=2
  BEGIN
    SELECT @Expression=CASE WHEN @Side=1 THEN ExpectedExpression ELSE ActualExpression END
    FROM @ExpressionPairs WHERE PairId=@PairId;
    IF @Expression IS NOT NULL
    BEGIN
      SET @ExpressionLength=DATALENGTH(@Expression)/2;
      WHILE @ExpressionLength>0 AND UNICODE(SUBSTRING(@Expression,1,1)) IN (9,10,13,32)
      BEGIN SET @Expression=SUBSTRING(@Expression,2,@ExpressionLength); SET @ExpressionLength=DATALENGTH(@Expression)/2; END;
      WHILE @ExpressionLength>0 AND UNICODE(SUBSTRING(@Expression,@ExpressionLength,1)) IN (9,10,13,32)
      BEGIN SET @Expression=SUBSTRING(@Expression,1,@ExpressionLength-1); SET @ExpressionLength=DATALENGTH(@Expression)/2; END;
      SET @IsWrapped=1;
      WHILE @IsWrapped=1 AND LEN(@Expression)>=2 AND LEFT(@Expression,1)=N'(' AND RIGHT(@Expression,1)=N')'
      BEGIN
        SET @Depth=0; SET @InString=0; SET @InBracket=0; SET @InDoubleQuote=0; SET @Position=1;
        SET @ExpressionLength=LEN(@Expression); SET @IsWrapped=1;
        WHILE @Position<=@ExpressionLength
        BEGIN
          SET @Character=SUBSTRING(@Expression,@Position,1);
          IF @InString=1
          BEGIN
            IF @Character=N'''' AND SUBSTRING(@Expression,@Position+1,1)=N'''' SET @Position=@Position+1;
            ELSE IF @Character=N'''' SET @InString=0;
          END
          ELSE IF @InBracket=1
          BEGIN
            IF @Character=N']' AND SUBSTRING(@Expression,@Position+1,1)=N']' SET @Position=@Position+1;
            ELSE IF @Character=N']' SET @InBracket=0;
          END
          ELSE IF @InDoubleQuote=1
          BEGIN
            IF @Character=N'"' AND SUBSTRING(@Expression,@Position+1,1)=N'"' SET @Position=@Position+1;
            ELSE IF @Character=N'"' SET @InDoubleQuote=0;
          END
          ELSE IF @Character=N'''' SET @InString=1
          ELSE IF @Character=N'[' SET @InBracket=1
          ELSE IF @Character=N'"' SET @InDoubleQuote=1
          ELSE IF @Character=N'(' SET @Depth=@Depth+1
          ELSE IF @Character=N')'
          BEGIN
            SET @Depth=@Depth-1;
            IF @Depth=0 AND @Position<@ExpressionLength SET @IsWrapped=0;
            IF @Depth<0 SET @IsWrapped=0;
          END;
          SET @Position=@Position+1;
        END;
        IF @Depth<>0 OR @InString=1 OR @InBracket=1 OR @InDoubleQuote=1 SET @IsWrapped=0;
        IF @IsWrapped=1
        BEGIN
          SET @Expression=SUBSTRING(@Expression,2,@ExpressionLength-2);
          SET @ExpressionLength=DATALENGTH(@Expression)/2;
          WHILE @ExpressionLength>0 AND UNICODE(SUBSTRING(@Expression,1,1)) IN (9,10,13,32)
          BEGIN SET @Expression=SUBSTRING(@Expression,2,@ExpressionLength); SET @ExpressionLength=DATALENGTH(@Expression)/2; END;
          WHILE @ExpressionLength>0 AND UNICODE(SUBSTRING(@Expression,@ExpressionLength,1)) IN (9,10,13,32)
          BEGIN SET @Expression=SUBSTRING(@Expression,1,@ExpressionLength-1); SET @ExpressionLength=DATALENGTH(@Expression)/2; END;
        END;
      END;
      IF @Side=1 UPDATE @ExpressionPairs SET NormalizedExpected=@Expression WHERE PairId=@PairId;
      ELSE UPDATE @ExpressionPairs SET NormalizedActual=@Expression WHERE PairId=@PairId;
    END;
    SET @Side=@Side+1;
  END;
  SELECT @PairId=MIN(PairId) FROM @ExpressionPairs WHERE PairId>@PairId;
END;

/* Tables: exact set in dbo. */
INSERT INTO @Mismatches
SELECT N'TABLE', COALESCE(e.TableName,a.TableName), IIF(e.TableName IS NULL,N'<absent>',N'<present>'), IIF(a.TableName IS NULL,N'<absent>',N'<present>')
FROM (SELECT TableName FROM @ExpectedTables) e
FULL JOIN (SELECT t.name TableName FROM sys.tables t JOIN sys.schemas s ON s.schema_id=t.schema_id WHERE s.name COLLATE DATABASE_DEFAULT=N'dbo' AND t.is_ms_shipped=0) a ON a.TableName COLLATE DATABASE_DEFAULT=e.TableName COLLATE DATABASE_DEFAULT
WHERE e.TableName IS NULL OR a.TableName IS NULL;

/* Columns: exact set and SQL Server type metadata, nullability, identity and default constraint. */
;WITH ActualColumns AS (
 SELECT t.name TableName,c.name ColumnName,ty.name TypeName,c.max_length MaxLength,c.precision PrecisionValue,c.scale ScaleValue,c.is_nullable IsNullable,
        CONVERT(bit,CASE WHEN ic.object_id IS NULL THEN 0 ELSE 1 END) IsIdentity,
        TRY_CONVERT(decimal(38,0),ic.seed_value) IdentitySeed,TRY_CONVERT(decimal(38,0),ic.increment_value) IdentityIncrement,
        CONVERT(bit,ISNULL(ic.is_not_for_replication,0)) IdentityNotForReplication,
        dc.name DefaultName,dc.definition DefaultExpression,c.default_object_id DefaultObjectId,c.is_computed IsComputed,c.is_sparse IsSparse,c.is_rowguidcol IsRowGuid,
        c.generated_always_type GeneratedAlwaysType,c.is_hidden IsHidden,c.is_filestream IsFileStream,c.is_ansi_padded IsAnsiPadded,
        ty.is_user_defined IsUserDefined,c.is_masked IsMasked,c.encryption_type EncryptionType,
        c.rule_object_id RuleObjectId,c.is_column_set IsColumnSet,c.xml_collection_id XmlCollectionId,
        c.collation_name ColumnCollation,ty.name SystemTypeName
 FROM sys.tables t JOIN sys.schemas s ON s.schema_id=t.schema_id JOIN sys.columns c ON c.object_id=t.object_id
 JOIN sys.types ty ON ty.user_type_id=c.user_type_id LEFT JOIN sys.identity_columns ic ON ic.object_id=c.object_id AND ic.column_id=c.column_id
 LEFT JOIN sys.default_constraints dc ON dc.parent_object_id=c.object_id AND dc.parent_column_id=c.column_id
 WHERE s.name COLLATE DATABASE_DEFAULT=N'dbo' AND t.is_ms_shipped=0
)
INSERT INTO @Mismatches
SELECT N'COLUMN',CONCAT(COALESCE(e.TableName,a.TableName),N'.',COALESCE(e.ColumnName,a.ColumnName)),
 CASE WHEN e.ColumnName IS NULL THEN N'<absent>' ELSE CONCAT(e.TypeName,N'|len=',e.MaxLength,N'|p=',e.PrecisionValue,N'|s=',e.ScaleValue,N'|null=',e.IsNullable,N'|identity=',e.IsIdentity,N'|seed=',COALESCE(CONVERT(nvarchar(40),e.IdentitySeed),N'-'),N'|inc=',COALESCE(CONVERT(nvarchar(40),e.IdentityIncrement),N'-'),N'|default-expression=',COALESCE(e.DefaultExpression,N'<none>')) END,
 CASE WHEN a.ColumnName IS NULL THEN N'<absent>' ELSE CONCAT(a.TypeName,N'|len=',a.MaxLength,N'|p=',a.PrecisionValue,N'|s=',a.ScaleValue,N'|null=',a.IsNullable,N'|identity=',a.IsIdentity,N'|seed=',COALESCE(CONVERT(nvarchar(40),a.IdentitySeed),N'-'),N'|inc=',COALESCE(CONVERT(nvarchar(40),a.IdentityIncrement),N'-'),N'|default-expression=',COALESCE(a.DefaultExpression,N'<none>')) END
FROM @ExpectedColumns e FULL JOIN ActualColumns a ON a.TableName COLLATE DATABASE_DEFAULT=e.TableName COLLATE DATABASE_DEFAULT AND a.ColumnName COLLATE DATABASE_DEFAULT=e.ColumnName COLLATE DATABASE_DEFAULT
LEFT JOIN @ExpressionPairs ep ON ep.ExpressionKind COLLATE DATABASE_DEFAULT=N'DEFAULT' COLLATE DATABASE_DEFAULT AND
     ep.ObjectKey COLLATE DATABASE_DEFAULT=CONCAT(e.TableName,N'.',e.ColumnName) COLLATE DATABASE_DEFAULT
WHERE e.ColumnName IS NULL OR a.ColumnName IS NULL OR a.TypeName COLLATE DATABASE_DEFAULT<>e.TypeName COLLATE DATABASE_DEFAULT OR e.MaxLength<>a.MaxLength OR e.PrecisionValue<>a.PrecisionValue OR e.ScaleValue<>a.ScaleValue OR e.IsNullable<>a.IsNullable OR e.IsIdentity<>a.IsIdentity OR ISNULL(e.IdentitySeed,-999)<>ISNULL(a.IdentitySeed,-999) OR ISNULL(e.IdentityIncrement,-999)<>ISNULL(a.IdentityIncrement,-999) OR
 a.IsComputed=1 OR a.IsSparse=1 OR a.IsRowGuid=1 OR a.GeneratedAlwaysType<>0 OR a.IsHidden=1 OR a.IsFileStream=1 OR
 a.IsAnsiPadded<>CASE WHEN a.SystemTypeName COLLATE DATABASE_DEFAULT IN (N'char',N'varchar',N'nchar',N'nvarchar',N'text',N'ntext',N'binary',N'varbinary',N'image',N'sql_variant') THEN 1 ELSE 0 END OR
 a.IsUserDefined=1 OR a.IsMasked=1 OR a.EncryptionType IS NOT NULL OR a.IdentityNotForReplication=1 OR a.RuleObjectId<>0 OR a.IsColumnSet=1 OR a.XmlCollectionId<>0 OR
 (a.SystemTypeName COLLATE DATABASE_DEFAULT IN (N'char',N'varchar',N'nchar',N'nvarchar',N'text',N'ntext') AND (a.ColumnCollation IS NULL OR CONVERT(varbinary(256),a.ColumnCollation)<>CONVERT(varbinary(256),CAST(DATABASEPROPERTYEX(DB_NAME(),N'Collation') AS sysname)))) OR
 (ISNULL(CONVERT(varbinary(256),e.DefaultName),0x)<>ISNULL(CONVERT(varbinary(256),a.DefaultName),0x)) OR
 (e.DefaultExpression IS NULL AND a.DefaultObjectId<>0) OR
 (e.DefaultExpression IS NOT NULL AND (a.DefaultExpression IS NULL OR ep.PairId IS NULL OR ep.NormalizedExpected IS NULL OR ep.NormalizedActual IS NULL OR
   CONVERT(varbinary(max),ep.NormalizedActual)<>CONVERT(varbinary(max),ep.NormalizedExpected)));

/* Named indexes match by exact name; generated PK/UQ names match by full structure. */
;WITH ActualIndexes AS (
 SELECT t.name TableName,i.name IndexName,i.is_unique IsUnique,i.type_desc TypeDescription,
        STUFF((SELECT N','+c2.name FROM sys.index_columns ic2 JOIN sys.columns c2 ON c2.object_id=ic2.object_id AND c2.column_id=ic2.column_id WHERE ic2.object_id=i.object_id AND ic2.index_id=i.index_id AND ic2.key_ordinal>0 ORDER BY ic2.key_ordinal FOR XML PATH(''),TYPE).value('.','nvarchar(max)'),1,1,N'') KeyColumns,
        STUFF((SELECT N','+CASE WHEN ic2.is_descending_key=1 THEN N'DESC' ELSE N'ASC' END FROM sys.index_columns ic2 WHERE ic2.object_id=i.object_id AND ic2.index_id=i.index_id AND ic2.key_ordinal>0 ORDER BY ic2.key_ordinal FOR XML PATH(''),TYPE).value('.','nvarchar(max)'),1,1,N'') KeyDirections,
        STUFF((SELECT N','+c2.name FROM sys.index_columns ic2 JOIN sys.columns c2 ON c2.object_id=ic2.object_id AND c2.column_id=ic2.column_id WHERE ic2.object_id=i.object_id AND ic2.index_id=i.index_id AND ic2.is_included_column=1 ORDER BY ic2.index_column_id FOR XML PATH(''),TYPE).value('.','nvarchar(max)'),1,1,N'') IncludeColumns,
        i.is_primary_key IsPrimaryKey,i.is_unique_constraint IsUniqueConstraint,i.is_disabled IsDisabled,i.has_filter HasFilter,i.filter_definition FilterDefinition,
        i.fill_factor AS [FillFactor],i.is_padded IsPadded,i.ignore_dup_key IgnoreDupKey,i.is_hypothetical IsHypothetical
 FROM sys.indexes i JOIN sys.tables t ON t.object_id=i.object_id JOIN sys.schemas s ON s.schema_id=t.schema_id
 WHERE s.name COLLATE DATABASE_DEFAULT=N'dbo' AND t.is_ms_shipped=0 AND i.index_id>0
)
INSERT INTO @Mismatches
SELECT N'INDEX',CONCAT(e.TableName,N'.',e.IndexName),
       CASE WHEN a.IndexName IS NULL THEN N'<missing structural match>'
            WHEN (SELECT COUNT_BIG(*) FROM ActualIndexes x WHERE x.TableName COLLATE DATABASE_DEFAULT=e.TableName COLLATE DATABASE_DEFAULT AND
                  (CONVERT(varbinary(256),x.IndexName)=CONVERT(varbinary(256),e.IndexName) OR
                   ((e.IndexName COLLATE DATABASE_DEFAULT LIKE N'PK[_][_]%' OR e.IndexName COLLATE DATABASE_DEFAULT LIKE N'UQ[_][_]%') AND
                    x.IsPrimaryKey=e.IsPrimaryKey AND x.IsUniqueConstraint=e.IsUniqueConstraint AND x.IsUnique=e.IsUnique AND
                     x.TypeDescription COLLATE DATABASE_DEFAULT=e.TypeDescription COLLATE DATABASE_DEFAULT AND x.KeyColumns COLLATE DATABASE_DEFAULT=e.KeyColumns COLLATE DATABASE_DEFAULT AND
                     x.KeyDirections COLLATE DATABASE_DEFAULT NOT LIKE N'%DESC%' AND ISNULL(x.IncludeColumns,N'') COLLATE DATABASE_DEFAULT=N'' COLLATE DATABASE_DEFAULT AND
x.IsDisabled=0 AND x.HasFilter=0 AND x.FilterDefinition IS NULL AND x.[FillFactor]=0 AND x.IsPadded=0 AND x.IgnoreDupKey=0 AND x.IsHypothetical=0)))>1 THEN N'<duplicate actual candidates>'            WHEN (SELECT COUNT_BIG(*) FROM @ExpectedIndexes y WHERE y.TableName COLLATE DATABASE_DEFAULT=a.TableName COLLATE DATABASE_DEFAULT AND
                  (CONVERT(varbinary(256),y.IndexName)=CONVERT(varbinary(256),a.IndexName) OR
                   ((y.IndexName COLLATE DATABASE_DEFAULT LIKE N'PK[_][_]%' OR y.IndexName COLLATE DATABASE_DEFAULT LIKE N'UQ[_][_]%') AND
                    y.IsPrimaryKey=a.IsPrimaryKey AND y.IsUniqueConstraint=a.IsUniqueConstraint AND y.IsUnique=a.IsUnique AND
                     y.TypeDescription COLLATE DATABASE_DEFAULT=a.TypeDescription COLLATE DATABASE_DEFAULT AND y.KeyColumns COLLATE DATABASE_DEFAULT=a.KeyColumns COLLATE DATABASE_DEFAULT AND
                     a.KeyDirections COLLATE DATABASE_DEFAULT NOT LIKE N'%DESC%' AND ISNULL(a.IncludeColumns,N'') COLLATE DATABASE_DEFAULT=N'' COLLATE DATABASE_DEFAULT AND
a.IsDisabled=0 AND a.HasFilter=0 AND a.FilterDefinition IS NULL AND a.[FillFactor]=0 AND a.IsPadded=0 AND a.IgnoreDupKey=0 AND a.IsHypothetical=0)))>1 THEN N'<ambiguous expected candidates>'            ELSE N'<structural property difference>' END,
       CASE WHEN a.IndexName IS NULL THEN N'<missing>' ELSE CONCAT(a.IndexName,N'|unique=',a.IsUnique,N'|type=',a.TypeDescription,N'|keys=',a.KeyColumns,N'|directions=',a.KeyDirections,N'|includes=',COALESCE(a.IncludeColumns,N'<none>'),N'|PK=',a.IsPrimaryKey,N'|UQ=',a.IsUniqueConstraint,N'|filter=',COALESCE(a.FilterDefinition,N'<none>'),N'|disabled=',a.IsDisabled,N'|hypothetical=',a.IsHypothetical) END
FROM @ExpectedIndexes e LEFT JOIN ActualIndexes a ON a.TableName COLLATE DATABASE_DEFAULT=e.TableName COLLATE DATABASE_DEFAULT AND
      (CONVERT(varbinary(256),a.IndexName)=CONVERT(varbinary(256),e.IndexName) OR
       ((e.IndexName COLLATE DATABASE_DEFAULT LIKE N'PK[_][_]%' OR e.IndexName COLLATE DATABASE_DEFAULT LIKE N'UQ[_][_]%') AND
        (a.IsPrimaryKey=e.IsPrimaryKey AND a.IsUniqueConstraint=e.IsUniqueConstraint AND a.IsUnique=e.IsUnique AND
         a.TypeDescription COLLATE DATABASE_DEFAULT=e.TypeDescription COLLATE DATABASE_DEFAULT AND a.KeyColumns COLLATE DATABASE_DEFAULT=e.KeyColumns COLLATE DATABASE_DEFAULT AND
         a.KeyDirections COLLATE DATABASE_DEFAULT NOT LIKE N'%DESC%' AND ISNULL(a.IncludeColumns,N'') COLLATE DATABASE_DEFAULT=N'' COLLATE DATABASE_DEFAULT AND
         a.IsDisabled=0 AND a.HasFilter=0 AND a.FilterDefinition IS NULL AND a.[FillFactor]=0 AND a.IsPadded=0 AND a.IgnoreDupKey=0 AND a.IsHypothetical=0)))
WHERE a.IndexName IS NULL OR a.IsUnique<>e.IsUnique OR CONVERT(varbinary(max),a.TypeDescription)<>CONVERT(varbinary(max),e.TypeDescription) OR CONVERT(varbinary(max),a.KeyColumns)<>CONVERT(varbinary(max),e.KeyColumns) OR
      a.KeyDirections COLLATE DATABASE_DEFAULT LIKE N'%DESC%' OR ISNULL(a.IncludeColumns,N'') COLLATE DATABASE_DEFAULT<>N'' COLLATE DATABASE_DEFAULT OR
      a.IsPrimaryKey<>e.IsPrimaryKey OR a.IsUniqueConstraint<>e.IsUniqueConstraint OR a.IsDisabled<>0 OR a.HasFilter<>0 OR
      a.FilterDefinition IS NOT NULL OR a.[FillFactor]<>0 OR a.IsPadded<>0 OR a.IgnoreDupKey<>0 OR a.IsHypothetical<>0 OR
      (SELECT COUNT_BIG(*) FROM ActualIndexes x WHERE x.TableName COLLATE DATABASE_DEFAULT=e.TableName COLLATE DATABASE_DEFAULT AND
       (CONVERT(varbinary(256),x.IndexName)=CONVERT(varbinary(256),e.IndexName) OR
        ((e.IndexName COLLATE DATABASE_DEFAULT LIKE N'PK[_][_]%' OR e.IndexName COLLATE DATABASE_DEFAULT LIKE N'UQ[_][_]%') AND
         x.IsPrimaryKey=e.IsPrimaryKey AND x.IsUniqueConstraint=e.IsUniqueConstraint AND x.IsUnique=e.IsUnique AND
          x.TypeDescription COLLATE DATABASE_DEFAULT=e.TypeDescription COLLATE DATABASE_DEFAULT AND x.KeyColumns COLLATE DATABASE_DEFAULT=e.KeyColumns COLLATE DATABASE_DEFAULT AND
          x.KeyDirections COLLATE DATABASE_DEFAULT NOT LIKE N'%DESC%' AND ISNULL(x.IncludeColumns,N'') COLLATE DATABASE_DEFAULT=N'' COLLATE DATABASE_DEFAULT AND
          x.IsDisabled=0 AND x.HasFilter=0 AND x.FilterDefinition IS NULL AND x.[FillFactor]=0 AND x.IsPadded=0 AND x.IgnoreDupKey=0 AND x.IsHypothetical=0)))<>1 OR
      (a.IndexName IS NOT NULL AND (SELECT COUNT_BIG(*) FROM @ExpectedIndexes y WHERE y.TableName COLLATE DATABASE_DEFAULT=a.TableName COLLATE DATABASE_DEFAULT AND
       (CONVERT(varbinary(256),y.IndexName)=CONVERT(varbinary(256),a.IndexName) OR
        ((y.IndexName COLLATE DATABASE_DEFAULT LIKE N'PK[_][_]%' OR y.IndexName COLLATE DATABASE_DEFAULT LIKE N'UQ[_][_]%') AND
         y.IsPrimaryKey=a.IsPrimaryKey AND y.IsUniqueConstraint=a.IsUniqueConstraint AND y.IsUnique=a.IsUnique AND
          y.TypeDescription COLLATE DATABASE_DEFAULT=a.TypeDescription COLLATE DATABASE_DEFAULT AND y.KeyColumns COLLATE DATABASE_DEFAULT=a.KeyColumns COLLATE DATABASE_DEFAULT AND
          a.KeyDirections COLLATE DATABASE_DEFAULT NOT LIKE N'%DESC%' AND ISNULL(a.IncludeColumns,N'') COLLATE DATABASE_DEFAULT=N'' COLLATE DATABASE_DEFAULT AND
          a.IsDisabled=0 AND a.HasFilter=0 AND a.FilterDefinition IS NULL AND a.[FillFactor]=0 AND a.IsPadded=0 AND a.IgnoreDupKey=0 AND a.IsHypothetical=0)))<>1)
UNION ALL
SELECT N'INDEX',CONCAT(a.TableName,N'.',a.IndexName),N'<no unexpected index>',
       CONCAT(a.IndexName,N'|unique=',a.IsUnique,N'|type=',a.TypeDescription,N'|keys=',a.KeyColumns,N'|includes=',COALESCE(a.IncludeColumns,N'<none>'),N'|PK=',a.IsPrimaryKey,N'|UQ=',a.IsUniqueConstraint)
FROM ActualIndexes a WHERE NOT EXISTS(SELECT 1 FROM @ExpectedIndexes e WHERE e.TableName COLLATE DATABASE_DEFAULT=a.TableName COLLATE DATABASE_DEFAULT AND
      (CONVERT(varbinary(256),e.IndexName)=CONVERT(varbinary(256),a.IndexName) OR
       ((e.IndexName COLLATE DATABASE_DEFAULT LIKE N'PK[_][_]%' OR e.IndexName COLLATE DATABASE_DEFAULT LIKE N'UQ[_][_]%') AND
        a.IsPrimaryKey=e.IsPrimaryKey AND a.IsUniqueConstraint=e.IsUniqueConstraint AND a.IsUnique=e.IsUnique AND
        a.TypeDescription COLLATE DATABASE_DEFAULT=e.TypeDescription COLLATE DATABASE_DEFAULT AND a.KeyColumns COLLATE DATABASE_DEFAULT=e.KeyColumns COLLATE DATABASE_DEFAULT AND
        a.KeyDirections COLLATE DATABASE_DEFAULT NOT LIKE N'%DESC%' AND ISNULL(a.IncludeColumns,N'') COLLATE DATABASE_DEFAULT=N'' COLLATE DATABASE_DEFAULT AND
        a.IsDisabled=0 AND a.HasFilter=0 AND a.FilterDefinition IS NULL AND a.[FillFactor]=0 AND a.IsPadded=0 AND a.IgnoreDupKey=0 AND a.IsHypothetical=0)));

/* Foreign keys: exact names, dbo endpoints, ordered mappings, actions, and enforcement state. */
;WITH ActualFks AS (
 SELECT fk.object_id,fk.name COLLATE DATABASE_DEFAULT FkName,ss.name COLLATE DATABASE_DEFAULT SourceSchema,st.name COLLATE DATABASE_DEFAULT SourceTable,ts.name COLLATE DATABASE_DEFAULT TargetSchema,tt.name COLLATE DATABASE_DEFAULT TargetTable,
        STUFF((SELECT N','+s2.name+N'>'+t2.name FROM sys.foreign_key_columns fkc2
               JOIN sys.columns s2 ON s2.object_id=fkc2.parent_object_id AND s2.column_id=fkc2.parent_column_id
               JOIN sys.columns t2 ON t2.object_id=fkc2.referenced_object_id AND t2.column_id=fkc2.referenced_column_id
               WHERE fkc2.constraint_object_id=fk.object_id ORDER BY fkc2.constraint_column_id FOR XML PATH(''),TYPE).value('.','nvarchar(max)'),1,1,N'') ColumnMapping,
        fk.delete_referential_action_desc COLLATE DATABASE_DEFAULT DeleteAction,fk.update_referential_action_desc COLLATE DATABASE_DEFAULT UpdateAction,fk.is_disabled,fk.is_not_trusted,fk.is_not_for_replication
 FROM sys.foreign_keys fk JOIN sys.foreign_key_columns fkc ON fkc.constraint_object_id=fk.object_id
 JOIN sys.tables st ON st.object_id=fk.parent_object_id JOIN sys.schemas ss ON ss.schema_id=st.schema_id
 JOIN sys.tables tt ON tt.object_id=fk.referenced_object_id JOIN sys.schemas ts ON ts.schema_id=tt.schema_id
 WHERE ss.name COLLATE DATABASE_DEFAULT=N'dbo'
 GROUP BY fk.object_id,fk.name,ss.name,st.name,ts.name,tt.name,fk.delete_referential_action_desc,fk.update_referential_action_desc,fk.is_disabled,fk.is_not_trusted,fk.is_not_for_replication
)
INSERT INTO @Mismatches
SELECT N'FOREIGN KEY',CONCAT(N'dbo.',e.SourceTable,N'.',e.FkName),N'<exact name, dbo endpoints, ordered columns and trusted enabled actions>',
       CASE WHEN a.object_id IS NULL THEN N'<missing>' ELSE CONCAT(a.SourceSchema,N'.',a.SourceTable,N' -> ',a.TargetSchema,N'.',a.TargetTable,N'|',a.ColumnMapping,N'|',a.DeleteAction,N'|',a.UpdateAction,N'|disabled=',a.is_disabled,N'|untrusted=',a.is_not_trusted,N'|not-for-replication=',a.is_not_for_replication) END
FROM @ExpectedForeignKeys e LEFT JOIN ActualFks a ON CONVERT(varbinary(256),a.FkName)=CONVERT(varbinary(256),e.FkName)
/* Catalog strings can use the catalog collation while manifest values use the database default. */
WHERE a.object_id IS NULL OR (SELECT COUNT_BIG(*) FROM ActualFks x WHERE CONVERT(varbinary(256),x.FkName)=CONVERT(varbinary(256),e.FkName))<>1 OR a.SourceSchema COLLATE DATABASE_DEFAULT<>N'dbo' COLLATE DATABASE_DEFAULT OR a.SourceTable COLLATE DATABASE_DEFAULT<>e.SourceTable COLLATE DATABASE_DEFAULT OR a.TargetSchema COLLATE DATABASE_DEFAULT<>N'dbo' COLLATE DATABASE_DEFAULT OR a.TargetTable COLLATE DATABASE_DEFAULT<>e.TargetTable COLLATE DATABASE_DEFAULT OR a.ColumnMapping COLLATE DATABASE_DEFAULT<>e.ColumnMapping COLLATE DATABASE_DEFAULT OR a.DeleteAction COLLATE DATABASE_DEFAULT<>e.DeleteAction COLLATE DATABASE_DEFAULT OR a.UpdateAction COLLATE DATABASE_DEFAULT<>e.UpdateAction COLLATE DATABASE_DEFAULT OR a.is_disabled<>0 OR a.is_not_trusted<>0 OR a.is_not_for_replication<>0
UNION ALL
SELECT N'FOREIGN KEY',CONCAT(a.SourceSchema,N'.',a.SourceTable,N'.',a.FkName),N'<no unexpected foreign key>',CONCAT(a.SourceSchema,N'.',a.SourceTable,N' -> ',a.TargetSchema,N'.',a.TargetTable,N'|',a.ColumnMapping,N'|',a.DeleteAction,N'|',a.UpdateAction,N'|disabled=',a.is_disabled,N'|untrusted=',a.is_not_trusted,N'|not-for-replication=',a.is_not_for_replication)
FROM ActualFks a WHERE NOT EXISTS (SELECT 1 FROM @ExpectedForeignKeys e WHERE CONVERT(varbinary(256),e.FkName)=CONVERT(varbinary(256),a.FkName));

/* CHECK names and expressions are exact; only outer expression whitespace is trimmed. */
;WITH ActualChecks AS (
 SELECT cc.name CheckName,t.name TableName,cc.definition Definition,cc.is_disabled,cc.is_not_trusted,cc.is_not_for_replication
 FROM sys.check_constraints cc JOIN sys.tables t ON t.object_id=cc.parent_object_id JOIN sys.schemas s ON s.schema_id=t.schema_id WHERE s.name COLLATE DATABASE_DEFAULT=N'dbo'
)
INSERT INTO @Mismatches
SELECT N'CHECK',CONCAT(N'dbo.',e.TableName,N'.',e.CheckName),N'<exact name, expression, enabled and trusted>',
       CASE WHEN a.CheckName IS NULL THEN N'<missing>' ELSE CONCAT(a.TableName,N'|',a.Definition,N'|disabled=',a.is_disabled,N'|untrusted=',a.is_not_trusted,N'|not-for-replication=',a.is_not_for_replication) END
FROM @ExpectedChecks e
LEFT JOIN ActualChecks a
    ON CONVERT(varbinary(256),a.CheckName)=CONVERT(varbinary(256),e.CheckName)
   AND CONVERT(varbinary(256),a.TableName)=CONVERT(varbinary(256),e.TableName)
   LEFT JOIN @ExpressionPairs ep ON ep.ExpressionKind COLLATE DATABASE_DEFAULT=N'CHECK' COLLATE DATABASE_DEFAULT AND CONVERT(varbinary(256),ep.ObjectKey)=CONVERT(varbinary(256),e.CheckName)
WHERE a.CheckName IS NULL OR a.TableName COLLATE DATABASE_DEFAULT<>e.TableName COLLATE DATABASE_DEFAULT OR
      ep.PairId IS NULL OR ep.NormalizedExpected IS NULL OR ep.NormalizedActual IS NULL OR CONVERT(varbinary(max),ep.NormalizedActual)<>CONVERT(varbinary(max),ep.NormalizedExpected) OR
      (SELECT COUNT_BIG(*) FROM ActualChecks x WHERE CONVERT(varbinary(256),x.CheckName)=CONVERT(varbinary(256),e.CheckName))<>1 OR
      a.is_disabled<>0 OR a.is_not_trusted<>0 OR a.is_not_for_replication<>0
UNION ALL
SELECT N'CHECK',CONCAT(N'dbo.',a.TableName,N'.',a.CheckName),N'<no unexpected CHECK>',CONCAT(a.Definition,N'|disabled=',a.is_disabled,N'|untrusted=',a.is_not_trusted,N'|not-for-replication=',a.is_not_for_replication)
FROM ActualChecks a WHERE NOT EXISTS (SELECT 1 FROM @ExpectedChecks e WHERE CONVERT(varbinary(256),e.CheckName)=CONVERT(varbinary(256),a.CheckName));

/* A baseline-target schema must not contain user tables outside dbo or extras in dbo. */


INSERT INTO @Mismatches
SELECT
    N'EXTRA SCHEMA',
    s.name,
    N'<no unexpected user schemas>',
    N'<present>'
FROM sys.schemas s
WHERE s.schema_id > 4
  AND s.name COLLATE DATABASE_DEFAULT NOT IN (
      N'db_accessadmin',
      N'db_backupoperator',
      N'db_datareader',
      N'db_datawriter',
      N'db_ddladmin',
      N'db_denydatareader',
      N'db_denydatawriter',
      N'db_owner',
      N'db_securityadmin'
  );

/* Detect every user table outside dbo, including heap tables without indexes. */
INSERT INTO @Mismatches
SELECT
    N'EXTRA TABLE',
    CONCAT(s.name,N'.',t.name),
    N'<no user tables outside dbo>',
    N'<present>'
FROM sys.tables t
JOIN sys.schemas s ON s.schema_id=t.schema_id
WHERE t.is_ms_shipped=0
  AND s.name COLLATE DATABASE_DEFAULT<>N'dbo' COLLATE DATABASE_DEFAULT;
  
/* Non-dbo tables are already unexpected; enumerate their attached baseline object categories too. */
INSERT INTO @Mismatches
SELECT N'EXTRA INDEX',CONCAT(s.name,N'.',t.name,N'.',i.name),N'<no indexes outside dbo baseline tables>',N'<present>'
FROM sys.indexes i JOIN sys.tables t ON t.object_id=i.object_id JOIN sys.schemas s ON s.schema_id=t.schema_id
WHERE i.index_id>0 AND t.is_ms_shipped=0 AND s.name COLLATE DATABASE_DEFAULT<>N'dbo' COLLATE DATABASE_DEFAULT;
INSERT INTO @Mismatches
SELECT N'EXTRA FOREIGN KEY',CONCAT(s.name,N'.',t.name,N'.',fk.name),N'<no foreign keys outside dbo baseline tables>',N'<present>'
FROM sys.foreign_keys fk JOIN sys.tables t ON t.object_id=fk.parent_object_id JOIN sys.schemas s ON s.schema_id=t.schema_id
WHERE t.is_ms_shipped=0 AND s.name COLLATE DATABASE_DEFAULT<>N'dbo' COLLATE DATABASE_DEFAULT;
INSERT INTO @Mismatches
SELECT N'EXTRA CHECK',CONCAT(s.name,N'.',t.name,N'.',cc.name),N'<no CHECK constraints outside dbo baseline tables>',N'<present>'
FROM sys.check_constraints cc JOIN sys.tables t ON t.object_id=cc.parent_object_id JOIN sys.schemas s ON s.schema_id=t.schema_id
WHERE t.is_ms_shipped=0 AND s.name COLLATE DATABASE_DEFAULT<>N'dbo' COLLATE DATABASE_DEFAULT;
INSERT INTO @Mismatches
SELECT N'EXTRA DEFAULT',CONCAT(s.name,N'.',t.name,N'.',c.name,N'.',dc.name),N'<no defaults outside dbo baseline tables>',N'<present>'
FROM sys.default_constraints dc JOIN sys.tables t ON t.object_id=dc.parent_object_id JOIN sys.schemas s ON s.schema_id=t.schema_id
JOIN sys.columns c ON c.object_id=dc.parent_object_id AND c.column_id=dc.parent_column_id
WHERE t.is_ms_shipped=0 AND s.name COLLATE DATABASE_DEFAULT<>N'dbo' COLLATE DATABASE_DEFAULT;

/* The baseline defines no table triggers; triggers can alter writes and are therefore structural drift. */
INSERT INTO @Mismatches
SELECT N'EXTRA TRIGGER',CASE WHEN tr.parent_class=0 THEN CONCAT(N'<DATABASE>.',tr.name) ELSE CONCAT(OBJECT_SCHEMA_NAME(tr.parent_id),N'.',OBJECT_NAME(tr.parent_id),N'.',tr.name) END,N'<no trigger created by baseline>',N'<present>'
FROM sys.triggers tr WHERE tr.is_ms_shipped=0;

/* All baseline object types are handled above; report every other user object type here. */
INSERT INTO @Mismatches
SELECT N'EXTRA OBJECT',CONCAT(s.name,N'.',o.name),N'<no non-baseline schema objects>',o.type_desc
FROM sys.objects o JOIN sys.schemas s ON s.schema_id=o.schema_id
WHERE o.is_ms_shipped=0 AND o.type COLLATE DATABASE_DEFAULT NOT IN ('U','PK','UQ','F','C','D','TR');

INSERT INTO @Mismatches
SELECT N'EXTRA TYPE',SCHEMA_NAME(t.schema_id)+N'.'+t.name,N'<no user-defined types>',N'<present>'
FROM sys.types t WHERE t.is_user_defined=1 OR t.is_table_type=1;

IF EXISTS(SELECT 1 FROM @Mismatches)
BEGIN
 SELECT N'FAIL' AS Result,COUNT_BIG(*) AS MismatchCount FROM @Mismatches;
 SELECT Category,ObjectName,Expected,Actual FROM @Mismatches ORDER BY Category,ObjectName;
 IF @DiagnosticMode=1
 BEGIN
   SELECT N'EXPRESSION' AS DiagnosticCategory,x.ObjectKey AS ExpectedRawName,x.ObjectKey AS ActualRawName,
          x.ExpectedExpression AS ExpectedRawValue,x.ActualExpression AS ActualRawValue,
          x.NormalizedExpected AS ExpectedNormalized,x.NormalizedActual AS ActualNormalized,
          CASE WHEN x.ActualExpression IS NULL THEN N'<missing actual expression>'
               WHEN x.NormalizedActual IS NULL OR x.NormalizedExpected IS NULL OR CONVERT(varbinary(max),x.NormalizedActual)<>CONVERT(varbinary(max),x.NormalizedExpected) THEN N'<normalized expression difference>'
               ELSE N'<expression matches; another property or constraint state failed>' END AS FailureReason
   FROM @ExpressionPairs x
   WHERE (x.NormalizedActual IS NULL OR x.NormalizedExpected IS NULL OR CONVERT(varbinary(max),x.NormalizedActual)<>CONVERT(varbinary(max),x.NormalizedExpected))
      OR (x.ExpressionKind COLLATE DATABASE_DEFAULT=N'DEFAULT' COLLATE DATABASE_DEFAULT AND EXISTS(SELECT 1 FROM @Mismatches m WHERE m.Category=N'COLUMN' AND m.ObjectName COLLATE DATABASE_DEFAULT=x.ObjectKey COLLATE DATABASE_DEFAULT))
      OR (x.ExpressionKind COLLATE DATABASE_DEFAULT=N'CHECK' COLLATE DATABASE_DEFAULT AND EXISTS(SELECT 1 FROM @Mismatches m JOIN @ExpectedChecks e ON CONVERT(varbinary(256),e.CheckName)=CONVERT(varbinary(256),x.ObjectKey) WHERE m.Category=N'CHECK' AND m.ObjectName COLLATE DATABASE_DEFAULT=CONCAT(N'dbo.',e.TableName,N'.',e.CheckName) COLLATE DATABASE_DEFAULT))
   UNION ALL
   SELECT m.Category,m.ObjectName,m.ObjectName,m.Expected,m.Actual,NULL,NULL,
          CASE WHEN m.Expected LIKE N'<missing%' OR m.Actual=N'<missing>' THEN N'<missing matching object>'
               WHEN m.Expected LIKE N'<duplicate%' OR m.Expected LIKE N'<ambiguous%' THEN N'<duplicate or ambiguous matching>'
               WHEN m.Expected LIKE N'<structural%' THEN N'<structural difference>'
               WHEN m.Expected LIKE N'<no unexpected%' THEN N'<unexpected actual object>'
               ELSE N'<property or enforcement-state difference>' END
   FROM @Mismatches m;
 END;
END
ELSE
 SELECT N'PASS' AS Result,CONVERT(bigint,0) AS MismatchCount,
        N'Catalog structure matches the baseline manifest. No table data was read.' AS Detail;
