import { useEffect, useId, useRef, useState } from 'react';

import { ChevronLeft, ChevronRight, Layers, Link2, MoreHorizontal } from 'lucide-react';

import { createVaultClient } from '../../lib/vaultClient';
import { getVaultDocumentTabType, getVaultDocumentTitle } from '../../lib/vaultLinks';
import { vaultTreeIndex } from '../../lib/vaultTreeIndex';
import { useEditorStore } from '../../store/editorStore';
import { useVaultStore } from '../../store/vaultStore';
import { isVaultReadOnly, type NoteFile, vaultCan } from '../../types/vault';
import { Button } from '../ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { FormDialog, FormField } from '../ui/form-dialog';
import { Input } from '../ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';

import { childFilePath, openBoardLayer } from './boardNavigation';

export function BoardTitle({ path, title }: { path: string; title: string }) {
  const parents = useEditorStore(
    (state) => state.openTabs.find((tab) => tab.relativePath === path)?.layerParents,
  );
  if (!parents?.length) return title;
  return (
    <nav aria-label="Board layers" className="flex items-center gap-1">
      {parents.length > 2 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-6" aria-label="Earlier layers">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {parents.slice(0, -2).map((parent) => (
              <DropdownMenuItem key={parent} onSelect={() => openBoardLayer(path, parent)}>
                {parent}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {parents.slice(-2).map((parent, i) => (
        <Button
          key={parent}
          size="sm"
          variant="ghost"
          className="h-6 min-w-6 max-w-36 shrink px-1 text-xs text-muted-foreground"
          title={parent}
          aria-label={'Back to ' + parent}
          onClick={() => openBoardLayer(path, parent)}
        >
          {i === 0 ? <ChevronLeft /> : <ChevronRight />}
          <span className="truncate">{getVaultDocumentTitle(parent)}</span>
        </Button>
      ))}
      <ChevronRight className="size-3 shrink-0 text-muted-foreground" />
      <span aria-current="page" className="truncate">
        {title}
      </span>
    </nav>
  );
}

export function BoardLayerDialog({
  parent,
  suggestedName,
  onSelect,
  onClose,
}: {
  parent: string;
  suggestedName?: string;
  onSelect: (file: NoteFile) => void;
  onClose: () => void;
}) {
  const vault = useVaultStore((state) => state.vault);
  const tree = useVaultStore((state) => state.fileTree);
  const parents = useEditorStore(
    (state) => state.openTabs.find((tab) => tab.relativePath === parent)?.layerParents,
  );
  const isBoard = /\.kanban$/i.test(parent);
  const noun = isBoard ? 'board' : 'canvas';
  const canCreate = vaultCan(vault, 'file.create');
  const [existing, setExisting] = useState(!canCreate);
  const [name, setName] = useState(suggestedName?.replace(/[\\/<>:"|?*]/g, '-') ?? '');
  const [selection, setSelection] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const id = useId();
  const files = existing
    ? vaultTreeIndex(tree).files.filter(
        (f) =>
          f.relativePath !== parent &&
          !parents?.includes(f.relativePath) &&
          getVaultDocumentTabType(f.relativePath) === (isBoard ? 'kanban' : 'canvas'),
      )
    : [];
  const submit = async () => {
    const path = existing ? selection : childFilePath(parent, name);
    if (!path) {
      setError('Enter a different file name without folder separators or special characters.');
      return;
    }
    const canLink = () => {
      const current = useVaultStore.getState();
      return (
        mounted.current &&
        current.vault?.id === vault?.id &&
        current.vault?.path === vault?.path &&
        !current.isVaultLocked &&
        !isVaultReadOnly(current.vault) &&
        vaultCan(current.vault, 'file.write') &&
        (!isBoard || vaultCan(current.vault, 'kanban.card.editContent'))
      );
    };
    if (!vault || !canLink()) {
      setError('You cannot edit this document.');
      return;
    }
    setBusy(true);
    let created = false;
    try {
      if (!existing) {
        if (!canCreate || vaultTreeIndex(tree).foldedFiles.has(path.toLowerCase()))
          throw new Error('Choose a new name or link the existing file.');
        await createVaultClient(vault).createDocument(path);
        created = true;
        if (!canLink()) throw new Error('You can no longer edit this document.');
        await useVaultStore.getState().refreshFileTree();
      }
      if (!canLink()) throw new Error('You can no longer edit this document.');
      const file = vaultTreeIndex(useVaultStore.getState().fileTree).byPath.get(path);
      if (!file || file.isFolder || (existing && !files.some((item) => item.relativePath === path)))
        throw new Error('Refresh the vault and link the existing file.');
      onSelect(file);
      onClose();
    } catch (e) {
      setError((created ? 'Created ' + path + '. ' : '') + String(e));
    } finally {
      if (mounted.current) setBusy(false);
    }
  };
  return (
    <FormDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={isBoard ? 'Add sub-board' : 'Add child canvas'}
      icon={<Layers />}
      description={
        existing
          ? 'Choose a file in this vault. Removing the link keeps the file.'
          : 'The new file will be saved beside this ' + noun + '.'
      }
      submitLabel={(existing ? 'Link ' : 'Create ') + noun}
      busy={busy}
      error={error}
      submitDisabled={existing ? !selection : !name.trim()}
      onSubmit={submit}
      secondary={
        canCreate ? (
          <Button
            type="button"
            disabled={busy}
            variant="ghost"
            onClick={() => {
              setExisting(!existing);
              setError('');
            }}
          >
            <Link2 />
            {existing ? 'Create new' : 'Link existing'}
          </Button>
        ) : undefined
      }
    >
      {existing ? (
        <FormField label="Vault file" htmlFor={id}>
          {files.length ? (
            <Select value={selection} onValueChange={setSelection} disabled={busy}>
              <SelectTrigger id={id} className="w-full">
                <SelectValue placeholder="Choose a file…" />
              </SelectTrigger>
              <SelectContent>
                {files.map((file) => (
                  <SelectItem key={file.relativePath} value={file.relativePath}>
                    {file.relativePath}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <span className="text-sm text-muted-foreground">
              No other {isBoard ? 'boards' : 'canvases'} in this vault.
            </span>
          )}
        </FormField>
      ) : (
        <FormField
          label={isBoard ? 'Board name' : 'Canvas name'}
          htmlFor={id}
          hint={childFilePath(parent, name)}
        >
          <Input
            id={id}
            autoFocus
            disabled={busy}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </FormField>
      )}
    </FormDialog>
  );
}
