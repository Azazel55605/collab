import { useEffect, useState } from 'react';

import { toast } from 'sonner';

import { getVaultDocumentTabType, getVaultDocumentTitle } from '../../lib/vaultLinks';
import { vaultTreeIndex } from '../../lib/vaultTreeIndex';
import { useEditorStore } from '../../store/editorStore';
import { useVaultStore } from '../../store/vaultStore';

export function openBoardLayer(parent: string, path: string) {
  const { vault, fileTree, isVaultLocked } = useVaultStore.getState();
  const kind = getVaultDocumentTabType(parent);
  const target = vaultTreeIndex(fileTree).byPath.get(path);
  if (
    !vault ||
    isVaultLocked ||
    !target ||
    target.isFolder ||
    path === parent ||
    (kind !== 'canvas' && kind !== 'kanban') ||
    getVaultDocumentTabType(path) !== kind
  ) {
    toast.error('This layer is unavailable. Check the linked file in the vault.');
    return false;
  }
  useEditorStore.getState().openTab(path, getVaultDocumentTitle(path), kind, parent);
  return true;
}

// The destination owns the enter animation. Loading overlays and ordinary tab changes stay still.
export function useBoardEntry(path: string | null) {
  const [entry] = useState(() => useEditorStore.getState().boardEntry);
  useEffect(() => {
    if (entry && entry.path === path && entry === useEditorStore.getState().boardEntry)
      useEditorStore.setState({ boardEntry: undefined });
  }, [entry, path]);
  return entry?.path === path ? entry.direction : undefined;
}

export function childFilePath(parent: string, name: string) {
  const ext = parent.toLowerCase().endsWith('.kanban') ? 'kanban' : 'canvas';
  let stem = name.trim();
  if (stem.toLowerCase().endsWith('.' + ext)) stem = stem.slice(0, -ext.length - 1).trim();
  if (
    !stem ||
    stem.startsWith('.') ||
    stem.endsWith('.') ||
    /[\\/<>:"|?*]/.test(stem) ||
    Array.from(stem).some((c) => c.charCodeAt(0) < 32)
  )
    return null;
  const path = parent.slice(0, parent.lastIndexOf('/') + 1) + stem + '.' + ext;
  return path.toLowerCase() === parent.toLowerCase() ? null : path;
}
