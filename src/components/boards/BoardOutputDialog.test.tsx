import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { tauriCommands } from '../../lib/tauri';

import BoardOutputDialog, { type BoardSnapshot } from './BoardOutputDialog';

vi.mock('../../lib/deck/exportPdf', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/deck/exportPdf')>()),
  canvasRasterizer: async () => new Uint8Array([255, 216, 255, 217]),
}));

const snapshot: BoardSnapshot = {
  kind: 'kanban',
  filter: 'My cards',
  board: {
    columns: ['One', 'Two', 'Three', 'Four'].map((title) => ({ id: title, title, cards: [] })),
  },
  users: [],
};
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

it('previews each sheet, prints without chrome and cleans up when printing ends', async () => {
  const print = vi.spyOn(window, 'print').mockImplementation(() => {});
  render(<BoardOutputDialog path="Plans/Review.kanban" snapshot={snapshot} onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
  expect(screen.getByRole('img').getAttribute('alt')).toBe('Page 2 of 2');
  fireEvent.click(screen.getByRole('button', { name: 'Print' }));
  await waitFor(() => expect(print).toHaveBeenCalledOnce());
  expect(document.body.classList.contains('deck-printing')).toBe(true);
  expect(document.querySelectorAll('.deck-print-page')).toHaveLength(2);
  expect(document.querySelector('.deck-print-host')?.textContent).toContain('Four');
  fireEvent(window, new Event('afterprint'));
  expect(document.body.classList.contains('deck-printing')).toBe(false);
  expect(document.querySelector('.deck-print-host')).toBeNull();
});

it('sends the PDF bytes only to a chosen destination', async () => {
  const destination = vi
    .spyOn(tauriCommands, 'showExportDialog')
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce('/tmp/example.pdf');
  const write = vi.spyOn(tauriCommands, 'writeDownloadedBytes').mockResolvedValue(undefined);
  const close = vi.fn();
  render(<BoardOutputDialog path="Plans/Review.kanban" snapshot={snapshot} onClose={close} />);
  fireEvent.click(screen.getByRole('button', { name: 'Export PDF' }));
  await screen.findByRole('button', { name: 'Export PDF' });
  expect(write).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Export PDF' }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(destination).toHaveBeenCalledWith('Review.pdf', { name: 'PDF', extensions: ['pdf'] });
  expect(write).toHaveBeenCalledWith('/tmp/example.pdf', expect.any(Uint8Array));
  expect(new TextDecoder().decode(write.mock.calls[0][1].slice(0, 5))).toBe('%PDF-');
});
