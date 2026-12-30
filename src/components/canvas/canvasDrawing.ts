import { Position } from '@xyflow/react';

import {
  accent,
  Drawing,
  fit,
  ink,
  margin,
  measure,
  muted,
  paperPage,
  wrap,
} from '../../lib/boards/drawing';
import { type DeckPaper, PAPER_SIZES } from '../../lib/deck/output';
import type { CanvasData, CanvasNode } from '../../types/canvas';

import {
  buildCanvasEdgeLayout,
  buildCanvasEdgePath,
  buildOrthogonalCanvasEdgePath,
  getAnchoredEdgeGeometry,
  getEndpointPosition,
  getOrthogonalCanvasEdgeLabelPosition,
  toFlowEdge,
} from './CanvasEdgeTypes';

export type Diagram = Pick<CanvasData, 'nodes' | 'edges'>;
export interface DiagramDrawing {
  drawing: Drawing;
  left: number;
  top: number;
  width: number;
  height: number;
}
export type CanvasAsset = { image: string } | { child: DiagramDrawing } | { excerpt: string };

function placeDiagram(
  target: Drawing,
  diagram: DiagramDrawing,
  x: number,
  y: number,
  width: number,
  height: number,
  maxScale = Infinity,
) {
  const scale = Math.min(maxScale, width / diagram.width, height / diagram.height);
  target.place(
    diagram.drawing,
    scale,
    x + (width - diagram.width * scale) / 2 - diagram.left * scale,
    y + (height - diagram.height * scale) / 2 - diagram.top * scale,
  );
}

