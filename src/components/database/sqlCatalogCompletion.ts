import type { Completion, CompletionContext, CompletionSource } from '@codemirror/autocomplete';
import { MariaSQL, MSSQL, sql, SQLite } from '@codemirror/lang-sql';
import { syntaxTree } from '@codemirror/language';
import type { Text } from '@codemirror/state';

import type { CatalogTable } from '../../lib/database/completionCatalog';
import type { DatabaseEngine } from '../../types/database';

type SqlNode = ReturnType<typeof syntaxTree>['topNode'];
const nameNode = (node: SqlNode) => /^(?:QuotedIdentifier|Identifier)$/.test(node.name);
const relationKeyword = /^(?:FROM|JOIN|UPDATE|INTO)$/i;
const clauseEnd = /^(?:WHERE|ON|SET|GROUP|ORDER|HAVING|LIMIT|VALUES|UNION)$/i;

function identifier(text: string) {
  const close = text[0] === '[' ? ']' : text[0];
  return ['[', '"', '`'].includes(text[0]) && text.endsWith(close)
    ? text
        .slice(1, -1)
        .split(close + close)
        .join(close)
    : text;
}

function nameParts(doc: Text, node: SqlNode, before = Infinity): string[] {
  if (nameNode(node)) return [identifier(doc.sliceString(node.from, node.to))];
  const parts: string[] = [];
  for (let part = node.firstChild; part && part.to <= before; part = part.nextSibling) {
    if (nameNode(part)) parts.push(identifier(doc.sliceString(part.from, part.to)));
  }
  return parts;
}

function matchingTables(tables: CatalogTable[], path: string[]) {
  if (path.length < 1 || path.length > 2) return [];
  const name = path[path.length - 1];
  const schema = path.length === 2 ? path[0] : undefined;
  const exact = tables.filter((t) => t.name === name && (!schema || t.schema === schema));
  return exact.length
    ? exact
    : tables.filter(
        (t) =>
          t.name.toLowerCase() === name.toLowerCase() &&
          (!schema || t.schema.toLowerCase() === schema.toLowerCase()),
      );
}

