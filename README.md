# 1.-Backend
SecureBank-Backend
GitDoc test

## Current Progress

- **Shared role policy:** Closed and verified by the policy unit tests.
- **Authentication integration:** Implemented and verified by mocked authentication tests. Requests resolve the current canonical role key and assigned permission names from database records; unknown, unsupported, inactive, ambiguous, and lookup-failure cases fail closed. Access tokens no longer carry role or permission claims. Registration resolves the Customer role by normalized name.
- **Database dependency (not completed):** `Roles.RoleKey` is not present in the current Prisma schema. The RoleKey schema/data migration and Prisma client regeneration remain a separate approved task. The authentication implementation must not be deployed against the old schema/client; the RoleKey lookup will fail closed until that dependency is completed.
- **Deployment order:** Complete and verify the separately approved RoleKey migration, regenerate the Prisma client, then deploy the authentication code. Do not treat this application change as completion of the database migration.
- **Verification:** `node --test` passes 26 tests; `git diff --check` is required for the final change review.
