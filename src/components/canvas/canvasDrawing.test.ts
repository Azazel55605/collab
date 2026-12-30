import { beforeEach, describe, expect, it, vi } from 'vitest';

import { canvasMiniature, canvasPages, childDrawing, type Diagram } from './canvasDrawing';

const data: Diagram = {
  nodes: [
    {
      type: 'text',
      id: '1',
      position: { x: -440, y: -1500 },
      width: 200,
      height: 100,
      content: 'Start <script> & "test"',
    },
    {
      type: 'file',
      id: '2',
      position: { x: -400, y: 1000 },
      width: 250,
      height: 175,
      relativePath: 'A.canvas',
    },
  ],
  edges: [
    {
      source: '1',
      target: '2',
      id: 'e',
      label: 'And then',
      markerEnd: true,
      routingStyle: 'orthogonal',
    },
  ],
};
describe('Canvas output', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  });
  it('fits negative and offscreen nodes, connectors and one child miniature on the page', () => {
    const page = canvasPages(
      data,
      new Map([['A.canvas', { child: childDrawing(JSON.stringify(data)) }]]),
      'Planning',
      'a4',
    )[0];
    expect(page.width).toBeLessThan(page.height);
    const svg = page.svg(page.width, page.height);
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;');
    expect(svg.match(/And then/g)).toHaveLength(2);
    const runs = page.text.filter((run) => run.text === 'And then');
    expect(runs[0].matrix[0]).toBeLessThan(runs[1].matrix[0]);
    expect(svg.match(/A\.canvas/g)).toHaveLength(2);
    for (const {
      matrix: [scale, , , , x, y],
      width,
    } of page.text) {
      expect(x).toBeGreaterThan(0);
      expect(y).toBeGreaterThan(0);
      expect(x + scale * width).toBeLessThan(page.width);
      expect(y).toBeLessThan(page.height);
    }
  });
  it('previews empty and cyclic canvases without following links and excludes remote assets', () => {
    expect(decodeURIComponent(canvasMiniature(''))).toContain('Empty canvas');
    const svg = decodeURIComponent(canvasMiniature(JSON.stringify(data)));
    expect(svg.match(/A\.canvas/g)).toHaveLength(1);
    const page = canvasPages(
      data,
      new Map([['A.canvas', { image: 'https://test.invalid/pixel.png' }]]),
      'Diagram',
      'letter',
    )[0];
    expect(page.svg(704, 982)).not.toContain('test.invalid');
    expect(() => childDrawing('{"nodes":[],"edges":"broken"}')).toThrow();
  });
});
