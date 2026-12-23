const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const projectRoot = path.resolve(__dirname, "../..");
const schemaPath = path.join(projectRoot, "prisma", "schema.prisma");
const baselinePath = path.join(projectRoot, "prisma", "migrations", "0_baseline", "migration.sql");
const roleKeyMigrationPath = path.join(
    projectRoot,
    "prisma",
    "migrations",
    "20261212000000_role_key_and_permissions",
    "migration.sql"
);
const preflightPath = path.join(projectRoot, "prisma", "verification", "rolekey-preflight.sql");
const postflightPath = path.join(projectRoot, "prisma", "verification", "rolekey-postflight.sql");
const rollbackPath = path.join(projectRoot, "prisma", "verification", "rolekey-rollback.sql");
const baselineEquivalencePath = path.join(projectRoot, "prisma", "verification", "baseline-equivalence.sql");

const schema = fs.readFileSync(schemaPath, "utf8");
const baseline = fs.readFileSync(baselinePath, "utf8");
const migration = fs.readFileSync(roleKeyMigrationPath, "utf8");
const preflight = fs.readFileSync(preflightPath, "utf8");
const postflight = fs.readFileSync(postflightPath, "utf8");
const rollback = fs.readFileSync(rollbackPath, "utf8");
const baselineEquivalence = fs.readFileSync(baselineEquivalencePath, "utf8");

function normalizeOuterSqlExpression(value) {
    const trimSqlWhitespace = (text) => text.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, "");
    let expression = trimSqlWhitespace(value);
    while (expression.startsWith("(") && expression.endsWith(")")) {
        let depth = 0;
        let inString = false;
        let inBracket = false;
        let inDoubleQuote = false;
        let enclosesWholeExpression = true;
        for (let index = 0; index < expression.length; index++) {
            const character = expression[index];
            if (inString) {
                if (character === "'" && expression[index + 1] === "'") index++;
                else if (character === "'") inString = false;
            } else if (inBracket) {
                if (character === "]" && expression[index + 1] === "]") index++;
                else if (character === "]") inBracket = false;
            } else if (inDoubleQuote) {
                if (character === '"' && expression[index + 1] === '"') index++;
                else if (character === '"') inDoubleQuote = false;
            } else if (character === "'") inString = true;
            else if (character === "[") inBracket = true;
            else if (character === '"') inDoubleQuote = true;
            else if (character === "(") depth++;
            else if (character === ")" && --depth === 0 && index < expression.length - 1) {
                enclosesWholeExpression = false;
                break;
            }
        }
        if (!enclosesWholeExpression || depth !== 0 || inString || inBracket || inDoubleQuote) break;
        expression = trimSqlWhitespace(expression.slice(1, -1));
    }
    return expression;
}

function matchManifestIndex(expected, actualIndexes, allExpected = [expected]) {
    const generated = (entry) => /^(?:PK|UQ)__/.test(entry.name);
    const coreMatches = (actual, entry) => actual.table === entry.table
        && actual.unique === entry.unique
        && actual.type === entry.type
        && actual.isPrimaryKey === entry.isPrimaryKey
        && actual.isUniqueConstraint === entry.isUniqueConstraint
        && JSON.stringify(actual.keys) === JSON.stringify(entry.keys)
        && JSON.stringify(actual.directions) === JSON.stringify(entry.directions)
        && JSON.stringify(actual.includes) === JSON.stringify(entry.includes)
        && actual.filter === entry.filter
        && actual.disabled === entry.disabled
        && actual.hypothetical === entry.hypothetical;
    const candidateFor = (entry, actual) => actual.table === entry.table
        && (actual.name === entry.name || (generated(entry) && coreMatches(actual, entry)));
    const candidates = actualIndexes.filter((actual) => candidateFor(expected, actual));
    const consumers = candidates.filter((actual) => allExpected.filter((entry) => candidateFor(entry, actual)).length === 1);
    if (candidates.length > 1) return { status: "duplicate", candidates };
    if (candidates.length === 0) return { status: "missing", candidates };
    if (consumers.length !== candidates.length) return { status: "ambiguous", candidates };
    if (!coreMatches(candidates[0], expected)) return { status: "structural-difference", candidates };    return { status: "match", candidates };
}

const expectedCheckNames = [
    "CK_Accounts_Balance",
    "CK_Accounts_Status",
    "CK_Ledger_Amount",
    "CK_Ledger_EntryType",
    "CK_Transactions_Amount",
    "CK_Transactions_Status",
    "CK_Transactions_Type"
];

