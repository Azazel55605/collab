import {
  type ClipboardEvent as ReactClipboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  ArrowDownAZ,
  ArrowDownToLine,
  ArrowRightToLine,
  ArrowUpZA,
  BadgeCheck,
  BarChart3,
  Bookmark,
  Columns3,
  Combine,
  Database,
  Download,
  FileOutput,
  FileSpreadsheet,
  Link2,
  Loader2,
  LockKeyhole,
  Palette,
  Printer,
  Redo2,
  RefreshCw,
  Rows3,
  Save,
  Search,
  Snowflake,
  Split,
  Table2,
  TableProperties,
  Trash2,
  Undo2,
  WandSparkles,
} from 'lucide-react';
import { toast } from 'sonner';

import LivePeers from '../components/collaboration/LivePeers';
import { DocumentStatusPill } from '../components/layout/DocumentStatusPill';
import {
  DocumentTopBar,
  DocumentTopBarButton,
  documentTopBarGroupClass,
  DocumentTopBarIconButton,
  DocumentTopBarMenuButton,
  getDocumentBaseName,
  getDocumentFolderPath,
} from '../components/layout/DocumentTopBar';
import { ReadOnlyBanner } from '../components/layout/ReadOnlyBanner';
import SheetAnalysisDialog from '../components/sheet/SheetAnalysisDialog';
import SheetConditionalFormatDialog from '../components/sheet/SheetConditionalFormatDialog';
import SheetConversionReportDialog from '../components/sheet/SheetConversionReportDialog';
import SheetCsvExportDialog from '../components/sheet/SheetCsvExportDialog';
import SheetDataConnectionsDialog from '../components/sheet/SheetDataConnectionsDialog';
import SheetFilterPopover from '../components/sheet/SheetFilterPopover';
import SheetFindDialog from '../components/sheet/SheetFindDialog';
import SheetFormattingToolbar from '../components/sheet/SheetFormattingToolbar';
import SheetFormulaBar from '../components/sheet/SheetFormulaBar';
import SheetGrid, { type SheetGridEditing } from '../components/sheet/SheetGrid';
import SheetLinksDialog from '../components/sheet/SheetLinksDialog';
import SheetNamedRangeDialog from '../components/sheet/SheetNamedRangeDialog';
import SheetProtectionDialog from '../components/sheet/SheetProtectionDialog';
import SheetTableDialog from '../components/sheet/SheetTableDialog';
import SheetValidationDialog from '../components/sheet/SheetValidationDialog';
import SheetWorksheetBar from '../components/sheet/SheetWorksheetBar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '../components/ui/dropdown-menu';
import { utf8ToBase64 } from '../lib/circuitSweepExport';
import { useDocumentViewKey } from '../lib/documentPaneContext';
import type {
  DocumentSessionController,
  DocumentSessionSnapshot,
} from '../lib/documentSessionController';
import { copySpot, useDocumentSpot } from '../lib/documentSpots';
import { ImmutableHistory } from '../lib/immutableHistory';
import { useLivePeers } from '../lib/liveAwareness';
import { getMarkdownImageTarget } from '../lib/noteAssets';
import type { SheetPosition } from '../lib/sheet/address';
import { formatA1, parseA1Range } from '../lib/sheet/address';
import { buildSheetChartSvg } from '../lib/sheet/analysis';
import { formatCellEditText, formatNumber, parseCellInput } from '../lib/sheet/cellValue';
import {
  createSheetClipboardPayload,
  parseSheetClipboardPayload,
  pasteSheetClipboardPayload,
  SHEET_CLIPBOARD_MIME,
  type SheetClipboardPayload,
  sheetClipboardToHtml,
  sheetClipboardToTsv,
  type SheetPasteMode,
  tsvToSheetClipboard,
} from '../lib/sheet/clipboard';
import {
  applySheetConditionalFormat,
  removeSheetConditionalFormat,
} from '../lib/sheet/conditionalFormatting';
import { computedValuesForExport, exportWorkbookFile } from '../lib/sheet/conversion';
import {
  applySheetDataSnapshot,
  calendarItemSnapshot,
  kanbanTaskSnapshot,
  refreshSheetDataSnapshot,
  removeSheetDataConnection,
} from '../lib/sheet/dataConnections';
import {
  createSheetTable,
  removeDuplicateSheetRows,
  removeSheetTable,
  setSheetTableColumnFilter,
  sortSheetTable,
  splitSheetTextToColumns,
  tableAtPosition,
  trimSheetText,
  uniqueTableColumnColors,
  uniqueTableColumnValues,
} from '../lib/sheet/dataTools';
import {
  addWorksheet,
  removeWorksheet,
  renameWorksheet,
  SheetDocumentError,
} from '../lib/sheet/document';
import {
  buildSheetRangePrintHtml,
  buildSheetRangeSvg,
  printSheetRange,
  sheetRangeLabel,
  sheetSvgToPngBase64,
} from '../lib/sheet/export';
import { fillSheetSelection } from '../lib/sheet/fill';
import { insertFormulaReference } from '../lib/sheet/formulaFunctions';
import { formulaDependsOn, formulaPrecedents } from '../lib/sheet/formulaReferences';
import { enforceSheetMutationPolicies } from '../lib/sheet/mutationPolicy';
import {
  createSheetNamedRange,
  namedRangeSelection,
  removeSheetNamedRange,
  resolveNamedRange,
  visibleNamedRanges,
} from '../lib/sheet/namedRanges';
import {
  activeWorksheet as activeWorksheetOf,
  autoSizeColumn,
  clearCells,
  deleteTracks,
  duplicateWorksheet,
  getCell,
  insertTracks,
  mergeSelection,
  removeSheetChart,
  reorderWorksheet,
  resizeTrack,
  setActiveWorksheet,
  setCellLinks,
  setCellNote,
  setFrozen,
  setWorksheetHidden,
  summarizeSelection,
  unmergeSelection,
  upsertSheetChart,
  worksheetById,
} from '../lib/sheet/operations';
import { protectSheetSelection, removeSheetProtection } from '../lib/sheet/protectedRanges';
import {
  findSheetMatches,
  nextSheetMatch,
  replaceAllSheetMatches,
  replaceSheetMatch,
  type SheetSearchOptions,
} from '../lib/sheet/search';
import {
  clampPosition,
  createSelection,
  normalizeRange,
  type SheetSelection,
  type SheetSelectionRange,
} from '../lib/sheet/selection';
import {
  applyStyleToSelection,
  clearStylesFromSelection,
  resolveCellStyle,
} from '../lib/sheet/styles';
import { useSheetFormulaEngine } from '../lib/sheet/useSheetFormulaEngine';
import { useSheetSession } from '../lib/sheet/useSheetSession';
import {
  applySheetValidation,
  clearSheetValidation,
  countSheetValidationIssues,
  setValidatedCell,
  validationAt,
} from '../lib/sheet/validation';
import { tauriCommands } from '../lib/tauri';
import { createVaultClient } from '../lib/vaultClient';
import {
  flattenVaultFiles,
  getVaultDocumentView,
  resolveVaultWikilinkTarget,
} from '../lib/vaultLinks';
import { useCalendarStore } from '../store/calendarStore';
import { useDocumentStatusRegistration } from '../store/documentStatusStore';
import { useEditorStore } from '../store/editorStore';
import { useUiStore } from '../store/uiStore';
import { useVaultStore } from '../store/vaultStore';
import { SHEET_SCHEMA_VERSION } from '../types/sheet';
import type { SheetChart, SheetDataConnection, SheetDocument } from '../types/sheet';
import type {
  SheetConversionReport,
  SheetExportFormat,
  SheetExportOptions,
  SheetExportRange,
} from '../types/sheetConversion';
import { isVaultReadOnly } from '../types/vault';

interface Props {
  relativePath: string;
}

const SHEET_HISTORY_LIMIT = 100;

function safeSheetExportStem(relativePath: string) {
  const base = getDocumentBaseName(relativePath, 'workbook').replace(/\.sheet$/i, '');
  return base.replace(/[^a-z0-9._-]+/gi, '-').replace(/^-+|-+$/g, '') || 'workbook';
}

