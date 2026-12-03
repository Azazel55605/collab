import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { beforeEach, expect, it, vi } from 'vitest';

import { useVaultStore } from '../../store/vaultStore';

import { captureNoteSelection, extractSelectedNote } from './extractSelection';

const createDocument = vi.hoisted(() => vi.fn());
vi.mock('../../lib/vaultClient', () => ({ createVaultClient: () => ({ createDocument }) }));
const vault = { id: 'v', name: 'vault', path: '/v', isEncrypted: false, lastOpened: 0 };
beforeEach(() => {
  createDocument.mockReset();
  useVaultStore.setState({ vault, fileTree: [], isVaultLocked: false, refreshFileTree: vi.fn() });
});
function fixture() {
  const view = new EditorView({
    state: EditorState.create({
      doc: 'A **foreign key** example',
      selection: { anchor: 2, head: 17 },
    }),
  });
  const selection = captureNoteSelection(view, vault, 'SQL/Lecture.md')!;
  return { view, selection };
}
it('publishes the Markdown before replacing the selected text and preserves dotted note names', async () => {
  const { view, selection } = fixture();
  try {
    await extractSelectedNote(selection, 'Week 1.2', () => view);
    expect(createDocument).toHaveBeenCalledWith('SQL/Week 1.2.md', '**foreign key**');
    expect(view.state.doc.toString()).toBe('A [[SQL/Week 1.2.md|Week 1.2]] example');
  } finally {
    view.destroy();
  }
});
it('keeps the original selection on failed creation and preserves intervening edits while creating', async () => {
  const { view, selection } = fixture();
  try {
    createDocument.mockRejectedValueOnce(new Error('File exists'));
    await expect(extractSelectedNote(selection, 'Existing', () => view)).rejects.toThrow(
      'File exists',
    );
    expect(view.state.doc).toBe(selection.doc);
    createDocument.mockImplementationOnce(async () =>
      view.dispatch({ changes: { from: 0, insert: 'new ' } }),
    );
    expect((await extractSelectedNote(selection, 'Fresh', () => view)).linked).toBe(false);
    expect(view.state.doc.toString()).toBe('new A **foreign key** example');
  } finally {
    view.destroy();
  }
});
