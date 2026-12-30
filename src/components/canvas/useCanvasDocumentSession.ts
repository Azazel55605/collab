import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { Node as FlowNode, Viewport } from '@xyflow/react';
import { toast } from 'sonner';

import { saveConflictedCopy } from '../../lib/conflictedCopy';
import { DOCUMENT_SNAPSHOT_INTERVAL_MS } from '../../lib/documentSession';
import {
  compareDocumentVersions,
  type DocumentSessionController,
  type DocumentSessionSnapshot,
  type DocumentStatus,
  type RemoteCandidate,
  useDocumentSessionController,
} from '../../lib/documentSessionController';
import {
  type JsonObject,
  type LiveJsonSession,
  openLiveJsonSession,
} from '../../lib/liveJsonDocument';
import { listenSafely } from '../../lib/nativeSubscription';
import { useLiveDocumentStatus } from '../../lib/useLiveDocumentStatus';
import { createVaultClient } from '../../lib/vaultClient';
import { onReplicaMutated, replicaMutationAffectsPath } from '../../lib/vaultReplica';
import type { CanvasData, CanvasEdge } from '../../types/canvas';
import type { VaultMeta } from '../../types/vault';

import type { CanvasFlowEdge } from './CanvasEdgeTypes';
import type { CanvasNodeData } from './CanvasNodeTypes';

const SAVE_DEBOUNCE_MS = 600;
const LIVE_WRITE_DEBOUNCE_MS = 300;
// Re-enabled once the canvas CRDT path gained safety guarantees: the client only
// writes after the live state exactly matches the initial server snapshot
// (`liveHydratedRef`), refuses to open a session whose live state has lost REST
// nodes (`lostRestNodes`), and falls back to REST on an empty live root; the
// server refuses to materialize a node-losing canvas over a populated revision
// and reseeds a degenerate room from the canonical revision on load.
const LIVE_CANVAS_ENABLED = true;

/** Plain-JSON snapshot of canvas data for the live CRDT structure. */
function canvasToJson(canvas: CanvasData): JsonObject {
  return JSON.parse(JSON.stringify(canvas)) as JsonObject;
}
const EMPTY_CANVAS: CanvasData = {
  nodes: [],
  edges: [],
  viewport: { x: 0, y: 0, zoom: 1 },
};

export function sanitizeLoadedCanvasData(canvas: CanvasData) {
  const inputNodes = Array.isArray(canvas?.nodes) ? canvas.nodes : [];
  const inputEdges = Array.isArray(canvas?.edges) ? canvas.edges : [];
  const nodes = inputNodes.filter(
    (node) =>
      !!node &&
      typeof node.id === 'string' &&
      typeof node.type === 'string' &&
      !!node.position &&
      Number.isFinite(node.position.x) &&
      Number.isFinite(node.position.y),
  );
  const nodeIds = new Set(nodes.map((node) => node.id));
  const edges = inputEdges.filter(
    (edge) =>
      !!edge &&
      typeof edge.id === 'string' &&
      typeof edge.source === 'string' &&
      typeof edge.target === 'string' &&
      nodeIds.has(edge.source) &&
      nodeIds.has(edge.target),
  );
  const viewport =
    canvas?.viewport &&
    Number.isFinite(canvas.viewport.x) &&
    Number.isFinite(canvas.viewport.y) &&
    Number.isFinite(canvas.viewport.zoom)
      ? canvas.viewport
      : EMPTY_CANVAS.viewport;
  const changed =
    nodes.length !== inputNodes.length ||
    edges.length !== inputEdges.length ||
    viewport !== canvas?.viewport;

  if (!changed) {
    return { canvas, changed: false };
  }

  return {
    canvas: {
      ...canvas,
      nodes,
      edges,
      viewport,
    },
    changed: true,
  };
}

interface ReactFlowViewportApi {
  setViewport: (viewport: Viewport, options?: { duration?: number }) => void | Promise<unknown>;
}

