import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  CircuitBoard,
  Database,
  Download,
  FileCode2,
  FileText,
  FileUp,
  Film,
  Folder,
  FolderOpen,
  FolderPlus,
  FolderSearch,
  Funnel,
  GitFork,
  Image as ImageIcon,
  Layout,
  LayoutDashboard,
  Music2,
  Paperclip,
  PenLine,
  Pin,
  PinOff,
  Plus,
  Presentation,
  Search,
  Settings2,
  Subtitles,
  Table2,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

import { newDeckContent } from '../../lib/deck/document';
import { documentVaultIdentity } from '../../lib/documentPaneContext';
import { supportsDocumentPreview } from '../../lib/documentPreview';
import { documentSessionRetention } from '../../lib/documentSessionRetention';
import { nativeVaultPath, startFileDragOut } from '../../lib/dragOut';
import { createInkDocument, serializeInkDocument } from '../../lib/ink/document';
import { instantiateInkTemplate, loadInkTemplates } from '../../lib/ink/templates';
import {
  HOSTED_MEDIA_EXTENSIONS,
  isLyricsPath,
  isMediaSidecarPath,
  LOCAL_MEDIA_EXTENSIONS,
  mediaKind,
} from '../../lib/mediaFiles';
import { RevisionReader } from '../../lib/revisionReader';
import { createEmptySheetDocument, serializeSheetDocument } from '../../lib/sheet/document';
import { sourceLanguageForPath } from '../../lib/sourceFiles';
import { isSqlitePath } from '../../lib/sqliteFiles';
import { tauriCommands } from '../../lib/tauri';
import { cn } from '../../lib/utils';
import { createVaultClient } from '../../lib/vaultClient';
import { isTextDocumentPath, nextAvailableCopyPath } from '../../lib/vaultDuplicate';
import { IMPORTABLE_EXTENSIONS, importExternalFilesIntoVault } from '../../lib/vaultFileImport';
import {
  getVaultDocumentTabType,
  getVaultDocumentTitle,
  getVaultDocumentView,
} from '../../lib/vaultLinks';
import { flattenVaultFiles } from '../../lib/vaultLinks';
import { vaultTreeIndex } from '../../lib/vaultTreeIndex';
import { useCollabStore } from '../../store/collabStore';
import { useEditorStore } from '../../store/editorStore';
import { useKanbanStore } from '../../store/kanbanStore';
import { useServerStore } from '../../store/serverStore';
import { useUiStore } from '../../store/uiStore';
import { useVaultStore } from '../../store/vaultStore';
import { getCardAttachmentPaths, type KanbanBoard, type KanbanCard } from '../../types/kanban';
import { createEmptyLogicDiagram } from '../../types/logicDiagram';
import type { SheetConversionReport } from '../../types/sheetConversion';
import { vaultCan } from '../../types/vault';
import { type FileReference, isVaultReadOnly, type NoteFile } from '../../types/vault';
import type { PathChangePreview } from '../../types/vault';
import { supportsVersionHistoryRelativePath } from '../collaboration/history/historyUtils';
import { VersionHistoryModal } from '../collaboration/history/VersionHistoryModal';
import NewDrawingDialog, { type NewDrawingChoice } from '../ink/NewDrawingDialog';
import { FileTreeHoverPreviewPopover } from '../previews/FileTreeHoverPreviewPopover';
import SheetConversionReportDialog from '../sheet/SheetConversionReportDialog';
import { Button } from '../ui/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '../ui/context-menu';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { Input } from '../ui/input';
import { Popover, PopoverTrigger } from '../ui/popover';
import { PopoverPanel, PopoverPanelHeader } from '../ui/popover-patterns';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip';

import FileReferencesPanel from './FileReferencesPanel';
import {
  FILE_TYPE_FILTERS,
  type FileTypeFilter,
  filterFileTreeByName,
  filterFileTreeByType,
} from './fileTreeFilters';
import { nativeDropFolderAtPoint } from './nativeDropTarget';
import TrashPanel from './TrashPanel';
import { useNativeFileDrop } from './useNativeFileDrop';
import { ConfirmDeleteDialog, InputDialog, RenameMovePreviewDialog } from './VaultDialogs';
import { TREE_ROW_HEIGHT, treeWindow, visibleTreeRows } from './virtualTree';

type DialogState =
  | { type: 'none' }
  | { type: 'delete'; files: NoteFile[] }
  | { type: 'rename'; file: NoteFile }
  | { type: 'create-note' | 'create-source'; parentPath?: string }
  | { type: 'create-canvas'; parentPath?: string }
  | { type: 'create-kanban'; parentPath?: string }
  | { type: 'create-logic'; parentPath?: string }
  | { type: 'create-sheet'; parentPath?: string }
  | { type: 'create-ink'; parentPath?: string }
  | { type: 'create-deck'; parentPath?: string }
  | { type: 'create-folder'; parentPath?: string };

interface TaskAttachmentRef {
  boardPath: string;
  boardName: string;
  columnId: string;
  columnTitle: string;
  cardId: string;
  cardTitle: string;
  card: KanbanCard;
}

const EMPTY_PATHS: string[] = [];
const NO_COLLAPSED_PATHS = new Set<string>();
const IMAGE_FILE_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'svg',
  'bmp',
  'ico',
  'avif',
]);
const PDF_FILE_EXTENSIONS = new Set(['pdf']);

function isImageFile(node: Pick<NoteFile, 'isFolder' | 'extension'>): boolean {
  return !node.isFolder && IMAGE_FILE_EXTENSIONS.has(node.extension.toLowerCase());
}

function isPdfFile(node: Pick<NoteFile, 'isFolder' | 'extension'>): boolean {
  return !node.isFolder && PDF_FILE_EXTENSIONS.has(node.extension.toLowerCase());
}

function isManagedPicturesFolder(node: Pick<NoteFile, 'isFolder' | 'relativePath'>): boolean {
  return node.isFolder && node.relativePath === 'Pictures';
}

const boardRevisions = new WeakMap<NoteFile, string>();
let boardRevisionCounter = 0;
function boardRevision(file: NoteFile) {
  let revision = boardRevisions.get(file);
  if (!revision) {
    revision = String(++boardRevisionCounter);
    boardRevisions.set(file, revision);
  }
  return revision;
}

