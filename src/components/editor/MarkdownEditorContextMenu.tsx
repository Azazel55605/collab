import { type MutableRefObject, useState } from 'react';

import type { EditorView } from '@codemirror/view';
import { toast } from 'sonner';

import { createVaultClient } from '../../lib/vaultClient';
import { flattenVaultFiles, getVaultDocumentTitle } from '../../lib/vaultLinks';
import { useVaultStore } from '../../store/vaultStore';
import { vaultCan } from '../../types/vault';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '../ui/context-menu';
import { PromptDialog } from '../ui/form-dialog';

import {
  type EditorShortcutEventLike,
  getEditorShortcutKey,
  hasPrimaryModifier,
} from './editorShortcutKeys';
import { insertAroundSelection } from './useMarkdownEditorHandle';

type ClipboardLike = {
  writeText: (text: string) => Promise<void> | void;
  readText: () => Promise<string>;
};

export function cutEditorSelection(
  view: EditorView,
  clipboard: ClipboardLike = navigator.clipboard,
) {
  if (view.state.readOnly) return false;
  const { from, to } = view.state.selection.main;
  const text = view.state.sliceDoc(from, to);
  if (!text) return false;
  void clipboard.writeText(text);
  view.dispatch({ changes: { from, to, insert: '' } });
  view.focus();
  return true;
}

export function copyEditorSelection(
  view: EditorView,
  clipboard: Pick<ClipboardLike, 'writeText'> = navigator.clipboard,
) {
  const { from, to } = view.state.selection.main;
  void clipboard.writeText(view.state.sliceDoc(from, to));
  return true;
}

export async function pasteClipboardAtCursor(
  view: EditorView,
  clipboard: Pick<ClipboardLike, 'readText'> = navigator.clipboard,
) {
  if (view.state.readOnly) return '';
  const document = view.state.doc;
  const text = await clipboard.readText();
  if (view.state.readOnly || view.state.doc !== document) return '';
  const { from, to } = view.state.selection.main;
  view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length } });
  view.focus();
  return text;
}

export function selectAllInEditor(view: EditorView) {
  view.dispatch({ selection: { anchor: 0, head: view.state.doc.length } });
  view.focus();
  return true;
}

export function addTagsLineEvent(target: Window = window) {
  target.dispatchEvent(new CustomEvent('tag:add-tags-line'));
}

export function wrapBoldSelection(view: EditorView) {
  if (view.state.readOnly) return;
  const { from, to } = view.state.selection.main;
  const sel = view.state.sliceDoc(from, to) || 'bold text';
  insertAroundSelection(view, '**', '**', sel);
}

export function wrapItalicSelection(view: EditorView) {
  if (view.state.readOnly) return;
  const { from, to } = view.state.selection.main;
  const sel = view.state.sliceDoc(from, to) || 'italic text';
  insertAroundSelection(view, '_', '_', sel);
}

export function wrapStrikethroughSelection(view: EditorView) {
  if (view.state.readOnly) return;
  const { from, to } = view.state.selection.main;
  const sel = view.state.sliceDoc(from, to) || 'strikethrough';
  insertAroundSelection(view, '~~', '~~', sel);
}

export function handleFormattingShortcutKeydown(event: EditorShortcutEventLike, view: EditorView) {
  if (view.state.readOnly || !hasPrimaryModifier(event) || event.altKey) return false;

  const key = getEditorShortcutKey(event);
  if (key === 'b') {
    event.preventDefault();
    wrapBoldSelection(view);
    return true;
  }
  if (key === 'i') {
    event.preventDefault();
    wrapItalicSelection(view);
    return true;
  }
  if (key === 'x' && event.shiftKey) {
    event.preventDefault();
    wrapStrikethroughSelection(view);
    return true;
  }

  return false;
}

type Props = {
  relativePath: string;
  containerRef: MutableRefObject<HTMLDivElement | null>;
  viewRef: MutableRefObject<EditorView | null>;
};

