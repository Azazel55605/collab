import { parser } from '@lezer/markdown';
import { create } from 'zustand';

import { useEditorStore } from '../store/editorStore';
import { useUiStore } from '../store/uiStore';
import { useVaultStore } from '../store/vaultStore';

import { documentVaultIdentity } from './documentPaneContext';
import { getVaultDocumentTitle } from './vaultLinks';

export type ImageReference = { from: number; to: number; raw: string; wiki?: boolean };
export function noteImageReferences(content: string) {
  const references: ImageReference[] = [];
  const definitions = new Map<string, ImageReference>();
  const labels: string[] = [];
  function ref(from: number, to: number, wiki = false) {
    return { from, to, raw: content.slice(from, to).replace(/^<|>$/g, ''), wiki };
  }
  parser.parse(content).iterate({
    enter({ node }) {
      if (node.name === 'LinkReference') {
        const label = node.getChild('LinkLabel'),
          url = node.getChild('URL');
        if (label && url)
          definitions.set(
            content
              .slice(label.from + 1, label.to - 1)
              .trim()
              .toLowerCase(),
            ref(url.from, url.to),
          );
      }
      if (node.name !== 'Image') return;
      const url = node.getChild('URL');
      if (url) {
        references.push(ref(url.from, url.to));
        return false;
      }
      const raw = content.slice(node.from, node.to);
      if (raw.startsWith('![[') && raw.endsWith(']]')) {
        const from = node.from + 3,
          value = raw.slice(3, -2).split('|')[0];
        references.push(ref(from, from + value.length, true));
        return false;
      }
      const rest = content.slice(
        node.to,
        content.indexOf('\n', node.to) === -1 ? content.length : content.indexOf('\n', node.to),
      );
      const bare = rest.match(/^\\?\(([^()\n]+)\)/);
      if (bare) {
        const from = node.to + bare[0].indexOf('(') + 1;
        references.push(ref(from, from + bare[1].length));
        return false;
      }
      const label = node.getChild('LinkLabel');
      const text = label ? content.slice(label.from + 1, label.to - 1) : '';
      labels.push((text || raw.slice(2, raw.indexOf(']'))).trim().toLowerCase());
      return false;
    },
  });
  for (const label of new Set(labels)) {
    const found = definitions.get(label);
    if (found) references.push(found);
  }
  return references;
}
type Repair = {
  scope: string;
  path: string;
  content: string;
  ref: ImageReference;
  replacement?: string;
};
export const usePrintImageRepair = create<{ request: Repair | null }>(() => ({ request: null }));
export function openPrintImageReference(
  path: string,
  content: string,
  ref: ImageReference,
  replacement?: string,
) {
  const scope = documentVaultIdentity(useVaultStore.getState().vault);
  if (!scope) return;
  usePrintImageRepair.setState({ request: { scope, path, content, ref, replacement } });
  useEditorStore.getState().openTab(path, getVaultDocumentTitle(path), 'note');
  useUiStore.getState().setActiveView('editor');
}
