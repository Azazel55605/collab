import { beforeAll, describe, expect, it, vi } from 'vitest';

import type { KanbanCard } from '../../types/kanban';
import { rasterizeOutputPages } from '../deck/exportPdf';
import { buildDeckPdf } from '../deck/pdf';

import { kanbanPages } from './kanbanOutput';

function task(title: string): KanbanCard {
  return { id: title, title, assignees: [], tags: [], comments: [], checklist: [] };
}
describe('Kanban output', () => {
  beforeAll(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  });
  it('paginates across and down, keeps full text, repeats headers and never prints archived cards', async () => {
    const cards = [
      {
        ...task('Build <task> & print'),
        description: 'Start\n\n' + 'abcdefghij'.repeat(500) + '\nLast',
        childBoardPath: 'Sub.kanban',
      },
      { ...task('Private'), archived: true },
    ];
    const pages = kanbanPages(
      {
        columns: [
          { id: 'a', title: 'Doing', cards },
          ...['Review', 'Next', 'Done'].map((title) => ({
            id: title,
            title,
            cards: [task('In ' + title)],
          })),
        ],
      },
      [],
      'Roadmap',
      'a4',
    );
    expect(pages.length).toBeGreaterThan(3);
    const svg = pages.map((page) => page.svg(900, 600)).join('');
    expect(svg).toContain('Build &lt;task&gt; &amp; print');
    expect(svg).not.toContain('Private');
    expect(svg).toContain('Sub.kanban');
    expect(svg).toContain('Last');
    expect(pages[1].svg(900, 600)).toContain('Doing');
    expect(pages[pages.length - 1].svg(900, 600)).toContain('In Done');
    for (const page of pages)
      for (const { matrix, width } of page.text) {
        expect(matrix[4] + width).toBeLessThan(page.width);
        expect(matrix[5]).toBeLessThan(page.height);
      }
    const raster = await rasterizeOutputPages(pages, {
      rasterize: async () => new Uint8Array([255, 216, 255, 217]),
    });
    expect(new TextDecoder().decode(buildDeckPdf(raster).slice(0, 5))).toBe('%PDF-');
  });
  it('keeps an empty board printable on Letter', () => {
    const pages = kanbanPages({ columns: [] }, [], 'Start', 'letter');
    expect(pages[0]).toMatchObject({ width: 792, height: 612 });
    expect(pages[0].svg(792, 612)).toContain('No columns');
  });
});
