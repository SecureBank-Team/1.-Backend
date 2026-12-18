# SecureBank Backenddd

## Current Progress

- **Shared role policy and application authorization:** Implemented and covered by unit and mocked integration tests. Authentication resolves database role keys and permissions, fails closed for unsupported principals, and does not use role or permission JWT claims.
- **RoleKey migration implementation:** Repository artifacts are prepared. `Roles.RoleKey` is nullable; SQL Server enforces uniqueness for non-NULL values through the custom filtered index `UX_Roles_RoleKey_NonNull`. Admin, Employee, and unmanaged role assignments are guarded for preservation. Employee is preserved in the database but is not an application role: `src/features/roles/role-keys.js` lists it as retired, no operation is granted to it, and login rejects it as an unsupported principal. Customer is reconciled to exactly `ViewAccounts`, `CreateAccount`, `MakeDeposit`, `MakeWithdrawal`, `MakeTransfer`, `ViewTransactions`, and `ManageBeneficiaries`. Auditor is reconciled to exactly `ViewAccounts`, `ViewTransactions`, and `ViewAuditLogs`.
- **Baseline classification and adoption gate: NOT VERIFIED.** `prisma/migrations/0_baseline/migration.sql` is an empty-database initializer. It creates 14 tables, constraints, indexes, and seven trusted SQL Server CHECK constraints; do not execute it against an existing database. `prisma/verification/baseline-equivalence.sql` is strictly read-only and guarded to run only when the current database is `SecureBankDB_MigrationTest`. Its static manifest tests derive every table, column property, identity seed/increment, default name/expression, index/PK/unique name and structure, FK name/endpoints/ordered mapping/actions, and CHECK name/expression from the baseline migration. The SQL comparison checks exact default/index/FK/CHECK names; column type, size, precision, scale, nullability, identity, defaults, computed/sparse/rowguid/generated/hidden/filestream/collation properties; index uniqueness, key order and direction, included columns, physical type, filter, disabled state and PK/unique-constraint flags; FK schema-qualified endpoints, mappings, actions, and enforcement state; CHECK definitions and enforcement state; and unexpected tables, indexes, constraints, and table triggers. Default/CHECK expressions trim outer whitespace and otherwise compare exact binary text. The gate does not read table data or `_prisma_migrations`. **Database equivalence remains NOT VERIFIED until the script is executed manually in SSMS against the intended test copy and a PASS with no mismatches is reviewed.** No SQL has been executed and no database has been changed as part of this review.
- **Equivalence gate limits and review results:** Static review and tests validate the manifest and SQL structure; they do not establish live SQL Server equivalence. No SQL Server instance was contacted and the SQL Server integration tests were skipped because a disposable test target was not configured. The gate does not compare row data/counts, permissions/users, views, stored procedures, functions, sequences, database roles/options, filegroups, statistics, extended properties, or migration history. It checks string column collations against the selected database default but does not assert a particular database collation/version. Outer-whitespace trimming is the only normalization for default and CHECK expressions; an unexpected metadata rendering fails closed and requires investigation.
- **Rollback:** `prisma/verification/rolekey-rollback.sql` transactionally verifies the expected migrated canonical assignments, restores the reviewed prior Customer and Auditor sets, and removes only the RoleKey filtered index and column. It aborts on unexpected canonical permission state.
- **Verification artifacts:** `prisma/verification/rolekey-preflight.sql` checks the adopted baseline history and schema/data prerequisites. `rolekey-postflight.sql` verifies the migrated result. Static tests validate script structure and data scope. SQL Server execution and runtime rollback remain unverified until a disposable SQL Server test copy is available.
- **Database status:** No connection, SQL execution, or database change was made to `SecureBankDB` or `SecureBankDB_MigrationTest`. No `db push`, `migrate dev`, reset, baseline resolution, or migration deployment was run. Application code now requires RoleKey and must not be deployed against the old schema/client.

## Future database runbook (not executed)

Use a restored, isolated test copy first. Preserve a verified backup and confirm the target database name in SSMS before every script. Do not use the baseline initializer on a populated database.

### Test copy

1. In SSMS, select `SecureBankDB_MigrationTest` and execute `prisma/verification/baseline-equivalence.sql`. Its database-name guard must pass. Require `PASS` and review its mismatch result set (there must be none). This is a catalog-only comparison and does not compare table data. Separately review the read-only preflight's permission inventory and the database collation/version requirements. **Database equivalence stays NOT VERIFIED until this manual SSMS review succeeds. Do not adopt the baseline if equivalence reports FAIL or errors.**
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

