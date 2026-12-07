import { useEffect, useMemo, useRef, useState } from 'react';

import { FileCode2, FolderOpen, History, Play, RefreshCw, Save, Square } from 'lucide-react';
import { toast } from 'sonner';

import { type CatalogTable, loadCompletionCatalog } from '../../lib/database/completionCatalog';
import {
  ensureQuery,
  executeQuery,
  idleStatus,
  updateQuery,
  useDatabaseQueries,
} from '../../lib/database/queryStore';
import { openTableEdit } from '../../lib/database/tableEditing';
import { exportResults, markdownResultTable } from '../../lib/database/values';
import {
  databaseError,
  databaseQueryError,
  diagnosticIdentifier,
  sourceLocation,
} from '../../lib/databaseErrors';
import { documentVaultIdentity } from '../../lib/documentPaneContext';
import { tauriCommands } from '../../lib/tauri';
import { createVaultClient } from '../../lib/vaultClient';
import { useVaultStore } from '../../store/vaultStore';
import type {
  DatabaseBinding,
  DatabaseEngine,
  DatabaseHistoryEntry,
  DatabaseSqliteFile,
} from '../../types/database';
import {
  DocumentToolStrip,
  DocumentTopBarButton,
  documentTopBarGroupClass,
  DocumentTopBarIconButton,
} from '../layout/DocumentTopBar';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { ConfirmDialog } from '../ui/confirm-dialog';
import { FormDialog, FormField } from '../ui/form-dialog';
import { Input } from '../ui/input';
import { PickerDialog } from '../ui/picker-dialog';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '../ui/resizable';
import { Tabs, TabsList, TabsTrigger } from '../ui/tabs';

import ResultGrid from './ResultGrid';
import SqlEditor, { type SqlEditorHandle } from './SqlEditor';
import TableEditDialog from './TableEditDialog';

const noTables: CatalogTable[] = [];

