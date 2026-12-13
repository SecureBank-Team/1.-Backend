SET NOCOUNT ON;

IF DB_NAME() <> N'db87008'
    THROW 51120, 'Wrong database. Expected db87008.', 1;

/* Read-only gate. Run after Prisma baseline resolution and before RoleKey migration. */

IF SCHEMA_ID(N'dbo') IS NULL
    THROW 51100, 'Preflight: dbo schema is unavailable.', 1;
IF CAST(DATABASEPROPERTYEX(DB_NAME(), 'Collation') AS NVARCHAR(128)) <> N'SQL_Latin1_General_CP1_CI_AS'
    THROW 51112, 'Preflight: database collation differs from the reviewed baseline.', 1;
DECLARE @ProductMajorVersion INT =
    TRY_CONVERT(INT, SERVERPROPERTY('ProductMajorVersion'));

DECLARE @CompatibilityLevel INT =
    (SELECT compatibility_level
     FROM sys.databases
     WHERE database_id = DB_ID());

IF @ProductMajorVersion IS NULL
   OR @ProductMajorVersion < 14
   OR @CompatibilityLevel IS NULL
   OR @CompatibilityLevel < 140
    THROW 51113, 'Preflight: SQL Server version/compatibility is below the supported baseline.', 1;
IF OBJECT_ID(N'dbo._prisma_migrations', N'U') IS NULL
    THROW 51101, 'Preflight: baseline migration history is unavailable.', 1;
IF NOT EXISTS (
    SELECT 1 FROM dbo._prisma_migrations
    WHERE migration_name = N'0_baseline'
      AND finished_at IS NOT NULL
      AND rolled_back_at IS NULL
)
    THROW 51102, 'Preflight: baseline is not recorded as applied.', 1;
IF COL_LENGTH(N'dbo.Roles', N'RoleKey') IS NOT NULL
    THROW 51103, 'Preflight: RoleKey already exists; stop for manual review.', 1;
IF EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.Roles')
      AND name = N'UX_Roles_RoleKey_NonNull'
)
    THROW 51111, 'Preflight: the target RoleKey index already exists; stop for manual review.', 1;

IF EXISTS (
    SELECT expected.RoleName
    FROM (VALUES (N'ADMIN'), (N'CUSTOMER'), (N'AUDITOR')) AS expected(RoleName)
    WHERE (SELECT COUNT_BIG(*) FROM dbo.Roles AS r
           WHERE UPPER(LTRIM(RTRIM(r.RoleName))) = expected.RoleName) <> 1
)
    THROW 51104, 'Preflight: canonical role names are missing or ambiguous.', 1;
IF (SELECT COUNT_BIG(*) FROM dbo.Roles AS r
    WHERE UPPER(LTRIM(RTRIM(r.RoleName))) = N'EMPLOYEE') <> 1
    THROW 51105, 'Preflight: the existing Employee role is missing or ambiguous.', 1;

IF (SELECT COUNT_BIG(*) FROM dbo.Permissions) <> 15
    THROW 51106, 'Preflight: permission inventory differs from the reviewed set.', 1;
IF EXISTS (
    SELECT expected.PermissionName
    FROM (VALUES
        (N'ViewAccounts'), (N'CreateAccount'), (N'UpdateAccount'),
        (N'FreezeAccount'), (N'ViewTransactions'), (N'MakeDeposit'),
        (N'MakeWithdrawal'), (N'MakeTransfer'), (N'ManageUsers'),
        (N'ManageEmployees'), (N'ViewAuditLogs'), (N'ManageBeneficiaries'),
        (N'ManageAccountTypes'), (N'CloseAccount'), (N'ManageRoles')
    ) AS expected(PermissionName)
    WHERE (SELECT COUNT_BIG(*) FROM dbo.Permissions AS p
           WHERE UPPER(LTRIM(RTRIM(p.PermissionName))) = UPPER(expected.PermissionName)) <> 1
)
    THROW 51107, 'Preflight: a permission name is missing or ambiguous.', 1;

