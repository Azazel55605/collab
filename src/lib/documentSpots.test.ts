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

it('opens an accessible file and applies a timestamp once metadata is ready', async () => {
  const { renderHook, waitFor } = await import('@testing-library/react');
  const { useEditorStore } = await import('../store/editorStore');
  const { useVaultStore } = await import('../store/vaultStore');
  const { openSpotLink, useDocumentSpot } = await import('./documentSpots');
  const vault: LocalVaultMeta = {
    id: 'loc',
    path: '/v',
    name: 'v',
    lastOpened: 1,
    isEncrypted: false,
  };
  const path = 'class.mp4';
  useEditorStore.getState().resetSession(vault.path);
  useVaultStore.setState({
    vault,
    isVaultLocked: false,
    fileTree: [
      { name: path, relativePath: path, isFolder: false, extension: 'mp4', size: 1, modifiedAt: 1 },
    ],
  });
  const link = spotLink(vault, path, { kind: 'time', value: 87 }, '1:27');
  const received: number[] = [];
  openSpotLink(link.slice(link.indexOf('](#') + 2, -1));
  await waitFor(() => expect(useEditorStore.getState().activeTabPath).toBe(path));
  const hook = renderHook(
    ({ ready }: { ready: boolean }) =>
      useDocumentSpot(path, ready, (spot) => {
        if (spot.kind === 'time') received.push(spot.value);
      }),
    { initialProps: { ready: false } },
  );
  expect(received).toEqual([]);
  hook.rerender({ ready: true });
  hook.rerender({ ready: true });
  expect(received).toEqual([87]);
  hook.unmount();
});
