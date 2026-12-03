import { lazy, Suspense, useEffect, useLayoutEffect, useState } from 'react';

import { toast } from 'sonner';

import './App.css';
import { MathPlotModalHost } from './components/editor/MathPlotModalHost';
import AppShell from './components/layout/AppShell';
import {
  LiveDebugPanel,
  VaultManagerModal,
  VaultUnlockModal,
} from './components/layout/deferredRootOverlays';
import { SettingsModalHost } from './components/settings/SettingsModalHost';
import { ConfirmDialogHost } from './components/ui/confirm-dialog';
import { Toaster } from './components/ui/sonner';
import { TooltipProvider } from './components/ui/tooltip';
import { VaultlessWorkspace } from './components/vault/launcher/VaultlessWorkspace';
import VaultPicker from './components/vault/VaultPicker';
import { subscribeMediaQueryChange } from './lib/browserCompat';
import { hasDatabaseDrafts } from './lib/databaseLifecycle';
import { documentVaultIdentity } from './lib/documentPaneContext';
import { setLiveCollabDebug } from './lib/liveDebugLog';
import { NOTE_PDF_EXPORT_EVENT } from './lib/notePdfExport';
import { tauriCommands } from './lib/tauri';
import { useDesktopQuitGuard } from './lib/useDesktopQuitGuard';
import { useDocumentResourceLifecycle } from './lib/useDocumentResourceLifecycle';
import { useOcrCacheLifecycle } from './lib/useOcrCacheLifecycle';
import { useServerAutoReconnect } from './lib/useServerAutoReconnect';
import { useChatCardStore } from './store/chatCardStore';
import { useCollabStore } from './store/collabStore';
import { useEditorStore } from './store/editorStore';
import { useServerStore } from './store/serverStore';
import { ACCENT_COLORS, INTERFACE_FONTS, useUiStore } from './store/uiStore';
import { useUpdateStore } from './store/updateStore';
import { useVaultStore } from './store/vaultStore';
import { type VaultMeta } from './types/vault';
import { ChatsPage, DatabasePage, NotePrintView } from './views/deferredViews';

/** Theme-base CSS overrides applied on top of the default dark palette */
const THEME_VARS: Record<string, Record<string, string>> = {
  dark: {
    '--background': 'oklch(0.17 0.015 264)',
    '--foreground': 'oklch(0.93 0.01 264)',
    '--card': 'oklch(0.20 0.015 264)',
    '--card-foreground': 'oklch(0.93 0.01 264)',
    '--popover': 'oklch(0.19 0.018 264)',
    '--muted': 'oklch(0.23 0.015 264)',
    '--muted-foreground': 'oklch(0.62 0.02 264)',
    '--accent': 'oklch(0.26 0.02 264)',
    '--accent-foreground': 'oklch(0.93 0.01 264)',
    '--border': 'oklch(1 0 0 / 11%)',
    '--input': 'oklch(1 0 0 / 13%)',
    '--sidebar': 'oklch(0.15 0.018 264)',
    '--glass-bg': 'rgba(30, 32, 52, 0.80)',
    '--glass-bg-strong': 'rgba(24, 26, 42, 0.93)',
  },
  midnight: {
    '--background': 'oklch(0.07 0.00 0)',
    '--foreground': 'oklch(0.90 0.00 0)',
    '--card': 'oklch(0.10 0.00 0)',
    '--card-foreground': 'oklch(0.90 0.00 0)',
    '--popover': 'oklch(0.09 0.005 264)',
    '--muted': 'oklch(0.14 0.00 0)',
    '--muted-foreground': 'oklch(0.55 0.01 264)',
    '--accent': 'oklch(0.16 0.01 264)',
    '--accent-foreground': 'oklch(0.90 0.00 0)',
    '--border': 'oklch(1 0 0 / 8%)',
    '--input': 'oklch(1 0 0 / 10%)',
    '--sidebar': 'oklch(0.08 0.00 0)',
    '--glass-bg': 'rgba(10, 10, 14, 0.85)',
    '--glass-bg-strong': 'rgba(7, 7, 10, 0.94)',
  },
  warm: {
    '--background': 'oklch(0.11 0.02 60)',
    '--foreground': 'oklch(0.92 0.02 60)',
    '--card': 'oklch(0.14 0.02 60)',
    '--card-foreground': 'oklch(0.92 0.02 60)',
    '--popover': 'oklch(0.13 0.02 60)',
    '--muted': 'oklch(0.18 0.02 60)',
    '--muted-foreground': 'oklch(0.60 0.03 60)',
    '--accent': 'oklch(0.20 0.03 60)',
    '--accent-foreground': 'oklch(0.92 0.02 60)',
    '--border': 'oklch(1 0 0 / 9%)',
    '--input': 'oklch(1 0 0 / 12%)',
    '--sidebar': 'oklch(0.12 0.025 60)',
    '--glass-bg': 'rgba(25, 18, 12, 0.82)',
    '--glass-bg-strong': 'rgba(18, 13, 8, 0.93)',
  },
  light: {
    '--background': 'oklch(0.97 0 0)',
    '--foreground': 'oklch(0.14 0 0)',
    '--card': 'oklch(1 0 0)',
    '--card-foreground': 'oklch(0.14 0 0)',
    '--popover': 'oklch(1 0 0)',
    '--muted': 'oklch(0.94 0 0)',
    '--muted-foreground': 'oklch(0.45 0.01 264)',
    '--accent': 'oklch(0.93 0.01 264)',
    '--accent-foreground': 'oklch(0.14 0 0)',
    '--border': 'oklch(0 0 0 / 10%)',
    '--input': 'oklch(0 0 0 / 10%)',
    '--sidebar': 'oklch(0.94 0 0)',
    '--glass-bg': 'rgba(255, 255, 255, 0.75)',
    '--glass-bg-strong': 'rgba(250, 250, 252, 0.92)',
  },
};

