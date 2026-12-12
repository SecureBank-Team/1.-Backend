SET NOCOUNT ON;

/* Read-only assertions and snapshots after RoleKey migration. */
IF CAST(DATABASEPROPERTYEX(DB_NAME(), 'Collation') AS NVARCHAR(128)) <> N'SQL_Latin1_General_CP1_CI_AS'
    THROW 51207, 'Postflight: database collation differs from the reviewed baseline.', 1;
IF (SELECT COUNT_BIG(*) FROM dbo.Roles WHERE RoleKey = N'ADMIN') <> 1
   OR (SELECT COUNT_BIG(*) FROM dbo.Roles WHERE RoleKey = N'CUSTOMER') <> 1
   OR (SELECT COUNT_BIG(*) FROM dbo.Roles WHERE RoleKey = N'AUDITOR') <> 1
    THROW 51200, 'Postflight: canonical RoleKey mapping is missing or ambiguous.', 1;
IF EXISTS (SELECT 1 FROM dbo.Roles WHERE RoleKey IS NOT NULL
           AND RoleKey NOT IN (N'ADMIN', N'CUSTOMER', N'AUDITOR'))
    THROW 51201, 'Postflight: an unsupported role has a RoleKey.', 1;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes AS i
    JOIN sys.tables AS t ON t.object_id = i.object_id
    JOIN sys.schemas AS s ON s.schema_id = t.schema_id
    JOIN sys.index_columns AS ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id AND ic.key_ordinal = 1
    JOIN sys.columns AS c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
    WHERE s.name = N'dbo' AND t.name = N'Roles'
      AND i.name = N'UX_Roles_RoleKey_NonNull' AND i.is_unique = 1
      AND i.type_desc = N'NONCLUSTERED' AND i.has_filter = 1
      AND c.name = N'RoleKey'
      AND REPLACE(REPLACE(REPLACE(UPPER(i.filter_definition), N'[', N''), N']', N''), N' ', N'')
          LIKE N'%ROLEKEYISNOTNULL%'
      AND (SELECT COUNT(*) FROM sys.index_columns AS allColumns
           WHERE allColumns.object_id = i.object_id AND allColumns.index_id = i.index_id
             AND allColumns.key_ordinal > 0) = 1
)
    THROW 51202, 'Postflight: filtered unique RoleKey index is absent or has the wrong definition.', 1;

IF (SELECT COUNT_BIG(*) FROM dbo.RolePermissions AS rp
    JOIN dbo.Roles AS r ON r.RoleID = rp.RoleID WHERE r.RoleKey = N'CUSTOMER') <> 7
   OR EXISTS (
       SELECT UPPER(LTRIM(RTRIM(p.PermissionName)))
       FROM dbo.RolePermissions AS rp JOIN dbo.Roles AS r ON r.RoleID = rp.RoleID
       JOIN dbo.Permissions AS p ON p.PermissionID = rp.PermissionID
       WHERE r.RoleKey = N'CUSTOMER'
       EXCEPT SELECT PermissionName FROM (VALUES
           (N'VIEWACCOUNTS'), (N'CREATEACCOUNT'), (N'MAKEDEPOSIT'),
           (N'MAKEWITHDRAWAL'), (N'MAKETRANSFER'), (N'VIEWTRANSACTIONS'),
           (N'MANAGEBENEFICIARIES')) AS target(PermissionName)
   )
    THROW 51203, 'Postflight: Customer permission set is incorrect.', 1;

IF (SELECT COUNT_BIG(*) FROM dbo.RolePermissions AS rp
    JOIN dbo.Roles AS r ON r.RoleID = rp.RoleID WHERE r.RoleKey = N'AUDITOR') <> 3
   OR EXISTS (
       SELECT UPPER(LTRIM(RTRIM(p.PermissionName)))
       FROM dbo.RolePermissions AS rp JOIN dbo.Roles AS r ON r.RoleID = rp.RoleID
       JOIN dbo.Permissions AS p ON p.PermissionID = rp.PermissionID
       WHERE r.RoleKey = N'AUDITOR'
       EXCEPT SELECT PermissionName FROM (VALUES
           (N'VIEWACCOUNTS'), (N'VIEWTRANSACTIONS'), (N'VIEWAUDITLOGS')) AS target(PermissionName)
   )
    THROW 51204, 'Postflight: Auditor permission set is incorrect.', 1;

IF (SELECT COUNT_BIG(*) FROM sys.check_constraints AS cc
    WHERE cc.parent_object_id IN (OBJECT_ID(N'dbo.Accounts'), OBJECT_ID(N'dbo.TransactionLedger'), OBJECT_ID(N'dbo.Transactions'))
      AND cc.is_disabled = 0 AND cc.is_not_trusted = 0
      AND cc.name IN (N'CK_Accounts_Balance', N'CK_Accounts_Status', N'CK_Ledger_Amount',
          N'CK_Ledger_EntryType', N'CK_Transactions_Amount', N'CK_Transactions_Status', N'CK_Transactions_Type')) <> 7
    THROW 51205, 'Postflight: one or more CHECK constraints are missing, disabled, or untrusted.', 1;
IF (SELECT COUNT_BIG(*) FROM sys.foreign_keys WHERE is_disabled = 0 AND is_not_trusted = 0) <> 15
    THROW 51206, 'Postflight: foreign-key trust/state differs from the reviewed baseline.', 1;

SELECT r.RoleID, r.RoleName, r.RoleKey, COUNT_BIG(u.UserID) AS UserCount
FROM dbo.Roles AS r LEFT JOIN dbo.Users AS u ON u.RoleID = r.RoleID
GROUP BY r.RoleID, r.RoleName, r.RoleKey ORDER BY r.RoleName;

SELECT r.RoleName, p.PermissionName
FROM dbo.Roles AS r JOIN dbo.RolePermissions AS rp ON rp.RoleID = r.RoleID
JOIN dbo.Permissions AS p ON p.PermissionID = rp.PermissionID
ORDER BY r.RoleName, p.PermissionName;

SELECT COUNT_BIG(*) AS EmployeeRecordCount FROM dbo.Employees;
SELECT UserID, RoleID FROM dbo.Users ORDER BY UserID;
SELECT EmployeeID, UserID FROM dbo.Employees ORDER BY EmployeeID;
SELECT s.name AS SchemaName, t.name AS TableName,
       SUM(ps.row_count) AS ApproximateRowCount
FROM sys.tables AS t JOIN sys.schemas AS s ON s.schema_id = t.schema_id
JOIN sys.dm_db_partition_stats AS ps ON ps.object_id = t.object_id AND ps.index_id IN (0, 1)
WHERE s.name = N'dbo' GROUP BY s.name, t.name ORDER BY t.name;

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
FROM sys.foreign_keys AS fk ORDER BY fk.name;
