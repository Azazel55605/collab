# Database Queries And Read-Only Results

Use the [database workspace](./database-workspace.md) to connect or open a file.
The [release validation matrix](../build/database-release-validation.md) records
current acceptance status.
Raw SQL runs with the connected account's permissions; it can write or administer
the server. Query result grids are read-only. Eligible SQL Server base tables have a separate edit mode.

## Run SQL

Open a database session from an active connection. The SQL editor stays pinned to
that session and database. **Run batch** executes the document; **Run selection**
executes the selection, falling back to the document when empty. Ctrl/Cmd+Enter
uses the same selection rule. The source is read-only while results are arriving
so errors cannot point into a different draft.

A standalone `GO` line separates sequential server batches. The lexer respects
strings, quoted/bracketed identifiers, line comments and nested block comments.
`GO -- comment` and `GO--comment` work. SQLCMD directives and GO repeat counts are
rejected before any batch runs. Selections and error locations use UTF-16 offsets,
including text containing emoji. **Messages** explains syntax, missing or ambiguous
names, key and constraint violations, and other recognized failures. It shows
the engine error number and, when the source identifies it, the unresolved name.
**Show source** jumps to the submitted
selection, the SQL Server line or matching identifier, or the SQLite prepare
error position. Editing or replacing the draft clears the jump. Driver messages
can contain SQL values, so native adapters send a diagnostic category and offsets.

**Cancel query** requests cooperative cancellation and waits for bounded protocol
settlement. Cancellation does not undo already committed statements. Each new
physical connection establishes `IMPLICIT_TRANSACTIONS OFF`; user SQL can still
open/change transactions. A post-execution probe checks database context,
`XACT_STATE()` and `@@TRANCOUNT`. The latter distinguishes a retained user
transaction from the probe's own autocommit read transaction. Open/failed states
remain visible. **Begin transaction**, **Commit transaction**, and **Roll back
transaction** send fixed commands on the pinned session. Commit requires
confirmation. SQL Server commits nested transactions one level at a time, so the
badge stays open until the outermost transaction is committed. Rollback resolves
the whole transaction, including a failed transaction.

Connection loss, failed cancellation settlement, worker failure or unverified
context never becomes an apparently idle, reusable connection. The physical
session is retired and an unknown outcome is explicit. Nothing reconnects or
replays a statement automatically. `USE` or another context change retires the
session rather than silently changing its pinned database badge.

## Results, Browsing And Export

Result-set tabs preserve each set's column metadata and exact typed values.
The editor starts above a smaller results pane. Drag the divider or focus it
and use the arrow keys to resize the panes. Failed runs select **Messages**,
which shows the error number and a source jump when available. The error stays
visible while you revise the query. Result sets remain available from their tabs.
Messages and affected-row counts are separate from rows. The grid virtualizes
rows and columns; click or press Enter/Space on a cell for the read-only inspector.
NULL, empty text, exact bigint/decimal strings, binary Base64, temporal offsets and
explicit unsupported/truncated values remain distinct. Numerics never pass through
JavaScript Number. Unsupported native types remain read-only and identified.

**Browse metadata** shows schemas/objects/columns/indexes in a separate native
session. An object's **Browse rows** action or the schema/table fields opens a
bounded preview in the current pinned query session. Identifiers are quoted
natively; a contains-text filter is a bound parameter with literal LIKE escaping.
The preview stops at 500 rows and does not imply a stable sort or pagination key.
Use SQL for an explicit order, projection or more specific query.

The SQL editor loads the current login’s visible tables, views and columns when
a query tab becomes idle. Type a name or press **Ctrl+Space**. After
`FROM` or `JOIN`, choose a table or view. With `FROM Orders AS o` in the
statement, typing `o.` offers its columns. Shared column names in joins include
the table alias. SQL Server table suggestions include their schema.

The tab caches at most 1,000 catalog columns within a 1 MiB budget. A partial
catalog is marked in the editor. Typing uses the cached names. Schema changes
and completed transactions refresh the catalog when the tab is idle. Use
**Refresh SQL suggestions** after another session changes the database or
permissions. A catalog failure leaves keyword completion and SQL editing available.

**Copy Markdown table** puts the current result set's headers and loaded rows on
the clipboard. Paste it into a note to keep the result with your SQL. Multiline
cells keep their line breaks and truncation markers remain visible.

