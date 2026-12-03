import { useState } from 'react';

import { chatCardVaults, openCardVault } from '../../lib/chatCardLinks';
import { documentVaultIdentity } from '../../lib/documentPaneContext';
import { flattenVaultFiles, getVaultDocumentTitle } from '../../lib/vaultLinks';
import { useChatCardStore } from '../../store/chatCardStore';
import { useEditorStore } from '../../store/editorStore';
import { useUiStore } from '../../store/uiStore';
import { useVaultStore } from '../../store/vaultStore';
import { vaultCan } from '../../types/vault';
import { FormDialog, FormField } from '../ui/form-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';

export default function ChatCardDestination() {
  const draft = useChatCardStore((state) => state.draft);
  const { vault, isVaultLocked, fileTree } = useVaultStore();
  const current = documentVaultIdentity(vault);
  const choices = chatCardVaults();
  const [picked, setPicked] = useState<string>(current ?? choices.keys().next().value ?? '');
  const [board, setBoard] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!draft || draft.target || isVaultLocked) return null;
  const target = choices.get(picked);
  const selectBoard = !!current && picked === current;
  const boards = selectBoard
    ? flattenVaultFiles(fileTree).filter((file) => file.extension.toLowerCase() === 'kanban')
    : [];
  return (
    <FormDialog
      open
      onOpenChange={(open) => {
        if (!open) useChatCardStore.setState({ draft: null });
      }}
      title="Create card from message"
      description="Choose the board whose members should see the new card. You can edit the title and choose an assignee before creating it."
      submitLabel={selectBoard ? 'Choose card details' : 'Open vault'}
      busy={busy}
      error={error}
      submitDisabled={
        !target ||
        !vaultCan(target, 'kanban.card.create') ||
        (selectBoard && !boards.some((file) => file.relativePath === board))
      }
      onSubmit={async () => {
        if (!target) return;
        setBusy(true);
        setError('');
        try {
          await openCardVault(target);
          if (selectBoard && current) {
            useChatCardStore.setState({ draft: { ...draft, target: { scope: current, board } } });
            useEditorStore.getState().openTab(board, getVaultDocumentTitle(board), 'kanban');
            useUiStore.getState().setActiveView('kanban');
          }
        } catch (reason) {
          setError(String(reason));
        } finally {
          setBusy(false);
        }
      }}
    >
      <FormField label="Destination vault">
        <Select
          value={picked || undefined}
          onValueChange={(value) => {
            setPicked(value);
            setBoard('');
          }}
        >
          <SelectTrigger aria-label="Destination vault">
            <SelectValue placeholder="Choose a vault" />
          </SelectTrigger>
          <SelectContent>
            {[...choices].map(([key, v]) => (
              <SelectItem key={key} value={key} disabled={!vaultCan(v, 'kanban.card.create')}>
                {v.name}
                {v.kind === 'hosted' ? ' · ' + v.serverUrl : ''}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      {selectBoard && (
        <FormField label="Board">
          <Select value={board || undefined} onValueChange={setBoard}>
            <SelectTrigger aria-label="Destination board">
              <SelectValue
                placeholder={boards.length ? 'Choose a board' : 'No Kanban boards in this vault'}
              />
            </SelectTrigger>
            <SelectContent>
              {boards.map((file) => (
                <SelectItem key={file.relativePath} value={file.relativePath}>
                  {file.relativePath}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      )}
    </FormDialog>
  );
}