function vaultIdentity(vault: VaultMeta) {
  return vault.kind === 'hosted' ? `${vault.serverUrl}|${vault.hostedVaultId}` : vault.path;
}

const ChatCardDestination = lazy(() => import('./components/kanban/ChatCardDestination'));
export default function App() {
  const choosingChatBoard = useChatCardStore((state) => !!state.draft && !state.draft.target);
  useDesktopQuitGuard();
  useDocumentResourceLifecycle();
  useOcrCacheLifecycle();
  const activeView = useUiStore((state) => state.activeView);
  const exportNoteRelativePath = new URLSearchParams(window.location.search).get('print-note');
  const [activePrintNotePath, setActivePrintNotePath] = useState<string | null>(
    exportNoteRelativePath,
  );
  const [printContentSnapshot, setPrintContentSnapshot] = useState<string | undefined>();
  const vault = useVaultStore((state) => state.vault);
  const isVaultLocked = useVaultStore((state) => state.isVaultLocked);
  const openVault = useVaultStore((state) => state.openVault);
  const lastOpenedVaultPath = useVaultStore((state) => state.lastOpenedVaultPath);
  const sessionVaultPath = useEditorStore((state) => state.sessionVaultPath);
  const setSessionVaultPath = useEditorStore((state) => state.setSessionVaultPath);
  const resetSession = useEditorStore((state) => state.resetSession);
  const theme = useUiStore((state) => state.theme);
  const accentColor = useUiStore((state) => state.accentColor);
  const interfaceFont = useUiStore((state) => state.interfaceFont);
  const interfaceFontSize = useUiStore((state) => state.interfaceFontSize);
  const scale = useUiStore((state) => state.scale);
  const animationsEnabled = useUiStore((state) => state.animationsEnabled);
  const animationSpeed = useUiStore((state) => state.animationSpeed);
  const isVaultManagerOpen = useUiStore((state) => state.isVaultManagerOpen);
  const restorePreviousSession = useUiStore((state) => state.restorePreviousSession);
  const checkForUpdate = useUpdateStore((state) => state.checkForUpdate);

  // Automatically retry a dropped/expired hosted server session and sync all of
  // that server's offline replicas once the connection is re-established.
  useServerAutoReconnect();

  // Apply theme class + CSS variables whenever settings change
  useEffect(() => {
    const root = document.documentElement;
    const isLight = theme === 'light';

    // Dark/light class
    root.classList.toggle('dark', !isLight);

    // Theme base vars
    const vars = THEME_VARS[theme] ?? THEME_VARS.dark;
    for (const [key, value] of Object.entries(vars)) {
      root.style.setProperty(key, value);
    }

    // Accent color (primary)
    const accent = ACCENT_COLORS[accentColor];
    root.style.setProperty('--primary', `oklch(${accent.oklch})`);
    root.style.setProperty('--primary-foreground', isLight ? 'oklch(1 0 0)' : 'oklch(0.10 0 0)');
    root.style.setProperty('--ring', `oklch(${accent.oklch})`);
    root.style.setProperty('--glow-primary', `oklch(${accent.oklch} / 30%)`);
    root.style.setProperty('--glow-primary-sm', `oklch(${accent.oklch} / 15%)`);
    // Editor selection colours — referenced by CodeMirror theme via var().
    // Computed here alongside --primary so they always track the accent colour
    // without requiring color-mix() or relative-color CSS syntax in the theme.
    root.style.setProperty('--editor-selection', `oklch(${accent.oklch} / 0.35)`);
    root.style.setProperty('--editor-selection-dim', `oklch(${accent.oklch} / 0.18)`);

    // Font
    const font = INTERFACE_FONTS[interfaceFont] ?? INTERFACE_FONTS.geist;
    root.style.setProperty('--app-font-sans', font.css);
    root.style.setProperty(
      '--app-font-mono',
      "'JetBrains Mono', 'Fira Code', 'Geist Mono Variable', monospace",
    );

    // Font size
    root.style.setProperty('--base-font-size', `${interfaceFontSize}px`);
    root.style.fontSize = `${interfaceFontSize}px`;
  }, [theme, accentColor, interfaceFont, interfaceFontSize]);

  useEffect(() => {
    const root = document.documentElement;
    if (typeof window.matchMedia !== 'function') {
      root.dataset.motion = animationsEnabled ? 'on' : 'off';
      root.dataset.motionSpeed = animationSpeed;
      root.dataset.motionSystem = 'unknown';
      root.style.setProperty('--motion-scale', animationsEnabled ? '1' : '0');
      return;
    }

    const media = window.matchMedia('(prefers-reduced-motion: reduce)');

    const applyMotion = () => {
      const reducedBySystem = media.matches;
      const motionEnabled = animationsEnabled && !reducedBySystem;
      const speedScale = animationSpeed === 'slow' ? 1.35 : animationSpeed === 'fast' ? 0.78 : 1;

      root.dataset.motion = motionEnabled ? 'on' : 'off';
      root.dataset.motionSpeed = animationSpeed;
      root.dataset.motionSystem = reducedBySystem ? 'reduce' : 'normal';
      root.style.setProperty('--motion-scale', motionEnabled ? String(speedScale) : '0');
      root.style.setProperty('--motion-fast', `${Math.round(120 * speedScale)}ms`);
      root.style.setProperty('--motion-base', `${Math.round(180 * speedScale)}ms`);
      root.style.setProperty('--motion-slow', `${Math.round(260 * speedScale)}ms`);
      root.style.setProperty('--motion-slower', `${Math.round(360 * speedScale)}ms`);
    };

    applyMotion();
    return subscribeMediaQueryChange(media, applyMotion);
  }, [animationsEnabled, animationSpeed]);

  // Block browser-level zoom (Ctrl+scroll, pinch, Ctrl+±/0) — zoom must not affect the entire UI.
  // D3 graph zoom and canvas zoom use SVG/CSS transforms and are unaffected.
  // Use capture phase on document so WebKit sees the preventDefault before native gesture handling.
  useEffect(() => {
    const blockZoomWheel = (e: WheelEvent) => {
      if (e.ctrlKey) e.preventDefault();
    };
    const blockZoomKeys = (e: KeyboardEvent) => {
      if (e.ctrlKey && (e.key === '+' || e.key === '-' || e.key === '=' || e.key === '0')) {
        e.preventDefault();
      }
    };
    // gesturestart/gesturechange fire on WebKit for touchpad pinch — block them entirely.
    const blockGesture = (e: Event) => e.preventDefault();

    document.addEventListener('wheel', blockZoomWheel, { passive: false, capture: true });
    document.addEventListener('keydown', blockZoomKeys, { capture: true });
    document.addEventListener('gesturestart', blockGesture, { capture: true });
    document.addEventListener('gesturechange', blockGesture, { capture: true });
    return () => {
      document.removeEventListener('wheel', blockZoomWheel, {
        capture: true,
      } as EventListenerOptions);
      document.removeEventListener('keydown', blockZoomKeys, {
        capture: true,
      } as EventListenerOptions);
      document.removeEventListener('gesturestart', blockGesture, {
        capture: true,
      } as EventListenerOptions);
      document.removeEventListener('gesturechange', blockGesture, {
        capture: true,
      } as EventListenerOptions);
    };
  }, []);

  // AppImage bundles its own Linux WebKitGTK stack, which is the source of the
  // remaining blur/compositing regressions. Treat AppImage as compatibility mode
  // by default and keep the env var as an override for any future non-AppImage
  // Linux bundles that need the same fallback.
  useEffect(() => {
    Promise.allSettled([tauriCommands.isAppImage(), tauriCommands.shouldDisableBlur()]).then(
      ([appImageResult, disableBlurResult]) => {
        const isAppImage = appImageResult.status === 'fulfilled' ? appImageResult.value : false;
        const shouldDisableBlur =
          disableBlurResult.status === 'fulfilled' ? disableBlurResult.value : false;
        const userAgent = navigator.userAgent.toLowerCase();
        const isWindowsWebView = userAgent.includes('windows');
        const isLinuxWebKit =
          userAgent.includes('linux') &&
          userAgent.includes('applewebkit') &&
          !userAgent.includes('chrome') &&
          !userAgent.includes('android');
        if (isAppImage || shouldDisableBlur) {
          document.documentElement.dataset.appimage = '';
        } else {
          delete document.documentElement.dataset.appimage;
        }

        if (isWindowsWebView) {
          document.documentElement.dataset.windowsWebview = '';
        } else {
          delete document.documentElement.dataset.windowsWebview;
        }

        if (isLinuxWebKit) {
          document.documentElement.dataset.linuxWebkit = '';
        } else {
          delete document.documentElement.dataset.linuxWebkit;
        }
      },
    );
  }, []);

  // Background update check: runs 3 s after startup, then every 6 hours.
  useEffect(() => {
    const run = async () => {
      await checkForUpdate();
      // Read latest state after the async call resolves
      const { status, updateInfo } = useUpdateStore.getState();
      if (status === 'available') {
        toast.info(`Update available: v${updateInfo?.version}`, {
          description: 'Open Settings → About to install.',
          duration: 8000,
        });
      }
    };

    const timeout = setTimeout(run, 3000);
    const interval = setInterval(run, 6 * 60 * 60 * 1000);
    return () => {
      clearTimeout(timeout);
      clearInterval(interval);
    };
  }, []);

  // Apply HiDPI zoom. Routes through set_ui_zoom so the Rust side records the
  // intended level before setting it — this prevents the gesture-blocking signal
  // handler from immediately resetting our own intentional zoom change.
  useEffect(() => {
    tauriCommands.setUiZoom(scale / 100).catch(console.error);
  }, [scale]);

  const editorVaultPath = vault?.kind === 'hosted' ? documentVaultIdentity(vault) : vault?.path;
  useLayoutEffect(() => {
    if (editorVaultPath) {
      if (sessionVaultPath && sessionVaultPath !== editorVaultPath) {
        resetSession(editorVaultPath);
      } else {
        setSessionVaultPath(editorVaultPath);
      }
      return;
    }
    if (sessionVaultPath && !restorePreviousSession) {
      resetSession(null);
    }
  }, [
    editorVaultPath,
    sessionVaultPath,
    restorePreviousSession,
    setSessionVaultPath,
    resetSession,
  ]);

  useEffect(() => {
    if (!restorePreviousSession || vault || isVaultLocked || !lastOpenedVaultPath) return;
    if (sessionVaultPath && sessionVaultPath !== lastOpenedVaultPath) return;
    openVault(lastOpenedVaultPath).catch(() => {});
  }, [
    restorePreviousSession,
    vault,
    isVaultLocked,
    lastOpenedVaultPath,
    sessionVaultPath,
    openVault,
  ]);

  // Automatically restore a previously connected hosted-server session at startup
  // using the OS-stored refresh token. If it cannot be restored, prompt the user
  // to reconnect manually rather than silently failing.
  // Apply the persisted "Live collaboration debug" toggle to the runtime tracing
  // sink so flipping it in Settings takes effect immediately for open sessions.
  const liveCollabDebug = useUiStore((s) => s.liveCollabDebug);
  useEffect(() => {
    setLiveCollabDebug(liveCollabDebug);
  }, [liveCollabDebug]);

  useEffect(() => {
    useServerStore
      .getState()
      .restoreAllSessions()
      .then((result) => {
        if (result === 'keyring-locked') {
          toast.info(
            'Unlock your Linux keyring to resume hosted sync. Collab will retry automatically.',
            { id: 'hosted-keyring-locked' },
          );
        } else if (result === 'failed') {
          toast.error(
            'Could not restore one of your hosted server sessions. Reconnect from Settings → Hosted server.',
            {
              duration: 6000,
            },
          );
        }
      })
      .catch(() => {
        toast.error(
          'Could not inspect your hosted server sessions. Try reconnecting from Settings → Hosted server.',
          {
            duration: 6000,
          },
        );
      });
  }, []);

  useEffect(() => {
    const handleExportRequest = (event: Event) => {
      const customEvent = event as CustomEvent<{ relativePath?: string; contentSnapshot?: string }>;
      const relativePath = customEvent.detail?.relativePath;
      if (!relativePath) return;
      setPrintContentSnapshot(customEvent.detail?.contentSnapshot);
      setActivePrintNotePath(relativePath);
    };

    window.addEventListener(NOTE_PDF_EXPORT_EVENT, handleExportRequest as EventListener);
    return () => {
      window.removeEventListener(NOTE_PDF_EXPORT_EVENT, handleExportRequest as EventListener);
    };
  }, []);

  useEffect(
    () =>
      useCollabStore.subscribe((state, previous) => {
        if (state.myUserId !== previous.myUserId) {
          if (hasDatabaseDrafts(previous.myUserId)) {
            useCollabStore
              .getState()
              .setMyProfile(previous.myUserId, previous.myUserName, previous.myUserColor);
            toast.error('Save SQL drafts or resolve staged row changes before changing profiles.');
            return;
          }
          void tauriCommands.databaseProfileChanged(previous.myUserId, state.myUserId).catch(() => {
            if (useCollabStore.getState().myUserId === state.myUserId)
              useCollabStore
                .getState()
                .setMyProfile(previous.myUserId, previous.myUserName, previous.myUserColor);
            toast.error('Resolve or explicitly close database sessions before changing profiles.');
          });
        }
      }),
    [],
  );

  return (
    <TooltipProvider delayDuration={300}>
      <div className={activePrintNotePath ? 'app-print-hidden' : undefined}>
        {activeView === 'databases' && (!vault || isVaultLocked) ? (
          <VaultlessWorkspace current="databases">
            <DatabasePage />
          </VaultlessWorkspace>
        ) : activeView === 'chats' && (!vault || isVaultLocked) ? (
          <VaultlessWorkspace current="chats">
            <ChatsPage standalone={false} />
          </VaultlessWorkspace>
        ) : vault ? (
          isVaultLocked ? (
            <VaultUnlockModal />
          ) : (
            // Keyed by vault so switching vaults plays the opening transition again.
            <div key={vaultIdentity(vault)} className="app-vault-enter">
              <AppShell />
            </div>
          )
        ) : activePrintNotePath && lastOpenedVaultPath ? (
          <div className="flex h-screen items-center justify-center text-sm text-muted-foreground">
            Preparing export…
          </div>
        ) : (
          <div className="app-launcher-enter">
            <VaultPicker />
          </div>
        )}
        {choosingChatBoard && (
          <Suspense fallback={null}>
            <ChatCardDestination />
          </Suspense>
        )}
        <SettingsModalHost />
        {isVaultManagerOpen && <VaultManagerModal />}
        {liveCollabDebug && <LiveDebugPanel />}
        <MathPlotModalHost />
        <ConfirmDialogHost />
        <Toaster richColors position="bottom-right" />
      </div>
      {activePrintNotePath && vault && !isVaultLocked && (
        <div className="note-print-overlay-host">
          <NotePrintView
            relativePath={activePrintNotePath}
            contentSnapshot={printContentSnapshot}
            onClose={() => setActivePrintNotePath(null)}
          />
        </div>
      )}
    </TooltipProvider>
  );
}
