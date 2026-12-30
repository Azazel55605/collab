import type { KanbanBoard, KanbanCard } from '../../types/kanban';
import type { KnownUser } from '../../types/vault';
import { type DeckPaper, PAPER_SIZES } from '../deck/output';
import { DECK_PDF_MAX_PAGES } from '../deck/pdf';

import { accent, Drawing, fit, ink, margin, muted, paperPage, wrap } from './drawing';

interface Line {
  text: string;
  size: number;
  color: string;
  bold: boolean;
}
const gap = 12;
const top = 97;
const lineHeight = 14;

function cardLines(card: KanbanCard, width: number, names: Map<string, string>) {
  const lines: Line[] = [];
  function add(value: string, size: number, color: string, bold = false) {
    for (const text of wrap(value, width, size, bold)) lines.push({ text, size, color, bold });
  }
  add(card.title || 'Untitled task', 11, ink, true);
  const status = [
    card.isDone ? 'Done' : '',
    card.priority ? card.priority + ' priority' : '',
    card.dueDate ? 'Due ' + card.dueDate : '',
    card.checklist?.length
      ? card.checklist.filter((item) => item.checked).length +
        '/' +
        card.checklist.length +
        ' steps'
      : '',
  ].filter(Boolean);
  if (status.length)
    add(status.join(' · '), 9, card.priority === 'high' && !card.isDone ? '#ac3d39' : accent, true);
  if (card.description) add(card.description, 10, muted);
  if (card.assignees?.length)
    add(card.assignees.map((id) => names.get(id) ?? id).join(', '), 9, ink);
  if (card.tags?.length) add(card.tags.map((tag) => '#' + tag).join('  '), 9, muted);
  if (card.childBoardPath) add('Sub-board  /  ' + card.childBoardPath, 9, accent, true);
  return lines;
}

// Columns stay aligned on subsequent pages. Only cards taller than a full column split.
export function kanbanPages(
  board: KanbanBoard,
  users: KnownUser[],
  title: string,
  paper: DeckPaper,
) {
  const { height: width, width: height } = PAPER_SIZES[paper];
  const names = new Map(users.map((user) => [user.userId, user.userName]));
  const pages: Drawing[] = [];
  const pageLimit = height - margin;
  for (let start = 0; start < board.columns.length; start += 3) {
    const columns = board.columns
      .slice(start, start + 3)
      .map((col) => ({ ...col, cards: col.cards.filter((c) => !c.archived) }));
    const colWidth = (width - margin * 2 - gap * (columns.length - 1)) / columns.length;
    const sheets: Drawing[] = [];
    function addPage() {
      if (pages.length >= DECK_PDF_MAX_PAGES)
        throw new Error('Too many pages. Filter the board and try again.');
      const sheet = new Drawing();
      columns.forEach((column, index) => {
        const x = margin + (colWidth + gap) * index;
        const color = column.color && /^#[a-f0-9]{6}$/i.test(column.color) ? column.color : accent;
        sheet.box(x, 63, colWidth, pageLimit - 63, '#f1f5fa', 7);
        sheet.box(x + 8, 72, 8, 8, color, 4);
        sheet.label(fit(column.title, colWidth - 76, 11, true), x + 23, 80, 11, ink, true);
        sheet.label(String(column.cards.length), x + colWidth - 35, 80, 10, muted, true);
      });
      sheets.push(sheet);
      pages.push(sheet);
      return sheet;
    }
    addPage();
    columns.forEach((col, index) => {
      const x = margin + index * (colWidth + gap) + 6;
      let y = top;
      let page = 0;
      for (const card of col.cards) {
        const lines = cardLines(card, colWidth - 34, names);
        for (let offset = 0; offset < lines.length;) {
          const continuation = offset > 0;
          const padding = continuation ? 30 : 16;
          if (y > top && y + padding + (lines.length - offset) * lineHeight > pageLimit - 6) {
            page++;
            y = top;
          }
          const sheet = sheets[page] ?? addPage();
          const count = Math.min(
            lines.length - offset,
            Math.floor((pageLimit - 6 - y - padding) / lineHeight),
          );
          const h = padding + count * lineHeight;
          sheet.box(x, y, colWidth - 12, h, '#ffffff', 5, '#dae3ee');
          if (continuation)
            sheet.label(
              fit('Continued · ' + card.title, colWidth - 34, 9, true),
              x + 10,
              y + 17,
              9,
              accent,
              true,
            );
          for (let j = 0; j < count; j++) {
            const line = lines[offset + j];
            sheet.label(
              line.text,
              x + 10,
              y + padding + 3 + j * lineHeight,
              line.size,
              line.color,
              line.bold,
            );
          }
          offset += count;
          y += h + 7;
        }
      }
    });
  }
  if (!pages.length) {
    const empty = new Drawing();
    empty.label('No columns', margin, 90, 12, muted);
    pages.push(empty);
  }
  return pages.map((drawing, i) =>
    paperPage(drawing, width, height, title, 'Kanban', i + 1, pages.length),
  );
}
