import type { ReactNode } from 'react';
import { useState } from 'react';

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { documentVaultIdentity } from '../../lib/documentPaneContext';
import { useChatCardStore } from '../../store/chatCardStore';
import { useCollabStore } from '../../store/collabStore';
import { useKanbanStore } from '../../store/kanbanStore';
import { useVaultStore } from '../../store/vaultStore';
import { type KanbanBoard, normalizeKanbanBoard } from '../../types/kanban';

import KanbanBoardView from './KanbanBoard';

vi.mock('@dnd-kit/core', () => ({
  DndContext: ({ children }: { children: ReactNode }) => <>{children}</>,
  DragOverlay: ({ children }: { children: ReactNode }) => <>{children}</>,
  PointerSensor: function PointerSensor() {},
  closestCorners: vi.fn(),
  useSensor: vi.fn(() => ({})),
  useSensors: vi.fn(() => []),
}));

vi.mock('@dnd-kit/sortable', () => ({
  SortableContext: ({ children }: { children: ReactNode }) => <>{children}</>,
  horizontalListSortingStrategy: {},
  arrayMove: <T,>(items: T[], from: number, to: number) => {
    const next = [...items];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    return next;
  },
}));

vi.mock('./KanbanColumn', () => ({
  default: ({ column }: { column: { title: string } }) => <div>{column.title}</div>,
}));

vi.mock('./KanbanCard', () => ({
  default: () => <div>card-overlay</div>,
}));

vi.mock('./CalendarView', () => ({
  default: () => <div>calendar-view</div>,
}));

vi.mock('./TimelineView', () => ({
  default: () => <div>timeline-view</div>,
}));

vi.mock('./CardDialog', () => ({
  default: ({ card }: { card: { title: string } }) => <div>Dialog for {card.title}</div>,
}));

vi.mock('../layout/DocumentTopBar', () => ({
  DocumentTopBar: ({
    title,
    meta,
    secondary,
  }: {
    title: string;
    meta?: ReactNode;
    secondary?: ReactNode;
  }) => (
    <div>
      <div>{title}</div>
      <div>{meta}</div>
      <div>{secondary}</div>
    </div>
  ),
  DocumentTopBarButton: ({
    children,
    onClick,
    title,
    ...props
  }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button type="button" onClick={onClick} title={title} {...props}>
      {children}
    </button>
  ),
  DocumentTopBarMenuButton: ({
    children,
    ...props
  }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button type="button" {...props}>
      {children}
    </button>
  ),
  DocumentMoreMenu: () => null,
  documentTopBarGroupClass: 'group',
  getDocumentBaseName: () => 'Test Board',
  getDocumentFolderPath: () => 'Boards',
}));

const { FULL_CAPS } = vi.hoisted(() => ({
  FULL_CAPS: {
    addCard: true,
    editContent: true,
    move: true,
    comment: true,
    archive: true,
    deleteCard: true,
    columnManage: true,
  },
}));

let kanbanContext: {
  board: KanbanBoard;
  updateBoard: (updater: (prev: KanbanBoard) => KanbanBoard) => void;
  relativePath: string;
  knownUsers: Array<{ userId: string; userName: string; userColor: string }>;
  readOnly: boolean;
  caps: typeof FULL_CAPS;
  livePeers: never[];
  remoteCardEditors: Map<string, { id: string; name: string; color: string }>;
};

vi.mock('../../views/KanbanPage', () => ({
  useKanbanContext: () => kanbanContext,
  FULL_KANBAN_CAPABILITIES: FULL_CAPS,
}));

