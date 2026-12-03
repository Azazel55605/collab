import { type RefObject, useEffect, useState } from 'react';

import { open } from '@tauri-apps/plugin-dialog';
import {
  Bold,
  BookOpen,
  Calculator,
  CheckSquare,
  Code,
  FileCode,
  FileText,
  Hash,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  Image,
  Italic,
  Link2,
  List,
  ListOrdered,
  MessageSquareQuote,
  Minus,
  NotebookPen,
  Printer,
  Quote,
  ScrollText,
  Strikethrough,
  Table,
  Tags,
} from 'lucide-react';
import { toast } from 'sonner';

import type { DocumentStatus } from '../../lib/documentSessionController';
import { copySpot } from '../../lib/documentSpots';
import {
  EDITOR_TOOLBAR_ACTION_EVENT,
  type EditorToolbarAction,
} from '../../lib/editorToolbarActions';
import { formatMarkdownImageDestination } from '../../lib/noteAssets';
import { noteHeadings } from '../../lib/noteHeadings';
import type { NotePageSettings } from '../../lib/notePageLayout';
import { requestNotePdfExport } from '../../lib/notePdfExport';
import { useNotePageStore } from '../../store/notePageStore';
import { DocumentStatusPill } from '../layout/DocumentStatusPill';
import {
  DocumentMoreMenu,
  DocumentTopBar,
  DocumentTopBarButton,
  documentTopBarGroupClass,
  DocumentTopBarIconButton,
  DocumentTopBarMenuButton,
  getDocumentBaseName,
  getDocumentFolderPath,
} from '../layout/DocumentTopBar';
import { Button } from '../ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { FormDialog, FormField } from '../ui/form-dialog';
import { Input } from '../ui/input';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip';

import { CodeBlockEditorDialog } from './CodeBlockEditorDialog';
import { renderMarkdownCodeBlock } from './codeBlockUtils';
import type { MarkdownEditorHandle } from './MarkdownEditor';
import { MathBlockEditorDialog } from './MathBlockEditorDialog';
import { NerdFontIconPicker } from './NerdFontIconPicker';
import { buildCalloutSnippet } from './noteAuthoring';
import { NoteSnippetsDialog } from './NoteSnippetsDialog';
import { TableEditorDialog } from './TableEditorDialog';
import {
  createEmptyTable,
  type MarkdownTableModel,
  parseMarkdownTable,
  renderMarkdownTable,
} from './tableMarkdown';
import {
  createEmptyTaskList,
  renderMarkdownTaskList,
  TaskListEditorDialog,
  type TaskListItemDraft,
} from './TaskListEditorDialog';

interface EditorToolbarProps {
  relativePath: string;
  editorRef: RefObject<MarkdownEditorHandle | null>;
  documentStatus?: DocumentStatus;
  /** Read-only notes keep the header (pages, print) but get no formatting strip. */
  readOnly?: boolean;
  /** Flushes pending edits, then opens the print / PDF export view. */
  onPrint?: () => void;
}

interface InlineBtn {
  icon: React.ReactNode;
  label: string;
  before: string;
  after: string;
  placeholder: string;
}

interface BlockBtn {
  icon: React.ReactNode;
  label: string;
  prefix: string;
}

interface InsertBtn {
  icon: React.ReactNode;
  label: string;
  text: string;
}

interface LinkDialogProps {
  open: boolean;
  text: string;
  url: string;
  onTextChange: (value: string) => void;
  onUrlChange: (value: string) => void;
  onOpenChange: (open: boolean) => void;
  onApply: () => void;
}

interface ImageDialogProps {
  open: boolean;
  altText: string;
  path: string;
  onAltTextChange: (value: string) => void;
  onPathChange: (value: string) => void;
  onBrowse: () => void;
  onOpenChange: (open: boolean) => void;
  onApply: () => void;
}

