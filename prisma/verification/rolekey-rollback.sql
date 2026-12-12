/*
  Roll back only the RoleKey migration.
  Expected pre-migration inventory is asserted before any change. Customer and
  Auditor are restored to their reviewed previous sets; all other rows remain
  untouched. Run as one SSMS batch.
*/
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;

BEGIN TRY
    BEGIN TRANSACTION;

    IF COL_LENGTH(N'dbo.Roles', N'RoleKey') IS NULL
        THROW 51300, 'Rollback stopped: dbo.Roles.RoleKey does not exist.', 1;
    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.Roles') AND name=N'UX_Roles_RoleKey_NonNull' AND is_unique=1 AND has_filter=1)
        THROW 51301, 'Rollback stopped: expected filtered RoleKey index is missing or different.', 1;

    IF (SELECT COUNT_BIG(*) FROM dbo.Roles WHERE RoleKey IN (N'ADMIN',N'CUSTOMER',N'AUDITOR')) <> 3
       OR EXISTS (SELECT 1 FROM dbo.Roles WHERE RoleKey IS NOT NULL AND RoleKey NOT IN (N'ADMIN',N'CUSTOMER',N'AUDITOR'))
        THROW 51302, 'Rollback stopped: canonical RoleKey assignments differ from the migrated state.', 1;

    DECLARE @ExpectedAfter TABLE (RoleKey NVARCHAR(20) NOT NULL, PermissionName NVARCHAR(100) NOT NULL, PRIMARY KEY(RoleKey, PermissionName));
    INSERT INTO @ExpectedAfter VALUES
      (N'ADMIN',N'ViewAccounts'),(N'ADMIN',N'CreateAccount'),(N'ADMIN',N'UpdateAccount'),(N'ADMIN',N'FreezeAccount'),(N'ADMIN',N'ViewTransactions'),(N'ADMIN',N'MakeDeposit'),(N'ADMIN',N'MakeWithdrawal'),(N'ADMIN',N'MakeTransfer'),(N'ADMIN',N'ManageUsers'),(N'ADMIN',N'ManageEmployees'),(N'ADMIN',N'ViewAuditLogs'),(N'ADMIN',N'ManageBeneficiaries'),(N'ADMIN',N'ManageAccountTypes'),(N'ADMIN',N'CloseAccount'),(N'ADMIN',N'ManageRoles'),
      (N'CUSTOMER',N'ViewAccounts'),(N'CUSTOMER',N'CreateAccount'),(N'CUSTOMER',N'MakeDeposit'),(N'CUSTOMER',N'MakeWithdrawal'),(N'CUSTOMER',N'MakeTransfer'),(N'CUSTOMER',N'ViewTransactions'),(N'CUSTOMER',N'ManageBeneficiaries'),
      (N'AUDITOR',N'ViewAccounts'),(N'AUDITOR',N'ViewTransactions'),(N'AUDITOR',N'ViewAuditLogs');

    IF EXISTS (
        SELECT r.RoleKey, p.PermissionName FROM dbo.Roles r JOIN dbo.RolePermissions rp ON rp.RoleID=r.RoleID JOIN dbo.Permissions p ON p.PermissionID=rp.PermissionID WHERE r.RoleKey IN (N'ADMIN',N'CUSTOMER',N'AUDITOR')
        EXCEPT SELECT RoleKey, PermissionName FROM @ExpectedAfter
    ) OR EXISTS (
        SELECT RoleKey, PermissionName FROM @ExpectedAfter
        EXCEPT SELECT r.RoleKey, p.PermissionName FROM dbo.Roles r JOIN dbo.RolePermissions rp ON rp.RoleID=r.RoleID JOIN dbo.Permissions p ON p.PermissionID=rp.PermissionID WHERE r.RoleKey IN (N'ADMIN',N'CUSTOMER',N'AUDITOR')
    )
        THROW 51303, 'Rollback stopped: current canonical permission assignments do not match the reviewed migrated state.', 1;

    DECLARE @CustomerBefore TABLE (PermissionName NVARCHAR(100) NOT NULL PRIMARY KEY);
    INSERT INTO @CustomerBefore VALUES (N'MakeDeposit'),(N'MakeTransfer'),(N'MakeWithdrawal'),(N'ManageBeneficiaries'),(N'ViewAccounts'),(N'ViewTransactions');
    DECLARE @AuditorBefore TABLE (PermissionName NVARCHAR(100) NOT NULL PRIMARY KEY);
    INSERT INTO @AuditorBefore VALUES (N'CreateAccount'),(N'ViewAccounts');

    DELETE rp FROM dbo.RolePermissions rp JOIN dbo.Roles r ON r.RoleID=rp.RoleID
    WHERE r.RoleKey=N'CUSTOMER' AND NOT EXISTS (
        SELECT 1 FROM @CustomerBefore expected JOIN dbo.Permissions p ON p.PermissionName=expected.PermissionName WHERE p.PermissionID=rp.PermissionID
    );
    INSERT INTO dbo.RolePermissions(RoleID, PermissionID)
    SELECT r.RoleID,p.PermissionID FROM dbo.Roles r CROSS JOIN @CustomerBefore expected JOIN dbo.Permissions p ON p.PermissionName=expected.PermissionName
    WHERE r.RoleKey=N'CUSTOMER' AND NOT EXISTS (SELECT 1 FROM dbo.RolePermissions rp WHERE rp.RoleID=r.RoleID AND rp.PermissionID=p.PermissionID);

    DELETE rp FROM dbo.RolePermissions rp JOIN dbo.Roles r ON r.RoleID=rp.RoleID
    WHERE r.RoleKey=N'AUDITOR' AND NOT EXISTS (
        SELECT 1 FROM @AuditorBefore expected JOIN dbo.Permissions p ON p.PermissionName=expected.PermissionName WHERE p.PermissionID=rp.PermissionID
    );
    INSERT INTO dbo.RolePermissions(RoleID, PermissionID)
    SELECT r.RoleID,p.PermissionID FROM dbo.Roles r CROSS JOIN @AuditorBefore expected JOIN dbo.Permissions p ON p.PermissionName=expected.PermissionName
    WHERE r.RoleKey=N'AUDITOR' AND NOT EXISTS (SELECT 1 FROM dbo.RolePermissions rp WHERE rp.RoleID=r.RoleID AND rp.PermissionID=p.PermissionID);

    IF EXISTS (
        SELECT expected.PermissionName FROM @CustomerBefore expected JOIN dbo.Roles r ON r.RoleKey=N'CUSTOMER' JOIN dbo.Permissions p ON p.PermissionName=expected.PermissionName
        WHERE NOT EXISTS (SELECT 1 FROM dbo.RolePermissions rp WHERE rp.RoleID=r.RoleID AND rp.PermissionID=p.PermissionID)
    ) OR (SELECT COUNT_BIG(*) FROM dbo.RolePermissions rp JOIN dbo.Roles r ON r.RoleID=rp.RoleID WHERE r.RoleKey=N'CUSTOMER') <> 6
       OR EXISTS (
        SELECT expected.PermissionName FROM @AuditorBefore expected JOIN dbo.Roles r ON r.RoleKey=N'AUDITOR' JOIN dbo.Permissions p ON p.PermissionName=expected.PermissionName
        WHERE NOT EXISTS (SELECT 1 FROM dbo.RolePermissions rp WHERE rp.RoleID=r.RoleID AND rp.PermissionID=p.PermissionID)
    ) OR (SELECT COUNT_BIG(*) FROM dbo.RolePermissions rp JOIN dbo.Roles r ON r.RoleID=rp.RoleID WHERE r.RoleKey=N'AUDITOR') <> 2
        THROW 51304, 'Rollback permission restoration failed.', 1;

    DROP INDEX UX_Roles_RoleKey_NonNull ON dbo.Roles;
    ALTER TABLE dbo.Roles DROP COLUMN RoleKey;

    COMMIT TRANSACTION;
    SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
    SET XACT_ABORT OFF;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
    SET XACT_ABORT OFF;
    THROW;
END CATCH;
