import { memo, useCallback, useRef, useState } from 'react';

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Calendar,
  CheckCheck,
  CheckCircle2,
  Circle,
  Copy,
  FolderInput,
  Layers,
  MessageSquare,
  Paperclip,
  Pencil,
  Trash2,
} from 'lucide-react';

import { cn } from '../../lib/utils';
import { getVaultDocumentTitle } from '../../lib/vaultLinks';
import { useCollabStore } from '../../store/collabStore';
import { useKanbanStore } from '../../store/kanbanStore';
import { type DateFormat, formatDate, useUiStore } from '../../store/uiStore';
import {
  getCardAttachmentPaths,
  getMissingColumnDefaultTags,
  type KanbanCard,
  type KanbanColumn,
  mergeUniqueTags,
  setCardChildBoard,
  setCardDoneState,
} from '../../types/kanban';
import type { KnownUser } from '../../types/vault';
import { useKanbanContext } from '../../views/KanbanPage';
import { BoardLayerDialog } from '../boards/BoardLayer';
import { openBoardLayer } from '../boards/boardNavigation';
import { ChoiceCard, ChoiceGroup } from '../ui/app-dialog';
import { Button } from '../ui/button';
import { ConfirmDialog } from '../ui/confirm-dialog';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from '../ui/context-menu';

import CardDialog from './CardDialog';

const PRIORITY_BADGE: Record<
  NonNullable<KanbanCard['priority']>,
  { label: string; cls: string; icon: React.ReactNode }
> = {
  high: {
    label: 'High',
    cls: 'bg-red-500/20 text-red-400 border-red-500/30',
    icon: <ArrowUp size={9} />,
  },
  medium: {
    label: 'Medium',
    cls: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
    icon: <ArrowRight size={9} />,
  },
  low: {
    label: 'Low',
    cls: 'bg-green-500/20 text-green-400 border-green-500/30',
    icon: <ArrowDown size={9} />,
  },
};

// ── Memoized visual content ───────────────────────────────────────────────────
// Separated from the sortable wrapper so it only re-renders when card data
// actually changes.  The outer wrapper must re-render at pointer-move frequency
// (because useSortable subscribes to dnd-kit's internal transform state), but
// this component is shielded from those no-op ticks by React.memo.

interface InnerProps {
  card: KanbanCard;
  colColor: string;
  knownUsers: KnownUser[];
  dateFormat: DateFormat;
  isDragging: boolean;
  isOverlay?: boolean;
  onToggleDone: (e: React.MouseEvent) => void;
  onEdit?: () => void;
}