const INLINE: InlineBtn[] = [
  {
    icon: <Bold size={13} />,
    label: 'Bold (Ctrl+B)',
    before: '**',
    after: '**',
    placeholder: 'bold text',
  },
  {
    icon: <Italic size={13} />,
    label: 'Italic (Ctrl+I)',
    before: '_',
    after: '_',
    placeholder: 'italic text',
  },
  {
    icon: <Strikethrough size={13} />,
    label: 'Strikethrough (Ctrl+Shift+X)',
    before: '~~',
    after: '~~',
    placeholder: 'text',
  },
  {
    icon: <Highlighter size={13} />,
    label: 'Highlight',
    before: '==',
    after: '==',
    placeholder: 'highlighted',
  },
  { icon: <Code size={13} />, label: 'Inline Code', before: '`', after: '`', placeholder: 'code' },
  {
    icon: <Calculator size={13} />,
    label: 'Inline Math',
    before: '$',
    after: '$',
    placeholder: 'x^2',
  },
];

const HEADINGS: BlockBtn[] = [
  { icon: <Heading1 />, label: 'Heading 1', prefix: '# ' },
  { icon: <Heading2 />, label: 'Heading 2', prefix: '## ' },
  { icon: <Heading3 />, label: 'Heading 3', prefix: '### ' },
  { icon: <Quote />, label: 'Quote', prefix: '> ' },
];

const LISTS: BlockBtn[] = [
  { icon: <List size={13} />, label: 'Bullet list', prefix: '- ' },
  { icon: <ListOrdered size={13} />, label: 'Numbered list', prefix: '1. ' },
  { icon: <CheckSquare size={13} />, label: 'Task list', prefix: '- [ ] ' },
];

const QUICK_INSERT: InsertBtn[] = [
  { icon: <Link2 size={13} />, label: 'Link', text: '[link text](url)' },
  { icon: <Image size={13} />, label: 'Image', text: '![alt text](url)' },
  {
    icon: <Table size={13} />,
    label: 'Table',
    text: '| Col 1 | Col 2 | Col 3 |\n| --- | --- | --- |\n| Cell | Cell | Cell |',
  },
];

function TBtn({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <DocumentTopBarIconButton
          aria-label={label.replace(/ \(.*\)$/, '')}
          onClick={onClick}
          className="text-muted-foreground"
        >
          {icon}
        </DocumentTopBarIconButton>
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}

function LinkInsertDialog({
  open,
  text,
  url,
  onTextChange,
  onUrlChange,
  onOpenChange,
  onApply,
}: LinkDialogProps) {
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="s"
      icon={<Link2 />}
      title="Insert Link"
      description="The text people see, and where it leads."
      submitLabel="Insert Link"
      submitDisabled={!text.trim() || !url.trim()}
      onSubmit={onApply}
    >
      <FormField label="Link text" htmlFor="editor-link-text">
        <Input
          id="editor-link-text"
          autoFocus
          value={text}
          onChange={(event) => onTextChange(event.target.value)}
          placeholder="Open project site"
          className="h-9"
        />
      </FormField>
      <FormField label="URL" htmlFor="editor-link-url">
        <Input
          id="editor-link-url"
          value={url}
          onChange={(event) => onUrlChange(event.target.value)}
          placeholder="https://example.com"
          className="h-9 font-mono text-[13px]"
        />
      </FormField>
    </FormDialog>
  );
}

function ImageInsertDialog({
  open,
  altText,
  path,
  onAltTextChange,
  onPathChange,
  onBrowse,
  onOpenChange,
  onApply,
}: ImageDialogProps) {
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      icon={<Image />}
      title="Insert Image"
      description="Pick an image from the vault, or type its path."
      submitLabel="Insert Image"
      submitDisabled={!altText.trim() || !path.trim()}
      onSubmit={onApply}
    >
      <FormField label="Name" htmlFor="editor-image-name" hint="Also used as the alt text.">
        <Input
          id="editor-image-name"
          autoFocus
          value={altText}
          onChange={(event) => onAltTextChange(event.target.value)}
          placeholder="Diagram"
          className="h-9"
        />
      </FormField>
      <FormField label="Path" htmlFor="editor-image-path">
        <div className="flex gap-2">
          <Input
            id="editor-image-path"
            value={path}
            onChange={(event) => onPathChange(event.target.value)}
            placeholder="Pictures/example.png"
            className="h-9 font-mono text-[13px]"
          />
          <Button type="button" variant="outline" onClick={onBrowse}>
            Browse…
          </Button>
        </div>
      </FormField>
    </FormDialog>
  );
}

