SET NOCOUNT ON;
SET XACT_ABORT ON;
SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;

BEGIN TRY
    BEGIN TRANSACTION;

    -- Safety guard
    IF DB_NAME() <> N'db87008'
        THROW 51021, 'Wrong database. RoleKey migration is restricted to db87008.', 1;

    IF SCHEMA_ID(N'dbo') IS NULL
        THROW 51000, 'RoleKey migration requires the dbo schema.', 1;

    IF CAST(DATABASEPROPERTYEX(DB_NAME(), 'Collation') AS NVARCHAR(128))
       <> N'SQL_Latin1_General_CP1_CI_AS'
        THROW 51018, 'RoleKey migration requires the reviewed SQL Server database collation.', 1;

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
        THROW 51019, 'RoleKey migration requires SQL Server 2017 or newer compatibility.', 1;

    IF OBJECT_ID(N'dbo.Roles', N'U') IS NULL
       OR OBJECT_ID(N'dbo.Permissions', N'U') IS NULL
       OR OBJECT_ID(N'dbo.RolePermissions', N'U') IS NULL
       OR OBJECT_ID(N'dbo.Users', N'U') IS NULL
       OR OBJECT_ID(N'dbo.Employees', N'U') IS NULL
        THROW 51002, 'RoleKey migration is missing a required dbo table.', 1;

    IF COL_LENGTH(N'dbo.Roles', N'RoleKey') IS NOT NULL
        THROW 51003, 'RoleKey already exists; inspect and reconcile it manually before retrying.', 1;

    IF EXISTS (
        SELECT 1
        FROM sys.indexes AS i
        INNER JOIN sys.objects AS o ON o.object_id = i.object_id
        INNER JOIN sys.schemas AS s ON s.schema_id = o.schema_id
        WHERE s.name = N'dbo'
          AND o.name = N'Roles'
          AND i.name = N'UX_Roles_RoleKey_NonNull'
    )
        THROW 51004, 'The target RoleKey index already exists; inspect it manually.', 1;

    DECLARE @RoleMap TABLE (
        NormalizedRoleName NVARCHAR(30) COLLATE DATABASE_DEFAULT NOT NULL PRIMARY KEY,
        RoleKey NVARCHAR(20) COLLATE DATABASE_DEFAULT NOT NULL UNIQUE
    );

    INSERT INTO @RoleMap (NormalizedRoleName, RoleKey)
    VALUES
        (N'ADMIN', N'ADMIN'),
        (N'CUSTOMER', N'CUSTOMER'),
        (N'AUDITOR', N'AUDITOR');

    IF EXISTS (
        SELECT m.NormalizedRoleName
        FROM @RoleMap AS m
        WHERE (
            SELECT COUNT_BIG(*)
            FROM dbo.Roles AS r WITH (UPDLOCK, HOLDLOCK)
            WHERE UPPER(LTRIM(RTRIM(r.RoleName))) COLLATE DATABASE_DEFAULT
                = m.NormalizedRoleName COLLATE DATABASE_DEFAULT
        ) <> 1
    )
        THROW 51005, 'Each canonical role name must match exactly one existing role.', 1;

    IF (
        SELECT COUNT_BIG(*)
        FROM dbo.Roles AS r WITH (UPDLOCK, HOLDLOCK)
        WHERE UPPER(LTRIM(RTRIM(r.RoleName))) COLLATE DATABASE_DEFAULT = N'EMPLOYEE'
    ) <> 1
        THROW 51006, 'The existing Employee role row must be present exactly once and remain untouched.', 1;

    DECLARE @ExpectedPermissions TABLE (
        PermissionName NVARCHAR(100) COLLATE DATABASE_DEFAULT NOT NULL PRIMARY KEY
    );

    INSERT INTO @ExpectedPermissions (PermissionName)
    VALUES
        (N'ViewAccounts'), (N'CreateAccount'), (N'UpdateAccount'),
        (N'FreezeAccount'), (N'ViewTransactions'), (N'MakeDeposit'),
        (N'MakeWithdrawal'), (N'MakeTransfer'), (N'ManageUsers'),
        (N'ManageEmployees'), (N'ViewAuditLogs'), (N'ManageBeneficiaries'),
        (N'ManageAccountTypes'), (N'CloseAccount'), (N'ManageRoles');

    IF (SELECT COUNT_BIG(*) FROM dbo.Permissions WITH (UPDLOCK, HOLDLOCK)) <> 15
        THROW 51007, 'The permission inventory changed from the reviewed 15-permission baseline.', 1;

    IF EXISTS (
        SELECT e.PermissionName
        FROM @ExpectedPermissions AS e
        WHERE (
            SELECT COUNT_BIG(*)
            FROM dbo.Permissions AS p WITH (UPDLOCK, HOLDLOCK)
            WHERE UPPER(LTRIM(RTRIM(p.PermissionName))) COLLATE DATABASE_DEFAULT
                = UPPER(e.PermissionName) COLLATE DATABASE_DEFAULT
        ) <> 1
    )
        THROW 51008, 'Each reviewed permission name must match exactly one permission row.', 1;

    DECLARE @ExpectedBefore TABLE (
        NormalizedRoleName NVARCHAR(30) COLLATE DATABASE_DEFAULT NOT NULL,
        PermissionName NVARCHAR(100) COLLATE DATABASE_DEFAULT NOT NULL,
        PRIMARY KEY (NormalizedRoleName, PermissionName)
    );

    INSERT INTO @ExpectedBefore (NormalizedRoleName, PermissionName)
    VALUES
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
        (N'AUDITOR', N'CreateAccount'), (N'AUDITOR', N'ViewAccounts');

    IF EXISTS (
        SELECT
            NormalizedRoleName COLLATE DATABASE_DEFAULT,
            UPPER(LTRIM(RTRIM(PermissionName))) COLLATE DATABASE_DEFAULT
        FROM @ExpectedBefore

        EXCEPT

        SELECT
            UPPER(LTRIM(RTRIM(r.RoleName))) COLLATE DATABASE_DEFAULT,
            UPPER(LTRIM(RTRIM(p.PermissionName))) COLLATE DATABASE_DEFAULT
        FROM dbo.Roles AS r
        JOIN dbo.RolePermissions AS rp ON rp.RoleID = r.RoleID
        JOIN dbo.Permissions AS p ON p.PermissionID = rp.PermissionID
        WHERE UPPER(LTRIM(RTRIM(r.RoleName))) COLLATE DATABASE_DEFAULT
            IN (N'ADMIN', N'EMPLOYEE', N'CUSTOMER', N'AUDITOR')
    )
    OR EXISTS (
        SELECT
            UPPER(LTRIM(RTRIM(r.RoleName))) COLLATE DATABASE_DEFAULT,
            UPPER(LTRIM(RTRIM(p.PermissionName))) COLLATE DATABASE_DEFAULT
        FROM dbo.Roles AS r
        JOIN dbo.RolePermissions AS rp ON rp.RoleID = r.RoleID
        JOIN dbo.Permissions AS p ON p.PermissionID = rp.PermissionID
        WHERE UPPER(LTRIM(RTRIM(r.RoleName))) COLLATE DATABASE_DEFAULT
            IN (N'ADMIN', N'EMPLOYEE', N'CUSTOMER', N'AUDITOR')

        EXCEPT

        SELECT
            NormalizedRoleName COLLATE DATABASE_DEFAULT,
            UPPER(LTRIM(RTRIM(PermissionName))) COLLATE DATABASE_DEFAULT
        FROM @ExpectedBefore
    )
        THROW 51009, 'Canonical or Employee permission assignments differ from the reviewed pre-migration inventory.', 1;

    DECLARE @RolesBefore TABLE (
        RoleID INT NOT NULL PRIMARY KEY,
        RoleName NVARCHAR(30) COLLATE DATABASE_DEFAULT NOT NULL
    );

    INSERT INTO @RolesBefore (RoleID, RoleName)
    SELECT RoleID, RoleName
    FROM dbo.Roles WITH (UPDLOCK, HOLDLOCK);

    DECLARE @UsersBefore TABLE (
        UserID INT NOT NULL PRIMARY KEY,
        RoleID INT NOT NULL
    );

    INSERT INTO @UsersBefore (UserID, RoleID)
    SELECT UserID, RoleID
    FROM dbo.Users WITH (UPDLOCK, HOLDLOCK);

    DECLARE @EmployeesBefore TABLE (
        EmployeeID INT NOT NULL PRIMARY KEY,
        UserID INT NOT NULL
    );

    INSERT INTO @EmployeesBefore (EmployeeID, UserID)
    SELECT EmployeeID, UserID
    FROM dbo.Employees WITH (UPDLOCK, HOLDLOCK);

    DECLARE @AdminPermissionsBefore TABLE (
        PermissionName NVARCHAR(100) COLLATE DATABASE_DEFAULT NOT NULL PRIMARY KEY
    );

    INSERT INTO @AdminPermissionsBefore (PermissionName)
    SELECT p.PermissionName
    FROM dbo.Roles AS r
    JOIN dbo.RolePermissions AS rp ON rp.RoleID = r.RoleID
    JOIN dbo.Permissions AS p ON p.PermissionID = rp.PermissionID
    WHERE UPPER(LTRIM(RTRIM(r.RoleName))) COLLATE DATABASE_DEFAULT = N'ADMIN';

    DECLARE @UnmanagedPermissionsBefore TABLE (
        RoleID INT NOT NULL,
        PermissionName NVARCHAR(100) COLLATE DATABASE_DEFAULT NOT NULL,
        PRIMARY KEY (RoleID, PermissionName)
    );

    INSERT INTO @UnmanagedPermissionsBefore (RoleID, PermissionName)
    SELECT r.RoleID, p.PermissionName
    FROM dbo.Roles AS r
    JOIN dbo.RolePermissions AS rp ON rp.RoleID = r.RoleID
    JOIN dbo.Permissions AS p ON p.PermissionID = rp.PermissionID
    WHERE UPPER(LTRIM(RTRIM(r.RoleName))) COLLATE DATABASE_DEFAULT
        NOT IN (N'ADMIN', N'CUSTOMER', N'AUDITOR');

    DECLARE @ForeignKeysBefore TABLE (
        ForeignKeyName SYSNAME COLLATE DATABASE_DEFAULT NOT NULL,
        SourceSchema SYSNAME COLLATE DATABASE_DEFAULT NOT NULL,
        SourceTable SYSNAME COLLATE DATABASE_DEFAULT NOT NULL,
        SourceColumn SYSNAME COLLATE DATABASE_DEFAULT NOT NULL,
        TargetSchema SYSNAME COLLATE DATABASE_DEFAULT NOT NULL,
        TargetTable SYSNAME COLLATE DATABASE_DEFAULT NOT NULL,
        TargetColumn SYSNAME COLLATE DATABASE_DEFAULT NOT NULL,
        ConstraintColumnId INT NOT NULL,
        DeleteAction NVARCHAR(60) COLLATE DATABASE_DEFAULT NOT NULL,
        UpdateAction NVARCHAR(60) COLLATE DATABASE_DEFAULT NOT NULL,
        IsDisabled BIT NOT NULL,
        IsNotTrusted BIT NOT NULL,
        PRIMARY KEY (
            SourceSchema,
            SourceTable,
            ForeignKeyName,
            ConstraintColumnId
        )
    );

    INSERT INTO @ForeignKeysBefore (
        ForeignKeyName, SourceSchema, SourceTable, SourceColumn,
        TargetSchema, TargetTable, TargetColumn, ConstraintColumnId,
        DeleteAction, UpdateAction, IsDisabled, IsNotTrusted
    )
    SELECT
        fk.name,
        sourceSchema.name,
        sourceTable.name,
        sourceColumn.name,
        targetSchema.name,
        targetTable.name,
        targetColumn.name,
        fkc.constraint_column_id,
        fk.delete_referential_action_desc,
        fk.update_referential_action_desc,
        fk.is_disabled,
        fk.is_not_trusted
    FROM sys.foreign_keys AS fk
    JOIN sys.foreign_key_columns AS fkc
        ON fkc.constraint_object_id = fk.object_id
    JOIN sys.tables AS sourceTable
        ON sourceTable.object_id = fkc.parent_object_id
    JOIN sys.schemas AS sourceSchema
        ON sourceSchema.schema_id = sourceTable.schema_id
    JOIN sys.columns AS sourceColumn
        ON sourceColumn.object_id = fkc.parent_object_id
       AND sourceColumn.column_id = fkc.parent_column_id
    JOIN sys.tables AS targetTable
        ON targetTable.object_id = fkc.referenced_object_id
    JOIN sys.schemas AS targetSchema
        ON targetSchema.schema_id = targetTable.schema_id
    JOIN sys.columns AS targetColumn
        ON targetColumn.object_id = fkc.referenced_object_id
       AND targetColumn.column_id = fkc.referenced_column_id;

    DECLARE @CustomerTarget TABLE (
        PermissionName NVARCHAR(100) COLLATE DATABASE_DEFAULT NOT NULL PRIMARY KEY
    );

    INSERT INTO @CustomerTarget (PermissionName)
    VALUES
        (N'ViewAccounts'), (N'CreateAccount'), (N'MakeDeposit'),
        (N'MakeWithdrawal'), (N'MakeTransfer'), (N'ViewTransactions'),
        (N'ManageBeneficiaries');

    DECLARE @AuditorTarget TABLE (
        PermissionName NVARCHAR(100) COLLATE DATABASE_DEFAULT NOT NULL PRIMARY KEY
    );

    INSERT INTO @AuditorTarget (PermissionName)
    VALUES
        (N'ViewAccounts'), (N'ViewTransactions'), (N'ViewAuditLogs');

    DECLARE @RoleKeyRowsUpdated INT;

    EXEC sys.sp_executesql
        N'ALTER TABLE dbo.Roles ADD RoleKey NVARCHAR(20) NULL;';

    EXEC sys.sp_executesql
        N'CREATE UNIQUE NONCLUSTERED INDEX UX_Roles_RoleKey_NonNull
          ON dbo.Roles (RoleKey)
          WHERE RoleKey IS NOT NULL;';

    EXEC sys.sp_executesql
        N'
        UPDATE dbo.Roles
        SET RoleKey =
            CASE UPPER(LTRIM(RTRIM(RoleName)))
                WHEN N''ADMIN'' THEN N''ADMIN''
                WHEN N''CUSTOMER'' THEN N''CUSTOMER''
                WHEN N''AUDITOR'' THEN N''AUDITOR''
            END
        WHERE UPPER(LTRIM(RTRIM(RoleName)))
            IN (N''ADMIN'', N''CUSTOMER'', N''AUDITOR'');

        SET @RowsUpdated = @@ROWCOUNT;
        ',
        N'@RowsUpdated INT OUTPUT',
        @RowsUpdated = @RoleKeyRowsUpdated OUTPUT;

    IF @RoleKeyRowsUpdated <> 3
        THROW 51010, 'RoleKey backfill did not update exactly the three canonical roles.', 1;

    DELETE rp
    FROM dbo.RolePermissions AS rp
    JOIN dbo.Roles AS r ON r.RoleID = rp.RoleID
    WHERE UPPER(LTRIM(RTRIM(r.RoleName))) COLLATE DATABASE_DEFAULT = N'CUSTOMER'
      AND NOT EXISTS (
          SELECT 1
          FROM @CustomerTarget AS target
          JOIN dbo.Permissions AS p
            ON UPPER(LTRIM(RTRIM(p.PermissionName))) COLLATE DATABASE_DEFAULT
             = UPPER(target.PermissionName) COLLATE DATABASE_DEFAULT
          WHERE p.PermissionID = rp.PermissionID
      );

    INSERT INTO dbo.RolePermissions (RoleID, PermissionID)
    SELECT r.RoleID, p.PermissionID
    FROM dbo.Roles AS r
    CROSS JOIN @CustomerTarget AS target
    JOIN dbo.Permissions AS p
      ON UPPER(LTRIM(RTRIM(p.PermissionName))) COLLATE DATABASE_DEFAULT
       = UPPER(target.PermissionName) COLLATE DATABASE_DEFAULT
    WHERE UPPER(LTRIM(RTRIM(r.RoleName))) COLLATE DATABASE_DEFAULT = N'CUSTOMER'
      AND NOT EXISTS (
          SELECT 1
          FROM dbo.RolePermissions AS rp
          WHERE rp.RoleID = r.RoleID
            AND rp.PermissionID = p.PermissionID
      );

    DELETE rp
    FROM dbo.RolePermissions AS rp
    JOIN dbo.Roles AS r ON r.RoleID = rp.RoleID
    WHERE UPPER(LTRIM(RTRIM(r.RoleName))) COLLATE DATABASE_DEFAULT = N'AUDITOR'
      AND NOT EXISTS (
          SELECT 1
          FROM @AuditorTarget AS target
          JOIN dbo.Permissions AS p
            ON UPPER(LTRIM(RTRIM(p.PermissionName))) COLLATE DATABASE_DEFAULT
             = UPPER(target.PermissionName) COLLATE DATABASE_DEFAULT
          WHERE p.PermissionID = rp.PermissionID
      );

    INSERT INTO dbo.RolePermissions (RoleID, PermissionID)
    SELECT r.RoleID, p.PermissionID
    FROM dbo.Roles AS r
    CROSS JOIN @AuditorTarget AS target
    JOIN dbo.Permissions AS p
      ON UPPER(LTRIM(RTRIM(p.PermissionName))) COLLATE DATABASE_DEFAULT
       = UPPER(target.PermissionName) COLLATE DATABASE_DEFAULT
    WHERE UPPER(LTRIM(RTRIM(r.RoleName))) COLLATE DATABASE_DEFAULT = N'AUDITOR'
      AND NOT EXISTS (
          SELECT 1
          FROM dbo.RolePermissions AS rp
          WHERE rp.RoleID = r.RoleID
            AND rp.PermissionID = p.PermissionID
      );

    DECLARE @InvalidRoleKeyCount INT;

    EXEC sys.sp_executesql
        N'
        SELECT @InvalidCount = COUNT(*)
        FROM dbo.Roles
        WHERE
            (
                UPPER(LTRIM(RTRIM(RoleName))) = N''ADMIN''
                AND (RoleKey IS NULL OR RoleKey <> N''ADMIN'')
            )
            OR (
                UPPER(LTRIM(RTRIM(RoleName))) = N''CUSTOMER''
                AND (RoleKey IS NULL OR RoleKey <> N''CUSTOMER'')
            )
            OR (
                UPPER(LTRIM(RTRIM(RoleName))) = N''AUDITOR''
                AND (RoleKey IS NULL OR RoleKey <> N''AUDITOR'')
            )
            OR (
                UPPER(LTRIM(RTRIM(RoleName))) NOT IN
                    (N''ADMIN'', N''CUSTOMER'', N''AUDITOR'')
                AND RoleKey IS NOT NULL
            );
        ',
        N'@InvalidCount INT OUTPUT',
        @InvalidCount = @InvalidRoleKeyCount OUTPUT;

    IF @InvalidRoleKeyCount <> 0
        THROW 51011, 'RoleKey postcondition failed.', 1;

    IF (
        SELECT COUNT_BIG(*)
        FROM dbo.RolePermissions AS rp
        JOIN dbo.Roles AS r ON r.RoleID = rp.RoleID
        WHERE UPPER(LTRIM(RTRIM(r.RoleName))) COLLATE DATABASE_DEFAULT = N'CUSTOMER'
    ) <> 7

    OR EXISTS (
        SELECT
            UPPER(LTRIM(RTRIM(p.PermissionName))) COLLATE DATABASE_DEFAULT
        FROM dbo.RolePermissions AS rp
        JOIN dbo.Roles AS r ON r.RoleID = rp.RoleID
        JOIN dbo.Permissions AS p ON p.PermissionID = rp.PermissionID
        WHERE UPPER(LTRIM(RTRIM(r.RoleName))) COLLATE DATABASE_DEFAULT = N'CUSTOMER'

        EXCEPT

        SELECT UPPER(PermissionName) COLLATE DATABASE_DEFAULT
        FROM @CustomerTarget
    )

    OR EXISTS (
        SELECT UPPER(PermissionName) COLLATE DATABASE_DEFAULT
        FROM @CustomerTarget

        EXCEPT

        SELECT
            UPPER(LTRIM(RTRIM(p.PermissionName))) COLLATE DATABASE_DEFAULT
        FROM dbo.RolePermissions AS rp
        JOIN dbo.Roles AS r ON r.RoleID = rp.RoleID
        JOIN dbo.Permissions AS p ON p.PermissionID = rp.PermissionID
        WHERE UPPER(LTRIM(RTRIM(r.RoleName))) COLLATE DATABASE_DEFAULT = N'CUSTOMER'
    )

    OR (
        SELECT COUNT_BIG(*)
        FROM dbo.RolePermissions AS rp
        JOIN dbo.Roles AS r ON r.RoleID = rp.RoleID
        WHERE UPPER(LTRIM(RTRIM(r.RoleName))) COLLATE DATABASE_DEFAULT = N'AUDITOR'
    ) <> 3

    OR EXISTS (
        SELECT
            UPPER(LTRIM(RTRIM(p.PermissionName))) COLLATE DATABASE_DEFAULT
        FROM dbo.RolePermissions AS rp
        JOIN dbo.Roles AS r ON r.RoleID = rp.RoleID
        JOIN dbo.Permissions AS p ON p.PermissionID = rp.PermissionID
        WHERE UPPER(LTRIM(RTRIM(r.RoleName))) COLLATE DATABASE_DEFAULT = N'AUDITOR'

        EXCEPT

        SELECT UPPER(PermissionName) COLLATE DATABASE_DEFAULT
        FROM @AuditorTarget
    )

    OR EXISTS (
        SELECT UPPER(PermissionName) COLLATE DATABASE_DEFAULT
        FROM @AuditorTarget

        EXCEPT

        SELECT
            UPPER(LTRIM(RTRIM(p.PermissionName))) COLLATE DATABASE_DEFAULT
        FROM dbo.RolePermissions AS rp
        JOIN dbo.Roles AS r ON r.RoleID = rp.RoleID
        JOIN dbo.Permissions AS p ON p.PermissionID = rp.PermissionID
        WHERE UPPER(LTRIM(RTRIM(r.RoleName))) COLLATE DATABASE_DEFAULT = N'AUDITOR'
    )
        THROW 51012, 'Customer or Auditor permission postcondition failed.', 1;

    IF EXISTS (
        SELECT PermissionName COLLATE DATABASE_DEFAULT
        FROM @AdminPermissionsBefore

        EXCEPT

        SELECT p.PermissionName COLLATE DATABASE_DEFAULT
        FROM dbo.Roles AS r
        JOIN dbo.RolePermissions AS rp ON rp.RoleID = r.RoleID
        JOIN dbo.Permissions AS p ON p.PermissionID = rp.PermissionID
        WHERE UPPER(LTRIM(RTRIM(r.RoleName))) COLLATE DATABASE_DEFAULT = N'ADMIN'
    )
    OR EXISTS (
        SELECT p.PermissionName COLLATE DATABASE_DEFAULT
        FROM dbo.Roles AS r
        JOIN dbo.RolePermissions AS rp ON rp.RoleID = r.RoleID
        JOIN dbo.Permissions AS p ON p.PermissionID = rp.PermissionID
        WHERE UPPER(LTRIM(RTRIM(r.RoleName))) COLLATE DATABASE_DEFAULT = N'ADMIN'

        EXCEPT

        SELECT PermissionName COLLATE DATABASE_DEFAULT
        FROM @AdminPermissionsBefore
    )
        THROW 51013, 'Admin permission assignments changed unexpectedly.', 1;

    IF EXISTS (
        SELECT
            RoleID,
            PermissionName COLLATE DATABASE_DEFAULT
        FROM @UnmanagedPermissionsBefore

        EXCEPT

        SELECT
            r.RoleID,
            p.PermissionName COLLATE DATABASE_DEFAULT
        FROM dbo.Roles AS r
        JOIN dbo.RolePermissions AS rp ON rp.RoleID = r.RoleID
        JOIN dbo.Permissions AS p ON p.PermissionID = rp.PermissionID
        WHERE UPPER(LTRIM(RTRIM(r.RoleName))) COLLATE DATABASE_DEFAULT
            NOT IN (N'ADMIN', N'CUSTOMER', N'AUDITOR')
    )
    OR EXISTS (
        SELECT
            r.RoleID,
            p.PermissionName COLLATE DATABASE_DEFAULT
        FROM dbo.Roles AS r
        JOIN dbo.RolePermissions AS rp ON rp.RoleID = r.RoleID
        JOIN dbo.Permissions AS p ON p.PermissionID = rp.PermissionID
        WHERE UPPER(LTRIM(RTRIM(r.RoleName))) COLLATE DATABASE_DEFAULT
            NOT IN (N'ADMIN', N'CUSTOMER', N'AUDITOR')

        EXCEPT

        SELECT
            RoleID,
            PermissionName COLLATE DATABASE_DEFAULT
        FROM @UnmanagedPermissionsBefore
    )
        THROW 51014, 'Employee or custom-role permission assignments changed unexpectedly.', 1;

    IF EXISTS (
        SELECT
            RoleID,
            RoleName COLLATE DATABASE_DEFAULT
        FROM @RolesBefore

        EXCEPT

        SELECT
            RoleID,
            RoleName COLLATE DATABASE_DEFAULT
        FROM dbo.Roles
    )
    OR EXISTS (
        SELECT
            RoleID,
            RoleName COLLATE DATABASE_DEFAULT
        FROM dbo.Roles

        EXCEPT

        SELECT
            RoleID,
            RoleName COLLATE DATABASE_DEFAULT
        FROM @RolesBefore
    )
        THROW 51015, 'Role rows changed unexpectedly.', 1;

    IF EXISTS (
        SELECT UserID, RoleID
        FROM @UsersBefore

        EXCEPT

        SELECT UserID, RoleID
        FROM dbo.Users
    )
    OR EXISTS (
        SELECT UserID, RoleID
        FROM dbo.Users

        EXCEPT

        SELECT UserID, RoleID
        FROM @UsersBefore
    )
        THROW 51016, 'User-to-role assignments changed unexpectedly.', 1;

    IF EXISTS (
        SELECT EmployeeID, UserID
        FROM @EmployeesBefore

        EXCEPT

        SELECT EmployeeID, UserID
        FROM dbo.Employees
    )
    OR EXISTS (
        SELECT EmployeeID, UserID
        FROM dbo.Employees

        EXCEPT

        SELECT EmployeeID, UserID
        FROM @EmployeesBefore
    )
        THROW 51017, 'Employee rows or user relationships changed unexpectedly.', 1;

    IF EXISTS (
        SELECT
            ForeignKeyName COLLATE DATABASE_DEFAULT,
            SourceSchema COLLATE DATABASE_DEFAULT,
            SourceTable COLLATE DATABASE_DEFAULT,
            SourceColumn COLLATE DATABASE_DEFAULT,
            TargetSchema COLLATE DATABASE_DEFAULT,
            TargetTable COLLATE DATABASE_DEFAULT,
            TargetColumn COLLATE DATABASE_DEFAULT,
            ConstraintColumnId,
            DeleteAction COLLATE DATABASE_DEFAULT,
            UpdateAction COLLATE DATABASE_DEFAULT,
            IsDisabled,
            IsNotTrusted
        FROM @ForeignKeysBefore

        EXCEPT

        SELECT
            fk.name COLLATE DATABASE_DEFAULT,
            sourceSchema.name COLLATE DATABASE_DEFAULT,
            sourceTable.name COLLATE DATABASE_DEFAULT,
            sourceColumn.name COLLATE DATABASE_DEFAULT,
            targetSchema.name COLLATE DATABASE_DEFAULT,
            targetTable.name COLLATE DATABASE_DEFAULT,
            targetColumn.name COLLATE DATABASE_DEFAULT,
            fkc.constraint_column_id,
            fk.delete_referential_action_desc COLLATE DATABASE_DEFAULT,
            fk.update_referential_action_desc COLLATE DATABASE_DEFAULT,
            fk.is_disabled,
            fk.is_not_trusted
        FROM sys.foreign_keys AS fk
        JOIN sys.foreign_key_columns AS fkc
            ON fkc.constraint_object_id = fk.object_id
        JOIN sys.tables AS sourceTable
            ON sourceTable.object_id = fkc.parent_object_id
        JOIN sys.schemas AS sourceSchema
            ON sourceSchema.schema_id = sourceTable.schema_id
        JOIN sys.columns AS sourceColumn
            ON sourceColumn.object_id = fkc.parent_object_id
           AND sourceColumn.column_id = fkc.parent_column_id
        JOIN sys.tables AS targetTable
            ON targetTable.object_id = fkc.referenced_object_id
        JOIN sys.schemas AS targetSchema
            ON targetSchema.schema_id = targetTable.schema_id
        JOIN sys.columns AS targetColumn
            ON targetColumn.object_id = fkc.referenced_object_id
           AND targetColumn.column_id = fkc.referenced_column_id
    )
    OR EXISTS (
        SELECT
            fk.name COLLATE DATABASE_DEFAULT,
            sourceSchema.name COLLATE DATABASE_DEFAULT,
            sourceTable.name COLLATE DATABASE_DEFAULT,
            sourceColumn.name COLLATE DATABASE_DEFAULT,
            targetSchema.name COLLATE DATABASE_DEFAULT,
            targetTable.name COLLATE DATABASE_DEFAULT,
            targetColumn.name COLLATE DATABASE_DEFAULT,
            fkc.constraint_column_id,
            fk.delete_referential_action_desc COLLATE DATABASE_DEFAULT,
            fk.update_referential_action_desc COLLATE DATABASE_DEFAULT,
            fk.is_disabled,
            fk.is_not_trusted
        FROM sys.foreign_keys AS fk
        JOIN sys.foreign_key_columns AS fkc
            ON fkc.constraint_object_id = fk.object_id
        JOIN sys.tables AS sourceTable
            ON sourceTable.object_id = fkc.parent_object_id
        JOIN sys.schemas AS sourceSchema
            ON sourceSchema.schema_id = sourceTable.schema_id
        JOIN sys.columns AS sourceColumn
            ON sourceColumn.object_id = fkc.parent_object_id
           AND sourceColumn.column_id = fkc.parent_column_id
        JOIN sys.tables AS targetTable
            ON targetTable.object_id = fkc.referenced_object_id
        JOIN sys.schemas AS targetSchema
            ON targetSchema.schema_id = targetTable.schema_id
        JOIN sys.columns AS targetColumn
            ON targetColumn.object_id = fkc.referenced_object_id
           AND targetColumn.column_id = fkc.referenced_column_id

        EXCEPT

        SELECT
            ForeignKeyName COLLATE DATABASE_DEFAULT,
            SourceSchema COLLATE DATABASE_DEFAULT,
            SourceTable COLLATE DATABASE_DEFAULT,
            SourceColumn COLLATE DATABASE_DEFAULT,
            TargetSchema COLLATE DATABASE_DEFAULT,
            TargetTable COLLATE DATABASE_DEFAULT,
            TargetColumn COLLATE DATABASE_DEFAULT,
            ConstraintColumnId,
            DeleteAction COLLATE DATABASE_DEFAULT,
            UpdateAction COLLATE DATABASE_DEFAULT,
            IsDisabled,
            IsNotTrusted
        FROM @ForeignKeysBefore
    )
        THROW 51020, 'Foreign-key relationships or trust state changed unexpectedly.', 1;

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