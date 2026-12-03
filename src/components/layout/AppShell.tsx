import {
  Component,
  type CSSProperties,
  type ErrorInfo,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import {
  CircuitBoard,
  FileCode2,
  FileText,
  Film,
  GitFork,
  Image as ImageIcon,
  Layout,
  LayoutDashboard,
  Music2,
  PenLine,
  Presentation,
  Settings as SettingsIcon,
  Table2,
} from 'lucide-react';

import { DragProvider } from '../../contexts/DragContext';
import { DocumentPane, documentVaultIdentity } from '../../lib/documentPaneContext';
import { mediaKindForPath } from '../../lib/mediaFiles';
import { useFloatingMedia } from '../../lib/mediaPictureInPicture';
import { reopenClosedTab } from '../../lib/reopenClosedTab';
import { useSidebarResize } from '../../lib/useSidebarResize';
import { useVaultNoteIndex } from '../../lib/useVaultNoteIndex';
import { cn } from '../../lib/utils';
import { useEditorStore, useUiStore, useVaultStore } from '../../store';
import type { OpenTab } from '../../store/editorStore';
import { hasWorkspaceSidebar } from '../../store/uiStore';
import type { VaultMeta } from '../../types/vault';
import {
  CalendarPage,
  CanvasPage,
  ChatsPage,
  DatabasePage,
  DeckView,
  GraphPage,
  GridView,
  ImageView,
  InkView,
  KanbanPage,
  LogicDiagramView,
  MediaLibraryView,
  MediaView,
  NoteView,
  PdfView,
  SettingsPage,
  SheetView,
  SourceView,
  SvgVectorView,
} from '../../views/deferredViews';
import { CollabProvider } from '../collaboration/CollabProvider';
import { FollowController } from '../collaboration/presence/FollowController';
import { CommandBar } from '../command-bar/CommandBar';
import SplitDropZones from '../grid/SplitDropZones';

import ActivityBar from './ActivityBar';
import CalendarSyncCoordinator from './CalendarSyncCoordinator';
import Sidebar from './Sidebar';
import StatusBar from './StatusBar';
import TabBar from './TabBar';
import { activityWorkspace, WORKSPACE_ORDER } from './workspaceNavigation';

// ── Editor error boundary ─────────────────────────────────────────────────────
class EditorErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null };
  static getDerivedStateFromError(e: Error) {
    return { error: e };
  }
  componentDidCatch(e: Error, info: ErrorInfo) {
    console.error('[EditorErrorBoundary]', e, info);
  }
  render() {
    if (this.state.error) {
      const err = this.state.error as Error;
      return (
        <div
          style={{
            padding: '24px',
            fontFamily: 'monospace',
            fontSize: '13px',
            color: '#ff9999',
            background: '#1a0000',
            height: '100%',
            overflow: 'auto',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-all',
          }}
        >
          <b style={{ fontSize: '15px', color: '#ff4444' }}>⚠ Editor crashed</b>
          {'\n\n'}
          {err.stack ?? err.message}
        </div>
      );
    }
    return this.props.children;
  }
}

// Keep the foreground player and one recent paused player. Native playback
// slots remain available for a library preview or another player surface.
const RETAINED_MEDIA_TABS = 2;

