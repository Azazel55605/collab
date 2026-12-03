import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { useEditorStore } from '../../store/editorStore';
import { useVaultStore } from '../../store/vaultStore';
import type { CalendarEvent } from '../../types/calendar';
import type { NoteFile } from '../../types/vault';

import { CalendarLectureProvider, LectureMenuItems } from './CalendarLecture';

vi.mock('../ui/context-menu', () => ({
  ContextMenuItem: ({
    onSelect,
    children,
  }: {
    onSelect: () => void;
    children: React.ReactNode;
  }) => <button onClick={onSelect}>{children}</button>,
}));
const client = vi.hoisted(() => ({ createDocument: vi.fn(), readDocument: vi.fn() }));
vi.mock('../../lib/vaultClient', () => ({ createVaultClient: () => client }));
const vault = { id: 'v', name: 'Course', path: '/v', isEncrypted: false, lastOpened: 0 };
const file = (path: string): NoteFile => ({
  name: path.split('/').pop()!,
  relativePath: path,
  extension: path.split('.').pop()!,
  isFolder: false,
  modifiedAt: 1,
  size: 1,
});
const item = {
  kind: 'event',
  id: 'e',
  recurrenceSeriesId: 'series',
  calendarId: 'cal',
  title: 'Databases',
  start: { kind: 'date', date: '2026-12-03' },
  attachments: [
    { kind: 'vaultFile', vaultId: 'v', path: 'handout.pdf' },
    { kind: 'vaultFile', vaultId: 'v', path: 'practice.sql' },
    { kind: 'vaultFile', vaultId: 'other', path: 'other.pdf' },
  ],
} as CalendarEvent;
beforeEach(() => {
  localStorage.clear();
  useEditorStore.getState().resetSession('/v');
  useVaultStore.setState({
    vault,
    isVaultLocked: false,
    fileTree: ['handout.pdf', 'practice.sql'].map(file),
    refreshFileTree: vi.fn(),
  });
  client.createDocument.mockImplementation(async (path: string) =>
    useVaultStore.setState((state) => ({ fileTree: [...state.fileTree, file(path)] })),
  );
});
it('configures a series without creating a note and reopens the dated note on a repeated start', async () => {
  render(
    <CalendarLectureProvider profileId="p">
      <LectureMenuItems item={item} date="2026-12-03" />
    </CalendarLectureProvider>,
  );
  fireEvent.click(screen.getByText('Lecture setup…'));
  expect(screen.getByText('handout.pdf')).toBeTruthy();
  expect(screen.getByText('practice.sql')).toBeTruthy();
  expect(screen.queryByText('other.pdf')).toBeNull();
  fireEvent.click(screen.getByText('Save setup'));
  expect(client.createDocument).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Start lecture'));
  await waitFor(() =>
    expect(useEditorStore.getState().activeTabPath).toBe('2026-12-03 Databases.md'),
  );
  fireEvent.click(screen.getByText('Start lecture'));
  await waitFor(() => expect(useVaultStore.getState().refreshFileTree).toHaveBeenCalledTimes(3));
  expect(client.createDocument).toHaveBeenCalledTimes(1);
  expect(useEditorStore.getState().openTabs.map((tab) => tab.relativePath)).toEqual([
    'handout.pdf',
    'practice.sql',
    '2026-12-03 Databases.md',
  ]);
});
