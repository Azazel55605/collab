import type { EditorView } from '@codemirror/view';

import { createVaultClient } from '../../lib/vaultClient';
import { flattenVaultFiles, getVaultDocumentTitle } from '../../lib/vaultLinks';
import { useVaultStore } from '../../store/vaultStore';
import { vaultCan, type VaultMeta } from '../../types/vault';

export function captureNoteSelection(
  view: EditorView | null,
  vault: VaultMeta | null,
  path: string,
) {
  if (
    !view ||
    !vault ||
    !vaultCan(vault, 'file.create') ||
    view.state.readOnly ||
    view.state.selection.ranges.length !== 1
  )
    return null;
  const { from, to } = view.state.selection.main;
  if (from === to) return null;
  return { view, vault, path, doc: view.state.doc, from, to, text: view.state.sliceDoc(from, to) };
}
export async function extractSelectedNote(
  selection: NonNullable<ReturnType<typeof captureNoteSelection>>,
  input: string,
  currentView: () => EditorView | null,
) {
  const name = input.replace(/\.md$/i, '').trim();
  if (!name || name.startsWith('.') || /[\\/:*?"<>|#[\]]/.test(name) || /\.$/.test(name))
    throw new Error('Enter a file name without path or link punctuation.');
  const folder = selection.path.slice(0, selection.path.lastIndexOf('/') + 1);
  const path = folder + name + '.md';
  const current = () => {
    const state = useVaultStore.getState();
    return (
      state.vault === selection.vault &&
      !state.isVaultLocked &&
      currentView() === selection.view &&
      !selection.view.state.readOnly &&
      selection.view.state.doc === selection.doc
    );
  };
  if (!current()) throw new Error('The source note changed. Select the text again.');
  await createVaultClient(selection.vault).createDocument(path, selection.text);
  const linked = current();
  if (linked) {
    const duplicate = flattenVaultFiles(useVaultStore.getState().fileTree).some(
      (file) =>
        file.relativePath !== path &&
        /\.md$/i.test(file.name) &&
        getVaultDocumentTitle(file.name).toLowerCase() === name.toLowerCase(),
    );
    let link = `[[${name}]]`;
    if (duplicate || name.includes('.')) {
      if (/[|#[\]]/.test(folder)) {
        const url = path
          .split('/')
          .map((part) =>
            encodeURIComponent(part).replace(/[()]/g, (ch) => (ch === '(' ? '%28' : '%29')),
          )
          .join('/');
        link = `[${name}](/${url})`;
      } else link = `[[${path}|${name}]]`;
    }
    selection.view.dispatch({
      changes: { from: selection.from, to: selection.to, insert: link },
      selection: { anchor: selection.from + link.length },
    });
  }
  if (useVaultStore.getState().vault === selection.vault)
    await useVaultStore.getState().refreshFileTree();
  return { path, linked };
}