export default function FileTree() {
  // Narrow selectors throughout: this component owns thousands of children, so a
  // whole-store subscription turns any unrelated store write — an editor cursor
  // move, a UI preference — into a re-render of the entire tree.
  const vault = useVaultStore((state) => state.vault);
  const fileTree = useVaultStore((state) => state.fileTree);
  const refreshFileTree = useVaultStore((state) => state.refreshFileTree);
  const serverStatus = useServerStore((state) =>
    vault?.kind === 'hosted' ? (state.connections[vault.serverUrl]?.status ?? null) : null,
  );
  const openTab = useEditorStore((state) => state.openTab);
  const renameTab = useEditorStore((state) => state.renameTab);
  const activeTabPath = useEditorStore((state) => state.activeTabPath);
  const setActiveView = useUiStore((state) => state.setActiveView);
  const openVaultManager = useUiStore((state) => state.openVaultManager);
  const confirmDeleteEnabled = useUiStore((state) => state.confirmDelete);
  const fileTreeHoverPreviewsEnabled = useUiStore((state) => state.fileTreeHoverPreviewsEnabled);
  const fileTreeCollapsedPathsByVault = useUiStore((state) => state.fileTreeCollapsedPathsByVault);
  const setFileTreeCollapsedPathsForVault = useUiStore(
    (state) => state.setFileTreeCollapsedPathsForVault,
  );
  const [dialog, setDialog] = useState<DialogState>({ type: 'none' });
  const [deleteRemoveReferences, setDeleteRemoveReferences] = useState(false);
  const [taskAttachmentsByPath, setTaskAttachmentsByPath] = useState<
    Record<string, TaskAttachmentRef[]>
  >({});
  const [mode, setMode] = useState<'files' | 'trash'>('files');
  const [fileTypeFilters, setFileTypeFilters] = useState<Set<FileTypeFilter>>(() => new Set());
  const [selectedRelativePath, setSelectedRelativePath] = useState<string | null>(null);
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [hoveredPath, setHoveredPath] = useState<string | null>(null);
  const [selectedReferences, setSelectedReferences] = useState<FileReference[]>([]);
  const [referencesRequestedFor, setReferencesRequestedFor] = useState<string | null>(null);
  const [selectedReferencesLoading, setSelectedReferencesLoading] = useState(false);
  const [selectedReferencesError, setSelectedReferencesError] = useState<string | null>(null);
  const [previewState, setPreviewState] = useState<{
    preview: PathChangePreview;
    apply: () => Promise<void>;
  } | null>(null);
  const [historyModalPath, setHistoryModalPath] = useState<string | null>(null);
  const collapsedPaths = vault?.path
    ? (fileTreeCollapsedPathsByVault[vault.path] ?? EMPTY_PATHS)
    : EMPTY_PATHS;
  const collapsed = useMemo(() => new Set(collapsedPaths), [collapsedPaths]);
  const [nameQuery, setNameQuery] = useState('');
  const pinnedPaths = useUiStore((state) =>
    vault?.path ? (state.pinnedPathsByVault[vault.path] ?? EMPTY_PATHS) : EMPTY_PATHS,
  );
  const togglePinnedPath = useUiStore((state) => state.togglePinnedPath);
  // Pins whose file no longer exists (deleted, or renamed elsewhere) simply drop out.
  const pinnedFiles = useMemo(() => {
    if (pinnedPaths.length === 0) return [];
    const byPath = new Map<string, NoteFile>();
    const visit = (nodes: NoteFile[]) => {
      for (const node of nodes) {
        if (node.isFolder) visit(node.children ?? []);
        else byPath.set(node.relativePath, node);
      }
    };
    visit(fileTree);
    return pinnedPaths.flatMap((path) => byPath.get(path) ?? []);
  }, [fileTree, pinnedPaths]);
  const filteredFileTree = useMemo(
    () => filterFileTreeByName(filterFileTreeByType(fileTree, fileTypeFilters), nameQuery),
    [fileTree, fileTypeFilters, nameQuery],
  );

  const setCollapsed = useCallback(
    (value: React.SetStateAction<Set<string>>) => {
      if (!vault?.path) return;
      const previous = new Set(collapsedPaths);
      const next = value instanceof Function ? value(previous) : value;
      setFileTreeCollapsedPathsForVault(vault.path, Array.from(next));
    },
    [collapsedPaths, setFileTreeCollapsedPathsForVault, vault?.path],
  );

  const treeIndex = useMemo(() => vaultTreeIndex(fileTree), [fileTree]);
  const filteredIndex = useMemo(() => vaultTreeIndex(filteredFileTree), [filteredFileTree]);
  const selectedNode = selectedRelativePath
    ? (filteredIndex.byPath.get(selectedRelativePath) ?? null)
    : null;
  const hostedReferenceRefreshKey =
    vault?.kind === 'hosted'
      ? `${serverStatus?.connected ?? false}:${serverStatus?.serverUrl ?? ''}:${serverStatus?.accessExpiresAt ?? ''}`
      : '';

  // Flattened list of nodes currently visible in the tree (respecting collapsed
  // folders), in display order — used for shift-range multi-selection.
  const rows = useMemo(
    // While filtering by name every matching folder is shown open.
    () => visibleTreeRows(filteredFileTree, nameQuery.trim() ? NO_COLLAPSED_PATHS : collapsed),
    [filteredFileTree, collapsed],
  );
  const visibleNodes = useMemo(() => rows.map((row) => row.node), [rows]);
  const [viewport, setViewport] = useState({ top: 0, height: 600 });
  const [focusedPath, setFocusedPath] = useState<string | null>(null);
  const focusedIndex = rows.findIndex((row) => row.node.relativePath === focusedPath);

  const toggleCollapsePath = useCallback(
    (path: string) => {
      setCollapsed((prev) => {
        const next = new Set(prev);
        if (next.has(path)) next.delete(path);
        else next.add(path);
        return next;
      });
    },
    [setCollapsed],
  );

  const getAffectedOpenTabs = useCallback(
    (oldRelativePath: string) =>
      useEditorStore
        .getState()
        .openTabs.filter(
          (tab) =>
            tab.relativePath === oldRelativePath ||
            tab.relativePath.startsWith(`${oldRelativePath}/`),
        )
        .map((tab) => tab.relativePath),
    [],
  );

  const shouldSkipMovePreview = useCallback(
    (preview: PathChangePreview, affectedOpenTabs: string[]) =>
      !preview.blockedReason &&
      preview.affectedReferencePaths.length === 0 &&
      affectedOpenTabs.length === 0,
    [],
  );

  // ── Drag-and-drop state ────────────────────────────────────────────────────
  const [draggingPath, setDraggingPath] = useState<string | null>(null);
  const [dropTargetPath, setDropTargetPath] = useState<string | null | '__root__'>('__root__');
  const windowIndexes = treeWindow(rows.length, viewport.top, viewport.height, focusedIndex);
  const draggingIndex = draggingPath
    ? rows.findIndex((row) => row.node.relativePath === draggingPath)
    : -1;
  // HTML drag ownership belongs to the source DOM node. Keep it mounted when
  // autoscrolling beyond its window, just as we retain keyboard focus.
  if (draggingIndex >= 0 && !windowIndexes.includes(draggingIndex))
    windowIndexes.push(draggingIndex);
  const [conversionReport, setConversionReport] = useState<{
    title: string;
    subtitle?: string;
    report: SheetConversionReport;
  } | null>(null);
  // null = no target, '__root__' = root of vault
  const treeContainerRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const container = treeContainerRef.current;
    if (!container) return;
    const measure = () =>
      setViewport({ top: container.scrollTop, height: container.clientHeight || 600 });
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    measure();
    return () => observer.disconnect();
  }, [mode]);
  useEffect(() => {
    const index = rows.findIndex((row) => row.node.relativePath === activeTabPath);
    const container = treeContainerRef.current;
    if (index < 0 || !container) return;
    const top = index * TREE_ROW_HEIGHT;
    if (
      top < container.scrollTop ||
      top + TREE_ROW_HEIGHT > container.scrollTop + container.clientHeight
    ) {
      container.scrollTop = top;
      setViewport((previous) => ({ ...previous, top }));
    }
  }, [activeTabPath, rows]);

  const readOnly = isVaultReadOnly(vault);

  // ── External file import (images, PDFs, markdown, canvas, Kanban) ──────────
  const importFiles = useCallback(
    async (sourcePaths: string[], targetFolder?: string) => {
      if (!vault || sourcePaths.length === 0) return;
      try {
        const result = await importExternalFilesIntoVault(createVaultClient(vault), sourcePaths, {
          targetFolder,
          // Lets a converted `.xlsx`/`.csv` pick a free name instead of colliding
          // with a workbook that is already in the vault.
          existingFiles: treeIndex.all,
        });
        await refreshFileTree();
        // A conversion is never guaranteed lossless, so its report is surfaced
        // rather than folded into the generic success toast.
        for (const conversion of result.conversions) {
          setConversionReport({
            title: `Converted ${conversion.sourceName}`,
            subtitle: conversion.relativePath,
            report: conversion.report,
          });
        }
        if (result.imported.length > 0) {
          toast.success(
            result.imported.length === 1
              ? `Added ${result.imported[0].split('/').pop()}`
              : `Added ${result.imported.length} files`,
          );
        }
        for (const failure of result.failed) {
          toast.error(`Could not add ${failure.name}: ${failure.error}`);
        }
      } catch (error) {
        toast.error(`Failed to import files: ${error}`);
      }
    },
    [treeIndex.all, refreshFileTree, vault],
  );

  const handleImportButton = useCallback(async () => {
    const selected = await tauriCommands.showOpenFilesDialog(
      vault && vault.kind !== 'hosted' && !vault.isEncrypted
        ? [...IMPORTABLE_EXTENSIONS, ...LOCAL_MEDIA_EXTENSIONS]
        : vault?.kind === 'hosted'
          ? [...IMPORTABLE_EXTENSIONS, ...HOSTED_MEDIA_EXTENSIONS]
          : IMPORTABLE_EXTENSIONS,
    );
    if (selected) await importFiles(selected);
  }, [importFiles, vault]);

  // Resolve the folder under the drop point so a file dropped onto a folder lands
  // inside it; anywhere else imports to the vault root.
  const handleNativeFileDrop = useCallback(
    (paths: string[], point: { x: number; y: number }) => {
      const targetFolder = nativeDropFolderAtPoint(treeContainerRef.current, point);
      void importFiles(paths, targetFolder);
    },
    [importFiles],
  );

  const { isDraggingOver: isDraggingFiles } = useNativeFileDrop(
    treeContainerRef,
    handleNativeFileDrop,
    mode === 'files' && !!vault && !readOnly,
    vault?.path,
  );

  const handleDownload = useCallback(
    async (file: NoteFile) => {
      if (!vault || file.isFolder) return;
      try {
        if (vault.kind === 'hosted' && mediaKind(file.extension.toLowerCase())) {
          if (await createVaultClient(vault).runtime.hostedPlayback?.saveCopy(file.relativePath)) {
            toast.success(`Downloaded ${file.name}`);
          }
          return;
        }
        if (sourceLanguageForPath(file.relativePath) !== undefined) {
          const client = createVaultClient(vault);
          const destination = await tauriCommands.showDownloadDialog(file.name);
          if (destination && client.saveSourceCopy) {
            await client.saveSourceCopy(file.relativePath, destination);
            toast.success(`Downloaded ${file.name}`);
          }
          return;
        }
        const sqlite = isSqlitePath(file.relativePath);
        const chooseDestination = () => tauriCommands.showDownloadDialog(file.name);
        const sqliteDestination = sqlite ? await chooseDestination() : null;
        if (sqlite && !sqliteDestination) return;
        if (sqliteDestination && !isSqlitePath(sqliteDestination)) {
          toast.error('Save the copy with a .sqlite, .sqlite3, or .db extension.');
          return;
        }
        const dataUrl = await createVaultClient(vault).readAssetDataUrl(file.relativePath);
        const base64 = dataUrl.includes(',') ? dataUrl.slice(dataUrl.indexOf(',') + 1) : dataUrl;
        const dest = sqliteDestination ?? (await chooseDestination());
        if (!dest) return;
        await tauriCommands.writeDownloadedFile(dest, base64);
        if (sqlite) {
          toast.success('SQLite copy saved. Use Open SQLite to select it.');
          setActiveView('databases');
        } else {
          toast.success(`Downloaded ${file.name}`);
        }
      } catch (e) {
        toast.error(`Could not download ${file.name}: ${e}`);
      }
    },
    [vault, setActiveView],
  );

  const handleOpenFile = useCallback(
    (file: NoteFile) => {
      if (isSqlitePath(file.relativePath)) {
        void handleDownload(file);
        return;
      }
      if (isMediaSidecarPath(file.relativePath)) {
        toast.info(
          isLyricsPath(file.relativePath)
            ? 'Open the matching audio file to show these lyrics.'
            : 'Choose this caption file from a media player tab.',
        );
        return;
      }
      const type = getVaultDocumentTabType(file.relativePath);
      openTab(file.relativePath, file.name, type);
      if (type === 'canvas') setActiveView('canvas');
      else if (type === 'kanban') setActiveView('kanban');
      else setActiveView('editor');
    },
    [handleDownload, openTab, setActiveView],
  );

  const handleNodeClick = useCallback(
    (node: NoteFile, event: { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }) => {
      // Shift-click: select the contiguous range between the anchor and this node.
      if (event.shiftKey && selectedRelativePath) {
        const anchorIndex = visibleNodes.findIndex(
          (entry) => entry.relativePath === selectedRelativePath,
        );
        const targetIndex = visibleNodes.findIndex(
          (entry) => entry.relativePath === node.relativePath,
        );
        if (anchorIndex !== -1 && targetIndex !== -1) {
          const [low, high] =
            anchorIndex <= targetIndex ? [anchorIndex, targetIndex] : [targetIndex, anchorIndex];
          setSelectedPaths(
            new Set(visibleNodes.slice(low, high + 1).map((entry) => entry.relativePath)),
          );
          return;
        }
      }
      // Ctrl/Cmd-click: toggle this node in the selection without opening it.
      if (event.metaKey || event.ctrlKey) {
        setSelectedPaths((prev) => {
          const next = new Set(prev);
          if (next.has(node.relativePath)) next.delete(node.relativePath);
          else next.add(node.relativePath);
          return next;
        });
        setSelectedRelativePath(node.relativePath);
        return;
      }
      // Plain click: single-select and open/toggle as before.
      setSelectedPaths(new Set([node.relativePath]));
      setSelectedRelativePath(node.relativePath);
      if (node.isFolder) toggleCollapsePath(node.relativePath);
      else handleOpenFile(node);
    },
    [handleOpenFile, selectedRelativePath, toggleCollapsePath, visibleNodes],
  );

  // These are passed to every row, so they must keep a stable identity or the
  // memoized rows re-render on each parent render.
  const handleCreateNote = useCallback((parentPath?: string) => {
    setDialog({ type: 'create-note', parentPath });
  }, []);

  const handleCreateCanvas = useCallback((parentPath?: string) => {
    setDialog({ type: 'create-canvas', parentPath });
  }, []);

  const handleCreateKanban = useCallback((parentPath?: string) => {
    setDialog({ type: 'create-kanban', parentPath });
  }, []);

  const handleCreateLogic = useCallback((parentPath?: string) => {
    setDialog({ type: 'create-logic', parentPath });
  }, []);

  const handleCreateSheet = useCallback((parentPath?: string) => {
    setDialog({ type: 'create-sheet', parentPath });
  }, []);

  const handleCreateDeck = useCallback((parentPath?: string) => {
    setDialog({ type: 'create-deck', parentPath });
  }, []);

  const handleCreateInk = useCallback((parentPath?: string) => {
    setDialog({ type: 'create-ink', parentPath });
  }, []);

  const createDrawing = useCallback(
    async (choice: NewDrawingChoice) => {
      const parentPath = dialog.type === 'create-ink' ? dialog.parentPath : undefined;
      setDialog({ type: 'none' });
      if (!vault) return;
      const stem = choice.name.replace(/\.ink$/i, '');
      const relativePath = parentPath ? `${parentPath}/${stem}.ink` : `${stem}.ink`;
      try {
        const client = createVaultClient(vault);
        await client.createDocument(relativePath);
        const created = await client.readDocument(relativePath);
        let inkDocument = createInkDocument({
          name: stem,
          mode: choice.mode,
          preset: choice.preset,
          landscape: choice.landscape,
          background: { pattern: choice.pattern },
        });
        if (choice.templateId) {
          const template = loadInkTemplates().find((entry) => entry.id === choice.templateId);
          const pageId = inkDocument.pageOrder[0];
          if (template && pageId) {
            const page = instantiateInkTemplate(
              template,
              pageId,
              (prefix) => `${prefix}-${crypto.randomUUID()}`,
            );
            inkDocument = { ...inkDocument, pages: { [pageId]: page } };
          }
        }
        await client.writeDocument(
          relativePath,
          serializeInkDocument(inkDocument),
          created.version,
          created.content,
        );
        await refreshFileTree();
        openTab(relativePath, stem, 'ink');
        setActiveView('editor');
      } catch (e) {
        toast.error('Failed to create drawing: ' + e);
      }
    },
    [dialog, openTab, refreshFileTree, setActiveView, vault],
  );

  const handleCreateFolder = useCallback((parentPath?: string) => {
    setDialog({ type: 'create-folder', parentPath });
  }, []);

  const handleDelete = (file: NoteFile) => {
    if (isManagedPicturesFolder(file)) {
      toast.error('The Pictures folder is managed by the app and cannot be deleted');
      return;
    }
    setDeleteRemoveReferences(false);
    if (!confirmDeleteEnabled) {
      void moveFilesToTrash([file]);
      return;
    }
    setDialog({ type: 'delete', files: [file] });
  };

  // When several entries are selected, dropping a folder also trashes its
  // descendants — drop any selected child whose ancestor folder is also selected
  // so we don't try to trash an already-moved path.
  const dedupeNested = (files: NoteFile[]): NoteFile[] => {
    const folderPrefixes = files
      .filter((file) => file.isFolder)
      .map((file) => `${file.relativePath}/`);
    return files.filter(
      (file) => !folderPrefixes.some((prefix) => file.relativePath.startsWith(prefix)),
    );
  };

  const requestDeleteForPaths = (paths: string[]) => {
    const all = treeIndex.all;
    const files = dedupeNested(
      paths
        .map((path) => all.find((entry) => entry.relativePath === path))
        .filter((entry): entry is NoteFile => !!entry && !isManagedPicturesFolder(entry)),
    );
    if (files.length === 0) return;
    setDeleteRemoveReferences(false);
    if (!confirmDeleteEnabled) {
      void moveFilesToTrash(files);
      return;
    }
    setDialog({ type: 'delete', files });
  };

  const handleRename = useCallback((file: NoteFile) => {
    setDialog({ type: 'rename', file });
  }, []);

  const isLocalVault = !!vault && vault.kind !== 'hosted';
  const canCreateSource = !!vault && vaultCan(vault, 'file.create');

  const handleReveal = useCallback(
    async (file: NoteFile) => {
      if (!vault || !isLocalVault) return;
      try {
        const absolute = await tauriCommands.resolveVaultFilePath(vault.path, file.relativePath);
        await tauriCommands.revealInFileManager(absolute);
      } catch (e) {
        toast.error(`Could not reveal ${file.name}: ${e}`);
      }
    },
    [vault, isLocalVault],
  );

  // Native drag-out to the OS / another app instance. Local-only: the OS drag
  // must begin synchronously within the gesture, so we need the file's real path
  // immediately (hosted files would require an async fetch, and "Download" covers
  // exporting those). Works for both files and folders on local vaults.
  const handleDragOut = useCallback(
    (file: NoteFile) => {
      if (!vault || !isLocalVault) return;
      void startFileDragOut([nativeVaultPath(vault.path, file.relativePath)]).catch((e) =>
        toast.error(`Could not drag ${file.name}: ${e}`),
      );
    },
    [vault, isLocalVault],
  );

  const handleDuplicate = useCallback(
    async (file: NoteFile) => {
      if (!vault || file.isFolder) return;
      try {
        const client = createVaultClient(vault);
        const source = await client.readDocument(file.relativePath);
        const target = nextAvailableCopyPath(file.relativePath, flattenVaultFiles(fileTree));
        if (client.createSourceFile && sourceLanguageForPath(target) !== undefined) {
          await client.createSourceFile(target, source.content);
        } else {
          await client.createDocument(target);
          const created = await client.readDocument(target);
          await client.writeDocument(target, source.content, created.version, created.content);
        }
        await refreshFileTree();
        toast.success(`Duplicated to ${target}`);
      } catch (e) {
        toast.error(`Could not duplicate ${file.name}: ${e}`);
      }
    },
    [vault, fileTree, refreshFileTree],
  );

  const closeTabsForFile = (file: NoteFile) => {
    const state = useEditorStore.getState();
    void state.closeTabs(
      state.openTabs
        .filter(
          (tab) =>
            tab.relativePath === file.relativePath ||
            (file.isFolder && tab.relativePath.startsWith(`${file.relativePath}/`)),
        )
        .map((tab) => tab.relativePath),
      false,
    );
    state.removeViewStates(file.relativePath);
    const scope = documentVaultIdentity(vault);
    if (scope) documentSessionRetention.removePath(scope, file.relativePath);
  };

  const confirmDelete = async () => {
    if (dialog.type !== 'delete' || !vault) return;
    const { files } = dialog;
    setDialog({ type: 'none' });
    const client = createVaultClient(vault);
    let succeeded = 0;
    for (const file of files) {
      try {
        await client.deletePermanently(file.relativePath, deleteRemoveReferences);
        closeTabsForFile(file);
        succeeded += 1;
      } catch (e) {
        toast.error(`Failed to delete ${file.name}: ${e}`);
      }
    }
    await refreshFileTree();
    setSelectedPaths(new Set());
    if (succeeded > 0) {
      toast.success(succeeded === 1 ? `Deleted ${files[0].name}` : `Deleted ${succeeded} items`);
    }
    setDeleteRemoveReferences(false);
  };

  const moveFilesToTrash = async (files: NoteFile[]) => {
    if (!vault || files.length === 0) return;
    const client = createVaultClient(vault);
    let succeeded = 0;
    for (const file of files) {
      try {
        await client.moveToTrash(file.relativePath, deleteRemoveReferences);
        closeTabsForFile(file);
        succeeded += 1;
      } catch (error) {
        toast.error(`Failed to move ${file.name} to trash: ${error}`);
      }
    }
    await refreshFileTree();
    setSelectedPaths(new Set());
    if (succeeded > 0) {
      setMode('trash');
      toast.success(
        succeeded === 1 ? `Moved ${files[0].name} to trash` : `Moved ${succeeded} items to trash`,
      );
    }
    setDeleteRemoveReferences(false);
  };

  const moveToTrash = async () => {
    if (dialog.type !== 'delete') return;
    const { files } = dialog;
    setDialog({ type: 'none' });
    await moveFilesToTrash(files);
  };

  const openingSourcePrompt = useRef(false);
  const sourceToOpen = useRef<{ relativePath: string; fileName: string } | null>(null);

  const confirmCreate = async (name: string) => {
    if (!vault) return;
    if (dialog.type === 'create-source') {
      const fileName = name.includes('.') ? name : `${name}.txt`;
      const relativePath = dialog.parentPath ? `${dialog.parentPath}/${fileName}` : fileName;
      if (
        fileName.includes('/') ||
        fileName.includes('\\') ||
        sourceLanguageForPath(relativePath) === undefined
      ) {
        toast.error(
          'Choose a filename with a supported source extension, such as .txt, .py, or .ts.',
        );
        return;
      }
      try {
        await createVaultClient(vault).createDocument(relativePath);
        sourceToOpen.current = { relativePath, fileName };
        setDialog({ type: 'none' });
        await refreshFileTree();
      } catch (error) {
        toast.error('Could not create source file', { description: String(error) });
      }
    } else if (dialog.type === 'create-note') {
      const { parentPath } = dialog;
      setDialog({ type: 'none' });
      const relativePath = parentPath ? `${parentPath}/${name}.md` : `${name}.md`;
      try {
        await createVaultClient(vault).createDocument(relativePath);
        await refreshFileTree();
        openTab(relativePath, name, 'note');
        setActiveView('editor');
      } catch (e) {
        toast.error('Failed to create note: ' + e);
      }
    } else if (dialog.type === 'create-canvas' || dialog.type === 'create-kanban') {
      const { parentPath, type } = dialog;
      setDialog({ type: 'none' });
      const documentType = type === 'create-canvas' ? 'canvas' : 'kanban';
      const stem = name.replace(new RegExp(`\\.${documentType}$`, 'i'), '');
      const fileName = `${stem}.${documentType}`;
      const relativePath = parentPath ? `${parentPath}/${fileName}` : fileName;
      try {
        await createVaultClient(vault).createDocument(relativePath);
        await refreshFileTree();
        openTab(relativePath, stem, documentType);
        setActiveView(documentType);
      } catch (e) {
        toast.error(`Failed to create ${documentType} board: ${e}`);
      }
    } else if (dialog.type === 'create-logic') {
      const { parentPath } = dialog;
      setDialog({ type: 'none' });
      const stem = name.replace(/\.logic$/i, '');
      const relativePath = parentPath ? `${parentPath}/${stem}.logic` : `${stem}.logic`;
      try {
        const client = createVaultClient(vault);
        await client.createDocument(relativePath);
        const created = await client.readDocument(relativePath);
        await client.writeDocument(
          relativePath,
          JSON.stringify(createEmptyLogicDiagram(stem), null, 2),
          created.version,
          created.content,
        );
        await refreshFileTree();
        openTab(relativePath, stem, 'logic');
        setActiveView('editor');
      } catch (e) {
        toast.error('Failed to create logic diagram: ' + e);
      }
    } else if (dialog.type === 'create-sheet') {
      const { parentPath } = dialog;
      setDialog({ type: 'none' });
      const stem = name.replace(/\.sheet$/i, '');
      const relativePath = parentPath ? `${parentPath}/${stem}.sheet` : `${stem}.sheet`;
      try {
        const client = createVaultClient(vault);
        await client.createDocument(relativePath);
        const created = await client.readDocument(relativePath);
        await client.writeDocument(
          relativePath,
          serializeSheetDocument(createEmptySheetDocument(stem)),
          created.version,
          created.content,
        );
        await refreshFileTree();
        openTab(relativePath, stem, 'sheet');
        setActiveView('editor');
      } catch (e) {
        toast.error('Failed to create spreadsheet: ' + e);
      }
    } else if (dialog.type === 'create-deck') {
      const { parentPath } = dialog;
      setDialog({ type: 'none' });
      const stem = name.replace(/\.deck$/i, '');
      const relativePath = parentPath ? `${parentPath}/${stem}.deck` : `${stem}.deck`;
      try {
        const client = createVaultClient(vault);
        await client.createDocument(relativePath);
        const created = await client.readDocument(relativePath);
        await client.writeDocument(
          relativePath,
          newDeckContent(stem),
          created.version,
          created.content,
        );
        await refreshFileTree();
        openTab(relativePath, stem, 'deck');
        setActiveView('editor');
      } catch (e) {
        toast.error('Failed to create presentation: ' + e);
      }
    } else if (dialog.type === 'create-folder') {
      const { parentPath } = dialog;
      setDialog({ type: 'none' });
      const relativePath = parentPath ? `${parentPath}/${name}` : name;
      try {
        await createVaultClient(vault).createFolder(relativePath);
        await refreshFileTree();
      } catch (e) {
        toast.error('Failed to create folder: ' + e);
      }
    }
  };

  const confirmRename = async (newName: string) => {
    if (dialog.type !== 'rename' || !vault) return;
    const { file } = dialog;
    setDialog({ type: 'none' });
    if (newName === file.name) return;
    const trimmedName = newName.trim();
    if (!trimmedName) return;
    const parts = file.relativePath.split('/');
    const nextSegment = file.isFolder
      ? trimmedName
      : `${trimmedName.replace(new RegExp(`\\.${file.extension}$`, 'i'), '')}.${file.extension}`;
    parts[parts.length - 1] = nextSegment;
    const newPath = parts.join('/');
    try {
      const client = createVaultClient(vault);
      const preview = await client.previewRenameMove(file.relativePath, newPath);
      setPreviewState({
        preview,
        apply: async () => {
          await client.renameMove(file.relativePath, newPath);
          renameTab(file.relativePath, newPath, nextSegment.replace(/\.[^.]+$/, ''));
          await refreshFileTree();
        },
      });
    } catch (e) {
      toast.error('Failed to prepare rename: ' + e);
    }
  };

  // ── Move file via drag ─────────────────────────────────────────────────────
  const handleMove = useCallback(
    async (fromPath: string, toFolderPath: string | '__root__') => {
      if (!vault) return;
      const fileName = fromPath.split('/').pop()!;
      const newPath = toFolderPath === '__root__' ? fileName : `${toFolderPath}/${fileName}`;

      // Already in the right place
      const currentFolder = fromPath.includes('/')
        ? fromPath.split('/').slice(0, -1).join('/')
        : '__root__';
      if (currentFolder === toFolderPath) return;

      // Don't drop a folder into itself or a descendant
      if (toFolderPath !== '__root__' && toFolderPath.startsWith(fromPath + '/')) return;
      if (fromPath === toFolderPath) return;

      try {
        const client = createVaultClient(vault);
        const preview = await client.previewRenameMove(fromPath, newPath);
        const applyMove = async () => {
          await client.renameMove(fromPath, newPath);
          renameTab(fromPath, newPath, fileName.replace(/\.[^.]+$/, ''));
          await refreshFileTree();
        };
        const affectedOpenTabs = getAffectedOpenTabs(fromPath);
        if (shouldSkipMovePreview(preview, affectedOpenTabs)) {
          await applyMove();
          return;
        }
        setPreviewState({
          preview,
          apply: applyMove,
        });
      } catch (e) {
        toast.error('Failed to preview move: ' + e);
      }
    },
    [getAffectedOpenTabs, refreshFileTree, renameTab, shouldSkipMovePreview, vault],
  );

  const attachmentScope = vault ? documentVaultIdentity(vault) : '';
  const attachmentReader = useMemo(
    () => new RevisionReader<Array<{ path: string; ref: TaskAttachmentRef }>>(3),
    [attachmentScope],
  );
  useEffect(() => () => attachmentReader.prune(new Set()), [attachmentReader]);
  useEffect(() => {
    if (!vault) {
      setTaskAttachmentsByPath({});
      return;
    }
    let cancelled = false;
    const kanbanFiles = treeIndex.files.filter((node) => node.extension === 'kanban');
    attachmentReader.prune(new Set(kanbanFiles.map((file) => file.relativePath)));
    const client = createVaultClient(vault);
    // Only three reads may run across overlapping reconciliation passes. File
    // identity changes on every affected path even for equal-size/timestamp writes.
    void Promise.all(
      kanbanFiles.map((file) =>
        attachmentReader
          .read(file.relativePath, boardRevision(file), async () => {
            const { content } = await client.readDocument(file.relativePath);
            const board = JSON.parse(content) as KanbanBoard;
            return board.columns.reduce<Array<{ path: string; ref: TaskAttachmentRef }>>(
              (items, column) => {
                column.cards.forEach((card) => {
                  getCardAttachmentPaths(card).forEach((path) => {
                    items.push({
                      path,
                      ref: {
                        boardPath: file.relativePath,
                        boardName: file.name,
                        columnId: column.id,
                        columnTitle: column.title,
                        cardId: card.id,
                        cardTitle: card.title,
                        card,
                      },
                    });
                  });
                });
                return items;
              },
              [],
            );
          })
          .catch(() => []),
      ),
    ).then((lists) => {
      if (cancelled) return;
      const next: Record<string, TaskAttachmentRef[]> = {};
      for (const list of lists) for (const item of list) (next[item.path] ??= []).push(item.ref);
      setTaskAttachmentsByPath(next);
    });
    return () => {
      cancelled = true;
    };
  }, [attachmentReader, treeIndex, vault?.path]);

  // Reflect the active tab as the tree selection, but only when the active tab
  // actually changes — not when the user adjusts the selection in the tree
  // (otherwise ctrl/shift multi-selection would be clobbered).
  const lastSyncedActiveTab = useRef<string | null>(null);
  useEffect(() => {
    if (!activeTabPath) return;
    const identity = `${vault ? documentVaultIdentity(vault) : ''}\0${activeTabPath}`;
    if (lastSyncedActiveTab.current === identity) return;
    const existing = treeIndex.byPath.get(activeTabPath);
    if (!existing) return;
    lastSyncedActiveTab.current = identity;
    setMode('files');
    // Opening a document from tabs/search must reveal it even if a previous
    // file-type filter or collapsed ancestor would hide its row.
    if (!filteredIndex.byPath.has(activeTabPath)) setFileTypeFilters(new Set());
    setCollapsed((previous) => {
      const next = new Set(previous);
      const parts = activeTabPath.split('/');
      for (let i = 1; i < parts.length; i++) next.delete(parts.slice(0, i).join('/'));
      return next;
    });
    setSelectedRelativePath(activeTabPath);
    setSelectedPaths(new Set([activeTabPath]));
  }, [activeTabPath, treeIndex, filteredIndex, setCollapsed, vault]);

  // Press Delete to trash the selected files, or the file under the cursor when
  // nothing is selected. A latest-state ref keeps the global listener stable.
  const deleteKeyActionRef = useRef<(event: KeyboardEvent) => void>(() => {});
  deleteKeyActionRef.current = (event: KeyboardEvent) => {
    if (mode !== 'files' || readOnly) return;
    if (dialog.type !== 'none' || previewState) return;
    const targets =
      selectedPaths.size > 0 ? Array.from(selectedPaths) : hoveredPath ? [hoveredPath] : [];
    if (targets.length === 0) return;
    event.preventDefault();
    requestDeleteForPaths(targets);
  };

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key !== 'Delete') return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      deleteKeyActionRef.current(event);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  useEffect(() => {
    if (
      !vault ||
      !selectedRelativePath ||
      referencesRequestedFor !== selectedRelativePath ||
      mode !== 'files' ||
      !selectedNode ||
      selectedNode.isFolder
    ) {
      setSelectedReferences([]);
      setSelectedReferencesLoading(false);
      setSelectedReferencesError(null);
      return;
    }

    let cancelled = false;
    setSelectedReferencesLoading(true);
    setSelectedReferencesError(null);
    void createVaultClient(vault)
      .listReferences(selectedRelativePath)
      .then((references) => {
        if (cancelled) return;
        setSelectedReferences(references);
      })
      .catch((error) => {
        if (cancelled) return;
        setSelectedReferences([]);
        setSelectedReferencesError(error instanceof Error ? error.message : String(error));
      })
      .finally(() => {
        if (!cancelled) setSelectedReferencesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    hostedReferenceRefreshKey,
    mode,
    referencesRequestedFor,
    selectedNode?.isFolder,
    selectedRelativePath,
    vault?.path,
  ]);

  const selectedFile = selectedNode && !selectedNode.isFolder ? selectedNode : null;

  const handleOpenReference = useCallback(
    (reference: FileReference) => {
      const type = getVaultDocumentTabType(reference.sourceRelativePath);
      openTab(
        reference.sourceRelativePath,
        getVaultDocumentTitle(reference.sourceRelativePath),
        type,
      );
      setActiveView(getVaultDocumentView(type));
    },
    [openTab, setActiveView],
  );

  if (!vault) return null;

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Dialogs */}
      <SheetConversionReportDialog
        open={conversionReport !== null}
        onOpenChange={(open) => {
          if (!open) setConversionReport(null);
        }}
        title={conversionReport?.title ?? ''}
        subtitle={conversionReport?.subtitle}
        report={conversionReport?.report ?? null}
      />
      <ConfirmDeleteDialog
        open={dialog.type === 'delete'}
        name={dialog.type === 'delete' ? (dialog.files[0]?.name ?? '') : ''}
        isFolder={dialog.type === 'delete' ? (dialog.files[0]?.isFolder ?? false) : false}
        itemCount={dialog.type === 'delete' ? dialog.files.length : 1}
        primaryActionLabel="Delete permanently"
        showReferenceOption={dialog.type === 'delete'}
        removeReferences={deleteRemoveReferences}
        onRemoveReferencesChange={setDeleteRemoveReferences}
        onMoveToTrash={() => void moveToTrash()}
        onDeletePermanently={confirmDelete}
        onConfirm={confirmDelete}
        onCancel={() => {
          setDialog({ type: 'none' });
          setDeleteRemoveReferences(false);
        }}
      />
      <InputDialog
        open={
          dialog.type === 'create-note' ||
          dialog.type === 'create-source' ||
          dialog.type === 'create-canvas' ||
          dialog.type === 'create-kanban' ||
          dialog.type === 'create-logic' ||
          dialog.type === 'create-sheet' ||
          dialog.type === 'create-deck' ||
          dialog.type === 'create-folder' ||
          dialog.type === 'rename'
        }
        variant={
          dialog.type === 'create-note' || dialog.type === 'create-source'
            ? dialog.type
            : dialog.type === 'create-canvas'
              ? 'create-canvas'
              : dialog.type === 'create-kanban'
                ? 'create-kanban'
                : dialog.type === 'create-logic'
                  ? 'create-logic'
                  : dialog.type === 'create-sheet'
                    ? 'create-sheet'
                    : dialog.type === 'create-deck'
                      ? 'create-deck'
                      : dialog.type === 'create-folder'
                        ? 'create-folder'
                        : 'rename'
        }
        initialValue={dialog.type === 'rename' ? dialog.file.name : ''}
        onConfirm={dialog.type === 'rename' ? confirmRename : confirmCreate}
        onCloseAutoFocus={(event) => {
          const pending = sourceToOpen.current;
          if (!pending) return;
          sourceToOpen.current = null;
          event.preventDefault();
          // The originating menu can still restore focus as the prompt closes.
          requestAnimationFrame(() => {
            openTab(pending.relativePath, pending.fileName, 'source');
            setActiveView('editor');
          });
        }}
        onCancel={() => setDialog({ type: 'none' })}
      />
      <NewDrawingDialog
        open={dialog.type === 'create-ink'}
        onOpenChange={(open) => {
          if (!open) setDialog({ type: 'none' });
        }}
        onCreate={(choice) => {
          void createDrawing(choice);
        }}
      />
      <RenameMovePreviewDialog
        open={!!previewState}
        preview={previewState?.preview ?? null}
        affectedOpenTabs={
          previewState ? getAffectedOpenTabs(previewState.preview.oldRelativePath) : []
        }
        onConfirm={() => {
          if (!previewState) return;
          void previewState
            .apply()
            .catch((error) => toast.error(`Failed to apply path change: ${error}`))
            .finally(() => setPreviewState(null));
        }}
        onCancel={() => setPreviewState(null)}
      />

      {/* Filter and create: one row above the tree. */}
      {mode === 'files' && (
        <div className="flex items-center gap-1 px-2.5 pb-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={nameQuery}
              onChange={(event) => setNameQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setNameQuery('');
              }}
              placeholder="Filter files"
              aria-label="Filter files by name"
              className="h-8 pl-8 text-[13px]"
            />
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <button
                      aria-label={
                        fileTypeFilters.size === 0
                          ? 'Filter files'
                          : `Filter files, ${fileTypeFilters.size} active`
                      }
                      className={cn(
                        'relative flex h-8 min-w-8 items-center justify-center rounded-md px-1.5 text-muted-foreground transition-colors app-motion-fast hover:bg-accent/60 hover:text-foreground',
                        fileTypeFilters.size > 0 && 'bg-primary/10 text-primary',
                      )}
                    >
                      <Funnel size={12} />
                      {fileTypeFilters.size > 0 ? (
                        <span className="ml-1 text-[10px] font-semibold">
                          {fileTypeFilters.size}
                        </span>
                      ) : null}
                    </button>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="text-xs text-foreground">
                  Filter by file type
                </TooltipContent>
              </Tooltip>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuCheckboxItem
                  checked={fileTypeFilters.size === 0}
                  onSelect={(event) => event.preventDefault()}
                  onCheckedChange={() => setFileTypeFilters(new Set())}
                >
                  All files
                </DropdownMenuCheckboxItem>
                <DropdownMenuSeparator />
                {FILE_TYPE_FILTERS.map((filter) => (
                  <DropdownMenuCheckboxItem
                    key={filter.id}
                    checked={fileTypeFilters.has(filter.id)}
                    onSelect={(event) => event.preventDefault()}
                    onCheckedChange={(checked) => {
                      setFileTypeFilters((current) => {
                        const next = new Set(current);
                        if (checked === true) next.add(filter.id);
                        else next.delete(filter.id);
                        return next;
                      });
                    }}
                  >
                    {filter.label}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            {!readOnly && (
              /* One menu rather than five stacked icon buttons: the row was
                 growing by one every time a document type was added, and a
                 header is not the place to keep a list. */
              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <button
                        aria-label="Create"
                        className="flex h-8 items-center gap-0.5 rounded-md px-1.5 text-muted-foreground transition-colors app-motion-fast hover:bg-accent/60 hover:text-foreground"
                      >
                        <Plus size={13} />
                        <ChevronDown size={10} />
                      </button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="text-xs text-foreground">
                    Create
                  </TooltipContent>
                </Tooltip>
                <DropdownMenuContent
                  align="end"
                  className="w-52"
                  onCloseAutoFocus={(event) => {
                    if (!openingSourcePrompt.current) return;
                    openingSourcePrompt.current = false;
                    event.preventDefault();
                  }}
                >
                  <DropdownMenuItem onClick={() => handleCreateNote()}>
                    <FileText size={13} />
                    New note
                  </DropdownMenuItem>
                  {canCreateSource && (
                    <DropdownMenuItem
                      onSelect={() => {
                        openingSourcePrompt.current = true;
                        setDialog({ type: 'create-source' });
                      }}
                    >
                      <FileText size={13} />
                      New source file
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => handleCreateCanvas()}>
                    <Layout size={13} />
                    New canvas
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleCreateKanban()}>
                    <LayoutDashboard size={13} />
                    New Kanban board
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleCreateSheet()}>
                    <Table2 size={13} />
                    New spreadsheet
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleCreateInk()}>
                    <PenLine size={13} />
                    New drawing
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleCreateDeck()}>
                    <Presentation size={13} />
                    New presentation
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleCreateLogic()}>
                    <CircuitBoard size={13} />
                    New logic diagram
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => handleCreateFolder()}>
                    <FolderPlus size={13} />
                    New folder
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            {!readOnly && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    aria-label="Add files to vault"
                    onClick={handleImportButton}
                    className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-colors app-motion-fast"
                  >
                    <FileUp size={13} />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="text-xs text-foreground">
                  Add files (images, PDFs, markdown, canvas, Kanban, logic, spreadsheets, drawings)
                </TooltipContent>
              </Tooltip>
            )}
          </div>
        </div>
      )}

      {/* Pinned files: kept above the tree, hidden while filtering or in the trash. */}
      {mode === 'files' && !nameQuery.trim() && pinnedFiles.length > 0 && (
        <section aria-label="Pinned" className="shrink-0 px-1 pb-1">
          <h3 className="px-2.5 pt-0.5 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
            Pinned
          </h3>
          {pinnedFiles.map((file) => (
            <div
              key={file.relativePath}
              className={cn(
                'group mx-1 flex h-7 items-center gap-1.5 rounded-sm pr-1 pl-2 text-[12.5px] transition-colors',
                activeTabPath === file.relativePath
                  ? 'bg-primary/15 text-foreground'
                  : 'text-foreground/70 hover:bg-accent/50 hover:text-foreground',
              )}
            >
              <button
                type="button"
                onClick={() => handleOpenFile(file)}
                className="flex min-w-0 flex-1 items-center gap-1.5 text-left outline-none focus-visible:underline"
              >
                <Pin size={12} className="shrink-0 text-primary/70" />
                <span className="truncate">{file.name}</span>
              </button>
              <button
                type="button"
                aria-label={`Unpin ${file.name}`}
                title="Unpin"
                onClick={() => vault?.path && togglePinnedPath(vault.path, file.relativePath)}
                className="flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100"
              >
                <PinOff size={11} />
              </button>
            </div>
          ))}
        </section>
      )}

      {/* Tree — root is also a drop target */}
      {mode === 'trash' ? (
        <TrashPanel />
      ) : (
        <div
          ref={treeContainerRef}
          role="tree"
          aria-label="Vault files"
          onScroll={(event) => {
            const top = event.currentTarget.scrollTop;
            setViewport((previous) => ({ ...previous, top }));
          }}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node)) setFocusedPath(null);
          }}
          onFocus={(event) =>
            setFocusedPath(
              (event.target as HTMLElement).closest<HTMLElement>('[data-tree-path]')?.dataset
                .treePath ?? null,
            )
          }
          onKeyDown={(event) => {
            if (!(event.target instanceof HTMLElement) || !event.target.matches('[data-tree-path]'))
              return;
            const index = rows.findIndex((row) => row.node.relativePath === focusedPath);
            if (index < 0) return;
            const { node } = rows[index];
            let next = index;
            if (event.key === 'ArrowDown') next = Math.min(rows.length - 1, index + 1);
            else if (event.key === 'ArrowUp') next = Math.max(0, index - 1);
            else if (event.key === 'Home') next = 0;
            else if (event.key === 'End') next = rows.length - 1;
            else if (event.key === 'ArrowRight' && node.isFolder) {
              if (collapsed.has(node.relativePath)) toggleCollapsePath(node.relativePath);
              else next = Math.min(rows.length - 1, index + 1);
            } else if (event.key === 'ArrowLeft') {
              if (node.isFolder && !collapsed.has(node.relativePath))
                toggleCollapsePath(node.relativePath);
              else
                next = rows.findIndex(
                  (row) =>
                    row.node.relativePath === node.relativePath.split('/').slice(0, -1).join('/'),
                );
            } else if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              handleNodeClick(node, event);
              return;
            } else return;
            event.preventDefault();
            if (next >= 0) {
              const path = rows[next].node.relativePath;
              setFocusedPath(path);
              const container = event.currentTarget;
              container.scrollTop = Math.max(
                0,
                next * TREE_ROW_HEIGHT - container.clientHeight / 2,
              );
              setViewport((previous) => ({ ...previous, top: container.scrollTop }));
              requestAnimationFrame(() => {
                if (!container.contains(container.ownerDocument.activeElement)) return;
                Array.from(container.querySelectorAll<HTMLElement>('[data-tree-path]'))
                  .find((element) => element.dataset.treePath === path)
                  ?.focus();
              });
            }
          }}
          className={cn(
            'flex-1 min-h-0 overflow-y-auto py-1 transition-colors duration-100 app-motion-fast',
            dropTargetPath === '__root__' && draggingPath ? 'bg-primary/5' : '',
            isDraggingFiles ? 'ring-2 ring-inset ring-primary/40 bg-primary/5' : '',
          )}
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            setDropTargetPath('__root__');
          }}
          onDragLeave={(e) => {
            // Only clear if leaving the root container (not entering a child)
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setDropTargetPath(null);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (draggingPath && dropTargetPath === '__root__') {
              handleMove(draggingPath, '__root__');
            }
            setDraggingPath(null);
            setDropTargetPath(null);
          }}
        >
          {filteredFileTree.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs text-muted-foreground/50">
              {fileTree.length === 0 ? (
                <>
                  <p>No files yet.</p>
                  <button
                    onClick={() => handleCreateNote()}
                    className="mt-2 text-primary/70 hover:text-primary transition-colors app-motion-fast underline underline-offset-2"
                  >
                    Create your first note
                  </button>
                </>
              ) : (
                <>
                  <p>No files match the active filters.</p>
                  <button
                    onClick={() => setFileTypeFilters(new Set())}
                    className="mt-2 text-primary/70 hover:text-primary transition-colors app-motion-fast underline underline-offset-2"
                  >
                    Clear filters
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="relative" style={{ height: rows.length * TREE_ROW_HEIGHT }}>
              {windowIndexes.map((index) => {
                const { node, depth, position, siblings } = rows[index];
                return (
                  <div
                    key={node.relativePath}
                    className="absolute inset-x-0"
                    style={{ top: index * TREE_ROW_HEIGHT, height: TREE_ROW_HEIGHT }}
                  >
                    <FileTreeNode
                      key={node.relativePath}
                      node={node}
                      depth={depth}
                      position={position}
                      siblings={siblings}
                      tabStop={
                        focusedPath ? focusedPath === node.relativePath : index === windowIndexes[0]
                      }
                      collapsed={collapsed}
                      setCollapsed={setCollapsed}
                      onCreateNote={handleCreateNote}
                      onCreateSource={
                        canCreateSource
                          ? (parentPath) => setDialog({ type: 'create-source', parentPath })
                          : undefined
                      }
                      onCreateCanvas={handleCreateCanvas}
                      onCreateKanban={handleCreateKanban}
                      onCreateLogic={handleCreateLogic}
                      onCreateSheet={handleCreateSheet}
                      onCreateInk={handleCreateInk}
                      onCreateDeck={handleCreateDeck}
                      onCreateFolder={handleCreateFolder}
                      onDelete={handleDelete}
                      onRename={handleRename}
                      onReveal={handleReveal}
                      onDownload={handleDownload}
                      onDuplicate={handleDuplicate}
                      canDuplicate={!readOnly}
                      onDragOut={handleDragOut}
                      canReveal={isLocalVault}
                      onViewHistory={setHistoryModalPath}
                      onNodeClick={handleNodeClick}
                      selectedPaths={selectedPaths}
                      onHover={setHoveredPath}
                      draggingPath={draggingPath}
                      dropTargetPath={dropTargetPath}
                      taskAttachmentsByPath={taskAttachmentsByPath}
                      setDraggingPath={setDraggingPath}
                      setDropTargetPath={setDropTargetPath}
                      onMove={handleMove}
                      fileTreeHoverPreviewsEnabled={fileTreeHoverPreviewsEnabled}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      {mode === 'files' && selectedFile && selectedPaths.size <= 1 ? (
        <FileReferencesPanel
          selectedFile={selectedFile}
          references={selectedReferences}
          loaded={referencesRequestedFor === selectedFile.relativePath}
          loading={selectedReferencesLoading}
          error={selectedReferencesError}
          onLoad={() => setReferencesRequestedFor(selectedFile.relativePath)}
          onOpenReference={handleOpenReference}
        />
      ) : null}
      <div className="flex h-10 shrink-0 items-center gap-0.5 border-t border-sidebar-border/60 px-1.5">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-pressed={mode === 'trash'}
          onClick={() => setMode(mode === 'trash' ? 'files' : 'trash')}
          className={cn(
            'h-7 gap-1.5 px-2 text-[12.5px] text-muted-foreground',
            mode === 'trash' && 'bg-accent text-foreground',
          )}
        >
          {mode === 'trash' ? <ArrowLeft className="size-3.5" /> : <Trash2 className="size-3.5" />}
          {mode === 'trash' ? 'Back to files' : 'Trash'}
        </Button>
        <span className="flex-1" />
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Open Graph View"
              className="text-muted-foreground"
              onClick={() => {
                openTab('__graph__', 'Graph', 'graph');
                setActiveView('editor');
              }}
            >
              <GitFork />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top" className="text-xs text-foreground">
            Graph view
          </TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Open vault manager"
              className="text-muted-foreground"
              onClick={openVaultManager}
            >
              <Settings2 />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top" className="text-xs text-foreground">
            Vault manager
          </TooltipContent>
        </Tooltip>
      </div>
      <VersionHistoryModal
        open={historyModalPath !== null}
        relativePath={historyModalPath}
        onOpenChange={(open) => {
          if (!open) setHistoryModalPath(null);
        }}
      />
    </div>
  );
}

interface FileTreeNodeProps {
  node: NoteFile;
  depth: number;
  position: number;
  siblings: number;
  tabStop: boolean;
  collapsed: Set<string>;
  setCollapsed: React.Dispatch<React.SetStateAction<Set<string>>>;
  onCreateNote: (parentPath?: string) => void;
  onCreateSource?: (parentPath: string) => void;
  onCreateCanvas: (parentPath?: string) => void;
  onCreateKanban: (parentPath?: string) => void;
  onCreateLogic: (parentPath?: string) => void;
  onCreateSheet: (parentPath?: string) => void;
  onCreateInk: (parentPath?: string) => void;
  onCreateDeck: (parentPath?: string) => void;
  onCreateFolder: (parentPath?: string) => void;
  onDelete: (file: NoteFile) => void;
  onRename: (file: NoteFile) => void;
  onReveal: (file: NoteFile) => void;
  onDownload: (file: NoteFile) => void;
  onDuplicate: (file: NoteFile) => void;
  canDuplicate: boolean;
  onDragOut: (file: NoteFile) => void;
  canReveal: boolean;
  onViewHistory: (relativePath: string) => void;
  onNodeClick: (
    node: NoteFile,
    event: { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean },
  ) => void;
  selectedPaths: Set<string>;
  onHover: (relativePath: string | null) => void;
  draggingPath: string | null;
  dropTargetPath: string | null | '__root__';
  taskAttachmentsByPath: Record<string, TaskAttachmentRef[]>;
  setDraggingPath: (path: string | null) => void;
  setDropTargetPath: (path: string | null | '__root__') => void;
  onMove: (fromPath: string, toFolderPath: string | '__root__') => void;
  fileTreeHoverPreviewsEnabled: boolean;
}

/**
 * One row of the tree.
 *
 * Memoized because a large vault renders thousands of these: without it, any
 * state change in the parent — a hover, a selection, a watcher refresh — walks
 * the entire tree. `reconcileFileTreeIdentity` keeps `node` stable across
 * refreshes that did not touch a given entry, which is what makes the memo
 * effective rather than merely present.
 */
const FileTreeNode = memo(function FileTreeNode({
  node,
  depth,
  position,
  siblings,
  tabStop,
  collapsed,
  setCollapsed,
  onCreateNote,
  onCreateSource,
  onCreateCanvas,
  onCreateKanban,
  onCreateLogic,
  onCreateSheet,
  onCreateInk,
  onCreateDeck,
  onCreateFolder,
  onDelete,
  onRename,
  onReveal,
  onDownload,
  onDuplicate,
  canDuplicate,
  onDragOut,
  canReveal,
  onViewHistory,
  onNodeClick,
  selectedPaths,
  onHover,
  draggingPath,
  dropTargetPath,
  taskAttachmentsByPath,
  setDraggingPath,
  setDropTargetPath,
  onMove,
  fileTreeHoverPreviewsEnabled,
}: FileTreeNodeProps) {
  // Narrow selectors, one per value. Subscribing to a whole store here re-renders
  // every node in the tree whenever anything in that store changes — and the
  // editor store changes on cursor moves and scrolls, so with a large vault the
  // tree re-rendered continuously while typing.
  const activeTabPath = useEditorStore((state) => state.activeTabPath);
  const openTab = useEditorStore((state) => state.openTab);
  const peers = useCollabStore((state) => state.peers);
  const setActiveView = useUiStore((state) => state.setActiveView);
  const setEditing = useKanbanStore((state) => state.setEditing);
  const [attachmentPopoverOpen, setAttachmentPopoverOpen] = useState(false);
  const [hoverPreviewAnchorRect, setHoverPreviewAnchorRect] = useState<DOMRect | null>(null);
  const [suppressHtmlDrag, setSuppressHtmlDrag] = useState(false);
  const dragOutCandidateRef = useRef<{ x: number; y: number } | null>(null);

  const isCollapsed = collapsed.has(node.relativePath);
  const isActive = activeTabPath === node.relativePath;
  const isSelected = selectedPaths.has(node.relativePath);
  const activePeers = peers.filter((p) => p.activeFile === node.relativePath);
  const isDraggingThis = draggingPath === node.relativePath;
  const isDropTarget =
    node.isFolder && dropTargetPath === node.relativePath && draggingPath !== null;
  const attachmentRefs = taskAttachmentsByPath[node.relativePath] ?? [];
  const isTaskAttached = !node.isFolder && attachmentRefs.length > 0;
  const isImageAsset = isImageFile(node);
  const openingSourcePrompt = useRef(false);
  const isPdfAsset = isPdfFile(node);
  const isInternalPreview = !node.isFolder && supportsDocumentPreview(node.relativePath);
  const isManagedFolder = isManagedPicturesFolder(node);
  const supportsVersionHistory = supportsVersionHistoryRelativePath(
    node.relativePath,
    node.isFolder,
  );
  const isDuplicableDocument =
    !node.isFolder && canDuplicate && isTextDocumentPath(node.relativePath);

  const pinVaultPath = useVaultStore((state) => state.vault?.path ?? null);
  const isPinned = useUiStore((state) =>
    pinVaultPath
      ? (state.pinnedPathsByVault[pinVaultPath] ?? []).includes(node.relativePath)
      : false,
  );
  const togglePinnedPath = useUiStore((state) => state.togglePinnedPath);
  const isUnsaved = useEditorStore((state) =>
    node.isFolder
      ? false
      : state.openTabs.some((tab) => tab.relativePath === node.relativePath && tab.isDirty),
  );
  const getFileIcon = () => {
    if (!node.isFolder && sourceLanguageForPath(node.relativePath) !== undefined) {
      return <FileCode2 size={13} className="shrink-0 text-muted-foreground" />;
    }

    if (node.isFolder) {
      return isCollapsed ? (
        <Folder
          size={13}
          className={cn(
            'transition-colors app-motion-fast',
            isDropTarget ? 'text-primary' : 'text-primary/60',
          )}
        />
      ) : (
        <FolderOpen
          size={13}
          className={cn(
            'transition-colors app-motion-fast',
            isDropTarget ? 'text-primary' : 'text-primary/60',
          )}
        />
      );
    }
    if (isSqlitePath(node.relativePath)) return <Database size={13} className="text-primary/70" />;
    if (isImageAsset) return <ImageIcon size={13} className="text-sky-400/80" />;
    const media = mediaKind(node.extension.toLowerCase());
    if (media === 'video') return <Film size={13} className="text-primary/75" />;
    if (media === 'audio') return <Music2 size={13} className="text-primary/75" />;
    if (isMediaSidecarPath(node.relativePath))
      return <Subtitles size={13} className="text-muted-foreground" />;
    if (node.extension === 'canvas') return <Layout size={13} className="text-blue-400/70" />;
    if (node.extension === 'kanban')
      return <LayoutDashboard size={13} className="text-emerald-400/70" />;
    if (node.extension === 'logic') return <CircuitBoard size={13} className="text-cyan-400/75" />;
    if (node.extension === 'sheet') return <Table2 size={13} className="text-violet-400/75" />;
    if (node.extension === 'ink') return <PenLine size={13} className="text-fuchsia-400/75" />;
    if (node.extension === 'deck') return <Presentation size={13} className="text-orange-400/75" />;
    if (node.extension.toLowerCase() === 'pdf')
      return <FileText size={13} className="text-rose-400/75" />;
    return <FileText size={13} className="text-muted-foreground/70" />;
  };

  function openAttachedTask(ref: TaskAttachmentRef) {
    openTab(ref.boardPath, ref.boardName, 'kanban');
    setActiveView('kanban');
    setEditing(ref.boardPath, ref.cardId, ref.columnId, ref.card);
    setAttachmentPopoverOpen(false);
  }

  useEffect(() => {
    if (!suppressHtmlDrag) return;
    const handleMouseMove = (event: MouseEvent) => {
      const candidate = dragOutCandidateRef.current;
      if (!candidate) return;
      const moved = Math.hypot(event.clientX - candidate.x, event.clientY - candidate.y);
      if (moved < 4) return;
      dragOutCandidateRef.current = null;
      setSuppressHtmlDrag(false);
      event.preventDefault();
      event.stopPropagation();
      setDraggingPath(null);
      setDropTargetPath(null);
      onDragOut(node);
    };
    const clearCandidate = () => {
      dragOutCandidateRef.current = null;
      setSuppressHtmlDrag(false);
    };

    document.addEventListener('mousemove', handleMouseMove, true);
    document.addEventListener('mouseup', clearCandidate, true);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove, true);
      document.removeEventListener('mouseup', clearCandidate, true);
    };
  }, [node, onDragOut, setDraggingPath, setDropTargetPath, suppressHtmlDrag]);

  return (
    <ContextMenu>
      <ContextMenuTrigger>
        <div>
          <div
            role="treeitem"
            tabIndex={tabStop ? 0 : -1}
            aria-level={depth + 1}
            aria-posinset={position}
            aria-setsize={siblings}
            aria-expanded={node.isFolder ? !isCollapsed : undefined}
            aria-selected={isSelected}
            data-tree-path={node.relativePath}
            draggable={!suppressHtmlDrag}
            data-tree-folder-path={node.isFolder ? node.relativePath : undefined}
            data-tree-drop-folder={
              node.isFolder
                ? node.relativePath
                : node.relativePath.split('/').slice(0, -1).join('/')
            }
            onMouseDown={(e) => {
              const wantsNativeDrag = e.button === 0 && canReveal && (e.ctrlKey || e.metaKey);
              dragOutCandidateRef.current = wantsNativeDrag ? { x: e.clientX, y: e.clientY } : null;
              setSuppressHtmlDrag(wantsNativeDrag);
            }}
            onMouseUp={() => {
              dragOutCandidateRef.current = null;
              setSuppressHtmlDrag(false);
            }}
            onMouseEnter={(event) => {
              onHover(node.relativePath);
              if (
                !fileTreeHoverPreviewsEnabled ||
                (!isPdfAsset && !isImageAsset && !isInternalPreview)
              )
                return;
              setHoverPreviewAnchorRect(event.currentTarget.getBoundingClientRect());
            }}
            onMouseLeave={() => {
              onHover(null);
              setHoverPreviewAnchorRect(null);
            }}
            onDragStart={(e) => {
              e.stopPropagation();
              // Ctrl/Cmd-drag exports out of the app (to the OS or another
              // instance) via a native drag instead of an intra-tree move.
              // Gated on a modifier so plain drag keeps moving files between
              // folders; Ctrl/Cmd is used because Alt-drag moves windows on Linux.
              const wantsNativeDrag =
                e.ctrlKey ||
                e.metaKey ||
                e.getModifierState?.('Control') ||
                e.getModifierState?.('Meta') ||
                dragOutCandidateRef.current !== null;
              if (canReveal && wantsNativeDrag) {
                e.preventDefault();
                e.dataTransfer.effectAllowed = 'copy';
                dragOutCandidateRef.current = null;
                setSuppressHtmlDrag(false);
                setDraggingPath(null);
                setDropTargetPath(null);
                onDragOut(node);
                return;
              }
              setDraggingPath(node.relativePath);
              e.dataTransfer.setData('text/plain', node.relativePath);
              e.dataTransfer.setData('application/x-collab-vault-file', node.relativePath);
              e.dataTransfer.effectAllowed = 'move';
            }}
            onDragEnd={() => {
              dragOutCandidateRef.current = null;
              setSuppressHtmlDrag(false);
              setDraggingPath(null);
              setDropTargetPath(null);
            }}
            onDragOver={(e) => {
              if (!draggingPath) return;
              e.preventDefault();
              e.stopPropagation();
              e.dataTransfer.dropEffect = 'move';
              if (node.isFolder) {
                // Don't allow dropping into itself or a descendant
                if (
                  draggingPath !== node.relativePath &&
                  !node.relativePath.startsWith(draggingPath + '/')
                ) {
                  setDropTargetPath(node.relativePath);
                  // Auto-expand folder on hover
                  if (collapsed.has(node.relativePath)) {
                    setCollapsed((prev) => {
                      const next = new Set(prev);
                      next.delete(node.relativePath);
                      return next;
                    });
                  }
                }
              } else {
                setDropTargetPath('__root__');
              }
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                if (dropTargetPath === node.relativePath) setDropTargetPath(null);
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (draggingPath && node.isFolder && dropTargetPath === node.relativePath) {
                onMove(draggingPath, node.relativePath);
              } else if (draggingPath && !node.isFolder && dropTargetPath === '__root__') {
                onMove(draggingPath, '__root__');
              }
              setDraggingPath(null);
              setDropTargetPath(null);
            }}
            onClick={(event) => {
              onNodeClick(node, {
                shiftKey: event.shiftKey,
                metaKey: event.metaKey,
                ctrlKey: event.ctrlKey,
              });
            }}
            style={{ paddingLeft: `${depth * 14 + 6}px`, height: TREE_ROW_HEIGHT }}
            className={cn(
              'group flex items-center gap-1 pr-2 cursor-pointer rounded-sm mx-1 transition-colors app-motion-fast select-none',
              isDraggingThis && 'opacity-40',
              isDropTarget && 'bg-primary/20 ring-1 ring-primary/40 ring-inset',
              !isDraggingThis &&
                !isDropTarget &&
                (isActive || isSelected
                  ? 'bg-primary/15 text-foreground'
                  : 'text-foreground/70 hover:text-foreground hover:bg-accent/50'),
            )}
          >
            {/* Expand chevron (only for folders) */}
            <span className="w-3 flex items-center justify-center shrink-0 text-muted-foreground/50">
              {node.isFolder &&
                (isCollapsed ? <ChevronRight size={11} /> : <ChevronDown size={11} />)}
            </span>

            {/* File type icon */}
            <span className="shrink-0">{getFileIcon()}</span>

            {/* Name */}
            <span
              className={cn(
                'truncate flex-1 text-[12.5px]',
                isActive && !isDropTarget && 'font-medium text-foreground',
              )}
            >
              {node.name}
            </span>

            {isManagedFolder && (
              <span className="shrink-0 text-primary/70" title="Managed media folder">
                <ImageIcon size={11} />
              </span>
            )}

            {/* Unsaved changes */}
            {isUnsaved && (
              <span
                className="size-1.5 shrink-0 rounded-full bg-primary"
                title="Unsaved changes"
                aria-label="Unsaved changes"
              />
            )}

            {/* Who is editing this file */}
            {activePeers.length > 0 && (
              <span className="flex shrink-0 -space-x-1">
                {activePeers.slice(0, 3).map((peer) => (
                  <span
                    key={peer.userId}
                    className="flex size-4 items-center justify-center rounded-full text-[8px] font-semibold text-white ring-1 ring-sidebar"
                    style={{ backgroundColor: peer.userColor }}
                    title={`${peer.userName} is editing`}
                  >
                    {peer.userName.slice(0, 1).toUpperCase()}
                  </span>
                ))}
              </span>
            )}
            {isTaskAttached && (
              <Popover open={attachmentPopoverOpen} onOpenChange={setAttachmentPopoverOpen}>
                <PopoverTrigger asChild>
                  <button
                    className="shrink-0 text-primary/75 hover:text-primary transition-colors app-motion-fast"
                    title="Attached to task"
                    aria-label="Attached to task"
                    onClick={(e) => e.stopPropagation()}
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <Paperclip size={11} />
                  </button>
                </PopoverTrigger>
                <PopoverPanel
                  align="end"
                  side="right"
                  className="w-72"
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <PopoverPanelHeader
                    title={`Attached to ${attachmentRefs.length} task${attachmentRefs.length === 1 ? '' : 's'}`}
                  />
                  <ul className="flex flex-col gap-0.5 px-1.5 pb-1.5">
                    {attachmentRefs.map((ref) => (
                      <li key={`${ref.boardPath}:${ref.cardId}`}>
                        <button
                          type="button"
                          onClick={() => openAttachedTask(ref)}
                          className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted/60"
                        >
                          <span className="flex h-6 w-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                            <LayoutDashboard size={13} />
                          </span>
                          <span className="min-w-0 flex-1 leading-snug">
                            <span className="block truncate text-[13px] text-foreground">
                              {ref.cardTitle}
                            </span>
                            <span className="block truncate text-[11.5px] text-muted-foreground">
                              {ref.boardName} · {ref.columnTitle}
                            </span>
                          </span>
                          <ChevronRight size={13} className="shrink-0 text-muted-foreground" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </PopoverPanel>
              </Popover>
            )}
          </div>
          <FileTreeHoverPreviewPopover
            anchorRect={hoverPreviewAnchorRect}
            relativePath={
              isPdfAsset || isImageAsset || isInternalPreview ? node.relativePath : null
            }
            type={
              isPdfAsset ? 'pdf' : isImageAsset ? 'image' : isInternalPreview ? 'document' : null
            }
            enabled={
              fileTreeHoverPreviewsEnabled && (isPdfAsset || isImageAsset || isInternalPreview)
            }
          />
        </div>
      </ContextMenuTrigger>

      <ContextMenuContent
        className="glass-strong border-border/50 text-[12.5px]"
        onCloseAutoFocus={(event) => {
          if (!openingSourcePrompt.current) return;
          openingSourcePrompt.current = false;
          event.preventDefault();
        }}
      >
        {node.isFolder && (
          <>
            <ContextMenuItem onClick={() => onCreateNote(node.relativePath)}>
              New Note
            </ContextMenuItem>
            {onCreateSource && (
              <ContextMenuItem
                onSelect={() => {
                  openingSourcePrompt.current = true;
                  onCreateSource(node.relativePath);
                }}
              >
                New Source File
              </ContextMenuItem>
            )}
            <ContextMenuItem onClick={() => onCreateCanvas(node.relativePath)}>
              New Canvas
            </ContextMenuItem>
            <ContextMenuItem onClick={() => onCreateKanban(node.relativePath)}>
              New Kanban Board
            </ContextMenuItem>
            <ContextMenuItem onClick={() => onCreateLogic(node.relativePath)}>
              New Logic Diagram
            </ContextMenuItem>
            <ContextMenuItem onClick={() => onCreateSheet(node.relativePath)}>
              New Spreadsheet
            </ContextMenuItem>
            <ContextMenuItem onClick={() => onCreateInk(node.relativePath)}>
              New Drawing
            </ContextMenuItem>
            <ContextMenuItem onClick={() => onCreateDeck(node.relativePath)}>
              New Presentation
            </ContextMenuItem>
            <ContextMenuItem onClick={() => onCreateFolder(node.relativePath)}>
              New Folder
            </ContextMenuItem>
            <ContextMenuSeparator />
          </>
        )}
        {!isManagedFolder && (
          <ContextMenuItem onClick={() => onRename(node)}>Rename</ContextMenuItem>
        )}
        {isDuplicableDocument && (
          <ContextMenuItem onClick={() => void onDuplicate(node)}>Duplicate</ContextMenuItem>
        )}
        {!node.isFolder && pinVaultPath && (
          <ContextMenuItem onClick={() => togglePinnedPath(pinVaultPath, node.relativePath)}>
            {isPinned ? <PinOff size={12} /> : <Pin size={12} />}{' '}
            {isPinned ? 'Unpin' : 'Pin to top'}
          </ContextMenuItem>
        )}
        {supportsVersionHistory && (
          <ContextMenuItem onClick={() => onViewHistory(node.relativePath)}>
            View version history
          </ContextMenuItem>
        )}
        {!node.isFolder && (
          <ContextMenuItem onClick={() => void onDownload(node)}>
            <Download size={12} />{' '}
            {isSqlitePath(node.relativePath) ? 'Save SQLite copy…' : 'Download…'}
          </ContextMenuItem>
        )}
        {canReveal && (
          <ContextMenuItem onClick={() => void onReveal(node)}>
            <FolderSearch size={12} /> Reveal in file manager
          </ContextMenuItem>
        )}
        {!isManagedFolder && (
          <>
            <ContextMenuSeparator />
            <ContextMenuItem
              onClick={() => onDelete(node)}
              className="text-destructive focus:text-destructive"
            >
              Delete
            </ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
});