**Export loaded CSV** and **Export typed JSON** export only the current retained
result set. They never rerun SQL. Truncation markers remain visible; JSON retains
the typed NULL/empty/precision distinctions. CSV quotes fields and protects text
cells and headers from spreadsheet formula interpretation; use JSON for lossless
exchange. A native save picker grants destination authority, and an atomic staged
write saves the bounded payload. No filesystem path crosses back from the picker
to the renderer. Results are not written into vaults or synced automatically.

## Edit Table Rows

Choose a schema and table in the browse controls, then select **Edit table
rows**. The optional contains filter also applies to this view. Collab loads up
to 100 rows ordered by the selected key. Filter to reach rows beyond this
window. Queries, views, and ineligible tables remain available through the
read-only workspace.

Eligibility requires a SQL Server base table with a primary key or an
unfiltered, enabled unique index over non-null, non-computed columns. The login
needs SELECT, VIEW DEFINITION, and the appropriate permissions for the requested
writes. Phase 3 supports up to 32 columns with bounded exact integers, decimals,
bits, text, binary, GUIDs, dates, and modern time types. Unicode text is
supported in nchar/nvarchar. Writes to char/varchar accept ASCII to avoid
code-page loss. Unsupported types and enabled INSTEAD OF triggers make a table
ineligible. Identity, computed, and rowversion columns are read-only. Existing
key values are read-only.

Select a cell to stage an edit or delete its row. **Insert row** opens a form for
writable columns. Value, NULL, and database default are distinct choices where
allowed. Review the pending changes and select **Apply** to commit them
together. A successful Apply shows values returned by SQL Server, including
generated identities, defaults, and changes made by AFTER triggers, then
reloads the window. A refresh failure keeps the commit receipt visible.

The native adapter keeps the metadata and original values in memory and
accepts only snapshot and row handles for that tab. Apply opens a separate
connection with the same login. It holds a table lock while rechecking
metadata, uses parameterized statements, and verifies exactly one affected row
per change. The predicates compare the key and rowversion when present, or
compare the exact bytes and length of each original value. Changes roll back
together on a conflict or a rejected statement. A conflict keeps the staged
values available for review. Reloading discards them explicitly.

Apply allows at most 128 changes with a 1 MiB request and result limit. The
server lock wait is capped at three seconds, and the mutation work has a
20-second deadline. An unconfirmed commit is marked **Apply outcome unknown**.
Verify the data in a new session before making further edits. Close the
affected session explicitly to resolve the local warning.

### Phase 3 verification

Disposable native fixtures passed on SQL Server 2019, 2022, and 2025. They cover
key eligibility, forged row and snapshot handles, generated values, AFTER
triggers, all-or-nothing constraint rollback, competing updates with rowversion
and original values, schema changes, and manual transaction disposal. The
fixture simulates losing the acknowledgement after a real commit and verifies
that one write remains and the snapshot cannot be applied again.

Chromium preview checks used simulated IPC for staging, conflict review,
reloading, generated values, and manual transaction controls. Installed
Windows, Linux, macOS, and Flatpak verification remains open.

## Scripts, History And Disposal

**Open .sql** and **Save .sql** use relative paths in the current unlocked vault
through `vaultClient`, including its encryption, hosted/offline and revision
boundaries. New local scripts start empty, without a Markdown heading. Scripts
use the existing UTF-8 note transport; Markdown reference discovery/rewrites skip
SQL source so string literals cannot be changed by note renames. A generic file
view does not connect or execute SQL. The query workspace loads script text only
on an explicit Open action; receiving/opening text never grants execution authority.

Saved script references retain vault identity, version and base text across tab
and workspace switches. Changing vaults requires a new destination; saves never
silently follow a vault switch. Conflicts preserve the draft and require reload
or Save As. An asynchronous Open cannot overwrite edits made while its read was
pending. SQL text can contain sensitive literals: only explicit script saves use
normal file sync. Passwords, result sets and query history remain separate.

History is native session memory only, capped at 100 entries / 1 MiB. Selecting
history loads text without executing it, and refuses to replace dirty SQL. Clear
history is explicit; closing a session or a successful profile teardown removes
it. Browser stores contain no persistent history or results. Frontend SQL/result
caches follow native registry snapshots and are discarded when their sessions
close; switching views preserves active caches and result pulling.