export default function QueryPanel({
  token,
  binding,
  sqlite,
  engine = 'sql_server',
  schemaRevision = 0,
}: {
  token: string;
  binding: DatabaseBinding;
  sqlite?: DatabaseSqliteFile;
  engine?: DatabaseEngine;
  schemaRevision?: number;
}) {
  const maria = engine === 'maria_db';
  const tab = useDatabaseQueries((state) => state.tabs[binding.tab_id]);
  const vault = useVaultStore((state) => state.vault);
  const locked = useVaultStore((state) => state.isVaultLocked);
  const editor = useRef<SqlEditorHandle | null>(null);
  const [browse, setBrowse] = useState({
    schema: tab?.browse?.schema ?? (sqlite ? 'main' : maria ? binding.database : 'dbo'),
    table: tab?.browse?.table ?? '',
    filter_column: tab?.browse?.filter_column ?? '',
    filter_text: tab?.browse?.filter_text ?? '',
  });
  const [set, setSet] = useState('0');
  const [history, setHistory] = useState<DatabaseHistoryEntry[] | null>(null);
  const script = tab?.script ?? null;
  const [fileAction, setFileAction] = useState<'open' | 'save' | null>(null);
  const [path, setPath] = useState('query.sql');
  const [working, setWorking] = useState(false);
  const [confirmCommit, setConfirmCommit] = useState(false);
  useEffect(() => {
    ensureQuery(binding);
    void tauriCommands
      .databaseQueryStatus(token, binding)
      .then((status) => updateQuery(binding.tab_id, (tab) => ({ ...tab, status })))
      .catch(() => {});
  }, [token, binding]);
  const status = tab?.status ?? idleStatus;
  const running = !!tab?.receiving || ['running', 'cancelling', 'finishing'].includes(status.phase);
  const retired = ['retired', 'outcome_unknown'].includes(status.phase);
  const editingBusy = !!tab?.edit?.busy;
  const canControlTransaction = !running && !retired && !editingBusy;
  const catalogIdle =
    !!tab && !running && !retired && !editingBusy && status.transaction === 'none';
  const revision = tab?.catalogRevision ?? 0;
  useEffect(() => {
    if (catalogIdle) void loadCompletionCatalog(token, binding, schemaRevision);
  }, [catalogIdle, token, binding, revision, schemaRevision]);
  const catalog =
    tab?.catalog?.token === token &&
    tab.catalog.revision === revision &&
    tab.catalog.schemaRevision === schemaRevision
      ? tab.catalog
      : undefined;
  const catalogLabel =
    catalog?.state === 'loading'
      ? 'Loading SQL suggestions…'
      : catalog?.state === 'failed'
        ? 'Retry SQL suggestions'
        : 'Refresh SQL suggestions';
  const result = tab?.results[Number(set)];
  const sets = useMemo(() => Object.keys(tab?.results ?? {}), [tab?.results]);
  const job = async (action: () => Promise<void>) => {
    setWorking(true);
    try {
      await action();
    } catch (error) {
      toast.error(databaseError(error));
    } finally {
      setWorking(false);
    }
  };
  const run = (selection: boolean) => {
    if (!tab || running || retired || editingBusy) return;
    void executeQuery(token, binding, selection ? editor.current?.selection() : undefined);
  };
  const file = async () => {
    if (!vault || locked || !tab) throw 'wrong_binding';
    if (!path.toLowerCase().endsWith('.sql')) throw 'invalid_script_path';
    const client = createVaultClient(vault);
    const identity = documentVaultIdentity(vault)!;
    if (fileAction === 'open') {
      if (tab.dirty) throw 'dirty_script';
      const document = await client.readDocument(path);
      if (new TextEncoder().encode(document.content).length > 1024 * 1024) throw 'limit_reached';
      const current = useDatabaseQueries.getState().tabs[binding.tab_id];
      if (!current) throw 'wrong_binding';
      if (current.sql !== tab.sql) throw 'dirty_script';
      updateQuery(binding.tab_id, (t) => ({
        ...t,
        sql: document.content,
        dirty: false,
        script: { vaultId: identity, path, version: document.version, base: document.content },
      }));
    } else {
      let previous = script;
      if (!previous || previous.path !== path || previous.vaultId !== identity) {
        await client.createDocument(path);
        const document = await client.readDocument(path);
        previous = { vaultId: identity, path, version: document.version, base: document.content };
      }
      const saved = await client.writeDocument(path, tab.sql, previous.version, previous.base);
      if (saved.conflict) throw 'script_conflict';
      const nextScript = {
        ...previous,
        version: saved.version,
        base: saved.mergedContent ?? tab.sql,
      };
      updateQuery(binding.tab_id, (t) => ({
        ...t,
        script: nextScript,
        dirty: t.sql !== tab.sql,
        sql: t.sql === tab.sql ? (saved.mergedContent ?? tab.sql) : t.sql,
      }));
      toast.success(saved.offlineQueued ? 'SQL script queued for sync.' : 'SQL script saved.');
    }
    setFileAction(null);
  };
  const stopped = tab?.reason && tab.reason !== 'complete' ? tab.reason : null;
  const errorName = tab?.error && diagnosticIdentifier(tab.sql, tab.error);
  const messagesCount =
    (tab?.messages.length ?? 0) + (tab?.counts.length ?? 0) + Number(!!tab?.error);
  const showMessages =
    !running &&
    (!!tab?.error || !!stopped || (!!status.query_id && !sets.length && messagesCount > 0));
  useEffect(() => {
    if (running) setSet('0');
    else if (showMessages) setSet('messages');
  }, [running, showMessages]);
  if (!tab) return <p className="p-4 text-sm text-muted-foreground">Opening query editor…</p>;
  return (
    <section
      className="flex min-h-0 flex-1 flex-col overflow-y-auto"
      aria-label="SQL query workspace"
    >
      <DocumentToolStrip className="shrink-0 border-b border-border/50">
        <div className={documentTopBarGroupClass}>
          <DocumentTopBarButton
            variant="default"
            disabled={running || retired || editingBusy || !tab.sql.trim()}
            onClick={() => run(false)}
            title="Run (Ctrl+Enter)"
          >
            <Play />
            {maria ? 'Run statement' : 'Run batch'}
          </DocumentTopBarButton>
          <DocumentTopBarButton
            disabled={running || retired || editingBusy || !tab.sql.trim()}
            onClick={() => run(true)}
          >
            Run selection
          </DocumentTopBarButton>
          {running && (
            <DocumentTopBarButton
              disabled={!status.query_id}
              onClick={() => {
                if (status.query_id)
                  void job(() =>
                    tauriCommands.databaseQueryCancel(token, binding, status.query_id!),
                  );
              }}
            >
              <Square /> Cancel query
            </DocumentTopBarButton>
          )}
        </div>
        <div className={documentTopBarGroupClass}>
          <Badge variant="outline">
            {status.phase} · Transaction {status.transaction}
          </Badge>
          {tab.dirty && <Badge variant="secondary">Unsaved SQL</Badge>}
          {status.transaction === 'none' && (
            <DocumentTopBarButton
              disabled={!canControlTransaction}
              onClick={() => void executeQuery(token, binding, undefined, 'begin')}
            >
              Begin transaction
            </DocumentTopBarButton>
          )}
          {status.transaction === 'open' && (
            <DocumentTopBarButton
              disabled={!canControlTransaction}
              onClick={() => setConfirmCommit(true)}
            >
              Commit transaction
            </DocumentTopBarButton>
          )}
          {['open', 'failed'].includes(status.transaction) && (
            <DocumentTopBarButton
              disabled={!canControlTransaction}
              onClick={() => void executeQuery(token, binding, undefined, 'rollback')}
            >
              Roll back transaction
            </DocumentTopBarButton>
          )}
        </div>
        <div className="flex-1" />
        <div className={documentTopBarGroupClass}>
          <DocumentTopBarIconButton
            aria-label="Session history"
            title="Session history"
            disabled={working || running}
            onClick={() =>
              void job(async () =>
                setHistory(await tauriCommands.databaseQueryHistory(token, binding)),
              )
            }
          >
            <History />
          </DocumentTopBarIconButton>
          <DocumentTopBarIconButton
            aria-label="Open .sql"
            title="Open .sql file"
            disabled={working || !vault || locked || running}
            onClick={() => {
              setPath(script?.path ?? 'query.sql');
              setFileAction('open');
            }}
          >
            <FolderOpen />
          </DocumentTopBarIconButton>
          <DocumentTopBarIconButton
            aria-label="Save .sql"
            title="Save as .sql file"
            disabled={working || !vault || locked}
            onClick={() => {
              setPath(script?.path ?? 'query.sql');
              setFileAction('save');
            }}
          >
            <Save />
          </DocumentTopBarIconButton>
          <DocumentTopBarIconButton
            disabled={!catalogIdle || catalog?.state === 'loading'}
            onClick={() => void loadCompletionCatalog(token, binding, schemaRevision, true)}
            aria-label={catalogLabel}
            title={catalogLabel}
          >
            <RefreshCw className={catalog?.state === 'loading' ? 'animate-spin' : undefined} />
          </DocumentTopBarIconButton>
        </div>
      </DocumentToolStrip>
      {catalog?.state === 'failed' && (
        <p role="status" className="px-3 py-1 text-xs text-muted-foreground">
          SQL name suggestions are unavailable. {catalog.error}
        </p>
      )}
      {catalog?.partial && (
        <p role="status" className="px-3 py-1 text-xs text-muted-foreground">
          SQL suggestions include part of this database’s catalog. Browse metadata to find other
          objects.
        </p>
      )}
      <div
        className="flex shrink-0 items-center gap-2 overflow-x-auto px-2 pb-2"
        aria-label="Browse table or view"
      >
        <Input
          className="w-28"
          aria-label="Table schema"
          readOnly={maria}
          value={browse.schema}
          onChange={(event) => setBrowse((v) => ({ ...v, schema: event.target.value }))}
        />
        <Input
          className="w-40"
          aria-label="Table or view name"
          placeholder="Table or view"
          value={browse.table}
          onChange={(event) => setBrowse((v) => ({ ...v, table: event.target.value }))}
        />
        <Input
          className="w-36"
          aria-label="Filter column"
          placeholder="Filter column"
          value={browse.filter_column}
          onChange={(event) => setBrowse((v) => ({ ...v, filter_column: event.target.value }))}
        />
        <Input
          className="w-40"
          aria-label="Contains text"
          placeholder="Contains text"
          value={browse.filter_text}
          onChange={(event) => setBrowse((v) => ({ ...v, filter_text: event.target.value }))}
        />
        <Button
          size="sm"
          variant="outline"
          disabled={running || retired || editingBusy || !browse.table || !browse.schema}
          onClick={() =>
            void executeQuery(token, binding, undefined, false, {
              ...browse,
              filter_column: browse.filter_column || null,
            })
          }
        >
          Browse 500 rows
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={
            sqlite?.read_only ||
            !canControlTransaction ||
            status.transaction !== 'none' ||
            !!tab.edit ||
            !browse.table ||
            !browse.schema
          }
          onClick={() =>
            void openTableEdit(token, binding, {
              ...browse,
              filter_column: browse.filter_column || null,
            })
          }
        >
          Edit table rows
        </Button>
        {tab.edit?.visible === false && (
          <Button
            size="sm"
            variant="destructive"
            onClick={() =>
              updateQuery(binding.tab_id, (current) =>
                current.edit ? { ...current, edit: { ...current.edit, visible: true } } : current,
              )
            }
          >
            Review unresolved edit
          </Button>
        )}
      </div>
      {tab.browse && (
        <p className="shrink-0 px-3 pb-1 text-xs text-muted-foreground">
          Browsing {tab.browse.schema}.{tab.browse.table} · up to 500 rows
        </p>
      )}
      <p className="shrink-0 px-3 pb-2 text-xs text-muted-foreground">
        {script?.path ?? 'Untitled SQL'} · Ctrl/Cmd+Enter runs the selection, or the whole script
        when empty.{' '}
        {maria
          ? 'Run one MariaDB statement at a time. DDL may commit an open transaction. Grid editing requires a keyed, trigger-free InnoDB table.'
          : sqlite
            ? 'SQLite statements use semicolons. Result grids are read-only.'
            : 'SQL runs with your account’s permissions. Result grids are read-only. GO separates batches.'}
      </p>
      <ResizablePanelGroup orientation="vertical" className="min-h-72 flex-1">
        <ResizablePanel defaultSize="68%" minSize="28%">
          <div className="flex h-full min-h-0 flex-col">
            <SqlEditor
              value={tab.sql}
              engine={engine}
              readOnly={running}
              schema={catalog?.tables ?? noTables}
              handle={editor}
              onRun={() => run(true)}
              onSave={() => {
                if (!vault || locked) {
                  toast.error('Open an unlocked vault to save SQL scripts.');
                  return;
                }
                setPath(script?.path ?? 'query.sql');
                setFileAction('save');
              }}
              onChange={(value) =>
                updateQuery(binding.tab_id, (t) => ({
                  ...t,
                  sql: value,
                  dirty: true,
                }))
              }
            />
          </div>
        </ResizablePanel>
        <ResizableHandle withHandle aria-label="Resize SQL editor and query output" />
        <ResizablePanel defaultSize="32%" minSize="20%">
          <div className="flex h-full min-h-0 flex-col">
            <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border/50 p-2">
              <Tabs value={set} onValueChange={setSet}>
                <TabsList aria-label="Query result sets">
                  {sets.map((id) => (
                    <TabsTrigger key={id} value={id}>
                      Result {Number(id) + 1}
                    </TabsTrigger>
                  ))}
                  <TabsTrigger value="messages">Messages ({messagesCount})</TabsTrigger>
                </TabsList>
              </Tabs>
              {result && (
                <>
                  <span className="text-xs text-muted-foreground">
                    {result.rows.length.toLocaleString()} loaded rows
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={running || working}
                    onClick={() =>
                      void job(async () => {
                        await tauriCommands.databaseQueryExport(
                          token,
                          binding,
                          exportResults(result, false),
                          false,
                        );
                      })
                    }
                  >
                    Export loaded CSV
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={running || working}
                    onClick={() =>
                      void job(async () => {
                        await tauriCommands.databaseQueryExport(
                          token,
                          binding,
                          exportResults(result, true),
                          true,
                        );
                      })
                    }
                  >
                    Export typed JSON
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={running || working}
                    onClick={() =>
                      void job(async () => {
                        await navigator.clipboard.writeText(markdownResultTable(result));
                        toast.success('Copied loaded results as a Markdown table.');
                      })
                    }
                  >
                    Copy Markdown table
                  </Button>
                </>
              )}
            </div>
            {set === 'messages' ? (
              <div
                className="min-h-0 flex-1 overflow-auto p-3 font-mono text-xs"
                aria-label="Query messages"
              >
                {tab.error && (
                  <div role="alert" className="pb-2 text-destructive">
                    {databaseQueryError(tab.error.code, engine)}
                    {tab.error.server_code !== null && ` Database error ${tab.error.server_code}.`}
                    {tab.error.source && ' ' + sourceLocation(tab.sql, tab.error.source) + '.'}
                    {errorName && <code className="ml-1 font-mono">{errorName}</code>}
                    {tab.error.outcome_unknown &&
                      ' Outcome unknown. Verify the database before rerunning; no query is replayed automatically.'}
                    {tab.error.source && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          editor.current?.focusRange(
                            tab.error!.source!.start_utf16,
                            tab.error!.source!.end_utf16,
                          )
                        }
                      >
                        Show source
                      </Button>
                    )}
                  </div>
                )}
                {stopped && (
                  <p role="status" className="shrink-0 px-3 py-2 text-sm text-muted-foreground">
                    Stopped: {stopped.replace(/_/g, ' ')}. Results may be partial. Cancellation does
                    not undo committed statements.
                  </p>
                )}
                {tab.messages.map((message, index) => (
                  <pre key={index} className="whitespace-pre-wrap break-all">
                    {message}
                  </pre>
                ))}
                {tab.counts.map((count, index) => (
                  <p key={`count:${index}`}>{count} rows affected</p>
                ))}
                {messagesCount === 0 && !stopped && (
                  <p className="text-muted-foreground">No server messages.</p>
                )}
              </div>
            ) : result ? (
              <ResultGrid key={`${status.query_id}:${set}`} result={result} />
            ) : (
              <p className="p-4 text-sm text-muted-foreground">
                Run SQL to display results. No statements run when a script is opened.
              </p>
            )}
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
      {tab.edit && tab.edit.visible !== false && (
        <TableEditDialog token={token} binding={binding} draft={tab.edit} />
      )}
      {confirmCommit && (
        <ConfirmDialog
          open
          onOpenChange={setConfirmCommit}
          tone="warning"
          title="Commit this session’s transaction?"
          description={
            'Commit pending SQL changes on the pinned session.' +
            (engine === 'sql_server'
              ? ' A nested transaction stays open until its outermost level is committed.'
              : '')
          }
          cancelLabel="Keep transaction open"
          confirmLabel="Confirm commit"
          confirmDisabled={!canControlTransaction || status.transaction !== 'open'}
          onConfirm={() => {
            setConfirmCommit(false);
            void executeQuery(token, binding, undefined, 'commit');
          }}
        />
      )}
      {history && (
        <QueryHistoryPicker
          history={history}
          disabled={tab.dirty || running}
          onClose={() => setHistory(null)}
          onLoad={(sql) => {
            updateQuery(binding.tab_id, (t) => ({ ...t, sql, dirty: true, script: null }));
            setHistory(null);
          }}
          onClear={() =>
            void job(async () =>
              setHistory(await tauriCommands.databaseQueryHistory(token, binding, true)),
            )
          }
        />
      )}
      {fileAction && (
        <FormDialog
          open
          onOpenChange={(open) => {
            if (!open) setFileAction(null);
          }}
          size="s"
          icon={<FileCode2 />}
          title={fileAction === 'open' ? 'Open SQL script' : 'Save SQL script'}
          description="A path inside the current vault. SQL text syncs like other files; connection secrets, history and results stay on this device. Opening never runs it."
          submitLabel={fileAction === 'open' ? 'Open script' : 'Save script'}
          busy={working}
          submitDisabled={!path.trim()}
          onSubmit={() => job(file)}
        >
          <FormField
            label="Vault relative .sql path"
            htmlFor="sql-script-path"
            hint={fileAction === 'save' ? 'Use a new name to save a copy.' : undefined}
          >
            <Input
              id="sql-script-path"
              autoFocus
              value={path}
              onChange={(event) => setPath(event.target.value)}
              className="h-9 font-mono text-[13px]"
            />
          </FormField>
        </FormDialog>
      )}
    </section>
  );
}