test("RoleKey Prisma field is nullable and does not claim unsupported Prisma uniqueness", () => {
    assert.match(schema, /RoleKey\s+String\?\s+@db\.NVarChar\(20\)/);
    const rolesModel = schema.match(/model Roles \{([\s\S]*?)\n\}/)?.[1];
    assert.ok(rolesModel);
    assert.doesNotMatch(rolesModel, /RoleKey[^\n]*@unique/);
    assert.doesNotMatch(rolesModel, /@@unique\(\[RoleKey\]/);
});

test("baseline carries all verified SQL Server key, unique, default, and FK names", () => {
    const requiredNames = [
        "PK__Accounts__349DA586DB8F06CD", "PK__AccountT__8F95854F5FB60E1F",
        "PK__AuditLog__5E5499A89BAD0D8A", "PK__Benefici__3FBA95D533818C73",
        "PK__Employee__7AD04FF1DBC3E458", "PK__LoginAtt__891A6886A0A3EF03",
        "PK__Notifica__20CF2E32AD0260DC", "PK__Permissi__EFA6FB0F112C06DF",
        "PK__RolePerm__120F469AD2BE211D", "PK__Roles__8AFACE3AF4628159",
        "PK__Transact__AE70E0AFD8034E20", "PK__Transact__55433A4BE7D1512B",
        "PK__Users__1788CCACBE5F6378", "UQ__Accounts__BE2ACD6F1F51AFF0",
        "UQ__AccountT__D4E7DFA8A4663803", "UQ__Employee__1788CCADC9FA499B",
        "UQ__Permissi__0FFDA357C9327C22", "UQ__Roles__8A2B616099ACB423",
        "UQ__Users__A9D10534DB5DB19E", "UQ_RolePermissions",
        "IX_Transactions_ReferenceNumber", "RefreshTokens_TokenHash_key",
        "RefreshTokens_UserID_idx",
        "DF__Accounts__Balanc__6B24EA82", "DF__Accounts__Curren__6C190EBB",
        "DF__Accounts__Accoun__6D0D32F4", "DF__Accounts__Create__6E01572D",
        "DF__AccountTy__IsAct__6EF57B66", "DF__AuditLogs__Creat__6FE99F9F",
        "DF__Beneficia__Creat__70DDC3D8", "DF__Employees__HireD__71D1E811",
        "DF__LoginAtte__Attem__72C60C4A", "DF__Notificat__IsRea__73BA3083",
        "DF__Notificat__Creat__74AE54BC", "DF__Permissio__Creat__75A278F5",
        "RefreshTokens_CreatedAt_df", "DF__Transacti__Creat__778AC167",
        "DF__Transacti__Trans__787EE5A0", "DF__Transacti__Creat__797309D9",
        "DF__Transacti__Refer__7A672E12", "DF__Users__IsActive__7B5B524B",
        "DF__Users__CreatedAt__7C4F7684",
        "FK_Accounts_AccountTypes", "FK_Accounts_Users", "FK_AuditLogs_Users",
        "FK_Beneficiaries_Users", "FK_Employees_Users", "FK_LoginAttempts_Users",
        "FK_Notifications_Users", "FK_RolePermissions_Permissions",
        "FK_RolePermissions_Roles", "FK_Ledger_Accounts", "FK_Ledger_Transactions",
        "FK_Transactions_FromAccount", "FK_Transactions_ToAccount", "FK_Users_Roles",
        "RefreshTokens_UserID_fkey"
    ];
    for (const name of requiredNames) assert.ok(baseline.includes(name), `baseline missing ${name}`);
    assert.match(baseline, /CREATE TABLE \[dbo\]\.\[Roles\]/);
    assert.doesNotMatch(baseline, /RoleKey/);
});

test("baseline preserves every reviewed CHECK constraint as trusted SQL", () => {
    for (const name of expectedCheckNames) {
        assert.match(baseline, new RegExp(`WITH CHECK ADD CONSTRAINT \\[${name}\\]`));
    }
    assert.equal((baseline.match(/WITH CHECK ADD CONSTRAINT/g) || []).length, 7);
});

test("baseline is an empty-database initializer and adoption uses Prisma resolution", () => {
    assert.equal((baseline.match(/CREATE TABLE \[dbo\]\./g) || []).length, 14);
    assert.match(baseline, /BEGIN TRAN/);
    assert.match(baseline, /BEGIN CATCH[\s\S]*ROLLBACK TRAN/);
    assert.doesNotMatch(baseline, /IF\s+OBJECT_ID\([^\n]+\)\s+IS\s+NULL[\s\S]*CREATE TABLE/i);
    assert.doesNotMatch(migration, /INSERT\s+INTO\s+dbo\._prisma_migrations/i);
});

test("rollback restores the exact reviewed pre-migration assignments transactionally", () => {
    assert.match(rollback, /SET XACT_ABORT ON/);
    assert.match(rollback, /SET TRANSACTION ISOLATION LEVEL SERIALIZABLE/);
    assert.match(rollback, /BEGIN TRY[\s\S]*BEGIN TRANSACTION/);
    assert.match(rollback, /BEGIN CATCH[\s\S]*ROLLBACK TRANSACTION[\s\S]*THROW/);
    assert.match(rollback, /DROP INDEX UX_Roles_RoleKey_NonNull ON dbo\.Roles/);
    assert.match(rollback, /ALTER TABLE dbo\.Roles DROP COLUMN RoleKey/);
    assert.match(rollback, /\(N'CUSTOMER',N'CreateAccount'\)/);
    assert.match(rollback, /INSERT INTO @AuditorBefore VALUES \(N'CreateAccount'\),\(N'ViewAccounts'\)/);
    assert.doesNotMatch(rollback, /DELETE\s+FROM\s+dbo\.(?!RolePermissions)|UPDATE\s+dbo\.(?!RolePermissions)/i);
    assert.doesNotMatch(rollback, /DELETE\s+FROM\s+dbo\.RolePermissions\s*;/i);
});

test("baseline equivalence gate statically covers the baseline catalog and stays read-only", () => {
    const tableNames = ["Accounts", "AccountTypes", "AuditLogs", "Beneficiaries", "Employees", "LoginAttempts", "Notifications", "Permissions", "RolePermissions", "Roles", "TransactionLedger", "Transactions", "Users", "RefreshTokens"];
    const executableEquivalence = baselineEquivalence.replace(/\/\*[\s\S]*?\*\//g, "").replace(/--[^\r\n]*/g, "");
    assert.match(baselineEquivalence, /DECLARE @ExpectedTables TABLE/);
    assert.match(baselineEquivalence, /DECLARE @ExpectedColumns TABLE/);
    assert.match(baselineEquivalence, /DECLARE @ExpectedIndexes TABLE/);
    assert.match(baselineEquivalence, /DECLARE @ExpectedForeignKeys TABLE/);
    assert.match(baselineEquivalence, /DECLARE @ExpectedChecks TABLE/);
       assert.match(baselineEquivalence, /CONVERT\(varbinary\(256\),DB_NAME\(\)\) <> CONVERT\(varbinary\(256\),N'db87008'\)/);
        assert.match(baselineEquivalence, /Baseline equivalence is restricted to db87008/);
    assert.match(baselineEquivalence, /THROW 51220/);
    assert.match(baselineEquivalence, /c\.default_object_id DefaultObjectId/);
    assert.match(baselineEquivalence, /DefaultObjectId<>0/);
    assert.match(baselineEquivalence, /IdentityNotForReplication/);
    assert.match(baselineEquivalence, /IsAnsiPadded<>CASE WHEN a\.SystemTypeName COLLATE DATABASE_DEFAULT IN \(N'char',N'varchar',N'nchar',N'nvarchar',N'text',N'ntext',N'binary',N'varbinary',N'image',N'sql_variant'\) THEN 1 ELSE 0 END/);
    assert.match(baselineEquivalence, /IsUserDefined=1/);
    assert.match(baselineEquivalence, /IsMasked=1/);
    assert.match(baselineEquivalence, /EncryptionType IS NOT NULL/);
    assert.match(baselineEquivalence, /RuleObjectId<>0/);
    assert.match(baselineEquivalence, /IsColumnSet=1/);
    assert.match(baselineEquivalence, /XmlCollectionId<>0/);
    assert.match(baselineEquivalence, /KeyDirections/);
    assert.match(baselineEquivalence, /a\.IncludeColumns/);
    assert.match(baselineEquivalence, /a\.FilterDefinition IS NOT NULL/);
    assert.match(baselineEquivalence, /a\.HasFilter<>0/);
    assert.match(baselineEquivalence, /a\.IsDisabled<>0/);
    assert.match(baselineEquivalence, /a\.IsHypothetical<>0/);
    assert.match(baselineEquivalence, /i\.fill_factor AS \[FillFactor\]/);
    assert.match(baselineEquivalence, /a\.\[FillFactor\]<>0/);
    assert.ok(baselineEquivalence.includes("(N'Transactions',N'IX_Transactions_ReferenceNumber',1,N'NONCLUSTERED',N'ReferenceNumber',0,1)"),
        "reference number key is a unique constraint in the baseline DDL");
    assert.match(baselineEquivalence, /KeyDirections COLLATE DATABASE_DEFAULT LIKE N'%DESC%'/);
    assert.match(baselineEquivalence, /e\.IndexName COLLATE DATABASE_DEFAULT LIKE N'PK\[_\]\[_\]%'/);
    assert.match(baselineEquivalence, /e\.IndexName COLLATE DATABASE_DEFAULT LIKE N'UQ\[_\]\[_\]%'/);
    assert.match(baselineEquivalence, /a\.IsPrimaryKey=e\.IsPrimaryKey AND a\.IsUniqueConstraint=e\.IsUniqueConstraint AND a\.IsUnique=e\.IsUnique/);
    assert.match(baselineEquivalence, /a\.DefaultName/);
    assert.match(baselineEquivalence, /e\.DefaultName/);
    assert.match(baselineEquivalence, /CONVERT\(varbinary\(256\),a\.FkName\)=CONVERT\(varbinary\(256\),e\.FkName\)/);
    assert.match(baselineEquivalence, /a\.SourceSchema COLLATE DATABASE_DEFAULT<>N'dbo' COLLATE DATABASE_DEFAULT/);
    assert.match(baselineEquivalence, /a\.TargetSchema COLLATE DATABASE_DEFAULT<>N'dbo' COLLATE DATABASE_DEFAULT/);
    assert.match(baselineEquivalence, /a\.ColumnMapping COLLATE DATABASE_DEFAULT<>e\.ColumnMapping COLLATE DATABASE_DEFAULT/);
    assert.match(baselineEquivalence, /a\.TableName COLLATE DATABASE_DEFAULT<>e\.TableName COLLATE DATABASE_DEFAULT/);
    assert.match(baselineEquivalence, /s\.name COLLATE DATABASE_DEFAULT=N'dbo'/);
    assert.match(baselineEquivalence, /t\.name COLLATE DATABASE_DEFAULT=e\.TableName COLLATE DATABASE_DEFAULT/);
    assert.match(baselineEquivalence, /a\.CheckName/);
    assert.match(baselineEquivalence, /EXTRA TRIGGER/);
    assert.match(baselineEquivalence, /EXTRA OBJECT/);
    assert.match(baselineEquivalence, /EXTRA TYPE/);
    assert.match(baselineEquivalence, /o\.type COLLATE DATABASE_DEFAULT NOT IN \('U','PK','UQ','F','C','D','TR'\)/);
    assert.match(baselineEquivalence, /COUNT_BIG\(\*\).*ActualFks/s);
    assert.match(baselineEquivalence, /COUNT_BIG\(\*\).*ActualChecks/s);
    for (const table of tableNames) {
        assert.ok(baselineEquivalence.includes(`(N'${table}')`), `equivalence manifest missing table ${table}`);
        assert.ok(baseline.includes(`CREATE TABLE [dbo].[${table}]`), `baseline missing table ${table}`);
    }
    const baselineTableBlocks = [...baseline.matchAll(/CREATE TABLE \[dbo\]\.\[([^\]]+)\] \(([\s\S]*?)\n\);/g)];
    let baselineColumnCount = 0;
    for (const [, table, definition] of baselineTableBlocks) {
        for (const [, column, rawType, rawArgs = "", options] of definition.matchAll(/^\s+\[([^\]]+)\]\s+([^\s(,]+)(?:\(([^)]*)\))?([^\n]*)/gm)) {
            baselineColumnCount++;
            const type = rawType.toLowerCase();
            const args = rawArgs.split(",").map((value) => Number(value.trim()));
            const maxLength = ({ bigint: 8, int: 4, bit: 1, decimal: 9, datetime2: 8, date: 3, uniqueidentifier: 16 })[type]
                ?? (type === "nvarchar" || type === "nchar" ? args[0] * 2 : args[0]);
            const precision = type === "decimal" ? args[0] : ({ bigint: 19, int: 10, bit: 1, datetime2: 27, date: 10 })[type] ?? 0;
            const scale = type === "decimal" || type === "datetime2" ? (args[1] ?? (type === "datetime2" ? 7 : 0)) : 0;
            const nullable = /\bNOT NULL\b/i.test(options) ? 0 : 1;
            const identity = /\bIDENTITY\(/i.test(options) ? 1 : 0;
            const manifestRowPrefix = `(N'${table}',N'${column}',N'${type}',${maxLength},${precision},${scale},${nullable},${identity},`;
            assert.ok(baselineEquivalence.includes(manifestRowPrefix), `manifest metadata differs from baseline declaration ${table}.${column}; expected prefix ${manifestRowPrefix}`);
        }
    }
    assert.equal(baselineTableBlocks.length, 14);
    assert.equal(tableNames.length, new Set(tableNames).size, "table manifest must not contain duplicate names");
    assert.equal((baselineEquivalence.match(/\(N'[^']+',N'[^']+',N'(?:bigint|int|varchar|nvarchar|char|decimal|bit|datetime2|date|uniqueidentifier)'/g) || []).length, baselineColumnCount);
    for (const checkName of expectedCheckNames) assert.ok(baselineEquivalence.includes(`N'${checkName}'`), `equivalence manifest missing ${checkName}`);
    assert.match(baselineEquivalence, /FULL JOIN ActualColumns/);
    assert.match(baselineEquivalence, /constraint_column_id/);
    assert.match(baselineEquivalence, /ColumnMapping nvarchar/);
    assert.match(baselineEquivalence, /is_primary_key IsPrimaryKey/);
    assert.match(baselineEquivalence, /is_unique_constraint IsUniqueConstraint/);
    assert.match(baselineEquivalence, /KeyDirections/);
    assert.match(baselineEquivalence, /IncludeColumns/);
    assert.match(baselineEquivalence, /i.has_filter HasFilter/);
    assert.match(baselineEquivalence, /i.is_disabled IsDisabled/);
    assert.doesNotMatch(baselineEquivalence, /LIKE N'PK\[_\]%'/, "PK classification must come from catalog flags, not names");
    assert.match(baselineEquivalence, /DECLARE @ExpressionPairs TABLE/);
    assert.match(baselineEquivalence, /IF @Character=N'''' AND SUBSTRING\(@Expression,@Position\+1,1\)=N''''/);
    assert.match(baselineEquivalence, /ELSE IF @Character=N'\]' SET @InBracket=0/);
    assert.match(baselineEquivalence, /NormalizedExpected nvarchar\(max\)/);
    assert.match(baselineEquivalence, /NormalizedActual nvarchar\(max\)/);
    assert.doesNotMatch(baselineEquivalence, /names are informational/i);
    assert.match(baselineEquivalence, /CONVERT\(varbinary\(256\),e\.DefaultName\)/);
    assert.match(baselineEquivalence, /CONVERT\(varbinary\(256\),a\.FkName\)/);
    assert.match(baselineEquivalence, /CONVERT\(varbinary\(256\),a\.CheckName\)/);
    assert.match(baselineEquivalence, /IsComputed|is_computed/);
    assert.match(baselineEquivalence, /EXTRA TRIGGER/);
    assert.match(baselineEquivalence, /SELECT N'FAIL'/);
    assert.match(baselineEquivalence, /SELECT N'PASS'/);
    assert.match(baselineEquivalence, /No table data was read/);
    assert.doesNotMatch(executableEquivalence, /\b(INSERT\s+INTO\s+dbo\.|UPDATE\s+dbo\.|DELETE\s+FROM\s+dbo\.|MERGE\s+INTO\s+dbo\.|ALTER\s+TABLE\s+dbo\.|CREATE\s+(TABLE|INDEX)\s+dbo\.|DROP\s+(TABLE|INDEX|DATABASE)\s+dbo\.)\b/i);
    assert.doesNotMatch(executableEquivalence, /\b(EXEC(?:UTE)?|USE|TRUNCATE|MERGE)\b/i);
    assert.doesNotMatch(executableEquivalence, /\bINSERT\s+INTO\s+(?!@)[\w.[]/i);
    assert.doesNotMatch(executableEquivalence, /\bDELETE\s+FROM\s+(?!@)[\w.[]/i);
    assert.doesNotMatch(executableEquivalence, /\bUPDATE\s+(?!@)[\w.[]/i);
    assert.doesNotMatch(baselineEquivalence, /_prisma_migrations/i);
    assert.doesNotMatch(baselineEquivalence, /\b(FROM|JOIN)\s+dbo\.(?!sys)/i);

    const baselineConstraintNames = [...baseline.matchAll(/CONSTRAINT \[([^\]]+)\]/g)].map(([, name]) => name);
    for (const name of baselineConstraintNames) {
        assert.ok(baselineEquivalence.includes(`N'${name}'`), `baseline manifest should derive expected object ${name}`);
    }

    for (const [, sourceTable, name, sourceColumns, targetTable, targetColumns] of baseline.matchAll(/ALTER TABLE \[dbo\]\.\[([^\]]+)\] ADD CONSTRAINT \[([^\]]+)\] FOREIGN KEY \(([^)]+)\) REFERENCES \[dbo\]\.\[([^\]]+)\] \(([^)]+)\)/g)) {
        const sources = [...sourceColumns.matchAll(/\[([^\]]+)\]/g)].map(([, column]) => column);
        const targets = [...targetColumns.matchAll(/\[([^\]]+)\]/g)].map(([, column]) => column);
        const orderedMapping = sources.map((column, index) => `${column}>${targets[index]}`).join(",");
        assert.ok(baselineEquivalence.includes(`(N'${name}',N'${sourceTable}',N'${orderedMapping}',N'${targetTable}'`), `FK mapping for ${name} must match baseline order`);
    }
    const baselineForeignKeyCount = [...baseline.matchAll(/ADD CONSTRAINT \[[^\]]+\] FOREIGN KEY/g)].length;
    assert.equal((baselineEquivalence.match(/,N'NO_ACTION',N'NO_ACTION'\)/g) || []).length, baselineForeignKeyCount,
        "FK manifest must have one action row for every baseline FK, with no missing or duplicate entries");

    const identityRows = [...baseline.matchAll(/^\s+\[([^\]]+)\]\s+[^\n]*IDENTITY\((\d+),(\d+)\)/gm)];
    for (const [, column, seed, increment] of identityRows) {
        const tableBlock = baselineTableBlocks.find(([, , definition]) => new RegExp(`^\\s+\\[${column}\\]`, "m").test(definition));
        assert.ok(tableBlock, `identity column ${column} must belong to one baseline table`);
        const table = tableBlock[1];
        assert.ok(baselineEquivalence.includes(`(N'${table}',N'${column}',`), `identity manifest row missing for ${table}.${column}`);
        assert.match(baselineEquivalence, new RegExp(`N'${column}'[^\\n]*,${seed},${increment},`), `identity seed/increment mismatch for ${table}.${column}`);
    }

    for (const [, name, kind, physicalType, columns] of baseline.matchAll(/CONSTRAINT \[([^\]]+)\] (PRIMARY KEY|UNIQUE) (CLUSTERED|NONCLUSTERED) \(([^)]+)\)/g)) {
        // Find the enclosing CREATE TABLE block so the target table comes from the baseline definition.
        const block = baselineTableBlocks.find(([, , definition]) => definition.includes(`CONSTRAINT [${name}]`));
        assert.ok(block, `baseline index constraint ${name} must belong to a table`);
        const tableName = block[1];
        const keyColumns = [...columns.matchAll(/\[([^\]]+)\]/g)].map(([, column]) => column).join(",");
        const isPrimaryKey = kind === "PRIMARY KEY" ? 1 : 0;
        const isUniqueConstraint = kind === "UNIQUE" ? 1 : 0;
        assert.ok(baselineEquivalence.includes(`(N'${tableName}',N'${name}',1,N'${physicalType}',N'${keyColumns}',${isPrimaryKey},${isUniqueConstraint})`), `index manifest classification for ${name} must match baseline`);
    }
    for (const [, tableName, name, sourceExpression] of baseline.matchAll(/ALTER TABLE \[dbo\]\.\[([^\]]+)\] WITH CHECK ADD CONSTRAINT \[([^\]]+)\] CHECK \((.*)\);/g)) {
        const manifestRow = baselineEquivalence.match(new RegExp(`\\(N'${name}',\\s*N'${tableName}',\\s*N'([^']*(?:''[^']*)*)'\\)`));
        assert.ok(manifestRow, `CHECK manifest row for ${name} must match baseline`);
        const expression = manifestRow[1].replace(/''/g, "'");
        const identifiers = (value) => [...value.matchAll(/\[([^\]]+)\]/g)].map(([, token]) => token);
        const operators = (value) => value.match(/>=|<=|<>|=|>|<|\bOR\b|\bAND\b/gi)?.map((token) => token.toUpperCase()) || [];
        const literals = (value) => [...value.matchAll(/N?'((?:''|[^'])*)'/gi)].map(([, token]) => token);
        assert.deepEqual(identifiers(expression), identifiers(sourceExpression), `CHECK identifiers for ${name} must derive from baseline`);
        assert.deepEqual(operators(expression), operators(sourceExpression), `CHECK operators and order for ${name} must derive from baseline`);
        assert.deepEqual(literals(expression), literals(sourceExpression), `CHECK literal contents for ${name} must derive from baseline`);
    }
    for (const [, physicalType, name, tableName, columns] of baseline.matchAll(/CREATE (CLUSTERED|NONCLUSTERED) INDEX \[([^\]]+)\] ON \[dbo\]\.\[([^\]]+)\] \(([^)]+)\)/g)) {
        const keyColumns = [...columns.matchAll(/\[([^\]]+)\]/g)].map(([, column]) => column).join(",");
        assert.ok(baselineEquivalence.includes(`(N'${tableName}',N'${name}',0,N'${physicalType}',N'${keyColumns}',0,0)`), `standalone index manifest for ${name} must match baseline`);
    }
    const baselineStandaloneIndexes = [...baseline.matchAll(/CREATE (?:CLUSTERED|NONCLUSTERED) INDEX \[([^\]]+)\]/g)].length;
    assert.equal((baselineEquivalence.match(/,0,N'(?:CLUSTERED|NONCLUSTERED)',N'[^']+',0,0\)/g) || []).length, baselineStandaloneIndexes,
        "index manifest must include every standalone baseline index exactly once");
    const baselineIndexCount = [...baseline.matchAll(/CONSTRAINT \[[^\]]+\] (?:PRIMARY KEY|UNIQUE) (?:CLUSTERED|NONCLUSTERED) \(/g)].length + baselineStandaloneIndexes;
    assert.equal([...baselineEquivalence.matchAll(/^\(N'[^']+',N'[^']+',(?:0|1),N'(?:CLUSTERED|NONCLUSTERED)',N'[^']+',(?:0|1),(?:0|1)\),?;?$/gm)].length,
        baselineIndexCount, "index manifest must contain exactly one row for each baseline index");
    assert.match(baselineEquivalence, /COUNT_BIG\(\*\) FROM ActualIndexes x/);
    assert.match(baselineEquivalence, /x\.KeyColumns COLLATE DATABASE_DEFAULT=e\.KeyColumns COLLATE DATABASE_DEFAULT/);

    for (const [, table, definition] of baselineTableBlocks) {
        for (const [, column, , , declarationTail] of definition.matchAll(/^\s+\[([^\]]+)\]\s+([^\s(,]+)(?:\(([^)]*)\))?([^\n]*)/gm)) {
            const constraint = declarationTail.match(/CONSTRAINT \[([^\]]+)\] DEFAULT (.+?)(?:,\s*)?$/i);
            if (!constraint) continue;
            const [, name, baselineExpression] = constraint;
            const expectedCatalogExpression = `(${baselineExpression.trim()})`.replace(/'/g, "''");
            const manifestRow = baselineEquivalence.match(new RegExp(`^\\(N'${table}',N'${column}',([^\\n]+)$`, "m"));
            assert.ok(manifestRow, `default manifest row should exist for ${table}.${column}`);
            assert.ok(manifestRow[1].includes(`N'${name}',N'${expectedCatalogExpression}'`),
                `default name and expression should match the baseline declaration for ${table}.${column}`);
        }
    }
    const baselineDefaultCount = [...baseline.matchAll(/CONSTRAINT \[[^\]]+\] DEFAULT /g)].length;
    assert.equal((baselineEquivalence.match(/,N'DF__|,N'RefreshTokens_CreatedAt_df'/g) || []).length, baselineDefaultCount,
        "default manifest must contain one entry for every default constraint");
});

test("RoleKey migration uses the exact filtered unique index and one guarded transaction", () => {
    assert.match(migration, /SET XACT_ABORT ON/);
    assert.match(migration, /SET TRANSACTION ISOLATION LEVEL SERIALIZABLE/);
    assert.match(migration, /BEGIN TRY[\s\S]*BEGIN TRANSACTION/);
    assert.match(migration, /BEGIN CATCH[\s\S]*ROLLBACK TRANSACTION[\s\S]*THROW/);
    assert.match(migration, /CREATE UNIQUE NONCLUSTERED INDEX UX_Roles_RoleKey_NonNull\s+ON dbo\.Roles \(RoleKey\)\s+WHERE RoleKey IS NOT NULL/);
    assert.match(migration, /COL_LENGTH\(N'dbo\.Roles', N'RoleKey'\)[\s\S]*THROW/);
});

test("migration resolves role and permission rows by normalized names, never seeded numeric IDs", () => {
    assert.match(migration, /UPPER\(LTRIM\(RTRIM\(r\.RoleName\)\)\)/);
    assert.match(migration, /UPPER\(LTRIM\(RTRIM\(p\.PermissionName\)\)\)/);
    assert.doesNotMatch(migration, /RoleID\s*=\s*[1-9][0-9]*/);
    assert.doesNotMatch(migration, /PermissionID\s*=\s*[1-9][0-9]*/);
    assert.match(migration, /THROW 51005/);
    assert.match(migration, /THROW 51008/);
});

test("migration reconciles only Customer and Auditor and asserts unchanged Admin and unmanaged links", () => {
    assert.match(migration, /UPPER\(LTRIM\(RTRIM\(r\.RoleName\)\)\) COLLATE DATABASE_DEFAULT = N'CUSTOMER'/);
    assert.match(migration, /UPPER\(LTRIM\(RTRIM\(r\.RoleName\)\)\) COLLATE DATABASE_DEFAULT = N'AUDITOR'/);
    assert.match(migration, /@AdminPermissionsBefore/);
    assert.match(migration, /@UnmanagedPermissionsBefore/);
    assert.match(migration, /@UsersBefore/);
    assert.match(migration, /@EmployeesBefore/);
    assert.doesNotMatch(migration, /UPDATE\s+dbo\.Users/i);
    assert.doesNotMatch(migration, /UPDATE\s+dbo\.Employees/i);
});

test("verification scripts contain read-only catalog and SELECT checks", () => {
    for (const [name, sql] of [["preflight", preflight], ["postflight", postflight]]) {
        assert.match(sql, /sys\.indexes/);
        assert.match(sql, /sys\.check_constraints/);
        assert.match(sql, /sys\.foreign_keys/);
        assert.match(sql, /SELECT/i);
        assert.doesNotMatch(sql, /\b(INSERT\s+INTO|UPDATE\s+dbo\.|DELETE\s+FROM|ALTER\s+TABLE|CREATE\s+(TABLE|INDEX)|DROP\s+(TABLE|INDEX|DATABASE)|MERGE\s+INTO)\b/i, `${name} must not write`);
    }
    assert.match(postflight, /has_filter = 1/);
    assert.match(postflight, /is_unique = 1/);
    assert.match(postflight, /filter_definition/);
});

test("baseline equivalence normalizes catalog and manifest string comparisons", () => {
    assert.match(
        baselineEquivalence,
        /CONVERT\(varbinary\(256\),DB_NAME\(\)\) <> CONVERT\(varbinary\(256\),N'db87008'\)/
    );
    assert.match(baselineEquivalence, /a\.SourceSchema COLLATE DATABASE_DEFAULT<>N'dbo' COLLATE DATABASE_DEFAULT/);
    assert.match(baselineEquivalence, /a\.SourceTable COLLATE DATABASE_DEFAULT<>e\.SourceTable COLLATE DATABASE_DEFAULT/);
    assert.match(baselineEquivalence, /a\.TargetSchema COLLATE DATABASE_DEFAULT<>N'dbo' COLLATE DATABASE_DEFAULT/);
    assert.match(baselineEquivalence, /a\.TargetTable COLLATE DATABASE_DEFAULT<>e\.TargetTable COLLATE DATABASE_DEFAULT/);
    assert.match(baselineEquivalence, /a\.ColumnMapping COLLATE DATABASE_DEFAULT<>e\.ColumnMapping COLLATE DATABASE_DEFAULT/);
    assert.match(baselineEquivalence, /a\.DeleteAction COLLATE DATABASE_DEFAULT<>e\.DeleteAction COLLATE DATABASE_DEFAULT/);
    assert.match(baselineEquivalence, /a\.UpdateAction COLLATE DATABASE_DEFAULT<>e\.UpdateAction COLLATE DATABASE_DEFAULT/);
    assert.match(baselineEquivalence, /a\.KeyDirections COLLATE DATABASE_DEFAULT LIKE N'%DESC%'/);
    assert.match(baselineEquivalence, /a\.IncludeColumns,N''\) COLLATE DATABASE_DEFAULT<>N'' COLLATE DATABASE_DEFAULT/);
       assert.match(baselineEquivalence, /t\.name COLLATE DATABASE_DEFAULT=e\.TableName COLLATE DATABASE_DEFAULT/);             
        assert.match(baselineEquivalence, /fk\.name COLLATE DATABASE_DEFAULT FkName/);
    assert.match(baselineEquivalence, /fk\.delete_referential_action_desc COLLATE DATABASE_DEFAULT DeleteAction/);
    assert.match(baselineEquivalence, /CONVERT\(varbinary\(max\),x\.NormalizedActual\)<>CONVERT\(varbinary\(max\),x\.NormalizedExpected\)/);
    assert.match(baselineEquivalence, /COLLATE DATABASE_DEFAULT/);
});

