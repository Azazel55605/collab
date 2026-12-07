import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { DEFAULT_NOTE_PAGE_SETTINGS } from '../lib/notePageLayout';
import { usePrintImageRepair } from '../lib/printImageReferences';
import { useNotePageStore } from '../store/notePageStore';
import { useVaultStore } from '../store/vaultStore';

import NotePrintView from './NotePrintView';

const client = vi.hoisted(() => ({ readDocument: vi.fn(), readAssetDataUrl: vi.fn() }));
vi.mock('../lib/vaultClient', () => ({ createVaultClient: () => client }));
vi.mock('../components/editor/NotePageControls', () => ({
  NotePageControls: () => <div>Page layout</div>,
}));
vi.mock('../components/editor/PaginatedNotePreview', () => ({
  PaginatedNotePreview: ({
    content,
    onReady,
  }: {
    content: string;
    onReady: (pages: number, unavailable?: string[]) => void;
  }) => (
    <div>
      <span>{content}</span>
      <button onClick={() => onReady(3)}>Finish pagination</button>
      <button onClick={() => onReady(1, ['old.png'])}>Finish with missing image</button>
    </div>
  ),
}));

beforeEach(() => {
  useVaultStore.setState({
    vault: { id: 'test-vault', path: '/vault', name: 'Vault', isEncrypted: false, lastOpened: 0 },
  });
  useNotePageStore.setState({ settings: DEFAULT_NOTE_PAGE_SETTINGS });
  client.readDocument.mockResolvedValue({ content: 'Saved note' });
  vi.spyOn(window, 'print').mockImplementation(() => {});
});

it('waits for pagination and prints only after an explicit request', async () => {
  render(<NotePrintView relativePath="Note.md" />);
  await screen.findByText('Saved note');
  const print = screen.getByRole('button', { name: 'Print / Save PDF' }) as HTMLButtonElement;
  expect(print.disabled).toBe(true);
  expect(window.print).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Finish pagination'));
  expect(screen.getByRole('status').textContent).toBe('3 pages');
  fireEvent.click(print);
  await waitFor(() => expect(window.print).toHaveBeenCalledOnce());
});

it('renders the current unsaved snapshot without reloading an older stored note', async () => {
  render(<NotePrintView relativePath="Note.md" contentSnapshot="Fresh unsaved edit" />);
  await screen.findByText('Fresh unsaved edit');
  expect(client.readDocument).not.toHaveBeenCalled();
});

it('locates a replacement for a missing image in the exact preview snapshot', async () => {
  const file = 'Pictures/New image.png';
  useVaultStore.setState({
    fileTree: [
      {
        relativePath: file,
        name: 'New image.png',
        isFolder: false,
        size: 12,
        extension: 'png',
        modifiedAt: 1,
      },
    ],
  });
  const content = '# Lab\n\n![Clock](old.png)';
  const close = vi.fn();
  render(<NotePrintView relativePath="Notes/Lab.md" contentSnapshot={content} onClose={close} />);
  fireEvent.click(await screen.findByText('Finish with missing image'));
  expect(screen.getByRole('alert').textContent).toContain('old.png');
  expect(screen.getByRole('button', { name: 'Find in note' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Locate file/ }));
  fireEvent.click(await screen.findByText(file));
  fireEvent.click(screen.getByRole('button', { name: 'Use image' }));
  expect(close).toHaveBeenCalledOnce();
  const request = usePrintImageRepair.getState().request!;
  expect(request).toMatchObject({
    path: 'Notes/Lab.md',
    content,
    replacement: 'Pictures/New%20image.png',
  });
  expect(content.slice(request.ref.from, request.ref.to)).toBe('old.png');
});
