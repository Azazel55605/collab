import { useState } from 'react';

import { documentVaultIdentity } from '../../lib/documentPaneContext';
import { type ChatCardDraft, useChatCardStore } from '../../store/chatCardStore';
import { useVaultStore } from '../../store/vaultStore';
import { useKanbanContext } from '../../views/KanbanPage';
import { FormDialog, FormField } from '../ui/form-dialog';
import { Input } from '../ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';

export function ChatCardForm() {
  const { relativePath } = useKanbanContext();
  const draft = useChatCardStore((state) => state.draft);
  const scope = useVaultStore((state) => documentVaultIdentity(state.vault));
  return draft?.target && draft.target.scope === scope && draft.target.board === relativePath ? (
    <CardDetails key={draft.source.messageId} draft={draft} />
  ) : null;
}
function CardDetails({ draft }: { draft: ChatCardDraft }) {
  const { board, relativePath, caps, readOnly, knownUsers, updateBoard } = useKanbanContext();
  const [title, setTitle] = useState(draft.title);
  const [column, setColumn] = useState(board.columns[0]?.id ?? '');
  const [assignee, setAssignee] = useState('');
  const destination = board.columns.find((c) => c.id === column);
  return (
    <FormDialog
      open
      title="New card from message"
      description={relativePath}
      onOpenChange={(open) => {
        if (!open) useChatCardStore.setState({ draft: null });
      }}
      submitLabel="Create card"
      submitDisabled={!destination || !title.trim() || readOnly || !caps.addCard}
      onSubmit={() => {
        if (!destination || readOnly || !caps.addCard || !title.trim()) return;
        const id = crypto.randomUUID(),
          createdAt = Date.now();
        updateBoard((current) => ({
          ...current,
          columns: current.columns.map((c) =>
            c.id !== column
              ? c
              : {
                  ...c,
                  cards: [
                    ...c.cards,
                    {
                      id,
                      title: title.trim(),
                      sourceMessage: draft.source,
                      createdAt,
                      assignees: assignee ? [assignee] : [],
                      comments: [],
                      checklist: [],
                      tags: [...(c.defaultTags ?? [])],
                      isDone: c.autoComplete || undefined,
                    },
                  ],
                },
          ),
        }));
        useChatCardStore.setState({ draft: null });
      }}
    >
      <FormField label="Title">
        <Input
          aria-label="Card title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      </FormField>
      <FormField label="Column">
        <Select value={column || undefined} onValueChange={setColumn}>
          <SelectTrigger aria-label="Column">
            <SelectValue placeholder="Choose a column" />
          </SelectTrigger>
          <SelectContent>
            {board.columns.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      <FormField label="Assignee">
        <Select
          value={assignee || '__unassigned__'}
          onValueChange={(value) => setAssignee(value === '__unassigned__' ? '' : value)}
        >
          <SelectTrigger aria-label="Assignee">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__unassigned__">Unassigned</SelectItem>
            {knownUsers.map((user) => (
              <SelectItem key={user.userId} value={user.userId}>
                {user.userName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
    </FormDialog>
  );
}