test("expression normalization strips only balanced redundant outer parentheses", () => {
    assert.equal(normalizeOuterSqlExpression("  ( (([Balance] >= (0))) )  "), "[Balance] >= (0)");
    assert.equal(normalizeOuterSqlExpression("\t(\r\n([Amount] > 0)\t)\n"), "[Amount] > 0");
    assert.equal(normalizeOuterSqlExpression("((N'keep (these) spaces'))"), "N'keep (these) spaces'");
    assert.equal(normalizeOuterSqlExpression("([Column (name)] = N'x''(y)')"), "[Column (name)] = N'x''(y)'");
    assert.equal(normalizeOuterSqlExpression('("Column (name)" = "Other (name)")'), '"Column (name)" = "Other (name)"');

    const expected = normalizeOuterSqlExpression("([Amount] > 0) OR ([Amount] < 10)");
    assert.notEqual(expected, normalizeOuterSqlExpression("([Amount] > 0) AND ([Amount] < 10)"));
    assert.notEqual(normalizeOuterSqlExpression("(N'EGP')"), normalizeOuterSqlExpression("(N'USD')"));
    assert.notEqual(normalizeOuterSqlExpression("([Amount] > (0))"), normalizeOuterSqlExpression("([Amount] >= (0))"));
});

test("index matching uses full generated PK/UQ structure and rejects ambiguity", () => {
    const expected = {
        table: "Accounts", name: "PK__Accounts__baseline_name", unique: true, type: "CLUSTERED",
        keys: ["AccountID"], directions: ["ASC"], includes: [], filter: null,
        isPrimaryKey: true, isUniqueConstraint: false, disabled: false, hypothetical: false
    };
    const actual = { ...expected, name: "PK__Accounts__different_hash" };
    assert.equal(matchManifestIndex(expected, [actual]).status, "match");
    for (const change of [
        { keys: ["OtherID"] }, { directions: ["DESC"] }, { unique: false }, { type: "NONCLUSTERED" },
        { isPrimaryKey: false }, { isUniqueConstraint: true }, { includes: ["CreatedAt"] },
        { filter: "[AccountID] IS NOT NULL" }, { disabled: true }, { hypothetical: true }
    ]) {
        assert.equal(matchManifestIndex(expected, [{ ...actual, ...change }]).status, "missing");
    }
    assert.equal(matchManifestIndex(expected, [actual, { ...actual, name: "PK__Accounts__duplicate" }]).status, "duplicate");

    const explicit = { ...expected, name: "IX_Accounts_Explicit" };
    assert.equal(matchManifestIndex(explicit, [{ ...explicit, name: "IX_Accounts_Renamed" }]).status, "missing");
    assert.equal(matchManifestIndex(explicit, [{ ...explicit, keys: ["OtherID"] }]).status, "structural-difference");
});

