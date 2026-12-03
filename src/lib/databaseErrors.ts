import type { DatabaseEngine, DatabaseExecutionError } from '../types/database';

const messages: Record<string, string> = {
  sql_syntax:
    'SQL syntax error. Check the keywords, commas, parentheses and quoting in the statement.',
  unknown_object:
    'The table or view could not be found. Check its schema, spelling and visibility in this database.',
  unknown_column:
    'The column or qualified name could not be resolved. Check the column name and the table alias used in this statement.',
  ambiguous_column: 'More than one table has this column. Qualify it with a table name or alias.',
  name_already_exists:
    'That object or column name is already in use. Inspect the existing definition or choose another name.',
  duplicate_key:
    'A primary key or unique constraint would be violated. Check for an existing row with the same key.',
  required_value:
    'A required column has no value. Supply a value for each non-nullable column that has no default.',
  constraint_violation:
    'A foreign key or check constraint would be violated. Check the related rows and the table’s constraint definitions.',
  invalid_value:
    'A value does not fit its target data type. Check its format, length, precision and range.',
  column_count_mismatch:
    'The number of supplied values does not match the columns. Compare the column list with the values or SELECT list.',
  raised_exception:
    'The database raised an application-defined exception. Check the rules in the statement, stored procedure or trigger.',
  division_by_zero: 'The statement divided by zero. Check the divisor or handle zero explicitly.',
  deadlock:
    'The database rolled back this transaction to resolve a deadlock. Review the transaction before starting it again.',
  database_unavailable:
    'This login could not open the requested database. Check the database name, availability and access for this login.',
  password_required: 'Enter the SQL password for this connection.',
  invalid_identifier: 'Enter a valid schema, table, column or index name.',
  read_only_result:
    'This result cannot be edited safely. Browse the rows or select a table with an eligible key.',
  row_conflict: 'Another operation changed the row. Reload it and review your pending edits.',
  missing_concurrency_predicate:
    'The original row version is missing. Reload the rows before applying changes.',
  schema_dependency:
    'A dependency prevents this schema change. Check the affected columns, indexes and constraints.',
  backpressure: 'Result delivery stalled. Review the session status and use a smaller result set.',
  file_exists: 'A file already exists at that path. Choose a different name for the SQL script.',
  invalid_script_path: 'Choose a file with the .sql extension.',
  dirty_script: 'Save the current SQL draft or open another query tab before opening a script.',
  database_moved:
    'The SQLite file moved or was replaced. Close the session and select the file again.',
  database_read_only: 'The SQLite file is read-only.',
  database_locked:
    'Another database operation is holding a lock. Wait for it to finish and try again.',
  invalid_database: 'The selected file could not be opened as a SQLite database.',
  script_conflict:
    'The saved SQL script changed. Your draft is kept; reload it or save under a new name.',
  busy: 'This session is executing a query. Cancel it or wait for completion.',
  unresolved_session:
    'Resolve the running query, open transaction or unknown outcome before closing or changing this session.',
  query_failed:
    'The database rejected the statement. Review the statement and any reported error number.',
  cancelled: 'The query was cancelled. Previously committed statements are not undone.',
  invalid_sequence:
    'Result delivery was interrupted. The query will be stopped; reconnect explicitly.',
  stale_query: 'This execution is no longer active.',
  data_conversion: 'A result value could not be decoded safely.',
  credential_store_unavailable:
    'The operating system credential store is locked or unavailable. Unlock it, or choose session-only storage and enter your password when connecting.',
  credential_cleanup_failed:
    'A database credential could not be removed. Unlock the system credential store, then save or remove this connection again to retry cleanup.',
  schema_conflict:
    'The connection settings changed while this operation was running. Review the current settings and try again.',
  authentication_failed:
    'The database rejected the login. Check the SQL username and password and whether the login is enabled.',
  tls_rejected:
    'The server certificate could not be verified. Check whether the server presents a trusted certificate for the hostname in the connection settings.',
  permission_denied:
    'This account lacks permission for the operation. Check its access to the database and the referenced objects.',
  connection_failed:
    'The connection was lost or could not be opened. Check the server address and network, then disconnect and reconnect explicitly.',
  timeout:
    'The database operation did not finish in time. Check the session status before retrying.',
  wrong_binding: 'This connection or session is no longer active. Reopen the database workspace.',
  limit_reached:
    'A query, result or workspace limit was reached. Narrow the SQL/results or close unused sessions.',
  invalid_parameter:
    'Check the connection fields and use a plain hostname or IP address with a separate TCP port.',
  unsupported:
    'This operation is unavailable for this database engine, server version, or desktop package.',
};
/** Native IPC can reject with a stable code, an edit failure, or a JS Error. Only
 * known codes have display text; driver messages can contain SQL values. */
export function databaseErrorCode(error: unknown): string {
  const code =
    typeof error === 'object' && error && 'code' in error
      ? error.code
      : error instanceof Error
        ? error.message
        : error;
  return typeof code === 'string' && Object.prototype.hasOwnProperty.call(messages, code)
    ? code
    : 'operation_failed';
}

export function databaseError(error: unknown): string {
  return (
    messages[databaseErrorCode(error)] ??
    'The database operation could not be completed. Check the connection and session status before retrying.'
  );
}

export function databaseQueryError(code: string, engine: DatabaseEngine = 'sql_server'): string {
  if (engine === 'maria_db' && code === 'cancelled') {
    return 'The client stopped waiting and closed this session. Check the database before rerunning the statement.';
  }
  if (engine === 'maria_db' && code === 'query_failed') {
    return 'MariaDB rejected the statement. Check its error number and run one statement at a time.';
  }
  if (code === 'unsupported' && engine === 'maria_db')
    return 'Run one MariaDB statement at a time. Select the statement to execute.';
  if (code === 'unsupported' && engine === 'sqlite')
    return 'This SQLite operation is unavailable in the database workspace.';
  if (code === 'unsupported')
    return 'This SQL operation is unsupported. Use plain GO delimiters; SQLCMD commands and GO repeat counts are unavailable.';
  if (code === 'invalid_parameter') return 'Check the SQL text, selection and table/filter fields.';
  return databaseError(code);
}

export function sourceLocation(
  sql: string,
  range: { start_utf16: number; end_utf16: number },
): string {
  const start = Math.max(0, Math.min(range.start_utf16, sql.length));
  const before = sql.slice(0, start);
  const line = before.split('\n').length;
  const column = start - before.lastIndexOf('\n');
  const endLine =
    line +
    sql
      .slice(start, range.end_utf16)
      .replace(/\r?\n$/, '')
      .split('\n').length -
    1;
  return endLine > line ? `Source lines ${line}–${endLine}` : `Line ${line}, column ${column}`;
}

/** Present a short name only when the submitted source range covers a complete
 * identifier. Offsets and diagnostic categories are the only native inputs. */
export function diagnosticIdentifier(sql: string, error: DatabaseExecutionError): string | null {
  if (
    !error.source ||
    !['unknown_column', 'unknown_object', 'ambiguous_column'].includes(error.code)
  )
    return null;
  const { start_utf16: from, end_utf16: to } = error.source;
  if (to <= from || to - from > 256) return null;
  const text = sql.slice(from, to);
  if (!/^[\p{L}_#@][\p{L}\p{M}\p{N}_$#@]*(?:\.[\p{L}_#@][\p{L}\p{M}\p{N}_$#@]*)*$/u.test(text))
    return null;
  const part = /[\p{L}\p{M}\p{N}_$#@]/u;
  return part.test(sql.charAt(from - 1)) || part.test(sql.charAt(to)) ? null : text;
}