Ctrl/Cmd+Tab cycles database sessions and Ctrl/Cmd+W opens a discard confirmation,
without closing hidden document tabs. Ctrl/Cmd+S in the editor opens script Save.
A session close explicitly discards its SQL draft/results/history, stops running
work and closes the physical socket. It never commits a transaction; committed
changes cannot be undone by closing. Disconnect/edit/remove refuse unresolved
sessions and dirty drafts until the tabs are resolved or explicitly closed.
Quit and profile changes are blocked by dirty drafts, staged row edits, or unresolved native work;
a rejected profile change restores the previous local profile.

## Bounded Native Stream

`database/query.rs` owns one worker per active query and a two-credit result
queue. `database_query_poll` acknowledges only the exact previous sequence; it
replays an unacknowledged frame and rejects stale IDs, forged bindings and invalid
acknowledgements. Metadata, rows, messages, counts and completion share the same
window. The worker reserves credit before another row/native value read; renderer
failure cannot keep server work running indefinitely.

| Boundary                            | Limit / behavior                                                            |
| ----------------------------------- | --------------------------------------------------------------------------- |
| Physical connections                | 8 globally, including metadata and pending handshakes                       |
| SQL / batch count                   | 1 MiB UTF-8 / 128 GO batches                                                |
| Query / command deadline            | 300 seconds overall / 120 seconds per server batch                          |
| Slow consumer                       | 5-second credit deadline, then cancel or retire                             |
| Cancel settlement / state probe     | 3 seconds each; failure retires the socket                                  |
| Frame                               | At most 128 rows / 256 KiB encoded                                          |
| Outstanding frames                  | 2, at most 512 KiB encoded, including pending acknowledgement               |
| Whole result across all sets/events | 100,000 rows / 8 MiB encoded, with completion reserve                       |
| Cell / row admission                | 64 KiB encoded cell / conservative 64 KiB row                               |
| Large PLP values                    | Read at most 16 KiB wire prefix; show a bounded preview and stop explicitly |
| Legacy text/ntext/image LOBs        | Refuse before row materialization; use an explicit bounded cast/projection  |
| Result sets / messages / counts     | 256 / 256 / 1,024 per execution                                             |
| Driver diagnostics                  | INFO and ERROR each bounded to 256 entries / 64 KiB per command             |
| Export request                      | 16 MiB; only already loaded results                                         |

Native frame bounds exclude fixed status-poll envelopes, OS socket buffers and
renderer object overhead. Queue credits bound native retained frames, while the
frontend retains only the admitted 8 MiB result representation per live session.
They are not a claim that the entire process uses 8 MiB. Decoder, IPC, allocator
and rendering costs need installed-platform qualification separately.

Microsoft `mssql-tds` 0.4.0 buffers diagnostics before application drains. The
[local vendor patch](../../vendor/mssql-tds/COLLAB-PATCH.md) adds opt-in INFO/ERROR
bounds and removes SQL text from the two used execution tracing spans. Exhausted
diagnostics cause explicit truncation/failure and settlement or retirement. No
advisory is suppressed. The isolated Phase 0 comparison still uses the published
release, while production registry fixtures exercise the patched native adapter.

## Validation

See the [release validation matrix](../build/database-release-validation.md)
for the current fixture commands, platform status, and installed test cases.
Historical Phase 2 evidence remains available for the
[SQL Server driver fixture](../build/database-phase2-evidence.json) and
[Chromium with mocked IPC](../build/database-phase2-browser-evidence.json).

## Local SQLite

In **Databases**, choose **Open SQLite**, **Open SQLite read-only**, or
**Create SQLite**. Select a local `.sqlite`, `.sqlite3`, or `.db` file. A native
session pins the selected file until you close the tab. Read-only mode opens
the file with SQLite's read-only flag. If the path is moved or replaced, close
the tab and select the intended file again.

Browse the `main` schema or use the names loaded by the query editor. The SQLite SQL editor
executes semicolon-separated statements and uses the same typed results,
cancellation, export, and manual transaction controls. The local driver
restricts SQL to the selected database and disallows attachment, extension
loading and changes to journal or connection settings. Write locks wait up to
two seconds. Check transaction status before retrying work after cancellation.