test("baseline equivalence detects duplicate structural candidates and unexpected indexes", () => {
    assert.match(baselineEquivalence, /FROM ActualIndexes a WHERE NOT EXISTS\(SELECT 1 FROM @ExpectedIndexes e/);
    assert.match(baselineEquivalence, /a\.IsPrimaryKey=e\.IsPrimaryKey AND a\.IsUniqueConstraint=e\.IsUniqueConstraint/);
    assert.match(baselineEquivalence, /a\.KeyColumns COLLATE DATABASE_DEFAULT=e\.KeyColumns COLLATE DATABASE_DEFAULT/);
    assert.match(baselineEquivalence, /FULL JOIN ActualColumns/);
    assert.match(baselineEquivalence, /FULL JOIN \(SELECT t\.name TableName FROM sys\.tables/);
    assert.match(baselineEquivalence, /EXTRA TABLE/);
    assert.match(baselineEquivalence, /EXTRA SCHEMA/);
    assert.match(baselineEquivalence, /EXTRA INDEX/);
    assert.match(baselineEquivalence, /EXTRA FOREIGN KEY/);
    assert.match(baselineEquivalence, /EXTRA CHECK/);
    assert.match(baselineEquivalence, /EXTRA DEFAULT/);
    assert.match(baselineEquivalence, /EXTRA TRIGGER/);
});

const server = process.env.ROLEKEY_TEST_SQL_SERVER || "";
const integrationEnabled = process.env.ROLEKEY_SQLSERVER_TESTS === "1";
const isLocalServer = /^(?:\.|localhost|\(local\)|127(?:\.\d{1,3}){3})(?:\\[A-Za-z0-9_$-]+)?$/i.test(server);

function sqlcmd(args) {
    const result = spawnSync("sqlcmd", args, {
        cwd: projectRoot,
        encoding: "utf8",
        windowsHide: true,
        timeout: 120000
    });
    if (result.error) throw new Error(`sqlcmd launch failed: ${result.error.code || "unknown"}`);
    if (result.status !== 0) throw new Error(`sqlcmd failed with exit code ${result.status}`);
    return result.stdout.trim();
}

function runSql(database, sql) {
    return sqlcmd(["-S", server, "-d", database, "-E", "-b", "-W", "-h", "-1", "-Q", `SET NOCOUNT ON; ${sql}`]);
}

function runFile(database, file) {
    sqlcmd(["-S", server, "-d", database, "-E", "-b", "-W", "-h", "-1", "-i", file]);
}

function quoteIdentifier(value) {
    if (!/^SecureBankRoleKeyTest_[A-Za-z0-9_]+$/.test(value)) throw new Error("Unsafe test database identifier");
    return `[${value}]`;
}

let dbSequence = 0;
async function withDisposableDatabase(callback, { seed = true } = {}) {
    if (!integrationEnabled || !isLocalServer) return;
    const database = `SecureBankRoleKeyTest_${process.pid}_${Date.now()}_${dbSequence++}`;
    const quoted = quoteIdentifier(database);
    sqlcmd(["-S", server, "-d", "master", "-E", "-b", "-Q", `CREATE DATABASE ${quoted} COLLATE SQL_Latin1_General_CP1_CI_AS;`]);
    try {
        runFile(database, baselinePath);
        if (seed) {
            seedFixture(database);
        }
        await callback(database);
    } finally {
        sqlcmd(["-S", server, "-d", "master", "-E", "-b", "-Q", `IF DB_ID(N'${database}') IS NOT NULL BEGIN ALTER DATABASE ${quoted} SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE ${quoted}; END;`]);
    }
}

function seedFixture(database) {
    const seed = `
INSERT INTO dbo.Roles (RoleName) VALUES (N'Admin'), (N'Employee'), (N'Customer'), (N'Auditor'), (N'Support');
INSERT INTO dbo.Permissions (PermissionName) VALUES
 (N'ViewAccounts'), (N'CreateAccount'), (N'UpdateAccount'), (N'FreezeAccount'),
 (N'ViewTransactions'), (N'MakeDeposit'), (N'MakeWithdrawal'), (N'MakeTransfer'),
 (N'ManageUsers'), (N'ManageEmployees'), (N'ViewAuditLogs'), (N'ManageBeneficiaries'),
 (N'ManageAccountTypes'), (N'CloseAccount'), (N'ManageRoles');
INSERT INTO dbo.RolePermissions (RoleID, PermissionID)
SELECT r.RoleID, p.PermissionID FROM dbo.Roles r CROSS JOIN dbo.Permissions p WHERE UPPER(r.RoleName) = N'ADMIN';
INSERT INTO dbo.RolePermissions (RoleID, PermissionID)
SELECT r.RoleID, p.PermissionID FROM dbo.Roles r JOIN (VALUES
 (N'CreateAccount'), (N'FreezeAccount'), (N'MakeDeposit'), (N'MakeWithdrawal'),
 (N'UpdateAccount'), (N'ViewAccounts'), (N'ViewTransactions')
) ep(PermissionName) ON 1=1 JOIN dbo.Permissions p ON p.PermissionName=ep.PermissionName WHERE UPPER(r.RoleName)=N'EMPLOYEE';
INSERT INTO dbo.RolePermissions (RoleID, PermissionID)
SELECT r.RoleID, p.PermissionID FROM dbo.Roles r JOIN (VALUES
 (N'MakeDeposit'), (N'MakeTransfer'), (N'MakeWithdrawal'), (N'ManageBeneficiaries'),
 (N'ViewAccounts'), (N'ViewTransactions')
) cp(PermissionName) ON 1=1 JOIN dbo.Permissions p ON p.PermissionName=cp.PermissionName WHERE UPPER(r.RoleName)=N'CUSTOMER';
INSERT INTO dbo.RolePermissions (RoleID, PermissionID)
SELECT r.RoleID, p.PermissionID FROM dbo.Roles r JOIN (VALUES (N'CreateAccount'), (N'ViewAccounts')) ap(PermissionName) ON 1=1
JOIN dbo.Permissions p ON p.PermissionName=ap.PermissionName WHERE UPPER(r.RoleName)=N'AUDITOR';
INSERT INTO dbo.RolePermissions (RoleID, PermissionID)
SELECT r.RoleID, p.PermissionID FROM dbo.Roles r JOIN dbo.Permissions p ON p.PermissionName=N'ViewAuditLogs' WHERE UPPER(r.RoleName)=N'SUPPORT';
INSERT INTO dbo.Users (FullName, Email, PasswordHash, RoleID)
SELECT v.FullName, v.Email, N'test-only-hash', r.RoleID FROM (VALUES
 (N'Fixture Admin', N'admin.fixture@example.invalid', N'ADMIN'),
 (N'Fixture Employee', N'employee.fixture@example.invalid', N'EMPLOYEE'),
 (N'Fixture Customer', N'customer.fixture@example.invalid', N'CUSTOMER'),
 (N'Fixture Support', N'support.fixture@example.invalid', N'SUPPORT')
) v(FullName, Email, RoleName) JOIN dbo.Roles r ON UPPER(r.RoleName)=v.RoleName;
INSERT INTO dbo.Employees (UserID, Department, JobTitle)
SELECT UserID, N'Fixture', N'Preservation Test' FROM dbo.Users WHERE Email=N'employee.fixture@example.invalid';`;
    runSql(database, seed);
}

function snapshot(database) {
    return runSql(database, `SELECT
JSON_QUERY((SELECT RoleID, RoleName FROM dbo.Roles ORDER BY RoleID FOR JSON PATH)) AS roles,
JSON_QUERY((SELECT UserID, RoleID FROM dbo.Users ORDER BY UserID FOR JSON PATH)) AS users,
JSON_QUERY((SELECT EmployeeID, UserID FROM dbo.Employees ORDER BY EmployeeID FOR JSON PATH)) AS employees,
JSON_QUERY((SELECT r.RoleName, p.PermissionName FROM dbo.Roles r JOIN dbo.RolePermissions rp ON rp.RoleID=r.RoleID JOIN dbo.Permissions p ON p.PermissionID=rp.PermissionID ORDER BY r.RoleName,p.PermissionName FOR JSON PATH)) AS assignments,
JSON_QUERY((SELECT p.PermissionName FROM dbo.Roles r JOIN dbo.RolePermissions rp ON rp.RoleID=r.RoleID JOIN dbo.Permissions p ON p.PermissionID=rp.PermissionID WHERE UPPER(r.RoleName)=N'ADMIN' ORDER BY p.PermissionName FOR JSON PATH)) AS adminAssignments,
JSON_QUERY((SELECT r.RoleID, p.PermissionName FROM dbo.Roles r JOIN dbo.RolePermissions rp ON rp.RoleID=r.RoleID JOIN dbo.Permissions p ON p.PermissionID=rp.PermissionID WHERE UPPER(r.RoleName) NOT IN (N'ADMIN',N'CUSTOMER',N'AUDITOR') ORDER BY r.RoleID,p.PermissionName FOR JSON PATH)) AS unmanagedAssignments,
JSON_QUERY((SELECT fk.name AS ForeignKeyName, OBJECT_SCHEMA_NAME(fk.parent_object_id) AS SourceSchema, OBJECT_NAME(fk.parent_object_id) AS SourceTable, sc.name AS SourceColumn, OBJECT_SCHEMA_NAME(fk.referenced_object_id) AS TargetSchema, OBJECT_NAME(fk.referenced_object_id) AS TargetTable, tc.name AS TargetColumn, fk.delete_referential_action_desc AS DeleteAction, fk.update_referential_action_desc AS UpdateAction, fk.is_disabled AS IsDisabled, fk.is_not_trusted AS IsNotTrusted FROM sys.foreign_keys fk JOIN sys.foreign_key_columns fkc ON fkc.constraint_object_id=fk.object_id JOIN sys.columns sc ON sc.object_id=fkc.parent_object_id AND sc.column_id=fkc.parent_column_id JOIN sys.columns tc ON tc.object_id=fkc.referenced_object_id AND tc.column_id=fkc.referenced_column_id ORDER BY fk.name FOR JSON PATH)) AS foreignKeys
FOR JSON PATH, WITHOUT_ARRAY_WRAPPER;`);
}

const rollbackAssertions = `
IF COL_LENGTH(N'dbo.Roles', N'RoleKey') IS NOT NULL THROW 51990, 'Unexpected residual RoleKey column.', 1;
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name=N'UX_Roles_RoleKey_NonNull') THROW 51991, 'Unexpected residual RoleKey index.', 1;
`;

function expectMigrationFailure(database, mutateSql, extraAssertions = "") {
    if (mutateSql) runSql(database, mutateSql);
    const before = snapshot(database);
    let failed = false;
    try {
        runFile(database, roleKeyMigrationPath);
    } catch {
        failed = true;
    }
    assert.equal(failed, true, "migration should fail for invalid test fixture");
    runSql(database, `${rollbackAssertions}\n${extraAssertions}`);
    assert.equal(snapshot(database), before, "failure must leave all role, permission, user, and employee snapshots unchanged");
}

const integrationSkip = !integrationEnabled
    ? "Set ROLEKEY_SQLSERVER_TESTS=1 and ROLEKEY_TEST_SQL_SERVER to a local disposable SQL Server instance."
    : !isLocalServer
        ? "Integration tests refuse non-local SQL Server targets."
        : false;

test("SQL Server baseline creates the verified schema, including all seven checks", { skip: integrationSkip }, async () => {
    await withDisposableDatabase(async (database) => {
        runSql(database, `
IF (SELECT COUNT_BIG(*) FROM sys.tables t JOIN sys.schemas s ON s.schema_id=t.schema_id WHERE s.name=N'dbo') <> 14
    THROW 51900, 'Baseline table count mismatch.', 1;
IF CAST(DATABASEPROPERTYEX(DB_NAME(), 'Collation') AS nvarchar(128)) <> N'SQL_Latin1_General_CP1_CI_AS'
    THROW 51905, 'Disposable database collation mismatch.', 1;
IF (SELECT COUNT_BIG(*) FROM sys.check_constraints WHERE is_disabled=0 AND is_not_trusted=0) <> 7
    THROW 51901, 'Baseline CHECK constraint count mismatch.', 1;
IF (SELECT COUNT_BIG(*) FROM sys.foreign_keys WHERE is_disabled=0 AND is_not_trusted=0) <> 15
    THROW 51902, 'Baseline trusted foreign key count mismatch.', 1;
IF (SELECT COUNT(*) FROM sys.key_constraints WHERE name IN
 (N'PK__Roles__8AFACE3AF4628159', N'UQ__Roles__8A2B616099ACB423')) <> 2
    THROW 51903, 'Baseline role key constraints are absent.', 1;
IF EXISTS (SELECT name FROM (VALUES
 (N'CK_Accounts_Balance'), (N'CK_Accounts_Status'), (N'CK_Ledger_Amount'),
 (N'CK_Ledger_EntryType'), (N'CK_Transactions_Amount'), (N'CK_Transactions_Status'),
 (N'CK_Transactions_Type')) expected(name)
 WHERE NOT EXISTS (SELECT 1 FROM sys.check_constraints cc WHERE cc.name=expected.name AND cc.is_disabled=0 AND cc.is_not_trusted=0))
    THROW 51904, 'One or more named baseline checks are absent.', 1;
`);
    }, { seed: false });
});

test("SQL Server migration succeeds and preserves approved and unmanaged role state", { skip: integrationSkip }, async () => {
    await withDisposableDatabase(async (database) => {
        const before = JSON.parse(snapshot(database));
        runFile(database, roleKeyMigrationPath);
        const after = JSON.parse(snapshot(database));
        for (const field of ["roles", "users", "employees", "adminAssignments", "unmanagedAssignments", "foreignKeys"]) {
            assert.deepEqual(after[field], before[field], `${field} must remain byte-for-byte equivalent`);
        }
        runSql(database, `
IF (SELECT COUNT_BIG(*) FROM dbo.Roles WHERE RoleKey IN (N'ADMIN',N'CUSTOMER',N'AUDITOR')) <> 3 THROW 51910, 'Canonical keys mismatch.', 1;
IF EXISTS (SELECT 1 FROM dbo.Roles WHERE RoleKey IS NOT NULL AND RoleKey NOT IN (N'ADMIN',N'CUSTOMER',N'AUDITOR')) THROW 51911, 'Unsupported role keyed.', 1;
IF (SELECT COUNT_BIG(*) FROM dbo.RolePermissions rp JOIN dbo.Roles r ON r.RoleID=rp.RoleID WHERE r.RoleKey=N'ADMIN') <> 15 THROW 51912, 'Admin permissions changed.', 1;
IF (SELECT COUNT_BIG(*) FROM dbo.RolePermissions rp JOIN dbo.Roles r ON r.RoleID=rp.RoleID WHERE r.RoleKey=N'CUSTOMER') <> 7 THROW 51913, 'Customer permissions mismatch.', 1;
IF (SELECT COUNT_BIG(*) FROM dbo.RolePermissions rp JOIN dbo.Roles r ON r.RoleID=rp.RoleID WHERE r.RoleKey=N'AUDITOR') <> 3 THROW 51914, 'Auditor permissions mismatch.', 1;
IF (SELECT COUNT_BIG(*) FROM dbo.RolePermissions rp JOIN dbo.Roles r ON r.RoleID=rp.RoleID WHERE UPPER(r.RoleName)=N'EMPLOYEE') <> 7 THROW 51915, 'Employee assignments changed.', 1;
IF (SELECT COUNT_BIG(*) FROM dbo.RolePermissions rp JOIN dbo.Roles r ON r.RoleID=rp.RoleID WHERE UPPER(r.RoleName)=N'SUPPORT') <> 1 THROW 51916, 'Custom role assignments changed.', 1;
IF (SELECT COUNT_BIG(*) FROM dbo.Users) <> 4 OR (SELECT COUNT_BIG(*) FROM dbo.Employees) <> 1 THROW 51917, 'User or Employee rows changed.', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes i JOIN sys.tables t ON t.object_id=i.object_id JOIN sys.schemas s ON s.schema_id=t.schema_id JOIN sys.index_columns ic ON ic.object_id=i.object_id AND ic.index_id=i.index_id AND ic.key_ordinal=1 JOIN sys.columns c ON c.object_id=ic.object_id AND c.column_id=ic.column_id WHERE s.name=N'dbo' AND t.name=N'Roles' AND i.name=N'UX_Roles_RoleKey_NonNull' AND i.is_unique=1 AND i.has_filter=1 AND c.name=N'RoleKey' AND REPLACE(REPLACE(REPLACE(UPPER(i.filter_definition),N'[',N''),N']',N''),N' ',N'') LIKE N'%ROLEKEYISNOTNULL%') THROW 51918, 'Filtered unique index mismatch.', 1;
`);
    });
});

for (const [name, mutation] of [
    ["missing canonical role", `DELETE rp FROM dbo.RolePermissions rp JOIN dbo.Roles r ON r.RoleID=rp.RoleID WHERE UPPER(r.RoleName)=N'AUDITOR'; DELETE dbo.Roles WHERE UPPER(RoleName)=N'AUDITOR';`],
    ["duplicate normalized role", `ALTER TABLE dbo.Roles DROP CONSTRAINT UQ__Roles__8A2B616099ACB423; INSERT INTO dbo.Roles(RoleName) VALUES (N' admin ');`],
    ["missing permission", `DELETE rp FROM dbo.RolePermissions rp JOIN dbo.Permissions p ON p.PermissionID=rp.PermissionID WHERE p.PermissionName=N'ManageRoles'; DELETE dbo.Permissions WHERE PermissionName=N'ManageRoles';`],
    ["duplicate normalized permission", `ALTER TABLE dbo.Permissions DROP CONSTRAINT UQ__Permissi__0FFDA357C9327C22; INSERT INTO dbo.Permissions(PermissionName) VALUES (N'viewaccounts');`],
    ["unexpected permission assignment", `INSERT INTO dbo.RolePermissions(RoleID,PermissionID) SELECT r.RoleID,p.PermissionID FROM dbo.Roles r CROSS JOIN dbo.Permissions p WHERE UPPER(r.RoleName)=N'CUSTOMER' AND p.PermissionName=N'UpdateAccount';`]
]) {
    test(`SQL Server migration aborts safely for ${name}`, { skip: integrationSkip }, async () => {
        await withDisposableDatabase(async (database) => expectMigrationFailure(database, mutation));
    });
}

test("SQL Server migration refuses a conflicting pre-existing RoleKey without overwriting it", { skip: integrationSkip }, async () => {
    await withDisposableDatabase(async (database) => {
        runSql(database, `ALTER TABLE dbo.Roles ADD RoleKey nvarchar(20) NULL; UPDATE dbo.Roles SET RoleKey=N'UNSUPPORTED' WHERE UPPER(RoleName)=N'ADMIN';`);
        const beforeAssignments = snapshot(database);
        let failed = false;
        try { runFile(database, roleKeyMigrationPath); } catch { failed = true; }
        assert.equal(failed, true);
        runSql(database, `IF (SELECT RoleKey FROM dbo.Roles WHERE UPPER(RoleName)=N'ADMIN') <> N'UNSUPPORTED' THROW 51930, 'Conflicting key was changed.', 1; IF EXISTS (SELECT 1 FROM sys.indexes WHERE name=N'UX_Roles_RoleKey_NonNull') THROW 51931, 'Index unexpectedly created.', 1;`);
        assert.equal(snapshot(database), beforeAssignments);
    });
});

test("SQL Server failure after DDL rolls back column, index, and permission changes", { skip: integrationSkip }, async () => {
    await withDisposableDatabase(async (database) => {
        runSql(database, `CREATE TRIGGER dbo.TestAbortRoleKeyWrite ON dbo.RolePermissions AFTER INSERT, DELETE AS BEGIN; THROW 51940, 'Test-only forced rollback.', 1; END;`);
        const before = snapshot(database);
        let failed = false;
        try { runFile(database, roleKeyMigrationPath); } catch { failed = true; }
        assert.equal(failed, true);
        runSql(database, rollbackAssertions);
        assert.equal(snapshot(database), before);
    });
});
