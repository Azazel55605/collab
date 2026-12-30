import { CANVAS_PREVIEW_BYTES } from '../../lib/canvasPreviewBudget';
import { getImagePreviewDataUrl } from '../../lib/imagePreview';
import { getPdfPreviewDataUrl } from '../../lib/pdfPreview';
import { previewIdentity } from '../../lib/previewIdentity';
import { previewScheduler } from '../../lib/previewScheduler';
import type { VaultClient } from '../../lib/vaultClient';
import type { VaultTreeIndex } from '../../lib/vaultTreeIndex';

import { type CanvasAsset, CHILD_PREVIEW_BYTES, childDrawing, type Diagram } from './canvasDrawing';
import { canPreviewText, cleanPreviewText, isImageExtension } from './CanvasPreviewUtils';

export async function collectCanvasAssets(
  data: Diagram,
  client: VaultClient,
  index: VaultTreeIndex,
  signal: AbortSignal,
) {
  const assets = new Map<string, CanvasAsset>();
  // Fetch each path once, but budget every copy embedded into the page.
  const copies = new Map<string, number>();
  for (const node of data.nodes) {
    if ('relativePath' in node)
      copies.set(node.relativePath, (copies.get(node.relativePath) ?? 0) + 1);
  }
  const missing: string[] = [];
  let bytes = 0;
  for (const [path, count] of copies) {
    if (signal.aborted) break;
    const ext = path.split('.').pop()?.toLowerCase() ?? '';
    const image = isImageExtension(ext) || ext === 'pdf';
    if (!image && ext !== 'canvas' && ext !== 'md' && !canPreviewText(ext)) continue;
    try {
      const file = index.byPath.get(path);
      if (!file || file.isFolder || bytes >= CANVAS_PREVIEW_BYTES)
        throw new Error('Unavailable preview');
      if (image) {
        const url = await (ext === 'pdf' ? getPdfPreviewDataUrl : getImagePreviewDataUrl)(
          client,
          path,
          { signal },
        );
        if (!url || !/^data:image\/(?:png|jpe?g|webp|gif);base64,/.test(url))
          throw new Error('Unsupported image');
        const cost = url.length * 2 * count;
        if (cost + bytes > CANVAS_PREVIEW_BYTES) throw new Error('Preview budget reached');
        bytes += cost;
        assets.set(path, { image: url });
      } else {
        if (file.size > CHILD_PREVIEW_BYTES) throw new Error('Preview too large');
        const { content } = await previewScheduler.run(
          previewIdentity(client, path, 'text'),
          () => client.readDocument(path),
          { signal },
        );
        const asset =
          ext === 'canvas'
            ? { child: childDrawing(content) }
            : { excerpt: cleanPreviewText(content) };
        const length = asset.child
          ? asset.child.drawing.parts.reduce((sum, part) => sum + part.length, 0)
          : asset.excerpt.length;
        const cost = length * 2 * count;
        if (cost + bytes > CANVAS_PREVIEW_BYTES) throw new Error('Preview budget reached');
        bytes += cost;
        assets.set(path, asset);
      }
    } catch {
      if (!signal.aborted) missing.push(path);
    }
  }
  return { assets, missing };
}
