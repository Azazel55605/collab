import { expect, it } from 'vitest';

import { databaseError, databaseQueryError, sourceLocation } from './databaseErrors';

it('recognizes safe IPC and JS errors without displaying raw diagnostics', () => {
  expect(databaseError({ code: 'duplicate_key', message: 'secret' })).toContain(
    'unique constraint',
  );
  expect(databaseError(new Error('required_value'))).toContain('required column');
  expect(databaseError('authentication_failed')).toContain('rejected the login');
  expect(databaseError('password_required')).toContain('Enter the SQL password');
  for (const reason of [
    new Error('private_value'),
    { code: 'constructor' },
    'toString',
    'private_value',
  ]) {
    expect(databaseError(reason)).toMatch(/^The database operation/);
  }
  expect(databaseQueryError('unsupported', 'sqlite')).toContain('SQLite');
  expect(sourceLocation('-- 🌍\nSELECT x', { start_utf16: 13, end_utf16: 14 })).toBe(
    'Line 2, column 8',
  );
});
