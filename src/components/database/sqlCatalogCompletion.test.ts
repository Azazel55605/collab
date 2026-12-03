import { CompletionContext, type CompletionSource } from '@codemirror/autocomplete';
import { EditorState } from '@codemirror/state';
import { expect, it } from 'vitest';

import type { DatabaseEngine } from '../../types/database';

import { sqlEditorLanguage } from './sqlCatalogCompletion';

const tables = [
  { schema: 'sales', name: 'Orders', columns: ['id', 'total', 'unit price'] },
  { schema: 'sales', name: 'People', columns: ['id', 'fullName'] },
  { schema: 'private', name: 'a.b', columns: ['__proto__', 'x]y'] },
];
async function suggestions(text: string, engine: DatabaseEngine = 'sql_server') {
  const pos = text.indexOf('|');
  const state = EditorState.create({
    doc: text.replace('|', ''),
    extensions: sqlEditorLanguage(tables, engine),
  });
  const context = new CompletionContext(state, pos, true);
  const sources = state.languageDataAt<CompletionSource>('autocomplete', pos);
  const results = await Promise.all(sources.map((source) => source(context)));
  return results.flatMap((result) => result?.options ?? []);
}

it('offers visible tables and views directly at FROM and still offers SQL keywords', async () => {
  const result = await suggestions('SELECT * FROM Or|');
  expect(result).toContainEqual(
    expect.objectContaining({ label: 'Orders', detail: 'sales', apply: '[sales].[Orders]' }),
  );
  expect(result.find((c) => c.label.toUpperCase() === 'SELECT')).toBeTruthy();
  expect(result.some((c) => c.type === 'property')).toBe(false);
});
it('resolves a qualified schema, a table, and aliases from a join in the active statement', async () => {
  expect(await suggestions('SELECT * FROM sales.|')).toContainEqual(
    expect.objectContaining({ label: 'People', apply: '[People]' }),
  );
  for (const text of [
    'SELECT sales.Orders.|',
    'SELECT o.| FROM sales.Orders AS o',
    'SELECT * FROM Orders o JOIN People p ON o.id = p.id WHERE o.|',
  ]) {
    const list = await suggestions(text);
    expect(list).toContainEqual(
      expect.objectContaining({ label: 'unit price', apply: '[unit price]' }),
    );
    expect(list.some((c) => c.label === 'fullName')).toBe(false);
  }
  expect(
    (await suggestions('SELECT p.| FROM Orders o JOIN People p ON o.id=p.id')).some(
      (c) => c.label === 'fullName',
    ),
  ).toBe(true);
});
it('suggests unqualified columns from the statement and qualifies collisions', async () => {
  const list = await suggestions('SELECT i| FROM Orders o JOIN People p ON o.id=p.id');
  expect(list).toContainEqual(expect.objectContaining({ label: 'p.id', apply: '[p].[id]' }));
  expect(list).toContainEqual(expect.objectContaining({ label: 'o.id', apply: '[o].[id]' }));
  expect(list.some((c) => c.label === '__proto__')).toBe(false);
  expect((await suggestions('SELECT tot| FROM Orders')).some((c) => c.label === 'total')).toBe(
    true,
  );
  expect(
    (await suggestions('SELECT * FROM Orders o; SELECT o.|')).some((c) => c.label === 'total'),
  ).toBe(false);
  const batch = await suggestions(
    'SELECT o.id FROM Orders o\nGO -- next batch\nSELECT o.| FROM People AS /* alias */ o',
  );
  expect(batch.some((c) => c.label === 'fullName')).toBe(true);
  expect(batch.some((c) => c.label === 'total')).toBe(false);
});
it('preserves literal dots, prototype-like names, quoting and dialect delimiters', async () => {
  expect(await suggestions('SELECT [private].[a.b].|')).toContainEqual(
    expect.objectContaining({ label: 'x]y', apply: '[x]]y]' }),
  );
  expect((await suggestions('SELECT [private].[a.b].|')).some((c) => c.label === '__proto__')).toBe(
    true,
  );
  expect(await suggestions('SELECT * FROM Or|', 'maria_db')).toContainEqual(
    expect.objectContaining({ label: 'Orders', apply: '`Orders`' }),
  );
  expect(await suggestions('SELECT * FROM Or|', 'sqlite')).toContainEqual(
    expect.objectContaining({ label: 'Orders', apply: '"Orders"' }),
  );
  expect((await suggestions("SELECT 'o.|' FROM Orders o")).some((c) => c.type === 'property')).toBe(
    false,
  );
});
