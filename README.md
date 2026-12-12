# 1.-Backend
SecureBank-Backend
GitDoc test

## Current Progress

- **Shared role policy:** Closed and verified by the policy unit tests.
- **Authentication integration:** **Done for application code and mocked tests.** Requests, login, and refresh resolve the current canonical role key and assigned permission names from database records; unknown, unsupported, inactive, ambiguous, and lookup-failure cases fail closed. Access tokens no longer carry role or permission claims. Registration resolves the Customer role by normalized name.
- **Authorization integration:** **Done for application code and isolated mocked tests.** Application routes and services use the shared ADMIN/CUSTOMER/AUDITOR policy. Customer account, transaction, and beneficiary queries are owner-scoped; Auditor reads are restricted to account, transaction, and audit-log list/detail operations; role mutations are disabled; Notifications are Admin-only; and Employee has no application authorization/module. External beneficiary account numbers remain supported. Refresh-token repository rotation and revocation have isolated mocked transaction tests.
- **Database dependency (not completed):** `Roles.RoleKey` is not present in the current Prisma schema. The RoleKey schema/data migration and Prisma client regeneration remain a separate approved task. The authentication implementation must not be deployed against the old schema/client; the RoleKey lookup will fail closed until that dependency is completed.
- **Deployment order:** Complete and verify the separately approved RoleKey migration, regenerate the Prisma client, then deploy the authentication code. Do not treat this application change as completion of the database migration.
- **Verification:** `node --test` passes 41 tests; `git diff --check` passes. Repository-wide search found no RoleID-based authorization decisions; remaining RoleID references are compatibility fields, presence checks, or database foreign keys/resource identifiers.