IF EXISTS (
    SELECT currentSet.RoleName, currentSet.PermissionName
    FROM (VALUES
        (N'ADMIN', N'ViewAccounts'), (N'ADMIN', N'CreateAccount'),
        (N'ADMIN', N'UpdateAccount'), (N'ADMIN', N'FreezeAccount'),
        (N'ADMIN', N'ViewTransactions'), (N'ADMIN', N'MakeDeposit'),
        (N'ADMIN', N'MakeWithdrawal'), (N'ADMIN', N'MakeTransfer'),
        (N'ADMIN', N'ManageUsers'), (N'ADMIN', N'ManageEmployees'),
        (N'ADMIN', N'ViewAuditLogs'), (N'ADMIN', N'ManageBeneficiaries'),
        (N'ADMIN', N'ManageAccountTypes'), (N'ADMIN', N'CloseAccount'),
        (N'ADMIN', N'ManageRoles'),
        (N'EMPLOYEE', N'CreateAccount'), (N'EMPLOYEE', N'FreezeAccount'),
        (N'EMPLOYEE', N'MakeDeposit'), (N'EMPLOYEE', N'MakeWithdrawal'),
        (N'EMPLOYEE', N'UpdateAccount'), (N'EMPLOYEE', N'ViewAccounts'),
        (N'EMPLOYEE', N'ViewTransactions'),
        (N'CUSTOMER', N'MakeDeposit'), (N'CUSTOMER', N'MakeTransfer'),
        (N'CUSTOMER', N'MakeWithdrawal'), (N'CUSTOMER', N'ManageBeneficiaries'),
        (N'CUSTOMER', N'ViewAccounts'), (N'CUSTOMER', N'ViewTransactions'),
        (N'AUDITOR', N'CreateAccount'), (N'AUDITOR', N'ViewAccounts')
    ) AS currentSet(RoleName, PermissionName)
    EXCEPT
    SELECT UPPER(LTRIM(RTRIM(r.RoleName))), UPPER(LTRIM(RTRIM(p.PermissionName)))
    FROM dbo.Roles AS r
    JOIN dbo.RolePermissions AS rp ON rp.RoleID = r.RoleID
    JOIN dbo.Permissions AS p ON p.PermissionID = rp.PermissionID
    WHERE UPPER(LTRIM(RTRIM(r.RoleName))) IN (N'ADMIN', N'EMPLOYEE', N'CUSTOMER', N'AUDITOR')
) OR EXISTS (
    SELECT UPPER(LTRIM(RTRIM(r.RoleName))), UPPER(LTRIM(RTRIM(p.PermissionName)))
    FROM dbo.Roles AS r
    JOIN dbo.RolePermissions AS rp ON rp.RoleID = r.RoleID
    JOIN dbo.Permissions AS p ON p.PermissionID = rp.PermissionID
    WHERE UPPER(LTRIM(RTRIM(r.RoleName))) IN (N'ADMIN', N'EMPLOYEE', N'CUSTOMER', N'AUDITOR')
    EXCEPT
    SELECT currentSet.RoleName, currentSet.PermissionName
    FROM (VALUES
        (N'ADMIN', N'ViewAccounts'), (N'ADMIN', N'CreateAccount'),
        (N'ADMIN', N'UpdateAccount'), (N'ADMIN', N'FreezeAccount'),
        (N'ADMIN', N'ViewTransactions'), (N'ADMIN', N'MakeDeposit'),
        (N'ADMIN', N'MakeWithdrawal'), (N'ADMIN', N'MakeTransfer'),
        (N'ADMIN', N'ManageUsers'), (N'ADMIN', N'ManageEmployees'),
        (N'ADMIN', N'ViewAuditLogs'), (N'ADMIN', N'ManageBeneficiaries'),
        (N'ADMIN', N'ManageAccountTypes'), (N'ADMIN', N'CloseAccount'),
        (N'ADMIN', N'ManageRoles'),
        (N'EMPLOYEE', N'CreateAccount'), (N'EMPLOYEE', N'FreezeAccount'),
        (N'EMPLOYEE', N'MakeDeposit'), (N'EMPLOYEE', N'MakeWithdrawal'),
        (N'EMPLOYEE', N'UpdateAccount'), (N'EMPLOYEE', N'ViewAccounts'),
        (N'EMPLOYEE', N'ViewTransactions'),
        (N'CUSTOMER', N'MakeDeposit'), (N'CUSTOMER', N'MakeTransfer'),
        (N'CUSTOMER', N'MakeWithdrawal'), (N'CUSTOMER', N'ManageBeneficiaries'),
        (N'CUSTOMER', N'ViewAccounts'), (N'CUSTOMER', N'ViewTransactions'),
        (N'AUDITOR', N'CreateAccount'), (N'AUDITOR', N'ViewAccounts')
    ) AS currentSet(RoleName, PermissionName)
)
    THROW 51108, 'Preflight: canonical or Employee permission assignments changed; stop for review.', 1;