interface UseCanvasDocumentSessionOptions {
  reactFlow: ReactFlowViewportApi;
  vault: VaultMeta | null;
  relativePath: string | null;
  nodes: FlowNode<CanvasNodeData>[];
  edges: CanvasFlowEdge[];
  viewport: Viewport;
  setViewport: React.Dispatch<React.SetStateAction<Viewport>>;
  setNodes: React.Dispatch<React.SetStateAction<FlowNode<CanvasNodeData>[]>>;
  setEdges: React.Dispatch<React.SetStateAction<CanvasFlowEdge[]>>;
  buildFlowNode: (canvas: CanvasData) => FlowNode<CanvasNodeData>[];
  toFlowEdge: (edge: CanvasEdge) => CanvasFlowEdge;
  fromFlowNode: (node: FlowNode<CanvasNodeData>) => CanvasData['nodes'][number];
  fromFlowEdge: (edge: CanvasFlowEdge) => CanvasEdge;
  resetPreviewState: () => void;
  markDirty: (path: string) => void;
  markSaved: (path: string, hash: string) => void;
  setSavedHash: (path: string, hash: string) => void;
  myUserId: string;
  myUserName: string;
  myUserColor?: string;
  isMountedRef: React.RefObject<boolean>;
  /** Autosave is paused during transient interactions (e.g. drag). */
  pauseAutosave?: boolean;
  /** Viewer access to a hosted vault: never persist or auto-create the canvas. */
  readOnly?: boolean;
}

export interface CanvasDocumentSession {
  liveSession: LiveJsonSession | null;
  isLoading: boolean;
  refreshPulse: boolean;
  /** Shared document-session status vocabulary for the REST fallback path. */
  sessionStatus: DocumentStatus;
  /** Session controller for the central reconciliation review surface. */
  controller: DocumentSessionController<CanvasData>;
  /** Latest subscribed snapshot for the reconciliation surface. */
  snapshot: DocumentSessionSnapshot<CanvasData>;
  /** Persist the local canvas as a new revision/file ("Save mine as new"). */
  onSaveAsNew: (localContent: string) => Promise<void>;
  beforeLeave: () => Promise<void>;
  loadError: string | null;
}

