import type { DeckOutputPage } from '../deck/output';
import type { DeckPdfTextRun } from '../deck/pdf';
import { escapeXml } from '../deck/svg';

export const ink = '#192b43';
export const muted = '#52677c';
export const accent = '#315fbd';
export const margin = 28;
const font = 'Arial, sans-serif';
let context: CanvasRenderingContext2D | null | undefined;

export function measure(text: string, size: number, bold = false) {
  if (context === undefined)
    context =
      typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!context) return Array.from(text).length * size * 0.62;
  context.font = (bold ? 'bold ' : '') + size + 'px ' + font;
  return context.measureText(text).width;
}

export function fit(text: string, width: number, size: number, bold = false) {
  if (measure(text, size, bold) <= width) return text;
  let lo = 0;
  const letters = Array.from(text);
  let hi = letters.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (measure(letters.slice(0, mid).join('') + '…', size, bold) <= width) lo = mid;
    else hi = mid - 1;
  }
  return letters.slice(0, lo).join('') + '…';
}

// Wrap without discarding blank lines or unbroken identifiers.
export function wrap(text: string, width: number, size: number, bold = false, limit = Infinity) {
  const result: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      if (!word) continue;
      const next = line ? line + ' ' + word : word;
      if (measure(next, size, bold) <= width) {
        line = next;
        continue;
      }
      if (line) result.push(line);
      if (result.length >= limit) return result;
      line = '';
      for (const letter of word) {
        if (line && measure(line + letter, size, bold) > width) {
          result.push(line);
          if (result.length >= limit) return result;
          line = '';
        }
        line += letter;
      }
    }
    result.push(line);
    if (result.length >= limit) return result;
  }
  return result;
}

export class Drawing {
  readonly parts: string[] = [];
  readonly runs: DeckPdfTextRun[] = [];

  label(value: string, x: number, y: number, size: number, color = ink, bold = false) {
    if (!value) return;
    this.parts.push(
      `<text x="${x}" y="${y}" font-size="${size}" font-weight="${bold ? 700 : 400}" fill="${color}" xml:space="preserve">${escapeXml(value)}</text>`,
    );
    this.runs.push({
      text: value,
      matrix: [1, 0, 0, 1, x, y],
      size,
      width: measure(value, size, bold),
    });
  }

  box(
    x: number,
    y: number,
    width: number,
    height: number,
    fill: string,
    radius = 0,
    stroke = 'none',
  ) {
    this.parts.push(
      `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fill}" stroke="${stroke}"/>`,
    );
  }

  place(source: Drawing, scale: number, x: number, y: number) {
    this.parts.push(
      `<g transform="translate(${x} ${y}) scale(${scale})">${source.parts.join('')}</g>`,
    );
    for (const run of source.runs) {
      this.runs.push({
        ...run,
        matrix: [
          scale * run.matrix[0],
          0,
          0,
          scale * run.matrix[3],
          x + run.matrix[4] * scale,
          y + run.matrix[5] * scale,
        ],
      });
    }
  }

  svg(width: number, height: number, pixelWidth = width, pixelHeight = height) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${pixelWidth}" height="${pixelHeight}" viewBox="0 0 ${width} ${height}" font-family="${font}"><rect width="100%" height="100%" fill="white"/>${this.parts.join('')}</svg>`;
  }
}

export function paperPage(
  drawing: Drawing,
  width: number,
  height: number,
  title: string,
  kind: string,
  page = 1,
  count = 1,
): DeckOutputPage {
  const meta = kind.toUpperCase() + '    /    ' + page + ' of ' + count;
  drawing.box(margin, 23, 4, 17, accent, 2);
  drawing.label(fit(title, width - margin * 2 - 165, 16, true), margin + 12, 37, 16, ink, true);
  drawing.label(meta, width - margin - measure(meta, 9, true), 35, 9, muted, true);
  drawing.box(margin, 50, width - 2 * margin, 1, '#d7e0ec');
  return {
    width,
    height,
    svg: (w, h) => drawing.svg(width, height, w, h),
    text: drawing.runs,
    links: [],
  };
}