/** Session query history: pick an earlier query to load it (never runs it). */
function QueryHistoryPicker({
  history,
  disabled,
  onClose,
  onLoad,
  onClear,
}: {
  history: { executed_at: string; sql: string }[];
  disabled: boolean;
  onClose: () => void;
  onLoad: (sql: string) => void;
  onClear: () => void;
}) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const entries = history.map((entry, index) => ({ ...entry, key: String(index) }));
  const needle = query.trim().toLowerCase();
  const shown = needle
    ? entries.filter((entry) => entry.sql.toLowerCase().includes(needle))
    : entries;
  return (
    <PickerDialog
      open
      onOpenChange={(open) => !open && onClose()}
      size="m"
      className="h-[min(600px,calc(100vh-2rem))] sm:max-w-[680px]"
      icon={<History />}
      title="Session query history"
      description="Kept in memory only (up to 100 entries). Loading a query never runs it."
      query={query}
      onQueryChange={setQuery}
      searchPlaceholder="Search queries"
      groups={[{ items: shown }]}
      getKey={(entry) => entry.key}
      selectedKey={selected}
      onSelect={setSelected}
      renderItem={(entry) => (
        <div className="min-w-0">
          <p className="text-[11.5px] text-muted-foreground">{entry.executed_at}</p>
          <pre className="line-clamp-3 font-mono text-xs whitespace-pre-wrap break-all">
            {entry.sql.slice(0, 500)}
          </pre>
        </div>
      )}
      onPick={(entry) => onLoad(entry.sql)}
      pickDisabled={disabled}
      pickLabel={() => (disabled ? 'Save or discard the current SQL first' : 'Load query')}
      emptyText="No queries in this session yet."
      secondary={
        <Button variant="ghost" onClick={onClear}>
          Clear history
        </Button>
      }
    />
  );
}
