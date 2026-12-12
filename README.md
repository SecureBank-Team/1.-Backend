# SecureBank Backend

## Current Progress

- **Shared role policy and application authorization:** Implemented and covered by unit and mocked integration tests. Authentication resolves database role keys and permissions, fails closed for unsupported principals, and does not use role or permission JWT claims.
- **RoleKey migration implementation:** Repository artifacts are prepared. `Roles.RoleKey` is nullable; SQL Server enforces uniqueness for non-NULL values through the custom filtered index `UX_Roles_RoleKey_NonNull`. Admin, Employee, and unmanaged role assignments are guarded for preservation. Customer is reconciled to exactly `ViewAccounts`, `CreateAccount`, `MakeDeposit`, `MakeWithdrawal`, `MakeTransfer`, `ViewTransactions`, and `ManageBeneficiaries`. Auditor is reconciled to exactly `ViewAccounts`, `ViewTransactions`, and `ViewAuditLogs`.
- **Baseline classification and adoption gate:** `prisma/migrations/0_baseline/migration.sql` is an empty-database initializer. It creates 14 tables, constraints, indexes, and seven trusted SQL Server CHECK constraints. It is not an adoption script and must not be executed against an existing database. `prisma/verification/baseline-equivalence.sql` compares the baseline manifest to the selected database's SQL Server catalog, including exact columns/types/nullability/identity/defaults, PK and unique/index definitions, FKs, and all seven CHECK definitions. It reads no application table data and does not access `_prisma_migrations`. **Baseline adoption is prohibited unless this script reports PASS and its output is reviewed for the exact intended database.** Then, and only then, use Prisma's supported `prisma migrate resolve --applied 0_baseline` command. No history rows are inserted by project SQL or tests.
- **Rollback:** `prisma/verification/rolekey-rollback.sql` transactionally verifies the expected migrated canonical assignments, restores the reviewed prior Customer and Auditor sets, and removes only the RoleKey filtered index and column. It aborts on unexpected canonical permission state.
- **Verification artifacts:** `prisma/verification/rolekey-preflight.sql` checks the adopted baseline history and schema/data prerequisites. `rolekey-postflight.sql` verifies the migrated result. Static tests validate script structure and data scope. SQL Server execution and runtime rollback remain unverified until a disposable SQL Server test copy is available.
- **Database status:** No connection, SQL execution, or database change was made to `SecureBankDB` or `SecureBankDB_MigrationTest`. No `db push`, `migrate dev`, reset, baseline resolution, or migration deployment was run. Application code now requires RoleKey and must not be deployed against the old schema/client.

## Future database runbook (not executed)

Use a restored, isolated test copy first. Preserve a verified backup and confirm the target database name in SSMS before every script. Do not use the baseline initializer on a populated database.

### Test copy

1. In SSMS, select `SecureBankDB_MigrationTest` and execute `prisma/verification/baseline-equivalence.sql`. Require `PASS` and review its mismatch result set (there must be none). This is a catalog-only comparison and does not compare table data. Separately review the read-only preflight's permission inventory and the database collation/version requirements. **Do not adopt the baseline if equivalence reports FAIL or errors.**
2. Against that verified test copy only, run `npx prisma migrate resolve --schema prisma/schema.prisma --applied 0_baseline` with `DATABASE_URL` explicitly set to the test copy. This uses Prisma's migration-resolution workflow and records the baseline without executing its CREATE TABLE statements.
3. In SSMS, execute `prisma/verification/rolekey-preflight.sql` against the test copy; require success.
4. In SSMS, execute `prisma/migrations/20261212000000_role_key_and_permissions/migration.sql` against the test copy as one batch; require success.
5. In SSMS, execute `prisma/verification/rolekey-postflight.sql`; review the emitted snapshots and require every assertion to pass. Exercise `prisma/verification/rolekey-rollback.sql` on a separate restored test copy, then verify the prior Customer/Auditor assignments and absence of RoleKey/index.
6. Since the migration SQL was applied manually in SSMS, after postflight succeeds record that exact migration with `npx prisma migrate resolve --schema prisma/schema.prisma --applied 20261212000000_role_key_and_permissions` using the test-copy `DATABASE_URL`. Confirm `prisma migrate status` reports the expected history. Never insert history rows directly.

### Production (only after successful test-copy verification)

1. Take and verify a restorable production backup; in SSMS select `SecureBankDB`, execute `prisma/verification/baseline-equivalence.sql`, require `PASS`, and review the result. Separately run/review the preflight inventory gates. **Do not adopt the baseline unless equivalence passes on production itself.**
2. With `DATABASE_URL` explicitly set to `SecureBankDB`, run `npx prisma migrate resolve --schema prisma/schema.prisma --applied 0_baseline`. This is the supported adoption step; do not execute `0_baseline/migration.sql` in SSMS.
3. In SSMS, run `prisma/verification/rolekey-preflight.sql` against `SecureBankDB` and require success.
4. Apply the RoleKey change with `npx prisma migrate deploy --schema prisma/schema.prisma` using the production `DATABASE_URL`. This executes the checked-in migration transactionally and lets Prisma record it. Do not also run its SQL manually.
5. In SSMS, run `prisma/verification/rolekey-postflight.sql`; require success and review all snapshots before application rollout.

If rollback is required, stop application rollout, restore/verify the backup plan, and execute `prisma/verification/rolekey-rollback.sql` in SSMS as one batch. Since this is a manual rollback, reconcile Prisma migration status using supported `migrate resolve --rolled-back 20261212000000_role_key_and_permissions` only after confirming the rollback completed and reviewing migration status. Never edit `_prisma_migrations` directly.

## Checks

Run `npm test`, `npx --no-install prisma validate --schema prisma/schema.prisma`, and `git diff --check`. SQL Server tests are opt-in with `ROLEKEY_SQLSERVER_TESTS=1` and a confirmed disposable local SQL Server target; they were not run as part of repository-only work.