export function MarkdownEditorContextMenu({ containerRef, viewRef, relativePath }: Props) {
  const vault = useVaultStore((state) => state.vault);
  const [canExtract, setCanExtract] = useState(false);
  const [selection, setSelection] = useState<ReturnType<typeof selectedNoteText>>(null);
  const withView = (fn: (view: EditorView) => void | Promise<void>) => () => {
    const view = viewRef.current;
    if (!view) return;
    void fn(view);
  };

  return (
    <>
      <ContextMenu
        onOpenChange={(open) => {
          if (open)
            setCanExtract(
              !!selectedNoteText(viewRef.current) && !!vault && vaultCan(vault, 'file.create'),
            );
        }}
      >
        <ContextMenuTrigger asChild>
          <div ref={containerRef} className="absolute inset-0 cm-editor-container" />
        </ContextMenuTrigger>
        <ContextMenuContent className="w-44">
          <ContextMenuItem
            className="text-xs"
            onSelect={withView((view) => {
              cutEditorSelection(view);
            })}
          >
            Cut <span className="ml-auto text-muted-foreground">⌘X</span>
          </ContextMenuItem>
          <ContextMenuItem
            className="text-xs"
            onSelect={withView((view) => {
              copyEditorSelection(view);
            })}
          >
            Copy <span className="ml-auto text-muted-foreground">⌘C</span>
          </ContextMenuItem>
          <ContextMenuItem
            className="text-xs"
            onSelect={withView(async (view) => {
              await pasteClipboardAtCursor(view);
            })}
          >
            Paste <span className="ml-auto text-muted-foreground">⌘V</span>
          </ContextMenuItem>
          <ContextMenuItem
            className="text-xs"
            onSelect={withView((view) => {
              selectAllInEditor(view);
            })}
          >
            Select all <span className="ml-auto text-muted-foreground">⌘A</span>
          </ContextMenuItem>
          <ContextMenuItem
            disabled={!canExtract}
            onSelect={() => setSelection(selectedNoteText(viewRef.current))}
          >
            Extract to linked note…
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem
            className="text-xs"
            onSelect={withView((view) => {
              wrapBoldSelection(view);
            })}
          >
            Bold <span className="ml-auto text-muted-foreground">⌘B</span>
          </ContextMenuItem>
          <ContextMenuItem
            className="text-xs"
            onSelect={withView((view) => {
              wrapItalicSelection(view);
            })}
          >
            Italic <span className="ml-auto text-muted-foreground">⌘I</span>
          </ContextMenuItem>
          <ContextMenuItem
            className="text-xs"
            onSelect={withView((view) => {
              wrapStrikethroughSelection(view);
            })}
          >
            Strikethrough <span className="ml-auto text-muted-foreground">⌘⇧X</span>
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem
            className="text-xs"
            onSelect={() => {
              addTagsLineEvent();
            }}
          >
            Add tags line
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
      {selection && vault && (
        <PromptDialog
          open
          title="Extract to linked note"
          label="New note name"
          initialValue={selection.text
            .split('\n')[0]
            .replace(/^#+\s*/, '')
            .slice(0, 64)}
          submitLabel="Extract"
          onOpenChange={(open) => {
            if (!open) setSelection(null);
          }}
          onSubmit={async (input) => {
            const name = input.replace(/\.md$/i, '').trim();
            if (!name || name.startsWith('.') || /[\\/:*?"<>|#[\]]/.test(name) || /\.$/.test(name))
              throw new Error('Enter a file name without path or link punctuation.');
            const folder = relativePath.slice(0, relativePath.lastIndexOf('/') + 1);
            const path = folder + name + '.md';
            const current = () => {
              const state = useVaultStore.getState();
              return (
                state.vault === vault &&
                !state.isVaultLocked &&
                viewRef.current === selection.view &&
                !selection.view.state.readOnly &&
                selection.view.state.doc === selection.doc
              );
            };
            if (!current()) throw new Error('The source note changed. Select the text again.');
            await createVaultClient(vault).createDocument(path, selection.text);
            if (current()) {
              const duplicate = flattenVaultFiles(useVaultStore.getState().fileTree).some(
                (file) =>
                  file.relativePath !== path &&
                  /\.md$/i.test(file.name) &&
                  getVaultDocumentTitle(file.name).toLowerCase() === name.toLowerCase(),
              );
              const link = duplicate ? `[[${path}|${name}]]` : `[[${name}]]`;
              selection.view.dispatch({
                changes: { from: selection.from, to: selection.to, insert: link },
                selection: { anchor: selection.from + link.length },
              });
            } else
              toast.info(
                `Created ${path}. The source changed while saving, so the selection was kept.`,
              );
            setSelection(null);
            if (useVaultStore.getState().vault === vault)
              await useVaultStore.getState().refreshFileTree();
          }}
        />
      )}
    </>
  );
}

function selectedNoteText(view: EditorView | null) {
  if (!view || view.state.readOnly || view.state.selection.ranges.length !== 1) return null;
  const { from, to } = view.state.selection.main;
  if (from === to) return null;
  return { view, doc: view.state.doc, from, to, text: view.state.sliceDoc(from, to) };
}