export function useCanvasDocumentSession({
  reactFlow,
  vault,
  relativePath,
  nodes,
  edges,
  viewport,
  setViewport,
  setNodes,
  setEdges,
  buildFlowNode,
  toFlowEdge,
  fromFlowNode,
  fromFlowEdge,
  resetPreviewState,
  markDirty,
  markSaved,
  setSavedHash,
  myUserId,
  myUserName,
  myUserColor,
  isMountedRef,
  pauseAutosave = false,
  readOnly = false,
}: UseCanvasDocumentSessionOptions): CanvasDocumentSession {
  const client = useMemo(() => (vault ? createVaultClient(vault) : null), [vault]);
  const refreshPulseTimerRef = useRef<number | null>(null);
  const pendingViewportRef = useRef<Viewport | null>(null);
  const restCanvasRef = useRef<CanvasData | null>(null);
  const [restLoadedPath, setRestLoadedPath] = useState<string | null>(null);
  const [loadRevision, setLoadRevision] = useState(0);
  const [isLoading, setIsLoading] = useState(!!relativePath && !!vault);
  const [loadError, setLoadError] = useState<string | null>(null);
  const loadGenerationRef = useRef(0);
  const [refreshPulse, setRefreshPulse] = useState(false);
  // Live co-editing session for hosted canvases; null = REST optimistic writes.
  const [liveSession, setLiveSession] = useState<LiveJsonSession | null>(null);
  const liveWriteTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const liveHydratedRef = useRef(false);
  const liveBaseRef = useRef<JsonObject | null>(null);
  const expectedLiveCanvasRef = useRef<string | null>(null);
  // After a controller-driven apply (load / remote adopt / merge), skip exactly
  // one local-change mark so re-applying the just-loaded state never marks dirty
  // even if the flow round-trip normalizes the serialization slightly.
  const firstMarkAfterApplyRef = useRef(false);

  // Periodic collaboration snapshot throttle (successful REST saves only).
  const lastSnapshotHashRef = useRef<string | null>(null);
  const lastSnapshotTimeRef = useRef(0);
  const shouldCreateSnapshot = useCallback((hash: string, now = Date.now()) => {
    if (hash === lastSnapshotHashRef.current) return false;
    if (now - lastSnapshotTimeRef.current < DOCUMENT_SNAPSHOT_INTERVAL_MS) return false;
    lastSnapshotHashRef.current = hash;
    lastSnapshotTimeRef.current = now;
    return true;
  }, []);

  // Applies a canvas document (remote live change or seed) to the editor state.
  const applyCanvas = useCallback(
    (canvas: CanvasData) => {
      const sanitized = sanitizeLoadedCanvasData(canvas).canvas;
      setViewport(sanitized.viewport ?? EMPTY_CANVAS.viewport);
      setNodes(buildFlowNode(sanitized));
      setEdges((sanitized.edges ?? []).map(toFlowEdge));
      pendingViewportRef.current = sanitized.viewport ?? EMPTY_CANVAS.viewport;
      setLoadRevision((prev) => prev + 1);
    },
    [buildFlowNode, setEdges, setNodes, setViewport, toFlowEdge],
  );

  const applyLiveCanvas = useCallback(
    (canvas: CanvasData) => {
      const sanitized = sanitizeLoadedCanvasData(canvas).canvas;
      liveHydratedRef.current = false;
      // Compare hydration against the exact ReactFlow round-trip because flow
      // conversion normalizes defaults and object key order.
      expectedLiveCanvasRef.current = JSON.stringify(
        canvasToJson({
          nodes: buildFlowNode(sanitized).map(fromFlowNode),
          edges: sanitized.edges.map(toFlowEdge).map(fromFlowEdge),
          viewport: sanitized.viewport,
        }),
      );
      applyCanvas(sanitized);
    },
    [applyCanvas, buildFlowNode, fromFlowEdge, fromFlowNode, toFlowEdge],
  );

  // Canonical serialized form of a canvas as it round-trips through the flow
  // editor. Used as the controller baseline so re-applying loaded content and the
  // first local-change mark produce byte-identical content (no spurious dirty).
  const roundTripCanonical = useCallback(
    (canvas: CanvasData): string =>
      JSON.stringify(
        canvasToJson({
          nodes: buildFlowNode(canvas).map(fromFlowNode),
          edges: canvas.edges.map(toFlowEdge).map(fromFlowEdge),
          viewport: canvas.viewport,
        }),
        null,
        2,
      ),
    [buildFlowNode, fromFlowEdge, fromFlowNode, toFlowEdge],
  );

  const parseCanvasContent = useCallback((content: string): CanvasData => {
    if (!content.trim()) return EMPTY_CANVAS;
    return sanitizeLoadedCanvasData(JSON.parse(content) as CanvasData).canvas;
  }, []);

  const pulseRefresh = useCallback(() => {
    setRefreshPulse(true);
    if (refreshPulseTimerRef.current !== null) window.clearTimeout(refreshPulseTimerRef.current);
    refreshPulseTimerRef.current = window.setTimeout(() => setRefreshPulse(false), 420);
  }, []);

  // Adopt a controller document (initial load, safe remote apply, or backend
  // merge) into the editor and re-baseline the live-guard reference.
  const applyCanvasDocument = useCallback(
    (candidate: RemoteCandidate<CanvasData>) => {
      if (!isMountedRef.current) return;
      restCanvasRef.current = candidate.document;
      firstMarkAfterApplyRef.current = true;
      applyCanvas(candidate.document);
      setRestLoadedPath(relativePath);
      if (relativePath) setSavedHash(relativePath, candidate.version ?? '');
    },
    [applyCanvas, isMountedRef, relativePath, setSavedHash],
  );

  const { controller, snapshot } = useDocumentSessionController<CanvasData>({
    serialize: (canvas) => JSON.stringify(canvasToJson(canvas), null, 2),
    prepareSave: () => {
      if (!readOnly && !loadError && restLoadedPath === relativePath)
        controller.markLocalChange(buildLatestCanvas());
    },
    deserialize: parseCanvasContent,
    applyDocument: applyCanvasDocument,
    read: async () => {
      if (!client || !relativePath) return null;
      const doc = await client.readDocument(relativePath);
      return {
        content: roundTripCanonical(parseCanvasContent(doc.content)),
        version: doc.version,
        source: doc.source && doc.source !== 'network' ? 'cache' : 'rest',
      };
    },
    write: async ({ content, expectedVersion, baseContent }) => {
      if (!client || !relativePath || readOnly) return { version: expectedVersion ?? '' };
      let result = await client.writeDocument(
        relativePath,
        content,
        expectedVersion ?? undefined,
        baseContent,
      );
      if (result.conflict?.theirVersion) {
        const remote = roundTripCanonical(parseCanvasContent(result.conflict.theirContent));
        const version = result.conflict.theirVersion;
        if (remote === content) return { version };
        // A newer sequence with the same base bytes is safe to rebase once.
        // Actual remote edits still require explicit conflict resolution.
        if (baseContent !== undefined && remote === baseContent && version !== expectedVersion)
          result = await client.writeDocument(relativePath, content, version, baseContent);
      }
      if (result.conflict) {
        let theirVersion: string | null = result.conflict.theirVersion ?? null;
        if (theirVersion === null) {
          try {
            theirVersion = (await client.readDocument(relativePath)).version;
          } catch {
            // Keep the conflict visible if the latest version is unavailable.
          }
        }
        return {
          version: expectedVersion ?? '',
          conflict: {
            theirContent: roundTripCanonical(parseCanvasContent(result.conflict.theirContent)),
            baseContent,
            theirVersion,
          },
        };
      }
      if (result.offlineQueued) return { version: result.version, offlineQueued: true };
      const mergedContent =
        result.mergedContent === undefined
          ? undefined
          : roundTripCanonical(parseCanvasContent(result.mergedContent));
      const savedContent = mergedContent ?? content;
      if (shouldCreateSnapshot(result.version)) {
        client.createSnapshot(relativePath, savedContent, myUserId, myUserName).catch(() => {});
      }
      return { version: result.version, mergedContent };
    },
    isLive: () => liveSession !== null,
    compareVersions: compareDocumentVersions,
    autosaveDebounceMs: SAVE_DEBOUNCE_MS,
  });
  useLiveDocumentStatus(controller, liveSession);

  // Initial load: sanitize, repair/seed the file if needed, then establish the
  // controller baseline (force explicit reload policy).
  const loadInitialCanvas = useCallback(async () => {
    if (!client || !relativePath) return;
    const generation = ++loadGenerationRef.current;
    const current = () => isMountedRef.current && generation === loadGenerationRef.current;
    setIsLoading(true);
    setLoadError(null);
    setRestLoadedPath(null);
    try {
      const { content, version } = await client.readDocument(relativePath);
      if (!current()) return;

      let canvas = EMPTY_CANVAS;
      const currentVersion = version;

      if (content.trim()) {
        const sanitized = sanitizeLoadedCanvasData(JSON.parse(content) as CanvasData);
        canvas = sanitized.canvas;
      }

      if (!current()) return;
      controller.initialize(roundTripCanonical(canvas), currentVersion, 'rest');
    } catch (error) {
      if (!current()) return;
      setLoadError(String(error));
      toast.error('Could not load the canvas. The file has not been changed.', {
        description: String(error),
      });
    } finally {
      if (current()) setIsLoading(false);
    }
  }, [client, controller, isMountedRef, relativePath, roundTripCanonical]);

  const initialLoadRef = useRef(loadInitialCanvas);
  initialLoadRef.current = () => {
    resetPreviewState();
    return loadInitialCanvas();
  };
  const invalidateLoad = useCallback(() => {
    loadGenerationRef.current++;
  }, []);
  const documentScope =
    vault?.kind === 'hosted' ? `${vault.serverUrl}:${vault.hostedVaultId}` : vault?.path;
  useEffect(() => {
    if (!relativePath) return;
    void initialLoadRef.current();
    return invalidateLoad;
  }, [documentScope, relativePath, invalidateLoad]);

  const liveInputsRef = useRef({ client, applyLiveCanvas, buildLatestCanvas: () => EMPTY_CANVAS });
  liveInputsRef.current.client = client;
  liveInputsRef.current.applyLiveCanvas = applyLiveCanvas;

  // Open a live co-editing session for hosted canvases; fall back to REST when
  // unavailable. Remote changes flow in through `onChange`.
  useEffect(() => {
    const { client } = liveInputsRef.current;
    if (
      !LIVE_CANVAS_ENABLED ||
      !client ||
      !relativePath ||
      !client.resolveLiveSession ||
      restLoadedPath !== relativePath
    ) {
      liveHydratedRef.current = false;
      expectedLiveCanvasRef.current = null;
      setLiveSession(null);
      return;
    }
    let cancelled = false;
    let opened: LiveJsonSession | null = null;
    let off: (() => void) | undefined;
    openLiveJsonSession(client, relativePath)
      .then(async (session) => {
        if (cancelled || !session) {
          session?.destroy();
          return;
        }
        opened = session;
        // Finish any REST request already in flight before live ownership takes
        // over. Dirty edits made during connection belong in the live document,
        // rather than abandoning it and competing with its materializer forever.
        if (controller.getSnapshot().saving) {
          try {
            await controller.requestSave('flush');
          } catch {
            session.destroy();
            opened = null;
            return;
          }
        }
        if (cancelled || controller.getSnapshot().conflicted) {
          session.destroy();
          opened = null;
          return;
        }
        const initial = session.readJson();
        if (initial && Object.keys(initial).length > 0) {
          const liveCanvas = sanitizeLoadedCanvasData(initial as unknown as CanvasData).canvas;
          const restCanvas = restCanvasRef.current;
          const liveNodeIds = new Set(liveCanvas.nodes.map((node) => node.id));
          const lostRestNodes =
            restCanvas?.nodes.some((node) => !liveNodeIds.has(node.id)) ?? false;
          if (lostRestNodes) {
            // A live room must not replace the current canonical revision with a
            // suspiciously sparse state. This recovers rooms damaged by the
            // early structured-live startup/bigint regressions without
            // automatically writing or guessing at the missing content. Discard
            // the offline replica seed too so a degenerate cached state cannot
            // persist and re-trigger this on the next open.
            session.discardOfflineState();
            session.destroy();
            opened = null;
            return;
          }
          if (!readOnly && controller.getSnapshot().dirty && restCanvas) {
            session.writeJson(
              canvasToJson(liveInputsRef.current.buildLatestCanvas()),
              canvasToJson(restCanvas),
            );
          }
          const adopted = session.readJson();
          liveBaseRef.current = adopted;
          liveInputsRef.current.applyLiveCanvas(adopted as unknown as CanvasData);
        } else {
          // The server owns seeding from the current REST revision. An empty
          // root means it could not provide a valid live canvas; keep the REST
          // document visible instead of seeding from potentially stale React
          // state (which may still be the initial empty canvas). Discard the
          // (empty) offline seed so it is not persisted back.
          session.discardOfflineState();
          session.destroy();
          opened = null;
          return;
        }
        off = session.onChange(() => {
          if (!cancelled) {
            flushLiveWriteRef.current();
            const merged = session.readJson();
            liveBaseRef.current = merged;
            liveInputsRef.current.applyLiveCanvas(merged as unknown as CanvasData);
          }
        });
        setLiveSession(session);
      })
      .catch(() => {
        opened?.destroy();
        opened = null;
        // Best-effort; REST remains available.
      });
    return () => {
      cancelled = true;
      off?.();
      flushLiveWriteRef.current();
      opened?.destroy();
      liveHydratedRef.current = false;
      expectedLiveCanvasRef.current = null;
      setLiveSession(null);
    };
  }, [documentScope, readOnly, controller, relativePath, restLoadedPath]);

  useEffect(() => {
    if (!liveSession) return;
    liveSession.awareness.setLocalStateField('user', {
      id: myUserId,
      name: myUserName,
      color: myUserColor,
    });
    liveSession.awareness.setLocalStateField('document', {
      kind: 'canvas',
      relativePath,
    });
  }, [liveSession, myUserColor, myUserId, myUserName, relativePath]);

  // Publish the nodes this client currently has selected as ephemeral canvas
  // awareness so peers can see what each collaborator is working on. Only sent
  // when the selection set actually changes (not on every drag tick), and never
  // persisted as document content.
  const publishedSelectionRef = useRef<string>('');
  useEffect(() => {
    if (!liveSession) return;
    const selectedNodeIds = nodes.filter((node) => node.selected).map((node) => node.id);
    const key = selectedNodeIds.join(',');
    if (key === publishedSelectionRef.current) return;
    publishedSelectionRef.current = key;
    liveSession.awareness.setLocalStateField('canvas', { selectedNodeIds });
  }, [liveSession, nodes]);

  // Push local canvas edits into the live structure (debounced). Writing a value
  // that already matches the shared document is a no-op, so remote-applied
  // changes do not echo back.
  const latestFlowRef = useRef({ nodes, edges, viewport, fromFlowNode, fromFlowEdge });
  latestFlowRef.current = { nodes, edges, viewport, fromFlowNode, fromFlowEdge };
  const buildLatestCanvas = useCallback((): CanvasData => {
    const current = latestFlowRef.current;
    return {
      nodes: current.nodes.map(current.fromFlowNode),
      edges: current.edges.map(current.fromFlowEdge),
      viewport: current.viewport,
    };
  }, []);
  liveInputsRef.current.buildLatestCanvas = buildLatestCanvas;
  const pendingLiveWriteRef = useRef<(() => void) | null>(null);
  const flushLiveWrite = useCallback(() => {
    if (liveWriteTimerRef.current) clearTimeout(liveWriteTimerRef.current);
    liveWriteTimerRef.current = undefined;
    const write = pendingLiveWriteRef.current;
    pendingLiveWriteRef.current = null;
    write?.();
  }, []);

  useEffect(() => {
    if (!liveSession || readOnly) return;
    if (!liveHydratedRef.current) {
      if (JSON.stringify(canvasToJson(buildLatestCanvas())) === expectedLiveCanvasRef.current)
        liveHydratedRef.current = true;
      return;
    }
    pendingLiveWriteRef.current = () => {
      liveSession.writeJson(canvasToJson(buildLatestCanvas()), liveBaseRef.current ?? undefined);
      liveBaseRef.current = liveSession.readJson();
    };
    if (liveWriteTimerRef.current) clearTimeout(liveWriteTimerRef.current);
    if (!pauseAutosave)
      liveWriteTimerRef.current = setTimeout(flushLiveWrite, LIVE_WRITE_DEBOUNCE_MS);
  }, [
    liveSession,
    readOnly,
    nodes,
    edges,
    viewport,
    pauseAutosave,
    buildLatestCanvas,
    flushLiveWrite,
  ]);

  // Effect cleanup ordering flushes the last gesture before the session's destroy.
  const flushLiveWriteRef = useRef(flushLiveWrite);
  flushLiveWriteRef.current = flushLiveWrite;

  const beforeLeave = useCallback(async () => {
    if (readOnly || restLoadedPath !== relativePath || loadError) return;
    if (liveSession) {
      flushLiveWrite();
      await liveSession.flushOfflineState?.();
    } else {
      controller.markLocalChange(buildLatestCanvas());
    }
  }, [
    readOnly,
    restLoadedPath,
    relativePath,
    loadError,
    liveSession,
    flushLiveWrite,
    controller,
    buildLatestCanvas,
  ]);

  useEffect(() => {
    const nextViewport = pendingViewportRef.current;
    if (!nextViewport) return;
    pendingViewportRef.current = null;
    const frame = requestAnimationFrame(() => {
      void reactFlow.setViewport(nextViewport, { duration: 0 });
    });
    return () => cancelAnimationFrame(frame);
  }, [loadRevision, reactFlow]);

  // Local edits drive the controller (REST path only). Fires on any node/edge/
  // viewport change; the controller's content-equality treats selection-only or
  // no-op changes as clean, so they never autosave. Skipped while live (the CRDT
  // relay persists) or read-only.
  useEffect(() => {
    if (!documentScope || !relativePath || readOnly || liveSession) return;
    if (restLoadedPath !== relativePath) return;
    if (firstMarkAfterApplyRef.current) {
      firstMarkAfterApplyRef.current = false;
      return;
    }
    if (pauseAutosave) {
      controller.markTransientChange();
      return;
    }
    controller.markLocalChange({
      nodes: nodes.map(fromFlowNode),
      edges: edges.map(fromFlowEdge),
      viewport,
    });
  }, [
    controller,
    pauseAutosave,
    edges,
    fromFlowEdge,
    fromFlowNode,
    liveSession,
    nodes,
    readOnly,
    relativePath,
    restLoadedPath,
    documentScope,
    viewport,
  ]);

  // Pause/resume the controller autosave for transient interactions (drag, etc.).
  useEffect(() => {
    if (pauseAutosave) controller.pauseAutosave();
    else controller.resumeAutosave();
  }, [controller, pauseAutosave]);

  // Bridge the controller's dirty/version state to the tab dirty indicator.
  useEffect(() => {
    if (!relativePath || liveSession) return;
    if (snapshot.dirty) markDirty(relativePath);
    else if (snapshot.loadedVersion) markSaved(relativePath, snapshot.loadedVersion);
  }, [liveSession, markDirty, markSaved, relativePath, snapshot.dirty, snapshot.loadedVersion]);

  // Local filesystem watcher: another writer changed this file. The controller
  // auto-applies when clean, queues when dirty, and ignores our own echo/stale.
  useEffect(() => {
    if (!client || !client.capabilities.filesystemWatch || !relativePath) return;
    return listenSafely<{ path: string }>('vault:file-modified', (event) => {
      if (event.payload.path !== relativePath) return;
      if (Date.now() - controller.getSnapshot().lastLocalWriteStartedAt < 2000) return;
      void controller.handleExternalMutation('rest').then((decision) => {
        if (decision === 'applied') pulseRefresh();
      });
    });
  }, [client, controller, pulseRefresh, relativePath]);

  // Hosted replica refresh: route through the same safe remote policy.
  useEffect(() => {
    if (!client || client.kind !== 'hosted' || !relativePath) return;
    return onReplicaMutated(
      (event) => {
        if (!replicaMutationAffectsPath(event, relativePath)) return;
        void controller.handleExternalMutation('cache').then((decision) => {
          if (decision === 'applied') pulseRefresh();
        });
      },
      { kinds: ['manifest'] },
    );
  }, [client, controller, pulseRefresh, relativePath]);

  useEffect(
    () => () => {
      if (refreshPulseTimerRef.current !== null) window.clearTimeout(refreshPulseTimerRef.current);
    },
    [],
  );

  const onSaveAsNew = useCallback(
    async (localContent: string) => {
      if (!client || !relativePath) return;
      await saveConflictedCopy(client, relativePath, localContent);
    },
    [client, relativePath],
  );

  return {
    liveSession,
    isLoading,
    refreshPulse,
    sessionStatus: snapshot.status,
    controller,
    snapshot,
    onSaveAsNew,
    beforeLeave,
    loadError,
  };
}