const KanbanCardInner = memo(function KanbanCardInner({
  card,
  colColor,
  knownUsers,
  dateFormat,
  isDragging,
  isOverlay,
  onToggleDone,
  onEdit,
}: InnerProps) {
  const isOverdue = card.dueDate ? new Date(card.dueDate + 'T23:59:59') < new Date() : false;
  const assignedUsers = knownUsers.filter((u) => card.assignees.includes(u.userId));
  const checklistTotal = card.checklist?.length ?? 0;
  const checklistDone = card.checklist?.filter((i) => i.checked).length ?? 0;
  const checklistPercent = checklistTotal > 0 ? (checklistDone / checklistTotal) * 100 : 0;
  const attachments = getCardAttachmentPaths(card);
  const childName =
    typeof card.childBoardPath === 'string' ? getVaultDocumentTitle(card.childBoardPath) : '';

  return (
    <div
      className={cn(
        'relative bg-card border border-border/40 rounded-md',
        'hover:border-border/70 hover:shadow-sm transition-all select-none app-sortable-enter',
        isDragging ? 'cursor-grabbing' : 'cursor-grab',
        card.isDone && 'opacity-60',
        isOverlay && 'shadow-2xl border-primary/40 cursor-grabbing',
      )}
    >
      <div className="p-2.5">
        {/* Priority badge + tags */}
        {(card.priority || card.tags.length > 0) && (
          <div className="flex flex-wrap items-center gap-1 mb-1.5">
            {card.priority &&
              (() => {
                const p = PRIORITY_BADGE[card.priority];
                return (
                  <span
                    className={cn(
                      'flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded border leading-none',
                      p.cls,
                    )}
                  >
                    {p.icon}
                    {p.label}
                  </span>
                );
              })()}
            {card.tags.slice(0, 3).map((tag) => (
              <span
                key={tag}
                className="text-[10px] px-1.5 py-0.5 bg-primary/15 text-primary/80 rounded-full leading-none"
              >
                {tag}
              </span>
            ))}
            {card.tags.length > 3 && (
              <span className="text-[10px] px-1.5 py-0.5 bg-muted/60 text-muted-foreground rounded-full leading-none">
                +{card.tags.length - 3}
              </span>
            )}
          </div>
        )}

        {/* Done toggle + title */}
        <div className="flex items-start gap-1.5">
          {/* stopPropagation on pointerDown so drag sensor doesn't activate on this button */}
          <button
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onToggleDone}
            className="shrink-0 mt-0.5 text-muted-foreground/40 transition-colors"
            onMouseEnter={(e) =>
              !card.isDone && ((e.currentTarget as HTMLElement).style.color = colColor)
            }
            onMouseLeave={(e) =>
              !card.isDone && ((e.currentTarget as HTMLElement).style.color = '')
            }
            title={card.isDone ? 'Mark incomplete' : 'Mark done'}
          >
            {card.isDone ? (
              <CheckCircle2 size={14} style={{ color: colColor }} />
            ) : (
              <Circle size={14} />
            )}
          </button>
          <p
            className={cn(
              'text-sm text-foreground leading-snug line-clamp-3 break-words flex-1',
              card.isDone && 'line-through text-muted-foreground',
            )}
          >
            {card.title}
          </p>
        </div>

        {childName && (
          <div
            className="mt-2 flex min-w-0 items-center gap-1"
            onPointerDown={(event) => event.stopPropagation()}
          >
            <Button
              variant="ghost"
              size="sm"
              className="h-7 min-w-0 flex-1 justify-start bg-primary/10 px-2 text-xs text-primary hover:bg-primary/15"
              title={card.childBoardPath}
              aria-label={'Open sub-board ' + card.childBoardPath}
            >
              <Layers />
              <span className="truncate">
                {childName === card.title ? 'Open sub-board' : childName}
              </span>
              <ArrowRight className="ml-auto" />
            </Button>
            {onEdit && (
              <Button
                variant="ghost"
                size="icon"
                className="size-7 text-muted-foreground"
                aria-label="Edit card"
                title="Edit card"
                onClick={(event) => {
                  event.stopPropagation();
                  onEdit();
                }}
              >
                <Pencil />
              </Button>
            )}
          </div>
        )}
        {/* Checklist progress */}
        {checklistTotal > 0 && (
          <div className="mt-2 flex items-center gap-1.5">
            <div className="flex-1 h-1 bg-muted/40 rounded-full overflow-hidden">
              <div
                className={cn(
                  'h-full rounded-full transition-all',
                  checklistPercent < 100 && 'bg-primary/50',
                )}
                style={{
                  width: `${checklistPercent}%`,
                  backgroundColor: checklistPercent === 100 ? colColor : undefined,
                  opacity: checklistPercent === 100 ? 0.75 : undefined,
                }}
              />
            </div>
            <span className="text-[10px] text-muted-foreground tabular-nums shrink-0">
              {checklistDone}/{checklistTotal}
            </span>
          </div>
        )}

        {/* Footer */}
        {(card.dueDate ||
          attachments.length > 0 ||
          card.comments.length > 0 ||
          assignedUsers.length > 0) && (
          <div className="flex items-center justify-between mt-2 gap-2">
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground min-w-0">
              {card.dueDate && (
                <span
                  className={cn(
                    'flex items-center gap-1 shrink-0',
                    isOverdue && !card.isDone && 'text-destructive',
                  )}
                >
                  <Calendar size={10} />
                  {formatDate(new Date(card.dueDate + 'T12:00:00'), dateFormat)}
                </span>
              )}
              {attachments.length > 0 && (
                <span className="flex items-center gap-1 shrink-0" title={attachments.join('\n')}>
                  <Paperclip size={10} />
                  {attachments.length > 1 && <span>{attachments.length}</span>}
                </span>
              )}
              {card.comments.length > 0 && (
                <span className="flex items-center gap-1 shrink-0">
                  <MessageSquare size={10} />
                  {card.comments.length}
                </span>
              )}
            </div>
            {assignedUsers.length > 0 && (
              <div className="flex items-center -space-x-1 shrink-0">
                {assignedUsers.slice(0, 3).map((u) => (
                  <div
                    key={u.userId}
                    title={u.userName}
                    className="w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold text-white border border-card"
                    style={{ backgroundColor: u.userColor }}
                  >
                    {u.userName[0]?.toUpperCase()}
                  </div>
                ))}
                {assignedUsers.length > 3 && (
                  <div className="w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-semibold bg-muted text-muted-foreground border border-card">
                    +{assignedUsers.length - 3}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
});

// ── Sortable wrapper ──────────────────────────────────────────────────────────

interface Props {
  card: KanbanCard;
  columnId: string;
  isOverlay?: boolean;
}

export default function KanbanCardView(props: Props) {
  return props.isOverlay ? <KanbanCardOverlay {...props} /> : <SortableKanbanCard {...props} />;
}

function KanbanCardOverlay({ card, columnId }: Props) {
  const { knownUsers, board } = useKanbanContext();
  const { dateFormat } = useUiStore();
  const colColor = board.columns.find((c) => c.id === columnId)?.color ?? '#64748b';

  return (
    <KanbanCardInner
      card={card}
      colColor={colColor}
      knownUsers={knownUsers}
      dateFormat={dateFormat}
      isDragging
      isOverlay
      onToggleDone={(event) => event.stopPropagation()}
    />
  );
}

function SortableKanbanCard({ card, columnId }: Props) {
  const { knownUsers, updateBoard, board, relativePath, caps, remoteCardEditors, readOnly } =
    useKanbanContext();
  const { myUserId, myUserName } = useCollabStore();
  const { dateFormat } = useUiStore();
  const { boardPath, cardId: editingCardId, setEditing, clearEditing } = useKanbanStore();
  const [addingBoard, setAddingBoard] = useState(false);
  const [destPicker, setDestPicker] = useState<KanbanColumn[] | null>(null);

  const dialogOpen = editingCardId === card.id && boardPath === relativePath;

  // A remote live co-editor currently has this card open. Surfaced as an
  // ephemeral ring + avatar so concurrent edits are visible.
  const remoteEditor = remoteCardEditors.get(card.id);

  const colColor = board.columns.find((c) => c.id === columnId)?.color ?? '#64748b';

  // Dragging a card moves it; disable when the user lacks the move capability so
  // no rejected write is attempted.
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
    disabled: !caps.move,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.35 : undefined,
  };

  // Ref holding the latest mutable values so that callbacks can be stable
  // (empty / minimal dep arrays) while still reading current state.
  // This is the key trick: React.memo on KanbanCardInner compares props by
  // reference; if onToggleDone never changes, memo bails out on every drag
  // tick where card data is identical.
  const stateRef = useRef({ card, board, columnId, isOverlay: false, updateBoard, setDestPicker });
  stateRef.current = { card, board, columnId, isOverlay: false, updateBoard, setDestPicker };

  const moveCardToColumn = useCallback(
    (destColId: string, options?: { forceDone?: boolean; autoApplyTags?: boolean }) => {
      const { card, columnId, updateBoard, setDestPicker } = stateRef.current;
      updateBoard((prev) => {
        const srcCol = prev.columns.find((c) => c.id === columnId);
        const dstCol = prev.columns.find((c) => c.id === destColId);
        if (!srcCol || !dstCol) return prev;
        const idx = srcCol.cards.findIndex((c) => c.id === card.id);
        if (idx === -1) return prev;
        const srcCards = [...srcCol.cards];
        const [moved] = srcCards.splice(idx, 1);
        const missingTags = getMissingColumnDefaultTags(moved, dstCol);
        const shouldAutoApplyTags = options?.autoApplyTags || dstCol.autoApplyDefaultTagsOnMove;
        const shouldMarkDone = options?.forceDone || dstCol.autoComplete ? true : moved.isDone;
        const movedCard = {
          ...moved,
          isDone: shouldMarkDone,
          tags: shouldAutoApplyTags ? mergeUniqueTags(moved.tags, missingTags) : moved.tags,
        };
        const dstCards = [...dstCol.cards, movedCard];

        if (missingTags.length > 0 && !shouldAutoApplyTags) {
          window.setTimeout(() => {
            window.dispatchEvent(
              new CustomEvent('kanban:prompt-move-tags', {
                detail: {
                  cardId: moved.id,
                  cardTitle: moved.title,
                  columnId: dstCol.id,
                  columnTitle: dstCol.title,
                  missingTags,
                },
              }),
            );
          }, 0);
        }

        return {
          ...prev,
          columns: prev.columns.map((c) => {
            if (c.id === columnId) return { ...c, cards: srcCards };
            if (c.id === destColId) return { ...c, cards: dstCards };
            return c;
          }),
        };
      });
      setDestPicker(null);
    },
    [],
  ); // stable — reads latest values via stateRef

  const onToggleDone = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      const { card, board, columnId, isOverlay, updateBoard, setDestPicker } = stateRef.current;
      if (isOverlay) return;
      const willBeDone = !card.isDone;
      if (willBeDone) {
        const dests = board.columns.filter((c) => c.isDoneDestination && c.id !== columnId);
        if (dests.length === 1) {
          moveCardToColumn(dests[0].id, { forceDone: true });
          return;
        }
        if (dests.length > 1) {
          setDestPicker(dests);
          return;
        }
      }
      updateBoard((prev) => ({
        ...setCardDoneState(prev, card.id, willBeDone),
      }));
    },
    [moveCardToColumn],
  ); // stable

  const duplicateCard = useCallback(() => {
    const { card, columnId, updateBoard } = stateRef.current;
    updateBoard((prev) => ({
      ...prev,
      columns: prev.columns.map((col) => {
        if (col.id !== columnId) return col;
        const idx = col.cards.findIndex((c) => c.id === card.id);
        const copy = {
          ...card,
          id: crypto.randomUUID(),
          title: `${card.title} (copy)`,
          comments: [],
          createdAt: Date.now(),
        };
        const cards = [...col.cards];
        cards.splice(idx + 1, 0, copy);
        return { ...col, cards };
      }),
    }));
  }, []);

  const deleteCard = useCallback(() => {
    const { card, columnId, updateBoard } = stateRef.current;
    updateBoard((prev) => ({
      ...prev,
      columns: prev.columns.map((col) =>
        col.id !== columnId ? col : { ...col, cards: col.cards.filter((c) => c.id !== card.id) },
      ),
    }));
  }, []);

  const archiveCard = useCallback(() => {
    const { card, columnId, updateBoard } = stateRef.current;
    updateBoard((prev) => ({
      ...prev,
      columns: prev.columns.map((col) =>
        col.id !== columnId
          ? col
          : {
              ...col,
              cards: col.cards.map((c) =>
                c.id !== card.id
                  ? c
                  : {
                      ...c,
                      archived: true,
                      archivedColumnId: columnId,
                      archivedAt: Date.now(),
                      archivedByUserId: myUserId,
                      archivedByUserName: myUserName,
                    },
              ),
            },
      ),
    }));
  }, [myUserId, myUserName]);

  const restoreCard = useCallback(() => {
    const { card, columnId, updateBoard } = stateRef.current;
    updateBoard((prev) => ({
      ...prev,
      columns: prev.columns.map((col) =>
        col.id !== columnId
          ? col
          : {
              ...col,
              cards: col.cards.map((c) =>
                c.id !== card.id
                  ? c
                  : {
                      ...c,
                      archived: undefined,
                      archivedColumnId: undefined,
                      archivedAt: undefined,
                      archivedByUserId: undefined,
                      archivedByUserName: undefined,
                    },
              ),
            },
      ),
    }));
  }, []);

  const openDialog = useCallback(() => {
    setEditing(relativePath, card.id, columnId, card);
  }, [setEditing, relativePath, card, columnId]);

  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div
            ref={setNodeRef}
            style={
              remoteEditor
                ? { ...style, borderRadius: 8, boxShadow: `0 0 0 2px ${remoteEditor.color}` }
                : style
            }
            className={remoteEditor ? 'relative' : undefined}
            {...attributes}
            {...listeners}
            aria-label={card.title}
            onClick={() => {
              if (!card.childBoardPath || !openBoardLayer(relativePath, card.childBoardPath))
                openDialog();
            }}
          >
            {remoteEditor && (
              <div
                className="absolute -top-2 -right-2 z-10 w-5 h-5 rounded-full flex items-center justify-center text-white text-[10px] font-bold border-2 border-background app-fade-scale-in"
                style={{ backgroundColor: remoteEditor.color }}
                title={`${remoteEditor.name} is editing this card`}
              >
                {remoteEditor.name.charAt(0).toUpperCase()}
              </div>
            )}
            <KanbanCardInner
              card={card}
              colColor={colColor}
              knownUsers={knownUsers}
              dateFormat={dateFormat}
              isDragging={isDragging}
              onToggleDone={onToggleDone}
              onEdit={card.childBoardPath ? openDialog : undefined}
            />
          </div>
        </ContextMenuTrigger>

        <ContextMenuContent className="w-48">
          <ContextMenuItem className="text-xs" onSelect={openDialog}>
            <Pencil size={11} className="mr-2" /> Edit card
          </ContextMenuItem>
          {!card.childBoardPath && !readOnly && caps.editContent && (
            <ContextMenuItem className="text-xs" onSelect={() => setAddingBoard(true)}>
              <Layers size={11} className="mr-2" /> Add sub-board…
            </ContextMenuItem>
          )}
          <ContextMenuItem
            className="text-xs"
            onSelect={() => {
              const { card, board, columnId } = stateRef.current;
              const willBeDone = !card.isDone;
              if (willBeDone) {
                const dests = board.columns.filter((c) => c.isDoneDestination && c.id !== columnId);
                if (dests.length === 1) {
                  moveCardToColumn(dests[0].id, { forceDone: true });
                  return;
                }
                if (dests.length > 1) {
                  setDestPicker(dests);
                  return;
                }
              }
              const { updateBoard } = stateRef.current;
              updateBoard((prev) => ({
                ...setCardDoneState(prev, card.id, willBeDone),
              }));
            }}
          >
            <CheckCheck size={11} className="mr-2" />
            {card.isDone ? 'Mark incomplete' : 'Mark done'}
          </ContextMenuItem>
          <ContextMenuSeparator />
          {board.columns.filter((c) => c.id !== columnId).length > 0 && (
            <ContextMenuSub>
              <ContextMenuSubTrigger className="text-xs">
                <FolderInput size={11} className="mr-2" /> Move to column
              </ContextMenuSubTrigger>
              <ContextMenuSubContent className="w-44">
                {board.columns
                  .filter((c) => c.id !== columnId)
                  .map((col) => (
                    <ContextMenuItem
                      key={col.id}
                      className="text-xs"
                      onSelect={() => moveCardToColumn(col.id)}
                    >
                      <div
                        className="w-2 h-2 rounded-full mr-2 shrink-0"
                        style={{ backgroundColor: col.color ?? '#64748b' }}
                      />
                      {col.title}
                    </ContextMenuItem>
                  ))}
              </ContextMenuSubContent>
            </ContextMenuSub>
          )}
          <ContextMenuItem className="text-xs" onSelect={duplicateCard}>
            <Copy size={11} className="mr-2" /> Duplicate
          </ContextMenuItem>
          {card.archived ? (
            <ContextMenuItem className="text-xs" onSelect={restoreCard}>
              <ArchiveRestore size={11} className="mr-2" /> Restore from archive
            </ContextMenuItem>
          ) : (
            <ContextMenuItem className="text-xs" onSelect={archiveCard}>
              <Archive size={11} className="mr-2" /> Archive
            </ContextMenuItem>
          )}
          <ContextMenuSeparator />
          <ContextMenuItem
            className="text-xs text-destructive focus:text-destructive"
            onSelect={deleteCard}
          >
            <Trash2 size={11} className="mr-2" /> Delete card
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>

      {addingBoard && !readOnly && caps.editContent && !card.childBoardPath && (
        <BoardLayerDialog
          parent={relativePath}
          suggestedName={card.title}
          onClose={() => setAddingBoard(false)}
          onSelect={(file) =>
            updateBoard((prev) => setCardChildBoard(prev, card, file.relativePath))
          }
        />
      )}
      {dialogOpen && <CardDialog card={card} columnId={columnId} onClose={clearEditing} />}

      {/* Done-destination picker — shown when multiple done-destination columns exist */}
      {destPicker && (
        <DoneColumnPicker
          columns={destPicker}
          onClose={() => setDestPicker(null)}
          onMove={(columnId) => moveCardToColumn(columnId, { forceDone: true })}
          onMarkDoneHere={() => {
            const { card, updateBoard } = stateRef.current;
            setDestPicker(null);
            updateBoard((prev) => ({
              ...setCardDoneState(prev, card.id, true),
            }));
          }}
        />
      )}
    </>
  );
}

/** Several "done" columns: pick where the finished card goes. */
function DoneColumnPicker({
  columns,
  onClose,
  onMove,
  onMarkDoneHere,
}: {
  columns: { id: string; title: string; color?: string; cards: unknown[] }[];
  onClose: () => void;
  onMove: (columnId: string) => void;
  onMarkDoneHere: () => void;
}) {
  const [target, setTarget] = useState(columns[0]?.id ?? '');
  const chosen = columns.find((column) => column.id === target);
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      icon={<FolderInput />}
      title="Move to done column"
      description="This board has more than one column for finished cards."
      confirmLabel={chosen ? `Move to ${chosen.title}` : 'Move'}
      confirmDisabled={!chosen}
      onConfirm={() => onMove(target)}
      secondary={
        <Button variant="ghost" onClick={onMarkDoneHere}>
          Keep here (just mark done)
        </Button>
      }
    >
      <ChoiceGroup value={target} onValueChange={setTarget} aria-label="Done column">
        {columns.map((column) => (
          <ChoiceCard
            key={column.id}
            value={column.id}
            title={
              <span className="flex items-center gap-2">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: column.color ?? '#64748b' }}
                />
                {column.title}
              </span>
            }
            description={`${column.cards.length} card${column.cards.length === 1 ? '' : 's'}`}
          />
        ))}
      </ChoiceGroup>
    </ConfirmDialog>
  );
}