function drawNode(sheet: Drawing, node: CanvasNode, asset?: CanvasAsset) {
  const {
    position: { x, y },
    width: w,
    height: h,
    type,
  } = node;
  const container = type === 'group' || type === 'swimlane';
  const decision = type === 'decision';
  if (type === 'junction' || type === 'crossing') {
    sheet.box(x, y, w, h, type === 'junction' ? accent : 'white', w / 2, accent);
    return;
  }
  if (decision) {
    sheet.parts.push(
      `<path d="M${x + w / 2} ${y} L${x + w} ${y + h / 2} L${x + w / 2} ${y + h} L${x} ${y + h / 2} Z" fill="#fff5df" stroke="#dc983d" stroke-width="2"/>`,
    );
  } else {
    const fill = container
      ? '#f0f5fc'
      : type === 'text'
        ? '#fffae8'
        : type === 'milestone'
          ? '#f2edfc'
          : type === 'terminator'
            ? '#e4f6ef'
            : '#ffffff';
    sheet.box(
      x,
      y,
      w,
      h,
      fill,
      type === 'terminator' ? h / 2 : 10,
      container ? '#92abc9' : '#a3b8d2',
    );
  }
  if (w < 40 || h < 24) return;
  const pad = decision ? w * 0.255 : type === 'terminator' ? Math.min(h / 3, w / 4) : 12;
  const available = w - pad * 2;
  const title =
    type === 'text'
      ? ''
      : type === 'web'
        ? node.url
        : 'relativePath' in node
          ? (node.relativePath.split('/').pop() ?? '')
          : type === 'symbol'
            ? node.title || node.iconLabel || ''
            : node.title;
  let start = y + 22;
  if (type === 'symbol') {
    const symbol = node.iconLabel || node.glyph;
    const size = Math.max(10, Math.min(h * 0.42, w * 0.7));
    const value = fit(symbol, w - 16, size);
    sheet.label(value, x + (w - measure(value, size)) / 2, y + h * 0.55, size, accent);
    start = y + h - 12;
  }
  if (decision) {
    const lines = wrap(title, available, 15, true, 3);
    const max = h >= 80 ? 2 : 1;
    lines.slice(0, max).forEach((value, i) => {
      const text =
        i === max - 1 && lines.length > max ? fit(value + '…', available, 15, true) : value;
      sheet.label(
        text,
        x + (w - measure(text, 15, true)) / 2,
        y + h / 2 + 5 + (i - (Math.min(max, lines.length) - 1) / 2) * 17,
        15,
        ink,
        true,
      );
    });
    return;
  }
  const body =
    type === 'text'
      ? node.content
      : 'relativePath' in node
        ? node.description || (asset && 'excerpt' in asset ? asset.excerpt : '')
        : 'body' in node
          ? node.body
          : '';
  const planning = 'planning' in node ? node.planning : undefined;
  const details = planning
    ? [
        planning.status?.replace(/_/g, ' '),
        planning.ownerLabel,
        planning.dueDate,
        planning.priority,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';
  if (title) {
    const text = fit(title, available, 15, true);
    const centered = type === 'terminator' && !body && !details;
    sheet.label(
      text,
      centered ? x + (w - measure(text, 15, true)) / 2 : x + pad,
      centered ? y + h / 2 + 5 : start,
      15,
      container ? accent : ink,
      true,
    );
    start += 20;
  }
  if (container) return;
  if (details && start < y + h - 4) {
    sheet.label(fit(details, available, 12), x + pad, start, 12, accent);
    start += 18;
  }
  const remaining = y + h - start;
  if (asset && remaining > 16) {
    if ('child' in asset) {
      placeDiagram(sheet, asset.child, x + pad, start - 4, available, remaining - 6);
      return;
    }
    if (
      'image' in asset &&
      /^data:image\/(?:png|jpe?g|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(asset.image)
    ) {
      sheet.parts.push(
        `<image x="${x + pad}" y="${start - 4}" width="${available}" height="${remaining - 6}" preserveAspectRatio="xMidYMid meet" href="${asset.image}"/>`,
      );
      return;
    }
  }
  if (!body) return;
  const max = Math.min(500, Math.floor((remaining - 6) / 17) + 1);
  if (max < 1) return;
  const lines = wrap(body, available, 14, false, max + 1);
  lines
    .slice(0, max)
    .forEach((line, i) =>
      sheet.label(
        i === max - 1 && lines.length > max ? fit(line + '…', available, 14) : line,
        x + pad,
        start + i * 17,
        14,
        type === 'text' ? ink : muted,
      ),
    );
}

// Draw a single document. Referenced canvases only enter via explicitly supplied,
// one-level assets, so a cycle can never cause recursive file reads.
export function drawCanvas(data: Diagram, assets = new Map<string, CanvasAsset>()): DiagramDrawing {
  const sheet = new Drawing();
  const nodes = data.nodes.filter(
    (n) =>
      n?.position &&
      [n.position.x, n.position.y, n.width, n.height].every(
        (v) => Number.isFinite(v) && Math.abs(v) <= 1e9,
      ) &&
      n.width > 0 &&
      n.height > 0,
  );
  if (!nodes.length) {
    sheet.label('Empty canvas', 20, 36, 14, muted);
    return { drawing: sheet, left: 0, top: 0, width: 150, height: 60 };
  }
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  function include(x: number, y: number) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  const containers = new Set(['group', 'swimlane']);
  for (const node of nodes) {
    include(node.position.x, node.position.y);
    include(node.position.x + node.width, node.position.y + node.height);
    if (containers.has(node.type)) drawNode(sheet, node);
  }
  const layout = buildCanvasEdgeLayout(
    nodes.map((n) => ({ ...n, data: { title: '' } })),
    data.edges.map(toFlowEdge),
  );
  const labels = new Drawing();
  for (const edge of layout.edges) {
    if (!layout.nodeGeometry.has(edge.source) || !layout.nodeGeometry.has(edge.target)) continue;
    const g = getAnchoredEdgeGeometry({
      ...layout,
      edge,
      sourceX: 0,
      sourceY: 0,
      targetX: 0,
      targetY: 0,
      sourcePosition: getEndpointPosition(edge, 'source', layout.nodeGeometry, Position.Right),
      targetPosition: getEndpointPosition(edge, 'target', layout.nodeGeometry, Position.Left),
    });
    include(g.controlSourceX, g.controlSourceY);
    include(g.controlTargetX, g.controlTargetY);
    const style = edge.data;
    const ortho = style?.routingStyle === 'orthogonal';
    const path = ortho ? buildOrthogonalCanvasEdgePath(g) : buildCanvasEdgePath(g);
    const dash =
      style?.lineStyle === 'dashed' ? '8 5' : style?.lineStyle === 'dotted' ? '2 4' : 'none';
    sheet.parts.push(
      `<path d="${path}" fill="none" stroke="#5b779b" stroke-width="2" stroke-dasharray="${dash}"/>`,
    );
    function arrow(x: number, y: number, cx: number, cy: number) {
      const angle = (Math.atan2(y - cy, x - cx) * 180) / Math.PI;
      sheet.parts.push(
        `<path d="M0 0 L-11 -5 L-11 5 Z" fill="#5b779b" transform="translate(${x} ${y}) rotate(${angle})"/>`,
      );
    }
    if (style?.markerEnd) arrow(g.targetX, g.targetY, g.controlTargetX, g.controlTargetY);
    if (style?.markerStart) arrow(g.sourceX, g.sourceY, g.controlSourceX, g.controlSourceY);
    if (style?.label) {
      const { x, y } = ortho
        ? getOrthogonalCanvasEdgeLabelPosition(g)
        : { x: g.labelX, y: g.labelY };
      const value = fit(style.label, 240, 12);
      const half = measure(value, 12) / 2;
      include(x - half - 6, y - 11);
      include(x + half + 6, y + 11);
      labels.box(x - half - 5, y - 10, half * 2 + 10, 20, 'white', 5, '#c7d4e4');
      labels.label(value, x - half, y + 4, 12, ink);
    }
  }
  for (const node of nodes)
    if (!containers.has(node.type))
      drawNode(sheet, node, 'relativePath' in node ? assets.get(node.relativePath) : undefined);
  sheet.place(labels, 1, 0, 0);
  return {
    drawing: sheet,
    left: minX - 8,
    top: minY - 8,
    width: maxX - minX + 16,
    height: maxY - minY + 16,
  };
}

export const CHILD_PREVIEW_BYTES = 4 * 1024 * 1024;

export function childDrawing(content: string) {
  if (content.length > CHILD_PREVIEW_BYTES) throw new Error('Canvas too large for a miniature.');
  const data: Diagram = content.trim() ? JSON.parse(content) : { nodes: [], edges: [] };
  if (
    !Array.isArray(data.nodes) ||
    !Array.isArray(data.edges) ||
    data.nodes.length > 1000 ||
    data.edges.length > 2000
  )
    throw new Error('Canvas preview unavailable.');
  return drawCanvas(data);
}

export function canvasMiniature(content: string) {
  const child = childDrawing(content);
  const preview = new Drawing();
  placeDiagram(preview, child, 10, 10, 620, 340, 2.5);
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(preview.svg(640, 360));
}

export function canvasPages(
  data: Diagram,
  assets: Map<string, CanvasAsset>,
  title: string,
  paper: DeckPaper,
) {
  const diagram = drawCanvas(data, assets);
  const size = PAPER_SIZES[paper];
  const portrait = diagram.height > diagram.width;
  const width = portrait ? size.width : size.height;
  const height = portrait ? size.height : size.width;
  const sheet = new Drawing();
  placeDiagram(sheet, diagram, margin, 65, width - 2 * margin, height - 65 - margin, 1.4);
  return [paperPage(sheet, width, height, title, 'Canvas')];
}
