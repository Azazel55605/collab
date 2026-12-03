import { parser } from '@lezer/markdown';

export function noteHeadings(content: string) {
  const headings: Array<{ text: string; from: number; to: number; occurrence: number }> = [];
  const seen = new Map<string, number>();
  parser.parse(content).iterate({
    enter(node) {
      if (!/^(?:ATX|Setext)Heading[1-6]$/.test(node.name)) return;
      const raw = content.slice(node.from, node.to);
      const text = (
        node.name.startsWith('ATX')
          ? raw.replace(/^#{1,6}\s*/, '').replace(/\s+#+\s*$/, '')
          : raw.replace(/\n[^\n]*$/, '')
      ).trim();
      const occurrence = seen.get(text) ?? 0;
      seen.set(text, occurrence + 1);
      headings.push({ text, from: node.from, to: node.to, occurrence });
      return false;
    },
  });
  return headings;
}
