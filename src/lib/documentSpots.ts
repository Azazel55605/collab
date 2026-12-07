import { useEffect, useRef } from 'react';

import { toast } from 'sonner';
import { create } from 'zustand';

import { useEditorStore } from '../store/editorStore';
import { useServerStore } from '../store/serverStore';
import { useUiStore } from '../store/uiStore';
import { useVaultStore } from '../store/vaultStore';
import { hostedVaultMeta, type VaultMeta } from '../types/vault';

import { runDocumentNavigation } from './documentNavigation';
import { getVaultDocumentTabType, getVaultDocumentTitle, getVaultDocumentView } from './vaultLinks';
import { vaultTreeIndex } from './vaultTreeIndex';

const PREFIX = '#collab-document?';
type Spot =
  | { kind: 'page' | 'time'; value: number }
  | { kind: 'slide'; value: string }
  | { kind: 'heading'; value: string; occurrence: number }
  | { kind: 'cell'; value: string; worksheet: string };
type Target = { vault: string; server: string; path: string; spot: Spot };
const usePending = create<{ target: Target | null }>(() => ({ target: null }));
function scope(vault: VaultMeta) {
  return vault.kind === 'hosted'
    ? { vault: vault.hostedVaultId, server: vault.serverUrl }
    : { vault: vault.id, server: '' };
}
export function spotLink(vault: VaultMeta, path: string, spot: Spot, label: string) {
  const params = new URLSearchParams({
    ...scope(vault),
    path,
    kind: spot.kind,
    value: String(spot.value),
  });
  if (spot.kind === 'cell') params.set('worksheet', spot.worksheet);
  if (spot.kind === 'heading') params.set('occurrence', String(spot.occurrence));
  const filename = path.split('/').pop() ?? path;
  return (
    '[' +
    (filename + ' · ' + label).replace(/[\\[\]]/g, '\\$&') +
    '](' +
    PREFIX +
    params.toString() +
    ')'
  );
}
export function parseSpot(link: string): Target | null {
  if (!link.startsWith(PREFIX) || link.length > 16384) return null;
  const p = new URLSearchParams(link.slice(PREFIX.length)),
    vault = p.get('vault'),
    path = p.get('path'),
    server = p.get('server') ?? '',
    kind = p.get('kind'),
    value = p.get('value');
  if (
    !vault ||
    !path ||
    path.split('/').some((part) => !part || part === '.' || part === '..') ||
    value === null ||
    !value
  )
    return null;
  const type = getVaultDocumentTabType(path);
  let spot: Spot;
  if (
    kind === 'page' &&
    type === 'pdf' &&
    /^\d+$/.test(value) &&
    Number.isSafeInteger(+value) &&
    +value >= 1
  )
    spot = { kind, value: +value };
  else if (kind === 'time' && type === 'media' && Number.isFinite(+value) && +value >= 0)
    spot = { kind, value: +value };
  else if (kind === 'slide' && type === 'deck') spot = { kind, value };
  else if (kind === 'heading' && type === 'note' && /^\d+$/.test(p.get('occurrence') ?? ''))
    spot = { kind, value, occurrence: Number(p.get('occurrence')) };
  else if (
    kind === 'cell' &&
    type === 'sheet' &&
    /^[A-Z]+[1-9]\d*$/.test(value) &&
    p.get('worksheet')
  )
    spot = { kind, value, worksheet: p.get('worksheet')! };
  else return null;
  return { vault, server, path, spot };
}
export async function copySpot(path: string, spot: Spot, label: string) {
  const { vault, isVaultLocked } = useVaultStore.getState();
  if (!vault || isVaultLocked) return;
  try {
    await navigator.clipboard.writeText(spotLink(vault, path, spot, label));
    toast.success('Copied link to ' + label + '.');
  } catch {
    toast.error('Could not write the document link to the clipboard.');
  }
}
function matches(vault: VaultMeta | null, target: Target) {
  if (!vault) return false;
  const origin = scope(vault);
  return origin.vault === target.vault && origin.server === target.server;
}
let latest = 0;
export function openSpotLink(link: string) {
  if (!link.startsWith(PREFIX)) return false;
  const target = parseSpot(link);
  if (!target) {
    toast.error('This document link has an invalid location.');
    return true;
  }
  const serial = ++latest;
  void (async () => {
    if (!(await runDocumentNavigation(() => {})) || latest !== serial) return;
    const store = useVaultStore.getState();
    if (!matches(store.vault, target)) {
      if (target.server) {
        const connection = Object.values(useServerStore.getState().connections).find(
          (entry) => entry.status.connected && entry.status.serverUrl === target.server,
        );
        const allowed = connection?.hostedVaults.find((entry) => entry.id === target.vault);
        if (!allowed)
          throw new Error('Sign in to the linked server with an account that can open this vault.');
        await store.openHostedVault(hostedVaultMeta(target.server, allowed));
      } else {
        const known = store.recentVaults.find(
          (entry) => entry.kind !== 'hosted' && entry.id === target.vault,
        );
        if (!known)
          throw new Error('This link belongs to a local vault that is unavailable on this device.');
        await store.openVault(known.path);
      }
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
    const current = useVaultStore.getState();
    if (latest !== serial || !matches(current.vault, target)) return;
    if (current.isVaultLocked) throw new Error('Unlock the linked vault and open the link again.');
    const file = vaultTreeIndex(current.fileTree).byPath.get(target.path);
    if (!file || file.isFolder) throw new Error('The linked file is unavailable in this vault.');
    const type = getVaultDocumentTabType(target.path);
    usePending.setState({ target });
    useEditorStore.getState().openTab(target.path, getVaultDocumentTitle(target.path), type);
    useUiStore.getState().setActiveView(getVaultDocumentView(type));
  })().catch((reason) => toast.error(String(reason)));
  return true;
}
export function useDocumentSpot(path: string, ready: boolean, apply: (spot: Spot) => void) {
  const target = usePending((state) => state.target);
  const callback = useRef(apply);
  callback.current = apply;
  useEffect(() => {
    if (
      !ready ||
      !target ||
      target.path !== path ||
      !matches(useVaultStore.getState().vault, target) ||
      usePending.getState().target !== target
    )
      return;
    usePending.setState({ target: null });
    callback.current(target.spot);
  }, [target, ready, path]);
}
