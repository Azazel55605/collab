import { describe, expect, it, vi } from 'vitest';

import type { VaultClient } from '../../lib/vaultClient';
import { vaultTreeIndex } from '../../lib/vaultTreeIndex';

import { canvasPages, CHILD_PREVIEW_BYTES, type Diagram } from './canvasDrawing';
import { collectCanvasAssets } from './canvasOutputAssets';

describe('Canvas print assets', () => {
  it('loads unique vault paths regardless of viewport, includes images and stops at one layer', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const img = 'data:image/png;base64,AAAA';
    const readAssetDataUrl = vi.fn(async () => img);
    const paths = [
      'Detail.canvas',
      'Big.canvas',
      'Example.png',
      'Example.png',
      'Missing.png',
      'Note.md',
    ];
    const index = vaultTreeIndex(
      paths
        .filter((path) => path !== 'Missing.png')
        .map((path) => ({
          relativePath: path,
          name: path,
          extension: path.split('.').pop()!,
          size: path === 'Big.canvas' ? CHILD_PREVIEW_BYTES + 1 : 1,
          modifiedAt: 0,
          isFolder: false,
        })),
    );
    const data: Diagram = {
      nodes: paths.map((path, i) => ({
        type: 'file',
        relativePath: path,
        position: { x: i * 500, y: -10000 },
        id: String(i),
        width: 300,
        height: 180,
      })),
      edges: [],
    };
    const readDocument = vi.fn(async (path: string) => ({
      content: path === 'Detail.canvas' ? JSON.stringify(data) : '# Preview text',
    }));
    const client = { id: 'local', readAssetDataUrl, readDocument } as unknown as VaultClient;
    const { assets, missing } = await collectCanvasAssets(
      data,
      client,
      index,
      new AbortController().signal,
    );
    expect(missing).toEqual(['Big.canvas', 'Missing.png']);
    expect(readDocument.mock.calls).toEqual([['Detail.canvas'], ['Note.md']]);
    expect(readAssetDataUrl).toHaveBeenCalledOnce();
    const svg = canvasPages(data, assets, 'Test', 'a4')[0].svg(800, 600);
    expect(svg.split(img).length - 1).toBe(2);
    expect(svg).toContain('Preview text');
    expect(svg).toContain('Big.canvas');
  });
});