function queryScope(node: SqlNode, doc: Text): SqlNode | null {
  for (let scope: SqlNode | null = node; scope; scope = scope.parent) {
    if (scope.name === 'Statement') return scope;
    if (
      scope.name === 'Parens' &&
      /^\(\s*(?:SELECT|WITH)\b/i.test(
        doc.sliceString(scope.from, Math.min(scope.to, scope.from + 80)),
      )
    )
      return scope;
  }
  return null;
}

function nextToken(node: SqlNode) {
  let next = node.nextSibling;
  while (next && /Comment/.test(next.name)) next = next.nextSibling;
  return next;
}

function tableReferences(
  scope: SqlNode | null,
  context: CompletionContext,
  tables: CatalogTable[],
  engine: DatabaseEngine,
) {
  const doc = context.state.doc;
  const refs: { table: CatalogTable; alias: string }[] = [];
  let expectTable = false;
  let inFrom = false;
  for (let part = scope?.firstChild; part; part = part.nextSibling) {
    if (/Comment/.test(part.name)) continue;
    const word = doc.sliceString(part.from, Math.min(part.from + 12, part.to));
    if (
      engine === 'sql_server' &&
      part.name === 'Keyword' &&
      /^GO$/i.test(word) &&
      /^\s*GO\s*(?:--.*)?$/i.test(doc.lineAt(part.from).text)
    ) {
      if (part.from >= context.pos) break;
      refs.length = 0;
      inFrom = expectTable = false;
      continue;
    }
    if (part.name === 'Keyword' && relationKeyword.test(word)) {
      inFrom = /^FROM$/i.test(word);
      expectTable = true;
      continue;
    }
    if (inFrom && word === ',') {
      expectTable = true;
      continue;
    }
    if (clauseEnd.test(word)) inFrom = false;
    if (expectTable && (nameNode(part) || part.name === 'CompositeIdentifier')) {
      const matches = matchingTables(tables, nameParts(doc, part));
      if (matches.length === 1) {
        let next = nextToken(part);
        if (next?.name === 'Keyword' && /^AS$/i.test(doc.sliceString(next.from, next.to)))
          next = nextToken(next);
        const alias =
          next && nameNode(next)
            ? identifier(doc.sliceString(next.from, next.to))
            : matches[0].name;
        refs.push({ table: matches[0], alias });
      }
    }
    expectTable = false;
  }
  return refs;
}

export function catalogCompletionSource(
  tables: CatalogTable[],
  engine: DatabaseEngine,
): CompletionSource {
  const opening = engine === 'sql_server' ? '[' : engine === 'maria_db' ? '`' : '"';
  const closing = opening === '[' ? ']' : opening;
  const quote = (name: string) => opening + name.split(closing).join(closing + closing) + closing;
  const schemas = [...new Set(tables.map((t) => t.schema))];
  const tableOption = (t: CatalogTable, qualified: boolean): Completion => ({
    label: t.name,
    type: 'table',
    detail: t.schema,
    apply: qualified ? quote(t.schema) + '.' + quote(t.name) : quote(t.name),
  });
  const roots = [
    ...schemas.map((name) => ({ label: name, type: 'namespace', apply: quote(name) })),
    ...tables.map((t) => tableOption(t, engine === 'sql_server')),
  ];
  const column = (label: string, detail: string): Completion => ({
    label,
    type: 'property',
    detail,
    apply: quote(label),
  });

  return (context: CompletionContext) => {
    const { state, pos } = context;
    const doc = state.doc;
    const tree = syntaxTree(state);
    const node = tree.resolveInner(pos, -1);
    if (/Comment|String/.test(node.name)) return null;
    const editingName = nameNode(node) || /^(Keyword|Type|Builtin)$/.test(node.name);
    const from = editingName ? node.from : pos;
    const composite = node.name === '.' || editingName ? node.parent : null;
    const path = composite?.name === 'CompositeIdentifier' ? nameParts(doc, composite, from) : [];
    if (!editingName && !path.length && !context.explicit) return null;
    // At trailing whitespace the parser may already be outside the statement.
    const left = tree.topNode.childBefore(pos);
    const scope =
      queryScope(node, doc) ??
      (left?.name === 'Statement' && left.lastChild?.name !== ';' ? left : null);
    const refs = tableReferences(scope, context, tables, engine);
    let options: Completion[];
    if (path.length) {
      const alias =
        path.length === 1
          ? (refs.find((r) => r.alias === path[0]) ??
            refs.find((r) => r.alias.toLowerCase() === path[0].toLowerCase()))
          : undefined;
      const matches = alias ? [alias.table] : matchingTables(tables, path);
      options =
        matches.length === 1 ? matches[0].columns.map((c) => column(c, matches[0].name)) : [];
      if (path.length === 1 && !alias) {
        options.push(
          ...tables
            .filter((t) => t.schema.toLowerCase() === path[0].toLowerCase())
            .map((t) => tableOption(t, false)),
        );
      }
    } else {
      options = [...roots];
      const before = doc.sliceString(Math.max(0, from - 80), from);
      if (!/\b(?:FROM|JOIN|UPDATE|INTO)\s*$/i.test(before)) {
        const owners = refs.length ? refs : tables.map((table) => ({ table, alias: table.name }));
        const counts = new Map<string, number>();
        for (const { table } of owners)
          for (const name of table.columns) {
            const key = name.toLowerCase();
            counts.set(key, (counts.get(key) ?? 0) + 1);
          }
        for (const { table, alias } of owners) {
          if (refs.length && alias !== table.name)
            options.push({
              label: alias,
              type: 'constant',
              detail: table.name,
              apply: quote(alias),
            });
          for (const name of table.columns) {
            const item = column(name, table.schema + '.' + table.name);
            if (refs.length && (counts.get(name.toLowerCase()) ?? 0) > 1) {
              item.label = alias + '.' + name;
              item.apply = quote(alias) + '.' + quote(name);
            }
            options.push(item);
          }
        }
      }
    }
    // Include the existing delimiter in the replacement and in CodeMirror's
    // filter text when the user has already started a quoted identifier.
    let to = editingName ? node.to : pos;
    if (node.name === 'QuotedIdentifier') {
      const open = doc.sliceString(from, from + 1);
      const close = open === '[' ? ']' : open;
      if (doc.sliceString(node.to - 1, node.to) !== close) to = pos;
      options = options.map((o) => ({
        ...o,
        label: open + o.label.split(close).join(close + close) + close,
      }));
    }
    return options.length ? { from, to, options } : null;
  };
}

export function sqlEditorLanguage(tables: CatalogTable[], engine: DatabaseEngine) {
  const dialect = engine === 'sqlite' ? SQLite : engine === 'maria_db' ? MariaSQL : MSSQL;
  return [
    sql({ dialect }),
    dialect.language.data.of({ autocomplete: catalogCompletionSource(tables, engine) }),
  ];
}