export function EditorToolbar({
  relativePath,
  editorRef,
  documentStatus,
  readOnly = false,
  onPrint,
}: EditorToolbarProps) {
  const ed = () => editorRef.current;
  const paged = useNotePageStore((state) => state.paged);
  const setPaged = useNotePageStore((state) => state.setPaged);
  const pageSettings = useNotePageStore((state) => state.settings);
  const setPageSettings = useNotePageStore((state) => state.setSettings);
  const print = () =>
    onPrint ? onPrint() : requestNotePdfExport(relativePath, ed()?.getContent?.());
  const restoreEditorFocus = () => {
    window.requestAnimationFrame(() => {
      ed()?.focus();
    });
  };
  const [tableDialogOpen, setTableDialogOpen] = useState(false);
  const [tableDialogMode, setTableDialogMode] = useState<'insert' | 'edit'>('insert');
  const [tableModel, setTableModel] = useState<MarkdownTableModel>(createEmptyTable());
  const [tableReplaceRange, setTableReplaceRange] = useState<{ from: number; to: number } | null>(
    null,
  );
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkText, setLinkText] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [imageDialogOpen, setImageDialogOpen] = useState(false);
  const [imageAltText, setImageAltText] = useState('');
  const [imagePath, setImagePath] = useState('');
  const [taskListDialogOpen, setTaskListDialogOpen] = useState(false);
  const [taskListItems, setTaskListItems] = useState<TaskListItemDraft[]>(createEmptyTaskList());
  const [mathDialogOpen, setMathDialogOpen] = useState(false);
  const [mathDialogMode, setMathDialogMode] = useState<'insert' | 'edit'>('insert');
  const [mathSource, setMathSource] = useState('');
  const [mathReplaceRange, setMathReplaceRange] = useState<{ from: number; to: number } | null>(
    null,
  );
  const [codeDialogOpen, setCodeDialogOpen] = useState(false);
  const [codeDialogMode, setCodeDialogMode] = useState<'insert' | 'edit'>('insert');
  const [codeLanguage, setCodeLanguage] = useState('');
  const [codeContent, setCodeContent] = useState('');
  const [codeReplaceRange, setCodeReplaceRange] = useState<{ from: number; to: number } | null>(
    null,
  );
  const [snippetsDialogOpen, setSnippetsDialogOpen] = useState(false);

  useEffect(() => {
    const handler = (event: Event) => {
      const action = (event as CustomEvent<{ action?: EditorToolbarAction }>).detail?.action;
      switch (action) {
        case 'table':
          openVisualTableEditor();
          break;
        case 'link':
          openLinkDialog();
          break;
        case 'image':
          openImageDialog();
          break;
        case 'taskList':
          openTaskListDialog();
          break;
        case 'math':
          openMathDialog();
          break;
        case 'code':
          openCodeDialog();
          break;
        case 'snippets':
          setSnippetsDialogOpen(true);
          break;
        default:
          break;
      }
    };

    window.addEventListener(EDITOR_TOOLBAR_ACTION_EVENT, handler);
    return () => window.removeEventListener(EDITOR_TOOLBAR_ACTION_EVENT, handler);
  }, []);

  const openVisualTableEditor = () => {
    const currentTable = ed()?.getTableAtCursor();
    if (currentTable) {
      const parsed = parseMarkdownTable(currentTable.text);
      if (parsed) {
        setTableModel(parsed);
        setTableReplaceRange({ from: currentTable.from, to: currentTable.to });
        setTableDialogMode('edit');
        setTableDialogOpen(true);
        return;
      }
    }

    setTableModel(createEmptyTable());
    setTableReplaceRange(null);
    setTableDialogMode('insert');
    setTableDialogOpen(true);
  };

  const applyVisualTable = (nextModel: MarkdownTableModel) => {
    const markdown = renderMarkdownTable(nextModel);
    if (tableReplaceRange) {
      ed()?.replaceRange(tableReplaceRange.from, tableReplaceRange.to, markdown);
    } else {
      ed()?.insertSnippet(markdown);
    }
    setTableDialogOpen(false);
    setTableReplaceRange(null);
    restoreEditorFocus();
  };

  const openLinkDialog = () => {
    setLinkText('');
    setLinkUrl('');
    setLinkDialogOpen(true);
  };

  const openImageDialog = () => {
    setImageAltText('');
    setImagePath('');
    setImageDialogOpen(true);
  };

  const openTaskListDialog = () => {
    setTaskListItems(createEmptyTaskList());
    setTaskListDialogOpen(true);
  };

  const openMathDialog = () => {
    const currentMathBlock = ed()?.getMathBlockAtCursor();
    if (currentMathBlock) {
      setMathSource(currentMathBlock.text);
      setMathReplaceRange({ from: currentMathBlock.from, to: currentMathBlock.to });
      setMathDialogMode('edit');
      setMathDialogOpen(true);
      return;
    }

    setMathSource('');
    setMathReplaceRange(null);
    setMathDialogMode('insert');
    setMathDialogOpen(true);
  };

  const openCodeDialog = () => {
    const currentCodeBlock = ed()?.getCodeBlockAtCursor();
    if (currentCodeBlock) {
      setCodeLanguage(currentCodeBlock.language);
      setCodeContent(currentCodeBlock.code);
      setCodeReplaceRange({ from: currentCodeBlock.from, to: currentCodeBlock.to });
      setCodeDialogMode('edit');
      setCodeDialogOpen(true);
      return;
    }

    setCodeLanguage('');
    setCodeContent('');
    setCodeReplaceRange(null);
    setCodeDialogMode('insert');
    setCodeDialogOpen(true);
  };

  const applyLinkDialog = () => {
    ed()?.insertSnippet(`[${linkText.trim()}](${linkUrl.trim()})`);
    setLinkDialogOpen(false);
    restoreEditorFocus();
  };

  const browseImagePath = async () => {
    const result = await open({
      multiple: false,
      title: 'Select Image',
      filters: [
        {
          name: 'Images',
          extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif'],
        },
      ],
    });
    if (typeof result === 'string') {
      setImagePath(result);
    }
  };

  const applyImageDialog = () => {
    const destination = formatMarkdownImageDestination(imagePath.trim());
    ed()?.insertSnippet(`![${imageAltText.trim()}](${destination})`);
    setImageDialogOpen(false);
    restoreEditorFocus();
  };

  const applyTaskListDialog = (tasks: TaskListItemDraft[]) => {
    ed()?.insertSnippet(renderMarkdownTaskList(tasks));
    setTaskListDialogOpen(false);
    restoreEditorFocus();
  };

  const applyMathDialog = (nextSource: string) => {
    const markdown = `$$\n${nextSource.trim()}\n$$`;
    if (mathReplaceRange) {
      ed()?.replaceRange(mathReplaceRange.from, mathReplaceRange.to, markdown);
    } else {
      ed()?.insertSnippet(markdown);
    }
    setMathDialogOpen(false);
    setMathReplaceRange(null);
    restoreEditorFocus();
  };

  const applyCodeDialog = (value: { language: string; code: string }) => {
    const markdown = renderMarkdownCodeBlock(value.language, value.code);
    if (codeReplaceRange) {
      ed()?.replaceRange(codeReplaceRange.from, codeReplaceRange.to, markdown);
    } else {
      ed()?.insertSnippet(markdown);
    }
    setCodeDialogOpen(false);
    setCodeReplaceRange(null);
    restoreEditorFocus();
  };

  return (
    <>
      <DocumentTopBar
        title={getDocumentBaseName(relativePath, 'Note')}
        subtitle={getDocumentFolderPath(relativePath)}
        icon={<FileText />}
        status={documentStatus ? <DocumentStatusPill status={documentStatus} compact /> : undefined}
        meta={
          <>
            <DocumentTopBarButton
              aria-pressed={paged}
              aria-label="Pages view"
              title="Show the note as printed pages"
              className={paged ? 'bg-primary/15 text-foreground hover:bg-primary/20' : undefined}
              onClick={() => setPaged(!paged)}
            >
              <BookOpen /> Pages
            </DocumentTopBarButton>
            {paged && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <DocumentTopBarMenuButton aria-label="Page setup">
                    Page setup
                  </DocumentTopBarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-44">
                  <DropdownMenuLabel>Paper</DropdownMenuLabel>
                  <DropdownMenuRadioGroup
                    value={pageSettings.paper}
                    onValueChange={(paper) =>
                      setPageSettings({ paper: paper as NotePageSettings['paper'] })
                    }
                  >
                    <DropdownMenuRadioItem value="a4">A4</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="letter">Letter</DropdownMenuRadioItem>
                  </DropdownMenuRadioGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>Orientation</DropdownMenuLabel>
                  <DropdownMenuRadioGroup
                    value={pageSettings.orientation}
                    onValueChange={(orientation) =>
                      setPageSettings({
                        orientation: orientation as NotePageSettings['orientation'],
                      })
                    }
                  >
                    <DropdownMenuRadioItem value="portrait">Portrait</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="landscape">Landscape</DropdownMenuRadioItem>
                  </DropdownMenuRadioGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>Margins</DropdownMenuLabel>
                  <DropdownMenuRadioGroup
                    value={pageSettings.margins}
                    onValueChange={(margins) =>
                      setPageSettings({ margins: margins as NotePageSettings['margins'] })
                    }
                  >
                    <DropdownMenuRadioItem value="narrow">Narrow</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="normal">Normal</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="wide">Wide</DropdownMenuRadioItem>
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <DocumentTopBarIconButton
              aria-label="Copy link to current heading"
              onClick={() => {
                const editor = ed();
                const cursor = editor?.getViewState()?.selectionHead ?? 0;
                const heading = noteHeadings(editor?.getContent?.() ?? '')
                  .reverse()
                  .find((h) => h.from <= cursor);
                if (heading)
                  void copySpot(
                    relativePath,
                    { kind: 'heading', value: heading.text, occurrence: heading.occurrence },
                    heading.text,
                  );
                else toast.info('Place the cursor below a heading to copy its link.');
              }}
            >
              <Link2 />
            </DocumentTopBarIconButton>
            <DocumentTopBarButton onClick={print} title="Print preview and PDF export">
              <Printer /> Print / PDF
            </DocumentTopBarButton>
            {!readOnly && (
              <DocumentMoreMenu label="More note actions">
                <DropdownMenuItem
                  onSelect={() => window.dispatchEvent(new CustomEvent('tag:add-tags-line'))}
                >
                  <Tags /> Add tags line
                </DropdownMenuItem>
              </DocumentMoreMenu>
            )}
          </>
        }
        secondary={
          readOnly ? undefined : (
            <>
              <div className={documentTopBarGroupClass}>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <DocumentTopBarMenuButton>Paragraph</DocumentTopBarMenuButton>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="min-w-44">
                    {HEADINGS.map((b) => (
                      <DropdownMenuItem key={b.label} onSelect={() => ed()?.insertLine(b.prefix)}>
                        {b.icon} {b.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              <div className={documentTopBarGroupClass}>
                {INLINE.map((b) => (
                  <TBtn
                    key={b.label}
                    icon={b.icon}
                    label={b.label}
                    onClick={() => ed()?.insertAround(b.before, b.after, b.placeholder)}
                  />
                ))}
              </div>

              <div className={documentTopBarGroupClass}>
                {LISTS.map((b) => (
                  <TBtn
                    key={b.label}
                    icon={b.icon}
                    label={b.label}
                    onClick={() => ed()?.insertLine(b.prefix)}
                  />
                ))}
              </div>

              <div className={documentTopBarGroupClass}>
                {QUICK_INSERT.map((b) => (
                  <TBtn
                    key={b.label}
                    icon={b.icon}
                    label={b.label}
                    onClick={() => ed()?.insertSnippet(b.text)}
                  />
                ))}
              </div>

              <div className={documentTopBarGroupClass}>
                {/* Non-modal: its items open dialogs, which must own focus afterwards. */}
                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger asChild>
                    <DocumentTopBarMenuButton>Insert</DocumentTopBarMenuButton>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="min-w-60">
                    <DropdownMenuLabel>Visual editors</DropdownMenuLabel>
                    <DropdownMenuItem onSelect={openVisualTableEditor}>
                      <Table /> Table…
                      <DropdownMenuShortcut>Ctrl+Alt+T</DropdownMenuShortcut>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={openLinkDialog}>
                      <Link2 /> Link…
                      <DropdownMenuShortcut>Ctrl+Alt+L</DropdownMenuShortcut>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={openImageDialog}>
                      <Image /> Image…
                      <DropdownMenuShortcut>Ctrl+Alt+I</DropdownMenuShortcut>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={openTaskListDialog}>
                      <CheckSquare /> Task list…
                      <DropdownMenuShortcut>Ctrl+Alt+K</DropdownMenuShortcut>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={openMathDialog}>
                      <Hash /> Math block…
                      <DropdownMenuShortcut>Ctrl+Alt+M</DropdownMenuShortcut>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={openCodeDialog}>
                      <FileCode /> Code block…
                      <DropdownMenuShortcut>Ctrl+Alt+C</DropdownMenuShortcut>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => ed()?.insertSnippet('\n---\n')}>
                      <Minus /> Horizontal rule
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => ed()?.insertSnippet(buildCalloutSnippet('note'))}
                    >
                      <MessageSquareQuote /> Callout
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => ed()?.insertFootnote()}>
                      <ScrollText /> Footnote
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => setSnippetsDialogOpen(true)}>
                      <NotebookPen /> Note snippets…
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <NerdFontIconPicker onInsert={(glyph) => ed()?.insertSnippet(glyph)} />
              </div>
            </>
          )
        }
      />

      <TableEditorDialog
        open={tableDialogOpen}
        initialValue={tableModel}
        mode={tableDialogMode}
        onOpenChange={(open) => {
          setTableDialogOpen(open);
          if (!open) setTableReplaceRange(null);
          if (!open) restoreEditorFocus();
        }}
        onApply={applyVisualTable}
      />

      <LinkInsertDialog
        open={linkDialogOpen}
        text={linkText}
        url={linkUrl}
        onTextChange={setLinkText}
        onUrlChange={setLinkUrl}
        onOpenChange={(open) => {
          setLinkDialogOpen(open);
          if (!open) restoreEditorFocus();
        }}
        onApply={applyLinkDialog}
      />

      <ImageInsertDialog
        open={imageDialogOpen}
        altText={imageAltText}
        path={imagePath}
        onAltTextChange={setImageAltText}
        onPathChange={setImagePath}
        onBrowse={browseImagePath}
        onOpenChange={(open) => {
          setImageDialogOpen(open);
          if (!open) restoreEditorFocus();
        }}
        onApply={applyImageDialog}
      />

      <TaskListEditorDialog
        open={taskListDialogOpen}
        initialValue={taskListItems}
        onOpenChange={(open) => {
          setTaskListDialogOpen(open);
          if (!open) restoreEditorFocus();
        }}
        onApply={applyTaskListDialog}
      />

      <MathBlockEditorDialog
        open={mathDialogOpen}
        mode={mathDialogMode}
        initialSource={mathSource}
        onOpenChange={(open) => {
          setMathDialogOpen(open);
          if (!open) setMathReplaceRange(null);
          if (!open) restoreEditorFocus();
        }}
        onApply={applyMathDialog}
      />

      <CodeBlockEditorDialog
        open={codeDialogOpen}
        mode={codeDialogMode}
        initialLanguage={codeLanguage}
        initialCode={codeContent}
        onOpenChange={(open) => {
          setCodeDialogOpen(open);
          if (!open) setCodeReplaceRange(null);
          if (!open) restoreEditorFocus();
        }}
        onApply={applyCodeDialog}
      />

      <NoteSnippetsDialog
        open={snippetsDialogOpen}
        onOpenChange={(open) => {
          setSnippetsDialogOpen(open);
          if (!open) restoreEditorFocus();
        }}
        onInsert={(body) => {
          ed()?.insertSnippet(body);
          setSnippetsDialogOpen(false);
          restoreEditorFocus();
        }}
      />
    </>
  );
}
