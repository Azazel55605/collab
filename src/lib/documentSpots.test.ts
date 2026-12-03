import { expect, it } from 'vitest';

import type { LocalVaultMeta } from '../types/vault';

import { parseSpot, spotLink } from './documentSpots';
import { noteHeadings } from './noteHeadings';

it('round trips a vault and a timestamp without exposing its filesystem path', () => {
  const vault: LocalVaultMeta = {
    id: 'local-id',
    name: 'test',
    path: '/private/location',
    isEncrypted: false,
    lastOpened: 0,
  };
  const link = spotLink(vault, 'Week 1/A (1)#2.mp4', { kind: 'time', value: 1699 }, '28:19');
  expect(link).not.toContain('/private/');
  expect(parseSpot(link.slice(link.indexOf('](#') + 2, -1))).toMatchObject({
    vault: 'local-id',
    path: 'Week 1/A (1)#2.mp4',
    spot: { kind: 'time', value: 1699 },
  });
  expect(parseSpot('#collab-document?vault=test&path=..%2Ff.pdf&kind=page&value=2')).toBeNull();
});
it('locates duplicate Markdown headings while skipping fenced examples', () => {
  expect(
    noteHeadings('# A\n\n```\n# Ignored\n```\n\nA\n===\n').map(({ text, occurrence }) => [
      text,
      occurrence,
    ]),
  ).toEqual([
    ['A', 0],
    ['A', 1],
  ]);
});