function MediaTabPanes({
  vault,
  openTabs,
  visiblePath,
  direction,
}: {
  vault: VaultMeta;
  openTabs: OpenTab[];
  visiblePath: string | null;
  direction: 'up' | 'down' | null;
}) {
  const [previousPaths, setPreviousPaths] = useState<string[]>([]);
  const floating = useFloatingMedia((state) => state.path);
  const paths = previousPaths.filter(
    (path) =>
      path !== visiblePath &&
      path !== floating &&
      openTabs.some((tab) => tab.type === 'media' && tab.relativePath === path),
  );
  if (
    floating !== visiblePath &&
    floating &&
    openTabs.some((tab) => tab.type === 'media' && tab.relativePath === floating)
  )
    paths.unshift(floating);
  if (visiblePath) paths.unshift(visiblePath);
  paths.length = Math.min(paths.length, RETAINED_MEDIA_TABS);
  if (
    paths.length !== previousPaths.length ||
    paths.some((path, index) => path !== previousPaths[index])
  ) {
    setPreviousPaths(paths);
  }
  return paths.map((path) => {
    const visible = path === visiblePath;
    return (
      <div
        key={path}
        hidden={!visible}
        inert={!visible}
        data-active-document={visible ? '' : undefined}
        tabIndex={visible ? -1 : undefined}
        data-workspace-entry={visible ? (direction ?? undefined) : undefined}
        className="absolute inset-0 min-h-0"
      >
        <EditorErrorBoundary>
          <DocumentPane vault={vault} relativePath={path} type="media">
            <MediaView relativePath={path} visible={visible} />
          </DocumentPane>
        </EditorErrorBoundary>
      </div>
    );
  });
}

