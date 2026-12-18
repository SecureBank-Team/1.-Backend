const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// The migrations that have never been executed against a database get what
// offline checking they can: they must exist in order, be guarded and
// transactional, and describe exactly the objects the Prisma schema declares.
// Anything beyond that needs a real SQL Server, which is why these assertions
// are about structure and naming and never claim the SQL applies cleanly.
const repoRoot = path.join(__dirname, "..", "..");
const migrationsDir = path.join(repoRoot, "prisma", "migrations");
const schema = fs.readFileSync(path.join(repoRoot, "prisma", "schema.prisma"), "utf8");

const readMigration = (name) => fs.readFileSync(path.join(migrationsDir, name, "migration.sql"), "utf8");

const UNAPPLIED = [
    "20261212010000_transaction_idempotency_key",
    "20261212020000_password_reset_tokens",
    "20261212030000_daily_outflow_counters",
    "20261214000000_login_attempts_lockout_index",
    "20261215000000_daily_inflow_counters",
    "20261215010000_login_attempts_ip_address"
];

test("the unapplied migrations exist and are ordered after the baseline and RoleKey work", () => {
    const directories = fs.readdirSync(migrationsDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort();

    const firstUnapplied = directories.indexOf(UNAPPLIED[0]);

    assert.ok(firstUnapplied > directories.indexOf("0_baseline"));
    assert.ok(firstUnapplied > directories.indexOf("20261212000000_role_key_and_permissions"));

    for (const name of UNAPPLIED) {
        assert.ok(directories.includes(name), `${name} is missing`);
        assert.ok(fs.existsSync(path.join(migrationsDir, name, "migration.sql")), `${name} has no migration.sql`);
    }

    // Timestamp prefixes decide apply order, so they have to sort the same way.
    assert.deepEqual([...UNAPPLIED].sort(), UNAPPLIED);
});

test("every unapplied migration is guarded and transactional", () => {
    for (const name of UNAPPLIED) {
        const sql = readMigration(name);

        assert.match(sql, /SET XACT_ABORT ON/, `${name} does not set XACT_ABORT ON`);
        assert.match(sql, /BEGIN TRY[\s\S]*BEGIN TRANSACTION/, `${name} does not open a transaction`);
        assert.match(sql, /COMMIT TRANSACTION/, `${name} does not commit`);
        assert.match(sql, /BEGIN CATCH[\s\S]*ROLLBACK TRANSACTION/, `${name} does not roll back on failure`);
        assert.match(sql, /THROW \d{5},/, `${name} has no precondition guard`);
        assert.equal(sql.includes("DROP TABLE"), false, `${name} drops a table`);
    }
});

test("the idempotency migration matches the schema column and filter", () => {
    const sql = readMigration("20261212010000_transaction_idempotency_key");

    assert.match(schema, /IdempotencyKey\s+String\?\s+@db\.VarChar\(96\)/);
    assert.match(sql, /ADD \[IdempotencyKey\] VARCHAR\(96\) NULL/);
    // A filtered unique index is what makes a repeated key unique per user while
    // leaving the rows without a key out of the index.
    assert.match(sql, /CREATE UNIQUE INDEX \[UX_Transactions_IdempotencyKey\][\s\S]*WHERE \[IdempotencyKey\] IS NOT NULL/);
});

test("the password reset migration names every object the schema names", () => {
    const sql = readMigration("20261212020000_password_reset_tokens");

    const mappedNames = [...schema.matchAll(/map: "((?:PK|UQ|IX|FK|DF)_PasswordResetTokens(?:_[A-Za-z]+)?)"/g)]
        .map((match) => match[1]);

    assert.ok(mappedNames.length >= 5, "the schema does not map every PasswordResetTokens object");

    for (const objectName of new Set(mappedNames)) {
        assert.ok(sql.includes(objectName), `${objectName} is declared in the schema but not created by the migration`);
    }

    assert.match(sql, /\[TokenHash\] VARCHAR\(64\) NOT NULL/);
    assert.match(sql, /\[UserID\] INT NOT NULL/);
});

test("the daily outflow migration matches the schema and seeds only today", () => {
    const sql = readMigration("20261212030000_daily_outflow_counters");

    assert.match(schema, /TotalAmount\s+Decimal\s+@default\(0, map: "DF_DailyOutflowCounters_TotalAmount"\) @db\.Decimal\(19, 4\)/);
    assert.match(schema, /@@id\(\[UserID, OutflowDate\], map: "PK_DailyOutflowCounters"\)/);
    assert.match(sql, /\[TotalAmount\] DECIMAL\(19,4\) NOT NULL CONSTRAINT \[DF_DailyOutflowCounters_TotalAmount\] DEFAULT 0/);
    assert.match(sql, /CONSTRAINT \[PK_DailyOutflowCounters\] PRIMARY KEY CLUSTERED \(\[UserID\], \[OutflowDate\]\)/);

    // Seeding the current day is what stops a deploy from handing every customer
    // a second full daily allowance.
    assert.match(sql, /CAST\(SYSUTCDATETIME\(\) AS DATE\)/);
    assert.match(sql, /\[TransactionType\] IN \(N'Withdrawal', N'Transfer'\)/);
    assert.match(sql, /INNER JOIN \[dbo\]\.\[Accounts\] AS \[Account\] ON \[Account\]\.\[AccountID\] = \[Transaction\]\.\[FromAccountID\]/);
});

test("the login attempt index migration matches the schema index", () => {
    const sql = readMigration("20261214000000_login_attempts_lockout_index");

    assert.match(schema, /@@index\(\[Email, IsSuccessful, AttemptTime\(sort: Desc\)\], map: "IX_LoginAttempts_Email_IsSuccessful_AttemptTime"\)/);
    assert.match(sql, /CREATE NONCLUSTERED INDEX \[IX_LoginAttempts_Email_IsSuccessful_AttemptTime\][\s\S]*\(\[Email\] ASC, \[IsSuccessful\] ASC, \[AttemptTime\] DESC\)/);
});

test("the daily inflow migration matches the schema and seeds only today", () => {
    const sql = readMigration("20261215000000_daily_inflow_counters");

    assert.match(schema, /model DailyInflowCounters \{[\s\S]*InflowDate  DateTime @db\.Date/);
    assert.match(schema, /@@id\(\[UserID, InflowDate\], map: "PK_DailyInflowCounters"\)/);
    assert.match(sql, /\[TotalAmount\] DECIMAL\(19,4\) NOT NULL CONSTRAINT \[DF_DailyInflowCounters_TotalAmount\] DEFAULT 0/);
    assert.match(sql, /CONSTRAINT \[PK_DailyInflowCounters\] PRIMARY KEY CLUSTERED \(\[UserID\], \[InflowDate\]\)/);
    assert.match(sql, /CAST\(SYSUTCDATETIME\(\) AS DATE\)/);
    assert.match(sql, /\[TransactionType\] = N'Deposit'/);
    assert.match(sql, /ON \[Account\]\.\[AccountID\] = \[Transaction\]\.\[ToAccountID\]/);
});

test("the login attempt address migration matches the schema column and index", () => {
    const sql = readMigration("20261215010000_login_attempts_ip_address");

    assert.match(schema, /IpAddress    String\?  @db\.NVarChar\(45\)/);
    assert.match(schema, /@@index\(\[Email, IpAddress, IsSuccessful, AttemptTime\(sort: Desc\)\], map: "IX_LoginAttempts_Email_IpAddress_IsSuccessful_AttemptTime"\)/);
    assert.match(sql, /ADD \[IpAddress\] NVARCHAR\(45\) NULL/);
    assert.match(sql, /CREATE NONCLUSTERED INDEX \[IX_LoginAttempts_Email_IpAddress_IsSuccessful_AttemptTime\][\s\S]*\(\[Email\] ASC, \[IpAddress\] ASC, \[IsSuccessful\] ASC, \[AttemptTime\] DESC\)/);
});