const INITIAL_BOARD: KanbanBoard = {
  columns: [
    {
      id: 'todo',
      title: 'To Do',
      color: '#64748b',
      cards: [
        {
          id: 'card-1',
          title: 'Archived task',
          assignees: ['user-2'],
          tags: [],
          comments: [],
          checklist: [{ id: 'check-1', text: 'Review', checked: true }],
          attachmentPaths: ['Files/spec.pdf'],
          priority: 'high',
          startDate: '2026-04-20',
          dueDate: '2026-04-30',
          archived: true,
          archivedColumnId: 'todo',
          archivedAt: new Date('2026-04-27T14:20:00Z').getTime(),
          archivedByUserId: 'user-1',
          archivedByUserName: 'Test User',
        },
        {
          id: 'card-2',
          title: 'Second archived bug',
          assignees: [],
          tags: ['bug'],
          comments: [],
          checklist: [],
          archived: true,
          archivedColumnId: 'todo',
          archivedAt: new Date('2026-04-26T09:00:00Z').getTime(),
          archivedByUserId: 'user-1',
          archivedByUserName: 'Test User',
        },
      ],
    },
  ],
};

function Harness() {
  const [board, setBoard] = useState<KanbanBoard>(INITIAL_BOARD);
  kanbanContext = {
    board,
    updateBoard: (updater) => setBoard((prev) => updater(prev)),
    relativePath: 'Boards/test.kanban',
    knownUsers: [{ userId: 'user-2', userName: 'Alex Doe', userColor: '#60a5fa' }],
    readOnly: false,
    caps: FULL_CAPS,
    livePeers: [],
    remoteCardEditors: new Map(),
  };

  return <KanbanBoardView />;
}

it('saves a chat card with its edited title and source in the selected board', () => {
  const vault = { id: 'class', name: 'Class', path: '/class', lastOpened: 1, isEncrypted: false };
  const source = { kind: 'vault' as const, vaultId: vault.id, messageId: 'message-37' };
  useVaultStore.setState({ vault });
  useChatCardStore.setState({
    draft: {
      title: 'Prepare lab',
      source,
      target: { scope: documentVaultIdentity(vault)!, board: 'Boards/test.kanban' },
    },
  });
  render(<Harness />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Card title' }), {
    target: { value: 'Prepare the SQL lab' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Create card' }));
  const cards = normalizeKanbanBoard(kanbanContext.board).columns[0].cards;
  expect(cards[cards.length - 1]).toMatchObject({
    title: 'Prepare the SQL lab',
    sourceMessage: source,
  });
  expect(useChatCardStore.getState().draft).toBeNull();
});

describe('KanbanBoard archive view', () => {
  beforeEach(() => {
    useKanbanStore.setState({
      boardPath: null,
      cardId: null,
      columnId: null,
      draft: null,
    });

    useCollabStore.setState({
      myUserId: 'user-1',
      myUserName: 'Test User',
      myUserColor: '#22c55e',
      peers: [],
      chatMessages: [],
      chatTypingUntil: null,
    });
  });

  it('shows archived cards in a dedicated archive view and opens them for editing', () => {
    render(<Harness />);

    fireEvent.click(screen.getByRole('button', { name: /archive2/i }));

    expect(screen.getByText('Archived task')).toBeTruthy();
    expect(screen.getAllByText(/archived by test user/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/high/i)).toBeTruthy();
    expect(screen.getByText(/alex doe/i)).toBeTruthy();
    expect(
      screen.getAllByText((_, element) => element?.textContent?.startsWith('Start ') ?? false)
        .length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText((_, element) => element?.textContent?.startsWith('Due ') ?? false).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText(/1 attachment/i)).toBeTruthy();
    expect(screen.getByText(/1\/1 tasks/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /archived task/i }));

    expect(screen.getByText('Dialog for Archived task')).toBeTruthy();
  });

  it('filters archived cards through the search bar', () => {
    render(<Harness />);

    fireEvent.click(screen.getByRole('button', { name: /archive2/i }));

    const search = screen.getByPlaceholderText(/search archived cards/i);
    fireEvent.change(search, { target: { value: 'second' } });

    expect(screen.getByText('Second archived bug')).toBeTruthy();
    expect(screen.queryByText('Archived task')).toBeNull();
  });
});