function uniqueSheetEmbedPath(
  relativePath: string,
  rangeLabel: string,
  existingPaths: Set<string>,
) {
  const base = `${safeSheetExportStem(relativePath)}-${rangeLabel.replace(/[^a-z0-9-]+/gi, '-')}`;
  let candidate = `Pictures/${base}.svg`;
  let index = 2;
  while (existingPaths.has(candidate.toLowerCase())) {
    candidate = `Pictures/${base}-${index}.svg`;
    index += 1;
  }
  return candidate;
}

async function writeSheetSvgExport(
  client: ReturnType<typeof createVaultClient>,
  relativePath: string,
  svg: string,
) {
  try {
    const existing = await client.readDocument(relativePath);
    return client.writeDocument(relativePath, svg, existing.version, existing.content);
  } catch {
    await client.createDocument(relativePath);
    return client.writeDocument(relativePath, svg);
  }
}

/**
 * `.sheet` workbook editor.
 *
 * Layout follows the shared `DocumentTopBar` pattern: identity and controls on
 * top, then the name box/formula bar, the virtualized grid, the worksheet strip,
 * and a selection summary. The document itself is owned by `useSheetSession`;
 * every edit here goes through a pure operation in `src/lib/sheet/operations.ts`.
 */
export default function SheetView({ relativePath }: Props) {
  const viewKey = useDocumentViewKey(relativePath);
  const vault = useVaultStore((state) => state.vault);
  const fileTree = useVaultStore((state) => state.fileTree);
  const refreshFileTree = useVaultStore((state) => state.refreshFileTree);
  const dateFormat = useUiStore((state) => state.dateFormat);
  const timeFormat = useUiStore((state) => state.timeFormat);
  const setActiveView = useUiStore((state) => state.setActiveView);
  const markDirty = useEditorStore((state) => state.markDirty);
  const markSaved = useEditorStore((state) => state.markSaved);
  const setSavedHash = useEditorStore((state) => state.setSavedHash);
  const sheetViewStates = useEditorStore((state) => state.sheetViewStates);
  const setSheetViewState = useEditorStore((state) => state.setSheetViewState);
  const openTabs = useEditorStore((state) => state.openTabs);
  const activeTabPath = useEditorStore((state) => state.activeTabPath);
  const openTab = useEditorStore((state) => state.openTab);
  const setForceReloadPath = useEditorStore((state) => state.setForceReloadPath);
  const pendingSheetJump = useEditorStore((state) => state.pendingSheetJump);
  const setPendingSheetJump = useEditorStore((state) => state.setPendingSheetJump);
  const calendars = useCalendarStore((state) => state.calendars);
  const listCalendarItems = useCalendarStore((state) => state.listCalendarItems);
  const client = useMemo(() => (vault ? createVaultClient(vault) : null), [vault]);
  const noteTarget = useMemo(
    () =>
      openTabs.find((tab) => tab.type === 'note' && tab.relativePath === activeTabPath) ??
      openTabs.find((tab) => tab.type === 'note') ??
      null,
    [activeTabPath, openTabs],
  );

  const session = useSheetSession({
    vault,
    relativePath,
    markDirty,
    markSaved: (path, hash) => setSavedHash(path, hash),
  });

  const [linkedWorksheet, setLinkedWorksheet] = useState<string | null>(null);
  const [linkedCell, setLinkedCell] = useState<SheetPosition | null>(null);
  const document = useMemo(
    () =>
      session.document && linkedWorksheet
        ? setActiveWorksheet(session.document, linkedWorksheet)
        : session.document,
    [session.document, linkedWorksheet],
  );
  const livePeers = useLivePeers(session.liveSession);
  const documentStatus = useMemo(
    () => ({
      status: session.status,
      controller: session.controller as DocumentSessionController<unknown>,
      snapshot: session.snapshot as DocumentSessionSnapshot<unknown>,
      onSaveAsNew: session.saveMineAsNew,
      readOnly: session.readOnly,
    }),
    [session.controller, session.readOnly, session.saveMineAsNew, session.snapshot, session.status],
  );
  useDocumentStatusRegistration(relativePath, documentStatus);
  const formulaState = useSheetFormulaEngine(document);
  const [selection, setSelection] = useState<SheetSelection>(() =>
    createSelection({ row: 0, column: 0 }),
  );
  const [editing, setEditing] = useState<SheetGridEditing | null>(null);
  const [formulaCursor, setFormulaCursor] = useState(0);
  const formulaCursorRef = useRef(0);
  const restoredRef = useRef(false);
  const historyRef = useRef(
    new ImmutableHistory<SheetDocument>(24 * 1024 * 1024, SHEET_HISTORY_LIMIT),
  );
  const [historyCounts, setHistoryCounts] = useState({ past: 0, future: 0 });
  const [findOpen, setFindOpen] = useState(false);
  const [findResultLabel, setFindResultLabel] = useState('');
  const [tableDialogOpen, setTableDialogOpen] = useState(false);
  const [validationDialogOpen, setValidationDialogOpen] = useState(false);
  const [conditionalFormatDialogOpen, setConditionalFormatDialogOpen] = useState(false);
  const [namedRangeDialogOpen, setNamedRangeDialogOpen] = useState(false);
  const [protectionDialogOpen, setProtectionDialogOpen] = useState(false);
  const [analysisDialogOpen, setAnalysisDialogOpen] = useState(false);
  const [linksDialogOpen, setLinksDialogOpen] = useState(false);
  const [dataConnectionsDialogOpen, setDataConnectionsDialogOpen] = useState(false);

  const worksheet = useMemo(() => (document ? activeWorksheetOf(document) : null), [document]);

  useEffect(() => {
    if (!session.liveSession || !worksheet) return;
    const rowId = worksheet.rowOrder[selection.active.row];
    const columnId = worksheet.columnOrder[selection.active.column];
    const ranges = selection.ranges.flatMap((range) => {
      const rectangle = normalizeRange(range);
      const startRowId = worksheet.rowOrder[rectangle.top];
      const startColumnId = worksheet.columnOrder[rectangle.left];
      const endRowId = worksheet.rowOrder[rectangle.bottom];
      const endColumnId = worksheet.columnOrder[rectangle.right];
      return startRowId && startColumnId && endRowId && endColumnId
        ? [{ startRowId, startColumnId, endRowId, endColumnId }]
        : [];
    });
    session.liveSession.awareness.setLocalStateField('sheet', {
      worksheetId: worksheet.id,
      ...(rowId && columnId ? { activeCell: { rowId, columnId } } : {}),
      ranges,
    });
  }, [selection, session.liveSession, worksheet]);
  const formulaNamedRanges = useMemo(
    () => (document && worksheet ? visibleNamedRanges(document, worksheet.id) : []),
    [document, worksheet],
  );
  const remoteSelections = useMemo(() => {
    if (!worksheet) return [];
    return livePeers.flatMap((peer) => {
      if (!peer.user || peer.sheet?.worksheetId !== worksheet.id) return [];
      const position = (rowId: string, columnId: string) => {
        const row = worksheet.rowOrder.indexOf(rowId);
        const column = worksheet.columnOrder.indexOf(columnId);
        return row >= 0 && column >= 0 ? { row, column } : null;
      };
      const ranges = (peer.sheet.ranges ?? []).flatMap((range) => {
        const anchor = position(range.startRowId, range.startColumnId);
        const focus = position(range.endRowId, range.endColumnId);
        return anchor && focus ? [{ anchor, focus }] : [];
      });
      const active = peer.sheet.activeCell
        ? (position(peer.sheet.activeCell.rowId, peer.sheet.activeCell.columnId) ?? undefined)
        : undefined;
      return [
        {
          clientId: peer.clientId,
          name: peer.user.name,
          color: peer.user.color,
          active,
          ranges: ranges.length > 0 ? ranges : active ? [{ anchor: active, focus: active }] : [],
        },
      ];
    });
  }, [livePeers, worksheet]);

  const bounds = useMemo(
    () => ({
      rowCount: worksheet?.rowOrder.length ?? 0,
      columnCount: worksheet?.columnOrder.length ?? 0,
    }),
    [worksheet],
  );

  // The persisted state is read once per tab: later writes must not feed back
  // into this component, or persisting would re-trigger itself every render.
  const initialViewStateRef = useRef(sheetViewStates[viewKey]);
  const scrollRef = useRef({
    top: initialViewStateRef.current?.scrollTop ?? 0,
    left: initialViewStateRef.current?.scrollLeft ?? 0,
  });

  // Restore the per-tab view state once the workbook is available.
  useEffect(() => {
    if (!document || restoredRef.current) return;
    restoredRef.current = true;
    const restored = initialViewStateRef.current;
    if (!restored) return;
    if (restored.activeWorksheetId && worksheetById(document, restored.activeWorksheetId)) {
      session.updateDocument((current) => setActiveWorksheet(current, restored.activeWorksheetId!));
    }
    setSelection(
      createSelection(
        clampPosition(
          { row: restored.activeRow, column: restored.activeColumn },
          {
            rowCount: Math.max(1, bounds.rowCount),
            columnCount: Math.max(1, bounds.columnCount),
          },
        ),
      ),
    );
  }, [bounds.columnCount, bounds.rowCount, document, session]);

  const persistViewState = useCallback(
    (scroll?: { top: number; left: number }) => {
      if (scroll) scrollRef.current = scroll;
      const next = {
        activeWorksheetId: document?.activeWorksheetId ?? null,
        scrollTop: scrollRef.current.top,
        scrollLeft: scrollRef.current.left,
        activeRow: selection.active.row,
        activeColumn: selection.active.column,
      };
      const current = useEditorStore.getState().sheetViewStates[viewKey];
      if (
        current &&
        current.activeWorksheetId === next.activeWorksheetId &&
        current.scrollTop === next.scrollTop &&
        current.scrollLeft === next.scrollLeft &&
        current.activeRow === next.activeRow &&
        current.activeColumn === next.activeColumn
      ) {
        return;
      }
      setSheetViewState(viewKey, next);
    },
    [document?.activeWorksheetId, viewKey, selection.active, setSheetViewState],
  );

  useEffect(() => {
    if (!document) return;
    persistViewState();
  }, [document, persistViewState]);

  // Keep the selection inside the grid after a structural edit shrinks it.
  useEffect(() => {
    if (bounds.rowCount === 0 || bounds.columnCount === 0) return;
    const clamped = clampPosition(selection.active, bounds);
    if (clamped.row !== selection.active.row || clamped.column !== selection.active.column) {
      setSelection(createSelection(clamped));
    }
  }, [bounds, selection.active]);

  const guard = useCallback((action: () => void) => {
    try {
      action();
    } catch (error) {
      toast.error(error instanceof SheetDocumentError ? error.message : String(error));
    }
  }, []);

  const syncHistoryCounts = useCallback(() => {
    setHistoryCounts({
      past: historyRef.current.past.length,
      future: historyRef.current.future.length,
    });
  }, []);

  useEffect(() => {
    historyRef.current.clear();
    syncHistoryCounts();
  }, [relativePath, syncHistoryCounts]);

  // Snapshot undo cannot safely replay across a peer update because it would
  // restore the peer's old cells too. Start a fresh local history boundary
  // whenever live state advances; Yjs still retains the authoritative change.
  useEffect(() => {
    if (session.remoteRevision === 0) return;
    historyRef.current.clear();
    syncHistoryCounts();
  }, [session.remoteRevision, syncHistoryCounts]);

  const mutate = useCallback(
    (
      updater: (document: SheetDocument, worksheetId: string) => SheetDocument,
      options: { allowProtectionChange?: boolean } = {},
    ) => {
      if (!document || !worksheet) return;
      let warnings: string[] = [];
      guard(() =>
        session.updateDocument((current) => {
          const selected = linkedWorksheet ? setActiveWorksheet(current, linkedWorksheet) : current;
          const target = activeWorksheetOf(selected);
          const candidate = updater(selected, target.id);
          if (candidate === selected) return current;
          const enforced = enforceSheetMutationPolicies(
            current,
            candidate,
            formulaState.values,
            options,
          );
          warnings = enforced.warnings;
          const next = enforced.document;
          if (next === current) return current;
          setLinkedWorksheet(null);
          historyRef.current.record(current);
          syncHistoryCounts();
          return next;
        }),
      );
      for (const warning of warnings) toast.info(warning);
    },
    [document, formulaState.values, guard, session, syncHistoryCounts, worksheet, linkedWorksheet],
  );

  const undo = useCallback(() => {
    if (session.readOnly || historyRef.current.past.length === 0) return;
    session.updateDocument((current) => {
      const previous = historyRef.current.undo(current);
      if (!previous) return current;
      syncHistoryCounts();
      return previous;
    });
  }, [session, syncHistoryCounts]);

  const redo = useCallback(() => {
    if (session.readOnly || historyRef.current.future.length === 0) return;
    session.updateDocument((current) => {
      const next = historyRef.current.redo(current);
      if (!next) return current;
      syncHistoryCounts();
      return next;
    });
  }, [session, syncHistoryCounts]);

  // ── Editing ────────────────────────────────────────────────────────────────
  const activeCellText = useMemo(() => {
    if (editing) return editing.text;
    if (!worksheet) return '';
    return formatCellEditText(getCell(worksheet, selection.active));
  }, [editing, selection.active, worksheet]);

  useEffect(() => {
    if (editing?.source !== 'grid') return;
    formulaCursorRef.current = editing.text.length;
    setFormulaCursor(editing.text.length);
  }, [editing?.source, editing?.text]);

  const setFormulaCaret = useCallback((cursor: number) => {
    formulaCursorRef.current = cursor;
    setFormulaCursor(cursor);
  }, []);

  const commitCell = useCallback(
    (position: SheetPosition, text: string) => {
      let warning: string | undefined;
      mutate((current, worksheetId) => {
        const result = setValidatedCell(current, worksheetId, position, parseCellInput(text));
        warning = result.warning;
        return result.document;
      });
      if (warning) toast.info(warning);
    },
    [mutate],
  );

  const handleFormulaBarChange = useCallback(
    (text: string) => {
      if (session.readOnly) return;
      setEditing({ position: selection.active, text, source: 'formula-bar' });
    },
    [selection.active, session.readOnly],
  );

  const commitFormulaBar = useCallback(() => {
    if (!editing) return;
    commitCell(editing.position, editing.text);
    setEditing(null);
  }, [commitCell, editing]);

  const handleGridSelectionChange = useCallback((next: SheetSelection) => {
    setSelection(next);
  }, []);

  const handleFormulaReferenceCommit = useCallback(
    (range: SheetSelectionRange) => {
      if (!editing?.text.startsWith('=')) return;
      const rectangle = normalizeRange(range);
      const start = formatA1({ row: rectangle.top, column: rectangle.left });
      const end = formatA1({ row: rectangle.bottom, column: rectangle.right });
      const reference = start === end ? start : `${start}:${end}`;
      const inserted = insertFormulaReference(editing.text, reference, formulaCursorRef.current);
      setEditing({ ...editing, text: inserted.value, source: 'formula-bar' });
      setFormulaCaret(inserted.cursor);
    },
    [editing, setFormulaCaret],
  );

  // ── Structural commands ────────────────────────────────────────────────────
  const selectionRectangle = useMemo(
    () => (selection.ranges.length > 0 ? normalizeRange(selection.ranges[0]) : null),
    [selection],
  );

  const insertRows = () =>
    mutate((current, id) =>
      insertTracks(
        current,
        id,
        'row',
        selectionRectangle?.top ?? 0,
        selectionRectangle ? selectionRectangle.bottom - selectionRectangle.top + 1 : 1,
      ),
    );
  const insertColumns = () =>
    mutate((current, id) =>
      insertTracks(
        current,
        id,
        'column',
        selectionRectangle?.left ?? 0,
        selectionRectangle ? selectionRectangle.right - selectionRectangle.left + 1 : 1,
      ),
    );
  const deleteRows = () =>
    mutate((current, id) =>
      deleteTracks(
        current,
        id,
        'row',
        selectionRectangle?.top ?? 0,
        selectionRectangle ? selectionRectangle.bottom - selectionRectangle.top + 1 : 1,
      ),
    );
  const deleteColumns = () =>
    mutate((current, id) =>
      deleteTracks(
        current,
        id,
        'column',
        selectionRectangle?.left ?? 0,
        selectionRectangle ? selectionRectangle.right - selectionRectangle.left + 1 : 1,
      ),
    );

  const toggleFreeze = () =>
    mutate((current, id) => {
      const target = worksheetById(current, id)!;
      const frozen = target.frozen ?? { rows: 0, columns: 0 };
      const isFrozen = frozen.rows > 0 || frozen.columns > 0;
      return setFrozen(
        current,
        id,
        isFrozen
          ? { rows: 0, columns: 0 }
          : { rows: selection.active.row, columns: selection.active.column },
      );
    });

  const summary = useMemo(
    () => (worksheet ? summarizeSelection(worksheet, selection, formulaState.values) : null),
    [formulaState.values, selection, worksheet],
  );
  const activeStyle = useMemo(
    () =>
      document && worksheet ? resolveCellStyle(document.styles, worksheet, selection.active) : {},
    [document, selection.active, worksheet],
  );
  const activeTable = useMemo(
    () => (worksheet ? tableAtPosition(worksheet, selection.active) : null),
    [selection.active, worksheet],
  );
  const activeTableColumn = useMemo(() => {
    if (!activeTable || !worksheet) return null;
    const columnId = worksheet.columnOrder[selection.active.column];
    return activeTable.columns.find((column) => column.columnId === columnId) ?? null;
  }, [activeTable, selection.active.column, worksheet]);
  const activeTableFilter = useMemo(
    () =>
      activeTableColumn
        ? worksheet?.filters?.columnFilters?.find(
            (filter) => filter.columnId === activeTableColumn.columnId,
          )
        : undefined,
    [activeTableColumn, worksheet?.filters?.columnFilters],
  );
  const activeTableValues = useMemo(
    () =>
      worksheet && activeTable && activeTableColumn
        ? uniqueTableColumnValues(
            worksheet,
            activeTable,
            activeTableColumn.columnId,
            formulaState.values,
          )
        : [],
    [activeTable, activeTableColumn, formulaState.values, worksheet],
  );
  const activeTableColors = useMemo(
    () =>
      document && worksheet && activeTable && activeTableColumn
        ? uniqueTableColumnColors(document, worksheet, activeTable, activeTableColumn.columnId)
        : { backgroundColors: [], textColors: [] },
    [activeTable, activeTableColumn, document, worksheet],
  );
  const activeValidation = useMemo(
    () => (worksheet ? validationAt(worksheet, selection.active) : null),
    [selection.active, worksheet],
  );

  const currentClipboardPayload = useCallback(() => {
    if (!document || !worksheet) return null;
    return createSheetClipboardPayload(document, worksheet, selection, formulaState.values);
  }, [document, formulaState.values, selection, worksheet]);

  const writeClipboardEvent = useCallback(
    (event: ReactClipboardEvent<HTMLDivElement>) => {
      const payload = currentClipboardPayload();
      if (!payload) return false;
      event.preventDefault();
      event.clipboardData.setData(SHEET_CLIPBOARD_MIME, JSON.stringify(payload));
      event.clipboardData.setData('text/plain', sheetClipboardToTsv(payload));
      event.clipboardData.setData('text/html', sheetClipboardToHtml(payload));
      return true;
    },
    [currentClipboardPayload],
  );

  const writeSystemClipboard = useCallback(async () => {
    const payload = currentClipboardPayload();
    if (!payload) return false;
    const text = sheetClipboardToTsv(payload);
    try {
      if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([
          new ClipboardItem({
            [SHEET_CLIPBOARD_MIME]: new Blob([JSON.stringify(payload)], {
              type: SHEET_CLIPBOARD_MIME,
            }),
            'text/plain': new Blob([text], { type: 'text/plain' }),
            'text/html': new Blob([sheetClipboardToHtml(payload)], { type: 'text/html' }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(text);
      }
      return true;
    } catch (structuredError) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (textError) {
        toast.error(`Could not copy cells: ${textError || structuredError}`);
        return false;
      }
    }
  }, [currentClipboardPayload]);

  const applyClipboardPayload = useCallback(
    (payload: SheetClipboardPayload, mode: SheetPasteMode) => {
      mutate((current, id) =>
        pasteSheetClipboardPayload(current, id, selection.active, payload, mode),
      );
    },
    [mutate, selection.active],
  );

  const pasteFromSystemClipboard = useCallback(
    async (mode: SheetPasteMode) => {
      try {
        let payload: SheetClipboardPayload | null = null;
        if (navigator.clipboard?.read) {
          const items = await navigator.clipboard.read();
          for (const item of items) {
            if (item.types.includes(SHEET_CLIPBOARD_MIME)) {
              payload = parseSheetClipboardPayload(
                await (await item.getType(SHEET_CLIPBOARD_MIME)).text(),
              );
              if (payload) break;
            }
          }
        }
        if (!payload) payload = tsvToSheetClipboard(await navigator.clipboard.readText());
        applyClipboardPayload(payload, mode);
      } catch (error) {
        toast.error(`Could not paste cells: ${error}`);
      }
    },
    [applyClipboardPayload],
  );

  const handlePasteEvent = useCallback(
    (event: ReactClipboardEvent<HTMLDivElement>) => {
      if (session.readOnly) return;
      const structured = parseSheetClipboardPayload(
        event.clipboardData.getData(SHEET_CLIPBOARD_MIME),
      );
      const text = event.clipboardData.getData('text/plain');
      if (!structured && !text) return;
      event.preventDefault();
      applyClipboardPayload(structured ?? tsvToSheetClipboard(text), 'all');
    },
    [applyClipboardPayload, session.readOnly],
  );

  const handleFillSelection = useCallback(
    (target: SheetPosition) => {
      let filledSelection: SheetSelection | null = null;
      mutate((current, id) => {
        const result = fillSheetSelection(current, id, selection, target);
        filledSelection = result.selection;
        return result.document;
      });
      if (filledSelection) setSelection(filledSelection);
    },
    [mutate, selection],
  );

  const findMatch = useCallback(
    (query: string, options: SheetSearchOptions, direction: 'next' | 'previous') => {
      if (!worksheet || !query) {
        setFindResultLabel(query ? 'No matches' : '');
        return;
      }
      const matches = findSheetMatches(worksheet, query, options);
      const match = nextSheetMatch(matches, selection.active, direction);
      setFindResultLabel(
        matches.length === 0
          ? 'No matches'
          : `${matches.length} match${matches.length === 1 ? '' : 'es'}`,
      );
      if (match) setSelection(createSelection(match));
    },
    [selection.active, worksheet],
  );

  const replaceMatch = useCallback(
    (query: string, replacement: string, options: SheetSearchOptions) => {
      mutate((current, id) =>
        replaceSheetMatch(current, id, selection.active, query, replacement, options),
      );
    },
    [mutate, selection.active],
  );

  const replaceAllMatches = useCallback(
    (query: string, replacement: string, options: SheetSearchOptions) => {
      let count = 0;
      mutate((current, id) => {
        const result = replaceAllSheetMatches(current, id, query, replacement, options);
        count = result.count;
        return result.document;
      });
      setFindResultLabel(`${count} replaced`);
    },
    [mutate],
  );

  useDocumentSpot(relativePath, !!document, (spot) => {
    if (spot.kind !== 'cell' || !document) return;
    const target = worksheetById(document, spot.worksheet);
    const cell = parseA1Range(spot.value)?.start;
    if (
      !target ||
      target.hidden ||
      !cell ||
      cell.row >= target.rowOrder.length ||
      cell.column >= target.columnOrder.length
    ) {
      toast.error('The linked cell is unavailable.');
      return;
    }
    setLinkedWorksheet(target.id);
    setSelection(createSelection(cell));
    setLinkedCell(cell);
  });

  const goToRange = useCallback(
    (reference: string) => {
      const range = parseA1Range(reference);
      if (range && range.end.row < bounds.rowCount && range.end.column < bounds.columnCount) {
        setSelection({
          ranges: [{ anchor: range.start, focus: range.end }],
          active: range.start,
          kind: 'cells',
        });
        return;
      }
      const named =
        document && worksheet ? resolveNamedRange(document, worksheet.id, reference) : null;
      const namedSelection = named ? namedRangeSelection(named) : null;
      if (!named || !namedSelection) {
        toast.error('Enter a cell, range, or visible named range.');
        return;
      }
      setLinkedWorksheet(null);
      session.updateDocument((current) => setActiveWorksheet(current, named.worksheet.id));
      setSelection(namedSelection);
    },
    [bounds.columnCount, bounds.rowCount, document, session, worksheet],
  );

  useEffect(() => {
    if (!document || pendingSheetJump?.relativePath !== relativePath) return;
    goToRange(pendingSheetJump.range);
    setPendingSheetJump(null);
  }, [document, goToRange, pendingSheetJump, relativePath, setPendingSheetJump]);

  const [conversionReport, setConversionReport] = useState<{
    title: string;
    subtitle?: string;
    report: SheetConversionReport;
  } | null>(null);

  /**
   * Writes the workbook out as a separate `.xlsx` or `.csv` copy. The open
   * document keeps its own format and is never re-pointed at the exported file.
   */
  const [csvExportOpen, setCsvExportOpen] = useState(false);

  /** The active selection as an export rectangle, or null when it is one cell. */
  const csvSelectionRange = useMemo((): SheetExportRange | null => {
    const range = selection.ranges[selection.ranges.length - 1];
    if (!range) return null;
    const rectangle = normalizeRange(range);
    const single = rectangle.top === rectangle.bottom && rectangle.left === rectangle.right;
    return single
      ? null
      : {
          top: rectangle.top,
          left: rectangle.left,
          bottom: rectangle.bottom,
          right: rectangle.right,
        };
  }, [selection]);

  const exportWorkbookAs = useCallback(
    async (format: SheetExportFormat, exportOptions: SheetExportOptions = {}) => {
      if (!document) return;
      try {
        const result = await exportWorkbookFile(document, format, {
          worksheetId: worksheet?.id,
          ...exportOptions,
          // CSV shows values, not formula source: a leading `=` in a CSV field is
          // executed by the application that opens it.
          computedValues: computedValuesForExport(document, formulaState.values),
        });
        if (!result) return;
        setConversionReport({
          title: `Exported as ${format.toUpperCase()}`,
          subtitle: result.path.split(/[/\\]/).pop(),
          report: result.report,
        });
      } catch (error) {
        toast.error(`Could not export the workbook: ${error}`);
      }
    },
    [document, formulaState.values, worksheet],
  );

  const exportSelection = useCallback(
    async (format: 'svg' | 'png') => {
      if (!document || !worksheet) return;
      const baseName = getDocumentBaseName(relativePath, 'Workbook').replace(/\.sheet$/i, '');
      const rangeName = sheetRangeLabel(selection);
      const svg = buildSheetRangeSvg(document, worksheet, selection, {
        computedValues: formulaState.values,
        displayFormat: { dateFormat, timeFormat },
        title: `${baseName} · ${rangeName}`,
      });
      const destination = await tauriCommands.showDownloadDialog(
        `${baseName}-${rangeName}.${format}`,
      );
      if (!destination) return;
      const content = format === 'svg' ? utf8ToBase64(svg) : await sheetSvgToPngBase64(svg);
      await tauriCommands.writeDownloadedFile(destination, content);
      toast.success(`Exported ${rangeName} as ${format.toUpperCase()}.`);
    },
    [dateFormat, document, formulaState.values, relativePath, selection, timeFormat, worksheet],
  );

  const printSelection = useCallback(() => {
    if (!document || !worksheet) return;
    const baseName = getDocumentBaseName(relativePath, 'Workbook').replace(/\.sheet$/i, '');
    printSheetRange(
      buildSheetRangePrintHtml(document, worksheet, selection, {
        computedValues: formulaState.values,
        displayFormat: { dateFormat, timeFormat },
        title: `${baseName} · ${sheetRangeLabel(selection)}`,
      }),
    );
  }, [dateFormat, document, formulaState.values, relativePath, selection, timeFormat, worksheet]);

  const exportChart = useCallback(
    async (chart: SheetChart) => {
      if (!worksheet) return;
      const svg = buildSheetChartSvg(worksheet, chart, formulaState.values);
      const destination = await tauriCommands.showDownloadDialog(
        `${safeSheetExportStem(relativePath)}-${chart.title || chart.kind}.svg`,
      );
      if (!destination) return;
      await tauriCommands.writeDownloadedFile(destination, utf8ToBase64(svg));
      toast.success('Chart exported as SVG.');
    },
    [formulaState.values, relativePath, worksheet],
  );

  const insertSelectionInNote = useCallback(async () => {
    if (!client || !document || !worksheet) return;
    if (!noteTarget) {
      toast.error('Open a note before inserting this sheet range.');
      return;
    }
    try {
      await session.save();
      const rangeName = sheetRangeLabel(selection);
      const baseName = getDocumentBaseName(relativePath, 'Workbook').replace(/\.sheet$/i, '');
      const svg = buildSheetRangeSvg(document, worksheet, selection, {
        computedValues: formulaState.values,
        displayFormat: { dateFormat, timeFormat },
        title: `${baseName} · ${rangeName}`,
      });
      await client.createFolder('Pictures').catch(() => undefined);
      const paths = new Set(
        flattenVaultFiles(fileTree).map((file) => file.relativePath.toLowerCase()),
      );
      const exportedPath = uniqueSheetEmbedPath(relativePath, rangeName, paths);
      await writeSheetSvgExport(client, exportedPath, svg);
      await refreshFileTree();
      const note = await client.readDocument(noteTarget.relativePath);
      const imageTarget = getMarkdownImageTarget(noteTarget.relativePath, exportedPath);
      const sourceTarget = getMarkdownImageTarget(noteTarget.relativePath, relativePath);
      const sourceRange = rangeName.replace('-', ':');
      const markdown = `[![${baseName} ${rangeName}](${imageTarget})](${sourceTarget}#range=${encodeURIComponent(sourceRange)})`;
      const separator = note.content.trim() && !note.content.endsWith('\n') ? '\n\n' : '';
      const result = await client.writeDocument(
        noteTarget.relativePath,
        `${note.content}${separator}${markdown}\n`,
        note.version,
        note.content,
      );
      markSaved(noteTarget.relativePath, result.version);
      setForceReloadPath(noteTarget.relativePath);
      openTab(noteTarget.relativePath, noteTarget.title, 'note');
      setActiveView('editor');
      toast.success(`Inserted ${rangeName} into ${noteTarget.title}.`);
    } catch (error) {
      toast.error(`Could not insert the sheet range: ${error}`);
    }
  }, [
    client,
    dateFormat,
    document,
    fileTree,
    formulaState.values,
    markSaved,
    noteTarget,
    openTab,
    refreshFileTree,
    relativePath,
    selection,
    session,
    setActiveView,
    setForceReloadPath,
    timeFormat,
    worksheet,
  ]);

  const loadConnectionSnapshot = useCallback(
    async (connection: SheetDataConnection) => {
      if (!client) throw new Error('No vault is open.');
      if (connection.kind === 'kanbanTasks') {
        if (!connection.sourcePath) throw new Error('The Kanban source is missing.');
        const source = await client.readDocument(connection.sourcePath);
        return kanbanTaskSnapshot(source.content, connection.sourcePath);
      }
      if (!connection.calendarId) throw new Error('The calendar source is missing.');
      return calendarItemSnapshot(
        await listCalendarItems(connection.calendarId),
        connection.calendarId,
      );
    },
    [client, listCalendarItems],
  );

  const addKanbanSnapshot = useCallback(
    async (sourcePath: string) => {
      if (!client || !worksheet) return;
      try {
        const source = await client.readDocument(sourcePath);
        const snapshot = kanbanTaskSnapshot(source.content, sourcePath);
        mutate((current, id) => applySheetDataSnapshot(current, id, selection.active, snapshot));
        toast.success('Kanban task snapshot imported.');
      } catch (error) {
        toast.error(`Could not import Kanban tasks: ${error}`);
      }
    },
    [client, mutate, selection.active, worksheet],
  );

  const addCalendarSnapshot = useCallback(
    async (calendarId: string) => {
      if (!worksheet) return;
      try {
        const snapshot = calendarItemSnapshot(await listCalendarItems(calendarId), calendarId);
        mutate((current, id) => applySheetDataSnapshot(current, id, selection.active, snapshot));
        toast.success('Calendar snapshot imported.');
      } catch (error) {
        toast.error(`Could not import calendar items: ${error}`);
      }
    },
    [listCalendarItems, mutate, selection.active, worksheet],
  );

  const refreshDataSnapshot = useCallback(
    async (connection: SheetDataConnection) => {
      try {
        const snapshot = await loadConnectionSnapshot(connection);
        mutate((current) => refreshSheetDataSnapshot(current, connection.id, snapshot));
        toast.success('Data snapshot refreshed.');
      } catch (error) {
        toast.error(`Could not refresh the snapshot: ${error}`);
      }
    },
    [loadConnectionSnapshot, mutate],
  );

  const openCellLink = useCallback(
    (position: SheetPosition) => {
      if (!worksheet) return;
      const cell = getCell(worksheet, position);
      const rawTarget = cell?.link || cell?.attachments?.[0]?.relativePath;
      const target = rawTarget ? resolveVaultWikilinkTarget(rawTarget, fileTree) : null;
      if (!target) {
        toast.error('The linked vault file could not be found.');
        return;
      }
      openTab(target.relativePath, target.title, target.type);
      setActiveView(getVaultDocumentView(target.type));
    },
    [fileTree, openTab, setActiveView, worksheet],
  );

  const formulaHighlights = useMemo(() => {
    if (!document || !worksheet) return new Map<string, 'precedent' | 'dependent'>();
    const highlights = new Map<string, 'precedent' | 'dependent'>();
    const active = getCell(worksheet, selection.active);
    if (active?.formula) {
      for (const dependency of formulaPrecedents(document, worksheet.id, active.formula)) {
        if (dependency.worksheetId === worksheet.id) {
          highlights.set(`${dependency.rowId}:${dependency.columnId}`, 'precedent');
        }
      }
    }
    const activeRowId = worksheet.rowOrder[selection.active.row];
    const activeColumnId = worksheet.columnOrder[selection.active.column];
    if (activeRowId && activeColumnId) {
      let inspected = 0;
      for (const candidate of document.worksheets) {
        for (const [key, cell] of Object.entries(candidate.cells)) {
          if (!cell.formula) continue;
          inspected += 1;
          if (inspected > 5_000) break;
          const dependsOnActive = formulaDependsOn(document, candidate.id, cell.formula, {
            worksheetId: worksheet.id,
            rowId: activeRowId,
            columnId: activeColumnId,
          });
          if (dependsOnActive && candidate.id === worksheet.id) highlights.set(key, 'dependent');
        }
        if (inspected > 5_000) break;
      }
    }
    return highlights;
  }, [document, selection.active, worksheet]);

  const frozen = worksheet?.frozen ?? { rows: 0, columns: 0 };
  const isFrozen = frozen.rows > 0 || frozen.columns > 0;
  const validationIssues = useMemo(
    () => (worksheet ? countSheetValidationIssues(worksheet, formulaState.values) : 0),
    [formulaState.values, worksheet],
  );

  return (
    <div className="flex h-full flex-col overflow-hidden bg-background">
      {isVaultReadOnly(vault) && <ReadOnlyBanner />}

      <DocumentTopBar
        icon={<Table2 />}
        title={getDocumentBaseName(relativePath, 'Workbook')}
        subtitle={getDocumentFolderPath(relativePath)}
        status={
          document ? (
            session.saving ? (
              <DocumentStatusPill status="saving" compact />
            ) : session.dirty && !session.readOnly ? (
              <DocumentTopBarButton
                variant="outline"
                onClick={() =>
                  session.save().catch((error) => toast.error(`Failed to save workbook: ${error}`))
                }
              >
                <Save /> Save
              </DocumentTopBarButton>
            ) : session.readOnly ? null : (
              <DocumentStatusPill status="saved" compact />
            )
          ) : undefined
        }
        meta={
          <>
            <LivePeers peers={livePeers} />
            <DocumentTopBarIconButton
              aria-label="Copy link to selected cell"
              disabled={!worksheet}
              onClick={() => {
                if (worksheet) {
                  const value = formatA1(selection.active);
                  void copySpot(
                    relativePath,
                    { kind: 'cell', value, worksheet: worksheet.id },
                    worksheet.name + '!' + value,
                  );
                }
              }}
            >
              <Link2 />
            </DocumentTopBarIconButton>
          </>
        }
        secondary={
          <>
            <div className={documentTopBarGroupClass}>
              <DocumentTopBarIconButton
                onClick={undo}
                disabled={session.readOnly || historyCounts.past === 0}
                aria-label="Undo"
                title="Undo (Ctrl+Z)"
              >
                <Undo2 />
              </DocumentTopBarIconButton>
              <DocumentTopBarIconButton
                onClick={redo}
                disabled={session.readOnly || historyCounts.future === 0}
                aria-label="Redo"
                title="Redo (Ctrl+Shift+Z)"
              >
                <Redo2 />
              </DocumentTopBarIconButton>
            </div>

            {document && worksheet ? (
              <SheetFormattingToolbar
                style={activeStyle}
                note={getCell(worksheet, selection.active)?.note}
                disabled={session.readOnly}
                onPatch={(patch) =>
                  mutate((current, id) => applyStyleToSelection(current, id, selection, patch))
                }
                onClear={() =>
                  mutate((current, id) => clearStylesFromSelection(current, id, selection))
                }
                onCopy={() => {
                  void writeSystemClipboard();
                }}
                onCut={() => {
                  void writeSystemClipboard().then((copied) => {
                    if (copied) mutate((current, id) => clearCells(current, id, selection));
                  });
                }}
                onPaste={(mode) => {
                  void pasteFromSystemClipboard(mode);
                }}
                onNoteChange={(note) =>
                  mutate((current, id) => setCellNote(current, id, selection.active, note))
                }
              />
            ) : null}

            <div className={documentTopBarGroupClass}>
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <DocumentTopBarMenuButton disabled={!document}>Insert</DocumentTopBarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="min-w-56">
                  <DropdownMenuItem disabled={session.readOnly} onSelect={insertRows}>
                    <Rows3 /> Insert rows
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled={session.readOnly} onSelect={insertColumns}>
                    <Columns3 /> Insert columns
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled={session.readOnly} onSelect={deleteRows}>
                    <Trash2 /> Delete rows
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled={session.readOnly} onSelect={deleteColumns}>
                    <Trash2 /> Delete columns
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={session.readOnly}
                    onSelect={() =>
                      mutate((current, id) =>
                        insertTracks(current, id, 'row', bounds.rowCount, 100),
                      )
                    }
                  >
                    <ArrowDownToLine /> Add 100 rows
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={session.readOnly}
                    onSelect={() =>
                      mutate((current, id) =>
                        insertTracks(current, id, 'column', bounds.columnCount, 10),
                      )
                    }
                  >
                    <ArrowRightToLine /> Add 10 columns
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => setTableDialogOpen(true)}>
                    <TableProperties />
                    {activeTable ? `Manage table ${activeTable.name}…` : 'Create table…'}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={session.readOnly}
                    onSelect={() => mutate((current, id) => mergeSelection(current, id, selection))}
                  >
                    <Combine /> Merge cells
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={session.readOnly}
                    onSelect={() =>
                      mutate((current, id) => unmergeSelection(current, id, selection))
                    }
                  >
                    <Split /> Unmerge cells
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled={session.readOnly} onSelect={toggleFreeze}>
                    <Snowflake /> {isFrozen ? 'Unfreeze panes' : 'Freeze panes here'}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <DocumentTopBarMenuButton disabled={!document}>Data</DocumentTopBarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="min-w-60">
                  <DropdownMenuItem
                    disabled={session.readOnly || !activeTableColumn}
                    onSelect={() =>
                      activeTableColumn &&
                      activeTable &&
                      mutate((current, id) =>
                        sortSheetTable(
                          current,
                          id,
                          activeTable.id,
                          [{ columnId: activeTableColumn.columnId, direction: 'ascending' }],
                          formulaState.values,
                        ),
                      )
                    }
                  >
                    <ArrowDownAZ /> Sort table column A → Z
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={session.readOnly || !activeTableColumn}
                    onSelect={() =>
                      activeTableColumn &&
                      activeTable &&
                      mutate((current, id) =>
                        sortSheetTable(
                          current,
                          id,
                          activeTable.id,
                          [{ columnId: activeTableColumn.columnId, direction: 'descending' }],
                          formulaState.values,
                        ),
                      )
                    }
                  >
                    <ArrowUpZA /> Sort table column Z → A
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => setValidationDialogOpen(true)}>
                    <BadgeCheck /> {activeValidation ? 'Edit data validation…' : 'Data validation…'}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setConditionalFormatDialogOpen(true)}>
                    <Palette /> Conditional formatting…
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => setNamedRangeDialogOpen(true)}>
                    <Bookmark /> Named ranges…
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setProtectionDialogOpen(true)}>
                    <LockKeyhole /> Protected ranges…
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setLinksDialogOpen(true)}>
                    <Link2 /> Cell links and attachments…
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>
                      <WandSparkles /> Data cleanup
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent>
                      <DropdownMenuItem
                        onSelect={() =>
                          mutate((current, id) => trimSheetText(current, id, selection))
                        }
                      >
                        Trim whitespace
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() =>
                          mutate((current, id) => splitSheetTextToColumns(current, id, selection))
                        }
                      >
                        Split text by comma
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() =>
                          mutate((current, id) => removeDuplicateSheetRows(current, id, selection))
                        }
                      >
                        Remove duplicate rows
                      </DropdownMenuItem>
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                  <DropdownMenuItem onSelect={() => setDataConnectionsDialogOpen(true)}>
                    <Database /> Data snapshots…
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={formulaState.calculating}
                    onSelect={formulaState.recalculate}
                  >
                    <RefreshCw /> Recalculate formulas
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              {activeTable && activeTableColumn && (
                <SheetFilterPopover
                  disabled={session.readOnly}
                  column={activeTableColumn}
                  values={activeTableValues}
                  colors={activeTableColors}
                  filter={activeTableFilter}
                  onApply={(filter) =>
                    mutate((current, id) =>
                      setSheetTableColumnFilter(
                        current,
                        id,
                        activeTable.id,
                        activeTableColumn.columnId,
                        filter,
                        formulaState.values,
                      ),
                    )
                  }
                />
              )}
              <DocumentTopBarIconButton
                onClick={() => setAnalysisDialogOpen(true)}
                disabled={!document}
                aria-label="Charts and analysis"
                title="Charts and analysis"
              >
                <BarChart3 />
              </DocumentTopBarIconButton>
            </div>

            <div className="flex-1" />
            <div className={documentTopBarGroupClass}>
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <DocumentTopBarMenuButton>
                    <Download /> Export
                  </DocumentTopBarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-60">
                  <DropdownMenuItem
                    disabled={!document}
                    onSelect={() => {
                      void exportWorkbookAs('xlsx');
                    }}
                  >
                    <FileSpreadsheet /> Export workbook as .xlsx
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled={!document} onSelect={() => setCsvExportOpen(true)}>
                    <FileSpreadsheet /> Export as .csv…
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => {
                      void exportSelection('svg');
                    }}
                  >
                    <Download /> Export selection as SVG
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      void exportSelection('png');
                    }}
                  >
                    <Download /> Export selection as PNG
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={printSelection}>
                    <Printer /> Print selection
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      void insertSelectionInNote();
                    }}
                  >
                    <FileOutput /> Insert selection in open note
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <DocumentTopBarIconButton
                onClick={() => setFindOpen(true)}
                aria-label="Find and replace"
                title="Find and replace (Ctrl+F)"
              >
                <Search />
              </DocumentTopBarIconButton>
            </div>
          </>
        }
      />

      {session.schemaSupport === 'newer' && (
        <div
          role="status"
          className="border-b border-border/50 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200/90"
        >
          This workbook uses schema version {session.schemaVersion} and this version of Collab
          supports version {SHEET_SCHEMA_VERSION}. It is open read-only so a newer client's data is
          not overwritten.
        </div>
      )}

      {session.warnings.length > 0 && (
        <div
          role="status"
          className="border-b border-border/50 bg-muted/40 px-3 py-1.5 text-[11px] text-muted-foreground"
        >
          Repaired on open: {session.warnings.join(' ')}
        </div>
      )}

      {session.loading && (
        <div className="flex items-center gap-2 p-4 text-[12.5px] text-muted-foreground">
          <Loader2 size={14} className="animate-spin" />
          Opening workbook…
        </div>
      )}

      {!session.loading && session.error && (
        <div className="m-4 max-w-lg rounded-md border border-destructive/40 bg-destructive/10 p-3 text-[12.5px] text-destructive-foreground">
          {session.error}
        </div>
      )}

      {!session.loading && !session.error && document && worksheet && (
        <>
          <SheetFormulaBar
            selection={selection}
            value={activeCellText}
            editing={editing !== null}
            onChange={handleFormulaBarChange}
            onCommit={commitFormulaBar}
            onCancel={() => setEditing(null)}
            cursor={formulaCursor}
            onCursorChange={setFormulaCaret}
            onNavigate={goToRange}
            namedRanges={formulaNamedRanges}
            readOnly={session.readOnly}
          />

          <SheetGrid
            revealPosition={linkedCell}
            worksheet={worksheet}
            selection={selection}
            onSelectionChange={handleGridSelectionChange}
            onCommit={commitCell}
            editing={editing}
            onEditingChange={setEditing}
            onClearSelection={() => mutate((current, id) => clearCells(current, id, selection))}
            onResizeTrack={(axis, index, size) =>
              mutate((current, id) => resizeTrack(current, id, axis, index, size))
            }
            onAutoSizeColumn={(index) =>
              mutate((current, id) =>
                autoSizeColumn(
                  current,
                  id,
                  index,
                  // Approximate measurement: the canvas metrics are not available in
                  // every environment, and column width only needs to be close.
                  (text) => text.length * 7.2,
                ),
              )
            }
            onUndo={undo}
            onRedo={redo}
            onFind={() => setFindOpen(true)}
            onCopySelection={writeClipboardEvent}
            onCutSelection={(event) => {
              if (session.readOnly || !writeClipboardEvent(event)) return;
              mutate((current, id) => clearCells(current, id, selection));
            }}
            onPasteSelection={handlePasteEvent}
            onFillSelection={handleFillSelection}
            scrollPosition={
              initialViewStateRef.current
                ? {
                    top: initialViewStateRef.current.scrollTop,
                    left: initialViewStateRef.current.scrollLeft,
                  }
                : undefined
            }
            onScrollPositionChange={(scroll) => persistViewState(scroll)}
            readOnly={session.readOnly}
            computedValues={formulaState.values}
            formulaHighlights={formulaHighlights}
            styles={document.styles}
            displayFormat={{ dateFormat, timeFormat }}
            formulaReferenceMode={Boolean(editing?.text.startsWith('='))}
            onFormulaReferenceCommit={handleFormulaReferenceCommit}
            namedRanges={formulaNamedRanges}
            remoteSelections={remoteSelections}
            onOpenCellLink={openCellLink}
          />

          <SheetWorksheetBar
            document={document}
            readOnly={session.readOnly}
            onSelect={(worksheetId) => {
              setLinkedWorksheet(null);
              session.updateDocument((current) => setActiveWorksheet(current, worksheetId));
              setSelection(createSelection({ row: 0, column: 0 }));
            }}
            onAdd={() => mutate((current) => addWorksheet(current))}
            onRename={(worksheetId, name) =>
              mutate((current) => renameWorksheet(current, worksheetId, name))
            }
            onDuplicate={(worksheetId) =>
              mutate((current) => duplicateWorksheet(current, worksheetId))
            }
            onDelete={(worksheetId) => mutate((current) => removeWorksheet(current, worksheetId))}
            onReorder={(worksheetId, toIndex) =>
              mutate((current) => reorderWorksheet(current, worksheetId, toIndex))
            }
            onToggleHidden={(worksheetId, hidden) =>
              mutate((current) => setWorksheetHidden(current, worksheetId, hidden))
            }
          />

          <div
            className="flex shrink-0 items-center gap-4 border-t border-border/50 bg-muted/20 px-3 py-1 text-[11px] text-muted-foreground"
            role="status"
            aria-label="Selection summary"
          >
            <span>{formatA1(selection.active)}</span>
            {summary && <span>Selected: {summary.selected.toLocaleString()}</span>}
            {summary && summary.filled > 0 && (
              <span>Filled: {summary.filled.toLocaleString()}</span>
            )}
            {summary && summary.numeric > 0 && (
              <>
                <span>Sum: {formatNumber(summary.sum)}</span>
                <span>Average: {formatNumber(summary.average ?? 0)}</span>
                <span>Min: {formatNumber(summary.min ?? 0)}</span>
                <span>Max: {formatNumber(summary.max ?? 0)}</span>
                {summary.visibleNumeric !== summary.numeric && (
                  <span>Subtotal: {formatNumber(summary.subtotal)}</span>
                )}
              </>
            )}
            {isFrozen && (
              <span>
                Frozen: {frozen.rows}R × {frozen.columns}C
              </span>
            )}
            {formulaState.calculating && <span>Calculating…</span>}
            {validationIssues > 0 && (
              <span className="text-amber-500">Invalid: {validationIssues.toLocaleString()}</span>
            )}
            {!formulaState.calculating && formulaState.recalculated > 0 && (
              <span>Recalculated: {formulaState.recalculated.toLocaleString()}</span>
            )}
            {formulaState.error && (
              <span className="text-destructive">Formula engine: {formulaState.error}</span>
            )}
          </div>
        </>
      )}

      <SheetCsvExportDialog
        open={csvExportOpen}
        onOpenChange={setCsvExportOpen}
        document={document}
        activeWorksheetId={worksheet?.id}
        selectionRange={csvSelectionRange}
        selectionLabel={sheetRangeLabel(selection)}
        onExport={(exportOptions) => {
          void exportWorkbookAs('csv', exportOptions);
        }}
      />
      <SheetConversionReportDialog
        open={conversionReport !== null}
        onOpenChange={(open) => {
          if (!open) setConversionReport(null);
        }}
        title={conversionReport?.title ?? ''}
        subtitle={conversionReport?.subtitle}
        report={conversionReport?.report ?? null}
      />
      <SheetFindDialog
        open={findOpen}
        readOnly={session.readOnly}
        resultLabel={findResultLabel}
        onOpenChange={setFindOpen}
        onFind={findMatch}
        onReplace={replaceMatch}
        onReplaceAll={replaceAllMatches}
        onGoTo={goToRange}
      />
      <SheetTableDialog
        open={tableDialogOpen}
        readOnly={session.readOnly}
        activeTable={activeTable}
        suggestedName={`Table${(worksheet?.tables?.length ?? 0) + 1}`}
        selectionLabel={sheetRangeLabel(selection)}
        onOpenChange={setTableDialogOpen}
        onCreate={(name, hasHeaderRow) =>
          mutate((current, id) => createSheetTable(current, id, selection, name, hasHeaderRow))
        }
        onRemove={(tableId) => mutate((current, id) => removeSheetTable(current, id, tableId))}
      />
      {worksheet && (
        <SheetValidationDialog
          open={validationDialogOpen}
          readOnly={session.readOnly}
          worksheet={worksheet}
          selectionLabel={sheetRangeLabel(selection)}
          activeValidation={activeValidation}
          onOpenChange={setValidationDialogOpen}
          onApply={(validation) =>
            mutate((current, id) => applySheetValidation(current, id, selection, validation))
          }
          onClear={() => mutate((current, id) => clearSheetValidation(current, id, selection))}
        />
      )}
      {document && worksheet && (
        <SheetNamedRangeDialog
          open={namedRangeDialogOpen}
          readOnly={session.readOnly}
          document={document}
          activeWorksheetId={worksheet.id}
          selectionLabel={sheetRangeLabel(selection)}
          onOpenChange={setNamedRangeDialogOpen}
          onCreate={(name, scope) =>
            mutate((current, id) => createSheetNamedRange(current, id, selection, name, scope))
          }
          onRemove={(namedRangeId) =>
            mutate((current) => removeSheetNamedRange(current, namedRangeId))
          }
          onNavigate={(namedRange) => {
            const targetWorksheet = document.worksheets.find(
              (candidate) => candidate.id === namedRange.worksheetId,
            );
            const resolved = targetWorksheet
              ? { namedRange, worksheet: targetWorksheet, range: namedRange.range }
              : null;
            const target = resolved ? namedRangeSelection(resolved) : null;
            if (!resolved || !target) return;
            setLinkedWorksheet(null);
            session.updateDocument((current) => setActiveWorksheet(current, resolved.worksheet.id));
            setSelection(target);
            setNamedRangeDialogOpen(false);
          }}
        />
      )}
      {worksheet && (
        <SheetProtectionDialog
          open={protectionDialogOpen}
          readOnly={session.readOnly}
          worksheet={worksheet}
          selectionLabel={sheetRangeLabel(selection)}
          onOpenChange={setProtectionDialogOpen}
          onProtect={(name) =>
            mutate((current, id) => protectSheetSelection(current, id, selection, name), {
              allowProtectionChange: true,
            })
          }
          onRemove={(id) =>
            mutate((current, worksheetId) => removeSheetProtection(current, worksheetId, id), {
              allowProtectionChange: true,
            })
          }
        />
      )}
      {worksheet && (
        <SheetConditionalFormatDialog
          open={conditionalFormatDialogOpen}
          readOnly={session.readOnly}
          selectionLabel={sheetRangeLabel(selection)}
          rules={worksheet.conditionalFormats ?? []}
          onOpenChange={setConditionalFormatDialogOpen}
          onApply={(draft) =>
            mutate((current, id) => applySheetConditionalFormat(current, id, selection, draft))
          }
          onRemove={(formatId) =>
            mutate((current, id) => removeSheetConditionalFormat(current, id, formatId))
          }
        />
      )}
      {worksheet && (
        <SheetAnalysisDialog
          open={analysisDialogOpen}
          readOnly={session.readOnly}
          worksheet={worksheet}
          selection={selection}
          computedValues={formulaState.values}
          onOpenChange={setAnalysisDialogOpen}
          onUpsertChart={(chart) => mutate((current, id) => upsertSheetChart(current, id, chart))}
          onRemoveChart={(chartId) =>
            mutate((current, id) => removeSheetChart(current, id, chartId))
          }
          onExportChart={(chart) => {
            void exportChart(chart);
          }}
        />
      )}
      {worksheet && (
        <SheetLinksDialog
          open={linksDialogOpen}
          readOnly={session.readOnly}
          cell={getCell(worksheet, selection.active)}
          fileTree={fileTree}
          onOpenChange={setLinksDialogOpen}
          onSave={(link, attachments) =>
            mutate((current, id) => setCellLinks(current, id, selection.active, link, attachments))
          }
        />
      )}
      {document && (
        <SheetDataConnectionsDialog
          open={dataConnectionsDialogOpen}
          readOnly={session.readOnly}
          fileTree={fileTree}
          calendars={calendars}
          connections={document.dataConnections ?? []}
          onOpenChange={setDataConnectionsDialogOpen}
          onAddKanban={(path) => {
            void addKanbanSnapshot(path);
          }}
          onAddCalendar={(calendarId) => {
            void addCalendarSnapshot(calendarId);
          }}
          onRefresh={(connection) => {
            void refreshDataSnapshot(connection);
          }}
          onRemove={(connectionId) =>
            mutate((current) => removeSheetDataConnection(current, connectionId))
          }
        />
      )}
    </div>
  );
}