The grid supports ordinary tables with a non-null primary key or a suitable
nonpartial unique index, including composite keys on `WITHOUT ROWID` tables.
Keyless tables, views, generated cells and existing key values remain read-only.
The value editor lets you choose the SQLite storage class. SQLite applies the
column's affinity and constraints when storing the value. Apply holds a writer
transaction while comparing the key and all original values, including their
storage classes. A conflict rolls back the batch. The committed receipt shows
the stored values, including defaults and trigger updates.

Use **Save backup…** to save a new consistent local copy. Vault import uses the
same SQLite online backup mechanism to capture committed WAL data in a standalone
binary attachment. The server stores these snapshots as `application/vnd.sqlite3`
with normal asset permissions, hashes and quotas. Use **Save SQLite copy…** in
the file tree, choose a new destination, and open that file from Databases.
Edits belong to the copy. Import another snapshot when you want to share the
updated database. SQLite journals and WAL sidecars belong with the live file.

## MariaDB

MariaDB tabs use the MariaDB SQL dialect and the pinned database as the schema.
Run one server-prepared statement at a time. The editor supports selection,
typed results and completion from visible metadata. The connection starts in
strict mode with UTC timestamps and autocommit enabled. Observe the transaction
badge after running SQL. MariaDB can implicitly commit a transaction before
executing DDL.

Cancellation closes the client session. The server can still settle an
in-flight statement, so check the database before retrying. A lost commit
reply is shown as an unknown outcome. Collab never replays the operation.

Grid editing requires an ordinary InnoDB table with a non-null primary or
full unique key and supported column types. The SQL login needs write
privileges for the staged operations and a direct `TRIGGER` grant at table,
database or server scope so Collab can check for triggers. Tables with
triggers, views, keyless tables, nontransactional engines and unsupported
types remain available for browsing. Generated and auto-increment cells are
read-only. Exact integers and decimals use strings in the UI. Bound values
and a strict SQL mode protect against silent engine or value substitution.
Update counts report matched rows, including unchanged values.

Apply holds a table metadata lock while rechecking eligibility and uses
locking reads to compare every original value, including case differences
under case-insensitive collations. The batch rolls back if a row changed or a
statement fails. Successful edits return generated values and defaults.

The disposable TLS fixture is available as
`./scripts/database-mariadb-fixture.sh 11.4` or
`./scripts/database-mariadb-fixture.sh 10.11`. It uses loopback networking,
isolated credentials and a temporary CA.

## Edit The Schema

Open **Edit schema…** from an idle database session, or choose **Edit table
schema** beside a table in **Browse metadata**. A preview shows the native SQL
and its locking, commit, and data-loss implications. **Apply schema change**
consumes that preview. Collab rechecks metadata under the engine's lock before
running DDL. A stale preview requires another review.

| Operation                                                               | SQL Server | MariaDB | SQLite                                     |
| ----------------------------------------------------------------------- | ---------- | ------- | ------------------------------------------ |
| Create a table with typed columns and an optional composite primary key | Yes        | Yes     | Yes                                        |
| Add a nullable column                                                   | Yes        | Yes     | Yes                                        |
| Create an ordinary or unique index                                      | Yes        | Yes     | Yes                                        |
| Add a primary key to an existing table                                  | Yes        | Yes     | At table creation                          |
| Rename a column                                                         | —          | —       | Native rename with dependency validation   |
| Drop a column                                                           | —          | —       | Bounded rewrite with explicit confirmation |

SQL Server uses a dedicated transaction, a table lock for existing targets, and
database-level VIEW DEFINITION to detect schema changes. MariaDB uses a dedicated
connection and requires SELECT and LOCK TABLES on an existing InnoDB target, in
addition to the relevant DDL permissions. Its DDL commits implicitly. An
unconfirmed commit or DDL reply is shown as an unknown outcome.

SQLite validates the selected file and schema version under a writer
transaction. The bounded drop uses SQLite's native table rewrite for
ordinary nullable columns without defaults or direct index membership, on
files up to 64 MiB. Views, triggers, target-table CHECK constraints, and incoming
or outgoing foreign keys block a drop. SQLite revalidates the rest of the
schema before committing. A column rename uses SQLite's native dependency
rewrites and rejects ambiguous references. Arbitrary type conversions and
rebuilds involving unsupported dependencies are outside the structured editor.
