import { useEditorStore } from '../store/editorStore';
import { useUiStore } from '../store/uiStore';
import { useVaultStore } from '../store/vaultStore';

import { getVaultDocumentTabType, getVaultDocumentTitle, getVaultDocumentView } from './vaultLinks';
import { vaultTreeIndex } from './vaultTreeIndex';

export function reopenClosedTab() {
  const { vault, isVaultLocked, fileTree } = useVaultStore.getState();
  if (!vault || isVaultLocked) return false;
  const editor = useEditorStore.getState();
  const index = vaultTreeIndex(fileTree);
  const path = editor.recentlyClosed.find((entry) => index.byPath.get(entry)?.isFolder === false);
  if (!path) return false;
  const type = getVaultDocumentTabType(path);
  editor.openTab(path, getVaultDocumentTitle(path), type);
  useUiStore.getState().setActiveView(getVaultDocumentView(type));
  return true;
}
