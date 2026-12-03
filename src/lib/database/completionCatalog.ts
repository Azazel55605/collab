import type { DatabaseBinding, DatabaseMetadataItem } from '../../types/database';
import { databaseError } from '../databaseErrors';
import { tauriCommands } from '../tauri';

import { updateQuery, useDatabaseQueries } from './queryStore';

export interface CatalogTable {
  schema: string;
  name: string;
  columns: string[];
}

export interface CompletionCatalog {
  token: string;
  revision: number;
  schemaRevision: number;
  state: 'loading' | 'ready' | 'failed';
  tables: CatalogTable[];
  partial: boolean;
  error?: string;
}

export function catalogTables(items: DatabaseMetadataItem[]): CatalogTable[] {
  const schemas = new Map<string, Map<string, CatalogTable>>();
  const result: CatalogTable[] = [];
  for (const { detail: schema, kind: name, name: column } of items) {
    let tables = schemas.get(schema);
    if (!tables) schemas.set(schema, (tables = new Map()));
    let table = tables.get(name);
    if (!table) {
      table = { schema, name, columns: [] };
      tables.set(name, table);
      result.push(table);
    }
    table.columns.push(column);
  }
  return result;
}

export async function loadCompletionCatalog(
  token: string,
  binding: DatabaseBinding,
  schemaRevision: number,
  force = false,
) {
  const tab = useDatabaseQueries.getState().tabs[binding.tab_id];
  if (
    !tab ||
    tab.binding.profile_id !== binding.profile_id ||
    tab.binding.connection_id !== binding.connection_id ||
    tab.binding.database !== binding.database ||
    tab.binding.session_id !== binding.session_id ||
    tab.binding.generation !== binding.generation
  )
    return;
  const revision = tab.catalogRevision ?? 0;
  const existing = tab.catalog;
  if (
    !force &&
    existing?.token === token &&
    existing.revision === revision &&
    existing.schemaRevision === schemaRevision
  )
    return;
  const request: CompletionCatalog = {
    token,
    revision,
    schemaRevision,
    state: 'loading',
    tables: [],
    partial: false,
  };
  updateQuery(binding.tab_id, (current) => ({ ...current, catalog: request }));
  let result: CompletionCatalog;
  try {
    const page = await tauriCommands.databaseMetadata(token, binding.connection_id, binding, {
      kind: 'completion',
      after: '0:0',
      catalog: true,
    });
    result = {
      ...request,
      state: 'ready',
      tables: catalogTables(page.items),
      partial: page.next !== null,
    };
  } catch (error) {
    result = { ...request, state: 'failed', error: databaseError(error) };
  }
  updateQuery(binding.tab_id, (current) =>
    current.catalog === request && (current.catalogRevision ?? 0) === revision
      ? { ...current, catalog: result }
      : current,
  );
}