IF (SELECT COUNT_BIG(*) FROM sys.check_constraints AS cc
    WHERE cc.parent_object_id IN (OBJECT_ID(N'dbo.Accounts'), OBJECT_ID(N'dbo.TransactionLedger'), OBJECT_ID(N'dbo.Transactions'))
      AND cc.is_disabled = 0 AND cc.is_not_trusted = 0
      AND cc.name IN (N'CK_Accounts_Balance', N'CK_Accounts_Status', N'CK_Ledger_Amount',
          N'CK_Ledger_EntryType', N'CK_Transactions_Amount', N'CK_Transactions_Status', N'CK_Transactions_Type')) <> 7
    THROW 51109, 'Preflight: expected trusted CHECK constraints are missing.', 1;
IF (SELECT COUNT_BIG(*) FROM sys.foreign_keys
    WHERE is_disabled = 0 AND is_not_trusted = 0) <> 15
    THROW 51110, 'Preflight: foreign-key trust/state differs from the reviewed baseline.', 1;

SELECT r.RoleID, r.RoleName, COUNT_BIG(u.UserID) AS UserCount
FROM dbo.Roles AS r
LEFT JOIN dbo.Users AS u ON u.RoleID = r.RoleID
GROUP BY r.RoleID, r.RoleName
ORDER BY r.RoleName;

SELECT r.RoleName, p.PermissionName
FROM dbo.Roles AS r
JOIN dbo.RolePermissions AS rp ON rp.RoleID = r.RoleID
JOIN dbo.Permissions AS p ON p.PermissionID = rp.PermissionID
ORDER BY r.RoleName, p.PermissionName;

SELECT COUNT_BIG(*) AS EmployeeRecordCount FROM dbo.Employees;
SELECT UserID, RoleID FROM dbo.Users ORDER BY UserID;
SELECT EmployeeID, UserID FROM dbo.Employees ORDER BY EmployeeID;
SELECT s.name AS SchemaName, t.name AS TableName,
       SUM(ps.row_count) AS ApproximateRowCount
FROM sys.tables AS t
JOIN sys.schemas AS s ON s.schema_id = t.schema_id
JOIN sys.dm_db_partition_stats AS ps ON ps.object_id = t.object_id AND ps.index_id IN (0, 1)
WHERE s.name = N'dbo'
GROUP BY s.name, t.name
ORDER BY t.name;

SELECT cc.name AS CheckConstraintName, cc.definition, cc.is_disabled, cc.is_not_trusted
FROM sys.check_constraints AS cc
WHERE cc.parent_object_id IN (OBJECT_ID(N'dbo.Accounts'), OBJECT_ID(N'dbo.TransactionLedger'), OBJECT_ID(N'dbo.Transactions'))
ORDER BY cc.name;

SELECT fk.name AS ForeignKeyName, OBJECT_SCHEMA_NAME(fk.parent_object_id) AS SourceSchema,
       OBJECT_NAME(fk.parent_object_id) AS SourceTable,
       OBJECT_SCHEMA_NAME(fk.referenced_object_id) AS TargetSchema,
       OBJECT_NAME(fk.referenced_object_id) AS TargetTable,
       fk.delete_referential_action_desc, fk.update_referential_action_desc,
       fk.is_disabled, fk.is_not_trusted
FROM sys.foreign_keys AS fk
ORDER BY fk.name;