**Current review checks:** `node --test --test-concurrency=1 test/migrations/rolekey-migration.test.js` passed 10 tests with 9 SQL Server integration tests skipped. `npm test` (configured with serial test-file execution to avoid Windows `spawn UNKNOWN` when the built-in runner launches parallel workers) passed 59 tests, failed 0, and skipped 9 SQL Server integration tests. `node node_modules/prisma/build/index.js validate --schema prisma/schema.prisma` passed. `git diff --check` passed. No SQL Server was contacted; database equivalence remains NOT VERIFIED pending a manual SSMS run against `SecureBankDB_MigrationTest`.

## Security hardening pass (December 2026)

A review of the `security` branch listed fifteen open items. What was done to each, and what was deliberately left as a decision, is recorded here so the next reader does not have to rediscover it.

### Deposits are a simulation and are capped

A deposit credits an account with no payment behind it: there is no provider, no settlement, and no confirmation step. That is a top-up for a demo, not a bank operation, and it is why the customer role keeps `MakeDeposit`. What changed is that it is now bounded: every deposit reserves its amount against `dbo.DailyInflowCounters` (one row per customer per UTC day) with a single conditional `UPDATE`, the same way the daily outflow limit works, and the cap comes from `MAX_DAILY_INFLOW` (default 50,000). Repeating the request no longer creates an unbounded balance.

A real deployment must replace this with a payment-confirmed credit, or drop `MakeDeposit` from `CUSTOMER_DEFAULT_PERMISSIONS` and let only an administrator credit an account. Both are product decisions for the team, not security fixes, so the permission set was left as it was.

### Administrators can credit any account but cannot debit one they do not own

`findAccountForPrincipal` used to hand an administrator any account for a withdrawal or a transfer out, which means one stolen staff session could empty every customer account in a single request. Money may now only leave an account its owner controls; an administrator hitting another user's account gets `403`. Deposits are still allowed to any account, because that is the support top-up path.

The complete fix is maker-checker: a second administrator approves a cross-account payout. That needs an approvals table, a request/approve flow, and a UI, so it is recorded as the follow-up rather than half-built here.

### Rate limits

`/register`, `/login`, `/refresh-token`, `/change-password`, `/forgot-password`, `/reset-password`, the three money endpoints, and `/api` as a whole all carry limits now. Every limiter is in-memory and per instance, so on Vercel a caller can multiply its budget by the number of warm instances. Moving the store to Upstash Redis is the recorded infrastructure fix; it needs the account and the connection string, so it is not in this branch.

### Other changes in this pass

- **Registration no longer reveals whether an address exists.** A taken address answers with the same `201` and the same body as a created one, and the body no longer carries the new user. The caller finds out at sign-in and recovers through password reset. The frontend must stop reading the user object from the register response.
- **Account lockout counts an email and address pair.** Keyed on the email alone, anyone could lock any account out by sending five wrong passwords for it. `dbo.LoginAttempts` gained an `IpAddress` column and a matching index.
- **Password policy** is now 12 characters minimum, checked against a common-password list, and it refuses a password built from the account's own email or name. It lives in `src/features/auth/password-policy.js` and is used by registration, the admin user form, change-password and reset.
- **Transaction history is paginated.** `GET /api/transactions/history` accepts `page` and `limit`, defaults to 100 rows, and never returns more than 100. The response carries `pagination` (`page`, `limit`, `total`, `totalPages`, `hasMore`).
- **Idempotency keys are compared, not just looked up.** The same key with a different account, amount or type now answers `422` instead of returning the first request's result as if the second had happened.
- **The transfer response no longer carries the recipient's internal `AccountID`**, only its account number.
- **`npm audit` runs in CI.** The four remaining high advisories are `deepmerge-ts` and `effect` under `@prisma/config`. `@prisma/client` depends on the Prisma CLI, so they are in production dependencies as well as build-time ones. No 6.x release fixes them; the fix is Prisma 7.10.1 or later, which is a breaking upgrade of the team's stack and therefore a decision rather than a silent change. Because the four would otherwise fail every build, the CI gate is `--audit-level=critical`: a new critical advisory fails the build, and the Prisma 7 upgrade is the recorded follow-up that clears the highs.
- **`.env.example` no longer suggests `sa`.** It documents a least-privilege login with no DDL rights and no `UPDATE`/`DELETE` on `AuditLogs`.

### Migrations added in this pass

Two more migrations join the unapplied list and must run in timestamp order after the existing ones:

1. `20261215000000_daily_inflow_counters` creates `dbo.DailyInflowCounters` and seeds the current UTC day from today's deposits.
2. `20261215010000_login_attempts_ip_address` adds `dbo.LoginAttempts.IpAddress` and its index.

Neither has been executed against a database.

### Merge note

`main` added a second `PasswordResetTokens` migration (`20261214210000_add_password_reset_tokens`) that creates the same table under different column and constraint names. Merging `main` into `security` kept this branch's migration, which the reset code and its tests were written against, and dropped the duplicate; only one of the two can ever run on a database. The team should confirm nothing has applied `main`'s copy.