export default function AppShell() {
  const vault = useVaultStore((state) => state.vault);
  const isVaultLocked = useVaultStore((state) => state.isVaultLocked);
  const refreshFileTree = useVaultStore((state) => state.refreshFileTree);
  const activeTabPath = useEditorStore((state) => state.activeTabPath);
  const documentFocusRequest = useEditorStore((state) => state.documentFocusRequest);
  const documentAreaRef = useRef<HTMLDivElement>(null);
  const openTabs = useEditorStore((state) => state.openTabs);
  const closeTab = useEditorStore((state) => state.closeTab);
  const setActiveTab = useEditorStore((state) => state.setActiveTab);
  const activeView = useUiStore((state) => state.activeView);
  const animationsEnabled = useUiStore((state) => state.animationsEnabled);
  const workspace = activityWorkspace(activeView);
  const [entry, setEntry] = useState({
    workspace,
    direction: null as 'up' | 'down' | null,
  });
  if (entry.workspace !== workspace) {
    const direction =
      WORKSPACE_ORDER.indexOf(workspace) > WORKSPACE_ORDER.indexOf(entry.workspace) ? 'down' : 'up';
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    setEntry({ workspace, direction: animationsEnabled && !reducedMotion ? direction : null });
  }
  const sidebarWidth = useUiStore((state) => state.sidebarWidth);
  const isSidebarOpen = useUiStore((state) => state.isSidebarOpen);
  const workspaceSidebarOpen = useUiStore(
    (state) => hasWorkspaceSidebar(state.activeView) && state.workspaceSidebars[state.activeView],
  );
  const setSidebarWidth = useUiStore((state) => state.setSidebarWidth);
  const toggleSidebar = useUiStore((state) => state.toggleSidebar);
  const openSettings = useUiStore((state) => state.openSettings);
  const closeSettings = useUiStore((state) => state.closeSettings);
  const isSettingsOpen = useUiStore((state) => state.isSettingsOpen);
  const setActiveView = useUiStore((state) => state.setActiveView);
  useVaultNoteIndex(vault, isVaultLocked, refreshFileTree);
  const [tabSwitcherIndex, setTabSwitcherIndex] = useState<number | null>(null);
  const {
    element: sidebarRef,
    start: onResizeStart,
    resizing: isResizingSidebar,
  } = useSidebarResize(sidebarWidth, setSidebarWidth);

  const getTabIcon = ({ type, relativePath }: (typeof openTabs)[number], size = 16) => {
    if (type === 'source') return <FileCode2 size={size} className="shrink-0" />;
    if (type === 'canvas') return <Layout size={size} className="shrink-0" />;
    if (type === 'kanban') return <LayoutDashboard size={size} className="shrink-0" />;
    if (type === 'logic') return <CircuitBoard size={size} className="shrink-0" />;
    if (type === 'sheet') return <Table2 size={size} className="shrink-0" />;
    if (type === 'ink') return <PenLine size={size} className="shrink-0" />;
    if (type === 'deck') return <Presentation size={size} className="shrink-0" />;
    if (type === 'graph') return <GitFork size={size} className="shrink-0" />;
    if (type === 'settings') return <SettingsIcon size={size} className="shrink-0" />;
    if (type === 'image') return <ImageIcon size={size} className="shrink-0" />;
    if (type === 'media')
      return mediaKindForPath(relativePath) === 'audio' ? (
        <Music2 size={size} className="shrink-0" />
      ) : (
        <Film size={size} className="shrink-0" />
      );
    if (type === 'pdf') return <FileText size={size} className="shrink-0" />;
    return <FileText size={size} className="shrink-0" />;
  };

  const activateTab = useCallback(
    (tab: (typeof openTabs)[number]) => {
      setActiveTab(tab.relativePath);
      if (tab.type === 'graph') setActiveView('graph');
      else if (tab.type === 'kanban') setActiveView('kanban');
      else if (tab.type === 'canvas') setActiveView('canvas');
      else setActiveView('editor');
    },
    [setActiveTab, setActiveView],
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const getCycleIndex = (backwards: boolean) => {
      if (openTabs.length < 2) return null;
      const idx = tabSwitcherIndex ?? openTabs.findIndex((t) => t.relativePath === activeTabPath);
      const next = backwards
        ? (idx - 1 + openTabs.length) % openTabs.length
        : (idx + 1) % openTabs.length;
      return next;
    };

    const commitTabSwitcher = () => {
      if (tabSwitcherIndex === null) return;
      const tab = openTabs[tabSwitcherIndex];
      if (tab) activateTab(tab);
      setTabSwitcherIndex(null);
    };

    const handler = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey;
      if (
        ctrl &&
        useUiStore.getState().activeView === 'databases' &&
        (e.key === 'Tab' ||
          e.key.toLowerCase() === 'w' ||
          (e.key.toLowerCase() === 's' && !e.shiftKey))
      )
        return;
      const inInput = !!document.activeElement?.matches('input,textarea,[contenteditable]');

      if (ctrl && e.key === 'Tab') {
        e.preventDefault();
        e.stopPropagation();
        const next = getCycleIndex(e.shiftKey);
        if (next !== null) setTabSwitcherIndex(next);
        return;
      }

      if (!ctrl) return;

      switch (e.key) {
        case 'T':
        case 't':
          if (e.shiftKey && !e.altKey) {
            e.preventDefault();
            reopenClosedTab();
          }
          break;
        case 'B':
        case 'b':
          if (e.shiftKey) {
            e.preventDefault();
            toggleSidebar();
          }
          break;
        case 'S':
        case 's':
          if (e.shiftKey) {
            e.preventDefault();
            if (isSettingsOpen) closeSettings();
            else openSettings();
          }
          break;
        case 'w':
          e.preventDefault();
          if (activeTabPath) closeTab(activeTabPath);
          break;
        case '1':
          if (!inInput) {
            e.preventDefault();
            setActiveView('editor');
          }
          break;
        case '2':
          if (!inInput) {
            e.preventDefault();
            useEditorStore.getState().openTab('__graph__', 'Graph', 'graph');
            setActiveView('graph');
          }
          break;
        case '4':
          if (!inInput) {
            e.preventDefault();
            setActiveView('grid');
          }
          break;
        case 'n':
          if (!inInput) {
            e.preventDefault();
            window.dispatchEvent(
              new CustomEvent('cmdbar:open', { detail: { input: '> new note ' } }),
            );
          }
          break;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Control' || e.key === 'Meta') {
        commitTabSwitcher();
      }
    };

    const handleWindowBlur = () => {
      commitTabSwitcher();
    };

    document.addEventListener('keydown', handler, { capture: true });
    document.addEventListener('keyup', handleKeyUp, { capture: true });
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      document.removeEventListener('keydown', handler, { capture: true });
      document.removeEventListener('keyup', handleKeyUp, { capture: true });
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [
    openTabs,
    activeTabPath,
    tabSwitcherIndex,
    isSettingsOpen,
    toggleSidebar,
    openSettings,
    closeSettings,
    closeTab,
    setActiveView,
    activateTab,
  ]);

  const activeTab = openTabs.find((t) => t.relativePath === activeTabPath);
  const switcherTab = tabSwitcherIndex !== null ? openTabs[tabSwitcherIndex] : null;

  const activeDocumentKey = activeTab
    ? `${activeTab.type}:${activeTab.relativePath}`
    : `view:${activeView}`;

  const renderMainContent = () => {
    // Grid mode is self-contained — always shown when activeView === 'grid'
    if (activeView === 'databases') return <DatabasePage sidebarOpen={workspaceSidebarOpen} />;
    if (activeView === 'media') return <MediaLibraryView />;
    if (activeView === 'grid') return <GridView />;
    if (activeView === 'calendar') return <CalendarPage sidebarOpen={workspaceSidebarOpen} />;
    if (activeView === 'chats')
      return <ChatsPage standalone={false} sidebarOpen={workspaceSidebarOpen} />;

    // View and document tabs take priority because their type unambiguously
    // identifies the content that was explicitly opened.
    if (activeTab) {
      if (activeTab.type === 'graph') return <GraphPage />;
      if (activeTab.type === 'settings') return <SettingsPage />;
      if (activeTab.type === 'source')
        return <SourceView key={activeDocumentKey} relativePath={activeTab.relativePath} />;
      if (activeTab.type === 'image')
        return /\.svg$/i.test(activeTab.relativePath ?? '') ? (
          <SvgVectorView key={activeDocumentKey} relativePath={activeTab.relativePath} />
        ) : (
          <ImageView key={activeDocumentKey} relativePath={activeTab.relativePath} />
        );
      if (activeTab.type === 'media') return null;
      if (activeTab.type === 'pdf')
        return <PdfView key={activeDocumentKey} relativePath={activeTab.relativePath} />;
      if (activeTab.type === 'logic')
        return <LogicDiagramView key={activeDocumentKey} relativePath={activeTab.relativePath} />;
      if (activeTab.type === 'sheet')
        return <SheetView key={activeDocumentKey} relativePath={activeTab.relativePath} />;
      if (activeTab.type === 'ink')
        return <InkView key={activeDocumentKey} relativePath={activeTab.relativePath} />;
      if (activeTab.type === 'deck')
        return <DeckView key={activeDocumentKey} relativePath={activeTab.relativePath} />;
      if (activeTab.type === 'canvas')
        return activeTab.relativePath === '__canvas__' ? (
          <EmptyEditor />
        ) : (
          <CanvasPage key={activeDocumentKey} relativePath={activeTab.relativePath} />
        );
      if (activeTab.type === 'kanban')
        return activeTab.relativePath === '__kanban__' ? (
          <EmptyEditor />
        ) : (
          <KanbanPage key={activeDocumentKey} relativePath={activeTab.relativePath} />
        );
      // Note tabs only render in editor mode; page-level workspaces can still
      // temporarily take over the main area.
      if (activeView === 'editor')
        return <NoteView key={activeDocumentKey} relativePath={activeTab.relativePath} />;
    }

    // Fallback to activeView (covers: no open tabs, or note tab active but view changed)
    if (activeView === 'graph') return <GraphPage />;
    return <EmptyEditor />;
  };

  const showSidebar = isSidebarOpen && activeView !== 'media' && !hasWorkspaceSidebar(activeView);
  const showDocumentTabs =
    activeView !== 'grid' && activeView !== 'media' && !hasWorkspaceSidebar(activeView);
  const showActiveDocument =
    showDocumentTabs &&
    !!activeTab &&
    activeTab.type !== 'graph' &&
    activeTab.type !== 'settings' &&
    activeTab.relativePath !== '__canvas__' &&
    activeTab.relativePath !== '__kanban__' &&
    !isVaultLocked;

  useLayoutEffect(() => {
    if (!showActiveDocument) return;
    const pane = documentAreaRef.current?.querySelector<HTMLElement>('[data-active-document]');
    if (!pane) return;

    const owner = pane.ownerDocument;
    const previousFocus = owner.activeElement;
    if (previousFocus !== pane && pane.contains(previousFocus)) return;
    const findTarget = () => pane.querySelector<HTMLElement>('[data-document-focus]');

    // Lazy views and document loaders can mount their keyboard surface later.
    // Transfer focus only while the user is still on the document pane.
    const observer = new MutationObserver(() => {
      if (owner.activeElement !== pane) return;
      findTarget()?.focus({ preventScroll: true });
    });
    const disconnect = () => observer.disconnect();
    const focusPane = () => {
      (findTarget() ?? pane).focus({ preventScroll: true });
      if (owner.activeElement === pane) {
        pane.addEventListener('blur', disconnect, { once: true });
        observer.observe(pane, { childList: true, subtree: true });
      }
    };
    focusPane();
    // Command dialogs can still trap focus during the activation commit.
    const retry = pane.contains(owner.activeElement)
      ? undefined
      : requestAnimationFrame(() => {
          if (owner.activeElement === previousFocus || owner.activeElement === owner.body) {
            focusPane();
          }
        });
    return () => {
      if (retry !== undefined) cancelAnimationFrame(retry);
      pane.removeEventListener('blur', disconnect);
      observer.disconnect();
    };
  }, [activeDocumentKey, activeView, documentFocusRequest, showActiveDocument]);

  const focusMainDocument = showActiveDocument && activeTab?.type !== 'media';
  return (
    <CollabProvider>
      <CalendarSyncCoordinator />
      <DragProvider>
        <div className="flex h-screen w-screen overflow-hidden bg-background text-foreground">
          {/* Activity bar */}
          <ActivityBar />

          {/* Vault sidebar and resize handle */}
          <div
            ref={sidebarRef}
            className={cn(
              'relative flex shrink-0 overflow-hidden',
              !isResizingSidebar && 'transition-[width,opacity] app-motion-base',
              showSidebar ? 'opacity-100' : 'pointer-events-none opacity-0',
            )}
            style={
              {
                '--sidebar-width': `${sidebarWidth}px`,
                width: showSidebar ? 'var(--sidebar-width)' : 0,
              } as CSSProperties
            }
            aria-hidden={!showSidebar}
            inert={!showSidebar}
          >
            <div
              className="flex-1 overflow-hidden"
              style={{ width: 'var(--sidebar-width)', minWidth: 'var(--sidebar-width)' }}
            >
              <Sidebar />
            </div>
            {/* Resize handle */}
            {showSidebar && (
              <div
                onMouseDown={onResizeStart}
                className="absolute right-0 top-0 h-full w-1 cursor-col-resize hover:bg-primary/30 transition-colors app-motion-fast z-10 group"
              >
                <div className="absolute right-0 top-1/2 -translate-y-1/2 h-8 w-0.5 rounded-full bg-border/50 group-hover:bg-primary/50 transition-colors app-motion-fast" />
              </div>
            )}
          </div>

          {/* Main pane */}
          <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
            {showDocumentTabs && <TabBar />}
            {/* position:relative so the split drop zones are positioned inside the content area */}
            <div ref={documentAreaRef} className="relative flex-1 overflow-hidden">
              <div
                key={workspace}
                data-slot="workspace-content"
                data-workspace-entry={entry.direction ?? undefined}
                className="h-full min-h-0"
                onAnimationEnd={(event) => {
                  if (
                    event.target === event.currentTarget &&
                    event.animationName === 'app-workspace-enter'
                  ) {
                    setEntry({ workspace, direction: null });
                  }
                }}
              >
                <EditorErrorBoundary key={activeTabPath ?? activeView}>
                  <div
                    key={`${activeView}:${activeDocumentKey}`}
                    data-slot="main-content"
                    data-active-document={focusMainDocument ? '' : undefined}
                    tabIndex={focusMainDocument ? -1 : undefined}
                    className="h-full min-h-0"
                  >
                    <DocumentPane
                      vault={vault}
                      relativePath={activeTab?.relativePath}
                      type={activeTab?.type}
                    >
                      {renderMainContent()}
                    </DocumentPane>
                  </div>
                </EditorErrorBoundary>
              </div>
              {vault && !isVaultLocked ? (
                <MediaTabPanes
                  key={documentVaultIdentity(vault)}
                  vault={vault}
                  openTabs={openTabs}
                  visiblePath={
                    showDocumentTabs && activeTab?.type === 'media' ? activeTab.relativePath : null
                  }
                  direction={entry.direction}
                />
              ) : null}
              {/* Edge drop zones — only visible when a tab is being dragged */}
              {showDocumentTabs && <SplitDropZones />}
            </div>
            <StatusBar />
          </div>
        </div>

        <CommandBar />
        <FollowController />
        {switcherTab && (
          <div className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center bg-background/18 backdrop-blur-xs-webkit">
            <div className="w-[min(560px,calc(100vw-48px))] rounded-2xl border border-border/50 bg-popover/94 px-4 py-4 shadow-2xl shadow-black/30">
              <div className="mb-4 flex items-center gap-3 rounded-xl border border-border/40 bg-background/45 px-4 py-3">
                <div className="flex size-11 items-center justify-center rounded-xl bg-primary/12 text-primary">
                  {getTabIcon(switcherTab, 18)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-foreground">
                    {switcherTab.title}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
                    {switcherTab.relativePath}
                  </div>
                </div>
                <div className="shrink-0 rounded-full border border-border/50 px-2 py-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                  {switcherTab.type}
                </div>
              </div>

              <div className="flex gap-2 overflow-hidden">
                {openTabs.map((tab, index) => {
                  const isSelected = index === tabSwitcherIndex;
                  return (
                    <div
                      key={tab.relativePath}
                      className={
                        isSelected
                          ? 'min-w-0 flex-1 rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 text-primary shadow-lg shadow-primary/10'
                          : 'min-w-0 flex-1 rounded-xl border border-border/30 bg-background/35 px-3 py-2 text-muted-foreground'
                      }
                    >
                      <div className="mb-1 flex items-center gap-2 text-[11px]">
                        {getTabIcon(tab, 13)}
                        <span className="truncate">{tab.type}</span>
                      </div>
                      <div className="truncate text-xs font-medium">{tab.title}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </DragProvider>
    </CollabProvider>
  );
}

function EmptyEditor() {
  const activeView = useUiStore((state) => state.activeView);

  const hints: Record<string, { icon: React.ReactNode; title: string; hint: string }> = {
    graph: {
      icon: <GitFork size={32} />,
      title: 'Graph View',
      hint: 'Visualising wikilink connections between your notes.',
    },
    editor: {
      icon: <FileText size={32} />,
      title: 'No file open',
      hint: 'Select a file from the sidebar or press Ctrl+K to search.',
    },
    settings: { icon: null, title: '', hint: '' },
  };

  const h = hints[activeView] ?? hints.editor;

  return (
    <div className="flex-1 flex items-center justify-center h-full text-muted-foreground select-none">
      <div className="text-center">
        <div className="flex justify-center mb-3 text-muted-foreground/25">{h.icon}</div>
        <p className="text-base font-medium text-muted-foreground/60">{h.title}</p>
        <p className="text-sm mt-1 text-muted-foreground/40 max-w-xs">{h.hint}</p>
      </div>
    </div>
  );
}
