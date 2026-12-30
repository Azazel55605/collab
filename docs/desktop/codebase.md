# Codebase Structured Reference

Quick-scan reference for components, features, types, and IPC. Update this file alongside `AGENTS.md` and `CLAUDE.md` after any structural change.

Last reviewed: 2026-08-29.

For the app's visual language, interaction patterns, and UI rules, see the
[UI Guide](./ui-guide.md).

**Sections:** [Views](#views) · [Components](#components) · [Stores](#stores) · [Types](#types) · [IPC Commands](#ipc-commands) · [Rust Backend](#rust-backend) · [Theming](#theming) · [Feature Map](#feature-map) · [Shadcn Components](#shadcn-components-installed)

## Account And Preview Adapters

- `apps/admin-web/src/App.tsx` routes members to Profile and administrators to
  Dashboard, with a Profile navigation item. The inline profile and existing
  account dialog share the same form and `/users/me` APIs.
- `apps/mobile-android/src/components/ProfileSettingsSection.tsx` owns the
  connected-server switch and self-service forms under Settings → Profile.
- `hosted_account_request` in `src-tauri/src/commands/server.rs` accepts only
  supported self-service method/path pairs; tokens remain native. Profile
  responses update the native session identity. `src/lib/tauri.ts` exposes the
  typed gateway to app surfaces.
- `src/lib/documentPreview.ts` deduplicates internal preview loads;
  `HostedVaultClient.readDocumentPreviewDataUrl` uses the server preview endpoint
  and connectivity-only offline fallback. Native `generate_document_preview`
  calls the pure `collab-documents::preview` SVG content renderer. Local caches
  honor source metadata/renderer version and compare the source hash on writes.
- File-tree hovers and canvas file cards support `.md`, `.sheet`, `.deck`,
  `.kanban`, `.canvas`, `.logic`, and `.ink` summaries. Existing image/PDF paths
  remain; `pdfPreview.ts` bounds memory, retries failures, and releases workers.
- Server migration 0033 stores one derived preview per file, keyed by source
  hash/name/renderer version. Retrieval checks current `vault.read` and active
  file state before cache access. No preview is an authoritative document.

See [Accounts And Document Previews](../archive/accounts-and-previews-plan.md)
for rendering limits and [the collaboration expansion draft](../plans/teams-chat-and-file-sharing-plan.md)
for chats, teams, and shared libraries.

## Shared Vault Chat Boundary

`types/chat.ts`, `lib/hostedChat.ts` and `lib/useHostedChat.ts` define account-scoped
requests, string sequence cursors, bounded history and explicit retries shared
with Android `ChatScreen`. Native `commands/chat.rs` owns a bounded encrypted
unsent outbox under app configuration, keyed by server/account/vault; tokens and
keys remain native. `hosted_vault_request` accepts an optional expected user ID
for chat requests and rejects account drift. Authenticated user-avatar GETs are
strictly UUID-scoped; self-service mutations remain restricted. Android Vite and
Vitest resolve shared UI aliases to `src/` so existing controls can be reused.

Server migration 0035 adds chronological message cursors and `chat.send` for
built-in writers. Read remains `vault.read`; sending requires both permissions
and an active vault. Native drafts are not an offline history cache. Desktop
chat composer actions enforce the same sending capability. Direct/group inboxes,
teams/channels and opt-in library association are implemented; browser library
browsing and organization-owned custodian transfer remain planned.

## Server Account Settings

Desktop Settings → Profile includes `ServerAccountProfile` alongside the local
presence identity. Connected servers come from `serverStore`; each server has an
isolated form for username, display name, avatar, and password changes. Successful
profile edits update the saved username and refresh the native session identity.
`src/lib/useServerProfile.ts` shares authenticated loading/mutations and response
cleanup with Android's `ProfileSettingsSection`. Native tokens remain in Rust;
account operations use the restricted `hosted_account_request` IPC adapter.

## Testing

Frontend regression coverage uses Vitest + jsdom via `pnpm test`.

`scripts/tauri-dependency-versions.test.ts` runs in Node and compares installed
Tauri JavaScript packages with their Rust counterparts in `Cargo.lock`, enforcing
the major/minor compatibility required by desktop and Android packaging.

Rust workspace tests run via `cargo test --workspace`; Tauri-only tests can run
via `cd src-tauri && cargo test`.

Current regression coverage includes:

- `src/lib/documentSession.test.tsx`
- `src/store/editorStore.test.ts`
- `src/components/layout/AppShell.test.tsx`
- `src/components/collaboration/CollabProvider.test.tsx`
- `src/components/canvas/CanvasPickerDialog.test.tsx`
- `src/components/canvas/CanvasNodeTypes.test.tsx`
- `src/components/canvas/CanvasEdgeTypes.test.tsx`
- `src/components/canvas/CanvasPreviewUtils.test.ts`
- `src/components/canvas/CanvasEdgeInspector.test.tsx`
- `src/components/canvas/CanvasToolbar.test.tsx`
- `src/components/canvas/useCanvasViewportControls.test.tsx`
- `src/components/canvas/useCanvasNodeCommands.test.tsx`
- `src/components/canvas/useCanvasPreviews.test.tsx`
- `src/components/canvas/useCanvasDocumentSession.test.tsx`
- `src/components/canvas/CanvasFlowNodeUtils.test.tsx`
- `src/components/canvas/canvasPlanning.test.ts`
- `src/components/image/ImageViewUtils.test.ts`
- `src/components/image/ImageAnnotationsPopover.test.tsx`
- `src/components/image/ImageAdditiveToolbar.test.tsx`
- `src/components/image/ImageAdditiveStage.test.tsx`
- `src/components/image/ImagePermanentStage.test.tsx`
- `src/components/image/ImagePermanentToolbar.test.tsx`
- `src/components/image/useImageDocumentSession.test.tsx`
- `src/components/image/useImageInteractions.test.tsx`
- `src/components/editor/colorPreview.test.ts`
- `src/components/editor/indentationPlugins.test.tsx`
- `src/components/editor/noteAuthoring.test.ts`
- `src/components/editor/NoteSnippetsDialog.test.tsx`
- `src/components/editor/slashCommands.test.ts`
- `src/components/editor/snippetEngine.test.ts`
- `src/components/editor/markdownEditorViewConfig.test.ts`
- `src/components/editor/markdownEditorTheme.test.ts`
- `src/components/editor/useMarkdownEditorIntegrations.test.ts`
- `src/components/editor/useMarkdownEditorHandle.test.ts`
- `src/components/editor/MarkdownEditorContextMenu.test.tsx`
- `src/lib/frontmatter.test.ts`
- `src/lib/pdfWorkspace.test.ts`
- `src/components/kanban/KanbanAutomationsDialog.test.tsx`
- `src/components/kanban/useCardDialogDraftSession.test.tsx`
- `src/components/kanban/useCardDialogActions.test.tsx`
- `src/components/kanban/useCardDialogChecklistComments.test.tsx`
- `src/components/kanban/CardDialogSidebar.test.tsx`
- `src/components/kanban/CardDialogTagsAttachments.test.tsx`
- `src/components/kanban/CardDialogChecklistComments.test.tsx`
- `src/components/kanban/CardDialogMoveTagsPrompt.test.tsx`
- `src/components/settings/SettingsAppearanceSection.test.tsx`
- `src/components/settings/SettingsEditorSection.test.tsx`
- `src/components/settings/SettingsGeneralSection.test.tsx`
- `src/components/settings/SettingsDisplaySection.test.tsx`
- `src/components/settings/SettingsCanvasSection.test.tsx`
- `src/components/settings/SettingsInkSection.test.tsx`
- `src/components/settings/SettingsCalendarSection.test.tsx`
- `src/components/settings/SettingsProfileSection.test.tsx`
- `src/components/vault/TrashPanel.test.tsx`
- `src/components/vault/FileReferencesPanel.test.tsx`
- `src/components/command-bar/commandBarUtils.test.ts`
- `src/components/command-bar/commandBarActions.test.tsx`
- `src/components/command-bar/CommandBarModeContent.test.tsx`
- `src/views/NoteView.test.tsx`
- `src/views/KanbanPage.test.tsx`
- `src/views/CanvasPage.test.tsx`

Expectation:

- new components should include tests by default
- component behavior changes should add or update tests in the same change unless the work is purely presentational
- bug fixes should include a regression test whenever the behavior is reasonably covered by the frontend test harness
- backend helper and command behavior should add or update Rust tests when the logic is reasonably covered without requiring a full Tauri runtime harness

---

## Views

Located in `src/views/`. View selection is **two-layered** and resolved in
`components/layout/AppShell.tsx`:

1. `uiStore.activeView` selects the page-level Calendar, Chats, Databases, and
   Media and Grid workspaces before document tabs are considered.
2. Otherwise `editorStore` tab type (`'note' | 'canvas' | 'kanban' | 'logic' |
'sheet' | 'ink' | 'deck' | 'graph' | 'settings' | 'image' | 'pdf'`) selects the
   document view. Canvas and Kanban are file-backed document views opened from
   the unified file tree. The Graph button beside the file filter opens the
   singleton Graph tab.

`components/layout/workspaceNavigation.ts` shares activity bar order with the
shell’s directional workspace entrance. The main pane starts its entrance when
the deferred view resolves.

Opening or activating a document tab transfers keyboard focus to its pane.
The Markdown context menu can extract a selection into a sibling note. Native
creation publishes the initial text with a no-clobber rename, and hosted creation
sends the content in the create request. The source replacement is a single editor
change and is skipped if the source changes while creation is pending.
The shell hands focus to a document's keyboard target, such as the sheet grid or
PDF viewport, when it mounts and the pane still owns focus.
The editor keeps a vault-scoped stack of 32 recently closed paths in memory.
Ctrl/Cmd+Shift+T reopens the latest file still present in the vault and restores
its regular editor, PDF or media view state.

`views/SourceView.tsx` opens local and hosted source files in their own tabs. It shares
CodeMirror with the Markdown code-block dialog through
`components/editor/CodeEditorSurface.tsx` and uses the document session
controller for optimistic saves and external edits. The local source commands
enforce the source classifier and editor limits before passing content to the
WebView. Hosted source documents have a dedicated stored type and revision
route. The manifest carries a source marker alongside the compatible note
document type. Desktop and native background replay use the source revision
route for queued edits. Source documents stay outside the live session and
Markdown reference pipelines. The source editor layers grammar-based folding,
syntax diagnostics, and a symbol outline over the shared CodeMirror surface.
`lib/sourceSearch.ts` scans bounded source text through the current vault
client and reports a file and line to the editor store. SQL scripts opened
from Files use the source editor and remain available to Databases.

The activity bar sidebar button and Ctrl/Cmd+Shift+B toggle the active
workspace’s sidebar. Calendar, Chats, and Databases own their overview, chat
list, and connections panel. `uiStore.workspaceSidebars` remembers each
panel’s visibility. `components/layout/WorkspaceSidebar.tsx` keeps the mounted
panel at full width inside the animated frame. The vault sidebar has its own
width and visibility setting
and steps aside for those workspaces.

There is no `activeView` key for sheet, ink, deck, logic, image, PDF, or SVG — those
are reachable only as document tabs.

`views/deferredViews.ts` is the shared lazy registry for shell, grid panes and
root chat/print entry points. `components/layout/deferredView.tsx` keeps module
loaders stable and scopes Suspense/loading errors to each pane. A rejected
module load explains recovery without reloading the app or closing other
editors: browsers can cache failed module fetches, so reopening the app may be
needed after saving work elsewhere. Document identities and save-before-leave
gates remain owned by their existing shell/grid/session layers.
Root `SettingsModalHost` and `MathPlotModalHost` keep lightweight request
listeners mounted while their controls import. Settings retains requested tabs
through a delayed first load; the plot bus is shared by detached editor roots.
`deferredRootOverlays.tsx` defers vault management/unlock and live-debug controls.
Loading/error overlays use the shared Dialog and can be dismissed normally.

Icon query/grouping/completion lives in `nerdFontIconQuery.ts` without importing
glyph mappings. `useNerdFontIcons` loads the registry only for enabled pickers or
icon commands, and uses the current query after loading. `syntaxHighlighting.ts`
registers common grammars and defers the full uncommon-language catalog; generated
aliases preserve recognition without importing all grammars. Async preview
highlighting is sanitized, source/cancellation guarded and part of print readiness.
CodeMirror language catalogs still use their existing lazy parser loaders.

### Page-level views (`uiStore.activeView`)

| File               | Route key    | Provides                                                                                          | Key stores                                    |
| ------------------ | ------------ | ------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `NoteView.tsx`     | `'editor'`   | —                                                                                                 | vaultStore, editorStore, collabStore          |
| `GraphPage.tsx`    | `'graph'`    | —                                                                                                 | noteIndexStore, editorStore, uiStore          |
| `CanvasPage.tsx`   | `'canvas'`   | React Flow canvas board with planning nodes, presets, and inspector panels                        | vaultStore, editorStore, collabStore, uiStore |
| `KanbanPage.tsx`   | `'kanban'`   | KanbanContext                                                                                     | vaultStore, collabStore, kanbanStore          |
| `CalendarPage.tsx` | `'calendar'` | Calendar workspace with month/week/day/agenda navigation, drag-to-reschedule, and the item editor | calendarStore, collabStore, uiStore           |
| `GridView.tsx`     | `'grid'`     | —                                                                                                 | gridStore                                     |
| `SettingsPage.tsx` | (modal)      | —                                                                                                 | collabStore, uiStore                          |

### Document views (`editorStore` tab type)

| File                   | Tab type    | Provides                                                                                                                         | Key stores                                      |
| ---------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `SheetView.tsx`        | `'sheet'`   | `.sheet` workbook editor: virtualized grid, formula bar, worksheets, data tools, charts                                          | vaultStore, editorStore, uiStore, calendarStore |
| `InkView.tsx`          | `'ink'`     | `.ink` drawing editor: stroke capture, tool rail, layers, rich objects                                                           | vaultStore, editorStore, uiStore                |
| `DeckView.tsx`         | `'deck'`    | `.deck` presentation editor (slide rail, zoomable stage, object and in-place text editing, notes, design panel, master view)     | vaultStore, editorStore                         |
| `LogicDiagramView.tsx` | `'logic'`   | Logic/schematic editor plus circuit simulation runs and result plots                                                             | vaultStore, editorStore, uiStore                |
| `ImageView.tsx`        | `'image'`   | Raster image viewer/editor with additive overlays and permanent edits                                                            | vaultStore, editorStore, uiStore                |
| `SvgVectorView.tsx`    | `'image'`   | Chosen over `ImageView` when the path matches `/\.svg$/i` — vector scene editing                                                 | vaultStore, editorStore                         |
| `PdfView.tsx`          | `'pdf'`     | PDF reader with layout/zoom modes, bookmarks, highlights, bounded canvas allocation, and asynchronous bounded page-image caching | vaultStore, editorStore, uiStore                |
| `NotePrintView.tsx`    | (not a tab) | Print/export rendering surface for a note                                                                                        | vaultStore                                      |

### KanbanPage context shape

```ts
interface KanbanContext {
  board: KanbanBoard;
  updateBoard: (updater: (prev: KanbanBoard) => KanbanBoard) => void;
  knownUsers: KnownUser[];
  relativePath: string;
}
```

### Markdown page layouts

`NoteView` exposes an editable Pages mode without remounting CodeMirror.
`components/editor/noteEditorPagination.ts` owns layout-only page gap decorations;
`lib/notePageLayout.ts` supplies physical paper geometry and `store/notePageStore.ts`
persists page layout preferences. These do not change Markdown, save handling or
collaboration ownership.

`NotePrintView` takes an optional current-editor snapshot via `lib/notePdfExport.ts`.
`components/editor/PaginatedNotePreview.tsx` uses the shared Markdown renderer
to resolve vault images after parsing, waits for rendered assets and fonts,
then uses `lib/paginateNote.ts` to fragment the snapshot into numbered physical
sheets. Printing uses the prepared sheets after their image copies are ready
and requires an explicit action. Editable live-preview
and print typography can produce different page counts. See
[Markdown pagination](../plans/markdown-pagination.md) for implementation and
remaining native acceptance.

### NoteView autosave flow

```
keystroke → onChange → markDirty → 600ms debounce → tauriCommands.writeNote(expectedHash)
                                                          ↓ conflict? → ConflictDialog
manual save (Ctrl+S) → immediate write + createSnapshot
```

Native local filesystem mutations share `src-tauri/src/local_mutation.rs`.
It reserves canonical path scopes, including vault roots for multi-file/namespace
operations and absolute destinations for exports. Ancestor/descendant conflicts
serialize; disjoint vaults remain independent. All outer scopes are acquired
atomically; contained nested helpers are reentrant, but widening a nested scope
fails to avoid lock-order deadlocks. Older overlapping waiters take priority over
new writers. RAII guards release reservations on failure/unwind and cannot cross
threads or an await. Guards precede revision checks, directory creation and key
snapshots. Snapshot restores use the same validating atomic note writer. The
coordinator replaces the former note-only mutex registry; it does not lock out
external programs, roll back multi-file failures or provide a recovery journal.
See [external-writer policy](../plans/local-file-external-writer-recovery.md).

The workspace patches `tauri-plugin-updater` to the published 2.13.1 source in
`vendor/tauri-plugin-updater`, excluded from workspace membership. Only its Windows
ZIP dependency requirement changes to the patched ZIP 9 family. Provenance and
removal criteria live in its `UPSTREAM.md`; script tests verify retained upstream
file hashes and version alignment, and native ZIP tests cover malicious archive
extraction. Server Docker planner/builder stages copy the patch because Cargo
resolves the whole workspace even when building only `collab-server`.

Desktop tab/page/vault transitions pass through `lib/documentNavigation.ts`.
It flushes registered dirty controllers before unmounting their editors and
keeps navigation blocked after a failed/conflicting save; acknowledged native
offline queues permit the transition. This is not process-death draft recovery.
Normal desktop quit also passes this boundary through
`lib/useDesktopQuitGuard.ts`: `background_lifecycle.rs` emits a main-window quit
request and waits for `background_complete_quit` before stopping transports or
exiting. A readiness query catches requests sent during renderer startup. Failed
saves retain the window. `useLiveDocumentStatus` registers checkpoint barriers
with each controller; navigation waits for the current native offline CRDT
checkpoint after preparing gestures, without making a REST write. Hide-to-tray
stays immediate. Forced termination recovery and physical/server acknowledgement
acceptance remain outside this handshake.

`lib/ocrCache.ts` holds derived recognized/extracted text only in memory (64 entries,
8 MiB, 30-minute expiry). `lib/useOcrCacheLifecycle.ts` subscribes to vault/account
state at the App root, clears on close/lock/logout/membership loss and invalidates
in-flight cache writes. Legacy plaintext IndexedDB result storage is deleted;
installed model packs and saved OCR annotations have separate lifetimes.

Native event registration uses `lib/nativeSubscription.ts` where late promises
must clean themselves up after disposal.

Canvas registers a `beforeLeave` preparer through `documentStatusStore`: transient
React Flow gestures materialize into the controller before the navigation guard
collects dirty documents. `createExclusiveSaveRunner` returns a shared completion
promise covering the active and coalesced trailing save. Live canvas checkpoints
use the same serialization rule before navigation; `liveJsonDocument` can merge
local edits against their base into the latest remote JSON. Load errors leave the
source untouched and disable autosave.

Hosted revision conflicts include the authoritative server content and its
`theirVersion` token, fetched directly rather than through cache-first document
reads. Editors retain that token for explicit conflict resolution. Canvas only
rebases automatically once when the remote canvas equals its saved base (or
acknowledges an already-persisted identical edit). Server-merged content becomes
the save baseline and cached body, so acknowledging a revision does not falsely
acknowledge different submitted bytes. Edits made during a server-merged save
remain in the editor with both versions available for conflict review.

Canvas live-session ownership uses vault/path/permission scope, with current
render callbacks held separately. Local edits arriving during connection are
merged from their REST base into live JSON before adopting that state; callback
or vault-metadata identity changes do not reopen the session. The portable
`collab-live::content_matches` and `merge_external_content` policies compare
structured JSON values (including equivalent numeric forms), while note text
retains exact byte semantics. The server applies these policies to REST/live
reconciliation and suppresses formatting-only materialized revisions, after
checking the current revision marker.

`lib/useVaultNoteIndex.ts` centralizes shell index loading and file/replica event
refreshes. Scope includes hosted server identity; one active job coalesces later
requests, and disposed/stale generations cannot publish notes or loading status.
Native `state/note_index.rs` owns a single vault-tagged, generation-guarded index
of shared immutable text/metadata records and incremental reverse-link edges.
`commands/index.rs` applies path deltas, persists disposable per-note records under
`.collab/search/v1/` using vault encryption, and pages search without source-file
reads. Crypto transitions invalidate the index and enabling encryption purges the
plaintext cache under its shared root mutation lock. `commands/vault_jobs.rs`
bounds blocking listing/index/search work to two process-wide slots; index
progress events carry vault/request/processed ownership. `list_vault_paths` patches
known subtrees; unknown events reconcile fully. `vault:index-progress` feeds search
status. Quick-open keeps its bounded `search_notes` wrapper; the sidebar uses
`search_notes_page` (50 results, totals and next offset).

`lib/vaultTreeIndex.ts` caches derived file/path maps by immutable tree revision
and patches only changed ancestors. Asset resolution and `flattenVaultFiles` share
these indexes. Hosted manifest indexes cache ID/state-path lookups by files-array
identity. `components/vault/virtualTree.ts` derives iterative visible rows and a
fixed-height overscanned window, retaining an offscreen keyboard-focus row.
`lib/revisionReader.ts` bounds and deduplicates board attachment reads by revision,
prunes removed entries and skips obsolete queued reads. `noteSnippetStore` also
rejects stale scope/request completions. See [listing/search limits and validation](./vault-listing-performance.md).

Local document previews use one `.collab/previews/documents/*.entry` record in
`commands/files/sidecars.rs`: versioned framing, bounded JSON metadata, raw image
bytes and SHA-256 integrity trailer. `write_vault_bytes` encrypts when needed and
publishes the whole record by atomic staging/rename. Cache parse/decrypt/read
failure is a miss; source metadata and renderer version still gate reuse. Legacy
`.json`/`.bin` pairs are ignored on read. Disposable records, including legacy
pairs, are age/quota/orphan-collected only inside the verified canonical preview
namespace (256 MiB, 4,096 records, 30 days). Read sweeps are cadence-limited;
writes and managed rename/delete/trash also sweep. Authoritative annotations
retain their existing format and are outside GC.

`lib/ocr.ts` owns one serialized recognition queue (eight active/queued jobs),
including preprocessing and native fallback. Completed cache hits bypass the
queue; queued requests recheck results before recognizing. Worker initialization,
language changes and idle termination share queue ownership. Progress belongs to
the current worker/job, is cleared on completion/failure, and retired workers
cannot report into another pane. Only an empty queue schedules the three-minute
idle shutdown. The queue recovers after failures and rejects overload visibly.
`commands/ocr.rs` separately admits two native processes, caps inputs/outputs,
monitors temporary output files, kills/reaps on cancellation/timeout (60 seconds),
and streams one language installation at a time under an 80 MiB actual-byte cap.
Derived OCR results remain in the bounded memory-only cache. `lib/imageProcessing.ts`
and its worker own cancellable bounded pixel filters, transforms and encoding;
OCR preprocessing is downsampled to twelve million pixels. Privacy lifecycle
cleanup aborts recognition and prevents publishing results after vault/account changes.

`lib/sheet/formulaRequest.ts` constructs framework-free formula requests for
desktop, Android and deck snapshots. `formulaSession.ts` owns a unique runtime per
mounted workbook, one submitted evaluation and at most one latest trailing
request. Disposal discards pending inputs, waits for the active IPC response, then
releases once; it never submits again after disposal. Requests bind volatile
time at dispatch. `useSheetFormulaSession.ts` handles debounce, scoped result
publication and StrictMode-safe ownership. Last computed values remain while
recalculating the same workbook; scope changes hide them immediately. Removing
the last formula releases the runtime. Desktop/mobile adapters supply their own
IPC wrappers, timezone and 80/120 ms delays; Android and deck request builders no
longer import the desktop hook/UI store. Revisioned full seeds/deltas and changed outputs cross IPC; eviction requests
one bounded reseed. Superseding/disposal signals native cancellation before
waiting for release. The Rust registry stores independent per-runtime owners,
locks the map briefly, admits two evaluations and retains at most sixteen runtimes.
Manual recalculation and a sixty-second visible-document volatile timer share the
same scheduler. External cancellation reaches the engine budget watchdog.

Structured sheet/ink/deck/logic sessions opt into 100 ms serialization checkpoints
in `documentSessionController.ts`. Save, remote comparison and leave barriers flush
the newest immutable root. Logic geometry defers conversion/publication until the
gesture ends or a flush barrier. `immutableJson.ts` weakly reuses JSON projections;
validation and exact content/hash conflict semantics remain authoritative.
`immutableHistory.ts` budgets sheet undo/redo by shared-object estimates and steps.
`sheet/address.ts` caches structural indexes; conditional-format aggregates survive
unrelated viewport updates. `stableProjection.ts` and `incrementalMap.ts` keep
semantic circuit inputs and edge geometry stable across transient gestures.

`ink/sceneChanges.ts` carries weak changed-object hints into spatial/invalidation
updates, with conservative remote/reorder fallback. Canvas preview leases retire
payloads outside the nearby-card and estimated-byte budgets, including references
in node data. `deck/mediaCache.ts` shares demand-loaded native thumbnails across
mounted stage/rail/presenter consumers; last release retires work. Export/print
preparation separately reads originals. `exportTransport.ts` admits two workers
and transfers bounded UTF-8 snapshots and asset buffers to ink/PPTX workers.
`write_downloaded_bytes` accepts desktop raw binary IPC with a base64 UTF-8
absolute-destination header; native publication stages privately and atomically
persists under the canonical path mutation lock. Android keeps its platform export
adapter. See [budgets and acceptance](./structured-editors-history-export-performance.md).

`lib/previewScheduler.ts` owns account/vault/path/revision/variant-keyed preview
jobs (four active, 256 retained). Each consumer has an independent cancellable
lease; the last lease aborts native/PDF work and queued closures are removed.
Visible work is preferred with a background turn after four visible jobs. Canvas
text hydration, internal document, image, PDF and web preview consumers share
admission; lazy web prefetch has four producers and a 512-link pass limit.
`lib/mediaLifecycle.ts` clears scoped media on vault/key/account/disconnect changes.
`lib/revisionPreviewCache.ts` retains hosted SVGs by account/content hash/renderer
(64 entries/16 MiB). The Rust document renderer retains its bounded summaries.

`VaultClient.readAssetBytes` and `commands/media.rs` transport scoped raw buffers
through Tauri IPC, preserving encrypted reads, native hosted authentication and
connectivity-only replica fallback. Two native reads cap sources at 256 MiB;
one thumbnail decoder emits 640×480 PNGs with allocation/dimension limits and
EXIF orientation. `lib/imagePreview.ts` retains only bounded small thumbnails.
`commands/media_jobs.rs` tracks cancellation, including cancellation before
registration, for binary reads, previews, HTTP and OCR commands.

Local video and audio use the lazy `views/MediaView.tsx` document view and
`commands/playback.rs`. The native session registry starts a loopback HTTP
listener on demand and serves only opaque playback handles. A directory
capability confines file opens to the active plaintext vault. Range bodies
read up to 256 KiB at a time, with four concurrent reads globally. An 8 ms
per-source interval bounds read-ahead throughput while leaving headroom for
high-bitrate files and seeks. The AppShell keeps the two most recently viewed
media tabs mounted independently of the active document subtree. A hidden tab
pauses its decoder. Closing or evicting the player unloads it, with bounded
revision-scoped resume state. The renderer checks the native handle for
deletion, replacement or access loss. Native vault
close/switch and encryption transitions revoke active streams.
For an MP4 startup failure, a single retry can overlay embedded subtitle
track headers in the response. `commands/playback/mp4.rs` exposes supported
timed-text tracks as bounded WebVTT on demand, and can isolate one audio
track if the WebView omits track choices. The native scanner seeks past media
boxes, bounds header and sample reads, and preserves the original byte offsets.
Video controls (`views/MediaControls.tsx`) sit over the picture on a scrim in
a tab and in fullscreen; `useFullscreenMediaDock` hides them and the cursor
after 2.2 s of inactivity while video plays. In a tab, `useVideoBox` measures the
visible (letterboxed) picture so the control bar follows its width and bottom
edge; fullscreen keeps the bar across the screen. Speed, subtitles, caption file,
audio track and MP4 subtitle mode share one settings menu whose rows appear
only when there is a choice. Loading, buffering and errors render on the
picture, keyboard shortcuts (`?` lists them) work on the player surface, and
"Open externally" lives in the document top bar. Fullscreen uses the existing
Tauri window permissions without resizing the video. Ambiance samples four
colours at most once a second on playback updates, refreshes on load, seek and
pause, and crossfades gradients over one second. File-tree refreshes leave existing
playback sessions mounted. Native
revision and access checks still detect replacement and removal.
`commands/playback/audio_metadata.rs` reads audio tags within a fixed byte
budget and resolves matching LRC files and cover art relative to the vault
directory. The existing loopback session serves resized cover art. The
`AudioPlayerContent` view samples the cover once for ambiance and uses
`lib/mediaLyrics.ts` to synchronize timed lyrics with the media clock. The
audio layout is a now-playing column (cover, timeline, transport, secondary
controls) with a karaoke-style lyrics column beside it only when the track has
lyrics; manual scrolling pauses lyric auto-follow for three seconds.

Hosted media uses `commands/playback/hosted.rs` and the same loopback
listener. The native server session owns the credentials. A pinned revision
and fixed-size upstream requests bound each stream. Hosted account changes,
vault transitions and playback closure revoke the loopback handle. Explicit
offline media is cached inside the encrypted replica, bound to the account
and revision, and decrypted into bounded native memory after transport failure.
Permission and revision failures invalidate the hosted source. Hosted audio
passes a bounded, revision-pinned seek reader to the shared tag parser.
Matching lyrics and fallback folder artwork are resolved from the same folder
and fetched under their own revision pins. Offline audio parses embedded tags
from the verified copy.

A local playback stream checks the named path and file identity before each
bounded read. Read permits are released after each chunk so a paused WebView’s
old range response can stay open while the next seek reads. Explicit teardown
cancels all live bodies and drops the held file identity. A reopened player
sends its saved revision when asking for saved track selections.

The deferred `MediaLibraryView` reads the shared vault tree index and opens
regular editor tabs. `lib/mediaResume.ts` shares revision-checked resume state
between the player and library. The restart preference enables a bounded local
history scoped by vault and profile or hosted account. Active players save
checkpoints during playback and on seek, pause, window hide and desktop quit.
Visible small local raster thumbnails use the image preview scheduler. The
inspector uses a separate one-job queue
and revision-scoped derived cache. Its media handles have an 8 MiB lifetime
streaming budget, and closing the inspector releases the decoder and handle.

`lib/mediaQueue.ts` holds an active-vault queue and device-local saved
playlists. Queue playback opens regular editor tabs and advances only from an
active queue entry. The media player adjusts cues on its own WebVTT tracks
and persists offsets with the resume record. The native MP4 scanner reads a
bounded chapter list into the existing source metadata. The on-demand waveform
reads short local PCM WAV data through the authorized loopback source and
caches peaks by revision. Media Session targets the current player, and a
picture-in-picture video can occupy one retained pane until playback closes
or access ends.

The [Phase 0 media playback probe](../plans/media-playback-phase0.md) lives
under `src-tauri/examples/media_playback/`. The independent desktop executable
serves generated fixtures to the native WebView using loopback HTTP byte
ranges. It measures seek and track behavior separately from the app's asset IPC.

`lib/pdfResourceCache.ts` shares unchanged PDF loading resources (two idle
entries/64 MiB source bytes, reference counted), cleans idle documents and retires
unused workers after 30 seconds. Mounted consumers are not cache-evicted; PDF.js
internal heap is not an exact memory ceiling. `lib/pdfCanvasBudget.ts` caps live
backing canvases at 48 million aggregate pixels/six million per page. Continuous
visibility observation releases offscreen backing stores while preserving layout.
Page-image/text caches charge decoded pixel/blob/text costs (64 MiB/12 entries);
shared thumbnail output cache is 16 MiB/32 entries. Eviction/lifecycle cleanup
revokes object URLs and destroys resources. `views/pdfRenderQueue.ts` bounds and
cancels prioritized single-file raster work (one active/64 jobs). PDF view state
keeps local scroll/pan/page/zoom/layout independently of these disposable caches.
See [media limits and validation](./previews-pdf-images-ocr-performance.md).
`lib/pdfRuntime.ts` configures the legacy PDF.js API and matching worker once for
desktop views/previews and Android's rich viewer. Cache/hover-preview modules
import it only when decoding a PDF, so vault-picker/tree startup does not
evaluate PDF.js. The compatibility build remains; the duplicate normal API and
worker are removed. One worker asset does not mean only one live worker instance.
`scripts/report-desktop-bundle.mjs` measures the production manifest's static JS
graph and worker assets; `--assert-lazy` rejects eager view/PDF runtime entries
and duplicate PDF workers. Build with `vite build --manifest` before using it.
`pnpm build` now emits that manifest and enforces the full `--check-budgets` gate;
`pnpm bundle:check` validates existing output. Limits and required lazy entries
live in `docs/desktop/startup-bundle-budgets.json`; CI retains the measurement
report. CSS/fonts, OCR assets, largest chunks and packaged bytes are reported
separately from startup JS. See [startup performance](./startup-performance.md).
`prepare-font-assets.mjs` generates WOFF2-only mono/KaTeX styles without dropping
existing script/face coverage. `prepare-highlight-languages.mjs` generates the
light alias index. Both run before desktop dev/build and are checked in CI.
OCR preparation streams integrity hashes, skips identical copies and atomically
repairs corrupt assets; the build gate requires all core/English files. OCR stays
demand-loaded, with no new runtime download requirement.
`lib/useHostedAssetRevision.ts` observes cached manifest revisions for mounted
PDF/image source refresh, deferring reload while local overlays are dirty,
saving or conflicted. `webPreviewCache` bounds completed results to 128 with
success/error expiry; PDF preview raster and data URL caches are bounded too.

PDF viewer settings are separate from shared annotations: `views/pdfViewSession.ts`
keeps up to 128 identity-scoped settings records in memory and debounced
sessionStorage. Hosted annotations continue to exclude private viewer settings.
Native document writes use uniquely created sibling temporary files before
atomic replacement. External file-tree drops use visible row geometry from
`components/vault/nativeDropTarget.ts`; file rows target their containing folder.
File-tree hover/drop and Markdown editor insertion share
`lib/nativeDropCoordinates.ts`. The `native_drop_viewport` IPC returns native
WebView bounds without converting their units: GTK/WKWebView use logical units,
WebView2 uses physical pixels. Mapping those bounds to the CSS viewport includes
both display scaling and WebView zoom; dividing every event by devicePixelRatio
would shift Linux drop targets. Hover geometry is briefly cached/coalesced, while
enter and committed drops query fresh bounds. Disposal and vault changes discard
in-flight lookups, and unavailable geometry reports an error rather than guessing
an import destination. Both handlers subscribe to one native event source with
window fallback. This bridge requires an updated native desktop binary.
Tauri's `Webview::bounds()` API is desktop-only. The shared command keeps its IPC
name on Android/iOS but returns an unsupported error; its bounds query compiles
only under `cfg(desktop)`, preserving the desktop coordinate units.

Hosted replica synchronization is coalesced by server URL and vault ID in
`lib/vaultReplica.ts`. Reopening an existing replica reconciles/replays it instead
of reseeding it. Optimistic writes and metadata seeding preserve the explicit
offline-copy marker; download checkpoints advance after successful body refresh.
Partial initial downloads cannot be labelled ready. Native publication checks
for queued edits after network waits and defers to replay if edits arrived.
`lib/nativeReplicaSync.ts`, installed by AppShell, maps matching
`background:vault-synced` events to the manifest mutation channel used by mounted
document controllers and file lists. Zero-change syncs do not refresh views.

Hosted document refreshes skip optimistic drafts and reject responses after a
queued edit or a newer cached revision. Cached assets open before a background
manifest sync; PDF and image annotation caches open before their background
sidecar requests. Annotation refresh publishes changed sidecars through the
existing controller conflict policy and leaves queued sidecars intact. Native
and frontend publication checks are not a cross-process transaction; process
recovery and broader replica concurrency remain separate acceptance work.

---

## Components

Product-facing form controls come from `components/ui/`; do not render browser
or operating-system-native control chrome directly. If the shared set is
missing a control, add it there using the interaction and theming rules in
`docs/desktop/ui-guide.md`.

### Layout

| File                         | Purpose                                                                             | Key stores                       | shadcn used         |
| ---------------------------- | ----------------------------------------------------------------------------------- | -------------------------------- | ------------------- |
| `components/AppShell.tsx`    | Root shell: sidebar + tabbar + main area + statusbar                                | vaultStore, editorStore, uiStore | ResizablePanelGroup |
| `components/ActivityBar.tsx` | Leftmost icon strip, switches activeView/sidebarPanel                               | uiStore                          | Tooltip             |
| `components/Sidebar.tsx`     | Dynamic panel host (files/search/tags/collab)                                       | uiStore                          | Sheet               |
| `components/TabBar.tsx`      | Open tabs with dirty dot, drag-to-reorder                                           | editorStore, uiStore             | ContextMenu         |
| `components/StatusBar.tsx`   | Bottom bar: vault, file path, words, people, the sync center chip and notifications | vaultStore, collabStore          | —                   |

### Vault

| File                                       | Purpose                                                                                                                                                                                                                                                                                                           | Key stores                            | shadcn used                        |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ---------------------------------- |
| `components/vault/VaultPicker.tsx`         | Start screen: rail (Vaults, Chats, Databases, servers with status and details) beside up to six recent cards and one searchable list of local, hosted and offline-copy vaults; rows offer Make available offline and Download as ZIP where allowed, and show each hosted vault's offline status in its own column | vaultStore, serverStore, uiStore      | Button, Dialog, DropdownMenu       |
| `components/vault/launcher/`               | Start-screen parts: `vaultEntries.ts` (merge/filter/sort of vault and server entries), `LauncherRail`, `VaultlessWorkspace` (rail around chats/databases when no vault is open), `NewVaultDialog`, `ServerDetailsDialog`, `ServerStatus`                                                                          | vaultStore, serverStore               | Dialog, Button, Input              |
| `components/vault/VaultManagerModal.tsx`   | Vault manager (880 × 600): This vault (Overview, Members, Offline copy or Encryption) and All vaults (searchable list); password changes in dialogs                                                                                                                                                               | vaultStore, collabStore, uiStore      | Dialog, Tabs, Button, Input        |
| `components/vault/VaultUnlockModal.tsx`    | Unlock card for an encrypted vault on the start-screen backdrop; Back to all vaults                                                                                                                                                                                                                               | vaultStore                            | Dialog, Input, Button              |
| `components/vault/FileTree.tsx`            | Unified file/folder browser with multi-type filters; creation for notes, Canvas, Kanban, logic, sheets, drawings, and folders; rename/delete/trash; path previews; and contextual references                                                                                                                      | vaultStore, editorStore, uiStore      | DropdownMenu, ContextMenu, Tooltip |
| `components/vault/FileReferencesPanel.tsx` | Contextual file-details section that loads incoming note/kanban/canvas references only on explicit request, avoiding a vault-wide parse during ordinary file selection                                                                                                                                            | FileTree state, typed file references | —                                  |
| `components/vault/TrashPanel.tsx`          | Dedicated vault trash view for restore, purge, and purge-all flows                                                                                                                                                                                                                                                | vaultStore                            | Button, Dialog                     |
| `components/vault/SearchPanel.tsx`         | Full-text search across notes                                                                                                                                                                                                                                                                                     | noteIndexStore                        | Input                              |
| `components/vault/TagsPanel.tsx`           | Tag filter list from note metadata                                                                                                                                                                                                                                                                                | noteIndexStore                        | Badge                              |
| `components/vault/VaultDialogs.tsx`        | Create/rename/delete/trash confirmation dialogs plus rename/move preview and trash restore dialogs                                                                                                                                                                                                                | vaultStore, uiStore                   | Dialog, Input, Button              |

### Editor

| File                                                 | Purpose                                                                                                                                                                                                 | Key inputs                                                                        | shadcn/libs used        |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------- |
| `components/editor/MarkdownEditor.tsx`               | CodeMirror 6 wrapper                                                                                                                                                                                    | content, onChange, onSave, relativePath                                           | — (CodeMirror only)     |
| `components/editor/EditorToolbar.tsx`                | Format buttons, footnote/callout insertion, and note snippet management entry points                                                                                                                    | editorRef (MarkdownEditorHandle)                                                  | Tooltip, Button, Dialog |
| `components/editor/MarkdownPreview.tsx`              | Rendered markdown panel, including async Mermaid diagrams                                                                                                                                               | content, relativePath                                                             | — (markdown-it + hljs)  |
| `components/editor/livePreview.ts`                   | CodeMirror ViewPlugin for inline Markdown decorations and naturally sized code/Mermaid widgets                                                                                                          | —                                                                                 | —                       |
| `components/editor/colorPreview.ts`                  | Inline editor color preview plugin helpers for swatches, tinting, and match parsing                                                                                                                     | CodeMirror decorations, uiStore color formats                                     | —                       |
| `components/editor/indentationPlugins.ts`            | Editor indent visualization, ASCII ligature plugins, and Tab-key indentation helpers                                                                                                                    | CodeMirror decorations, indentation facets                                        | —                       |
| `components/editor/noteAuthoring.ts`                 | Shared note-authoring helpers for callout snippets, footnotes, references sections, and slash-trigger context detection                                                                                 | CodeMirror view/state helpers                                                     |
| `components/editor/slashCommands.ts`                 | Inline slash-command source for structural markdown inserts, vault-file links, and snippet-backed authoring actions                                                                                     | CodeMirror autocomplete, note snippets, vault file tree, editor insertion helpers |
| `components/editor/snippetEngine.ts`                 | Placeholder-aware snippet parser/session engine with Tab traversal and final cursor placement                                                                                                           | CodeMirror state, decorations, transactions                                       |
| `components/editor/mathBlockCommands.ts`             | Display-math-only CodeMirror commands for LaTeX snippets, adjacent-token wrapping, math-block selection, exact solver insertion, approximate solver insertion, and multi-variable solver chooser events | CodeMirror keymaps, snippetEngine, mathSolver                                     |
| `components/editor/mathSolver.ts`                    | Shared nerdamer-backed math evaluation and equation solving abstraction for editor math blocks                                                                                                          | nerdamer                                                                          |
| `components/editor/mathPlotSpec.ts`                  | Parser, defaults, normalization, and sampling helpers for `%plot2d` / `%plot3d` display-math directives                                                                                                 | nerdamer                                                                          |
| `components/editor/MathPlot2D.tsx`                   | SVG 2D math plot preview rendered beneath KaTeX display math                                                                                                                                            | d3, mathPlotSpec                                                                  |
| `components/editor/MathPlot3D.tsx`                   | Lazy-loaded WebGL 3D surface preview rendered beneath KaTeX display math                                                                                                                                | three, mathPlotSpec                                                               |
| `components/editor/markdownEditorViewConfig.ts`      | CodeMirror compartment setup, reconfigure effect builders, wiki autocomplete override, and editor-state construction helpers                                                                            | CodeMirror state/extensions, note index store                                     | —                       |
| `components/editor/markdownEditorTheme.ts`           | Shared Markdown editor theme and syntax highlight style builders used by the main editor and code-block dialog                                                                                          | CodeMirror theme/highlight extensions                                             | —                       |
| `components/editor/useMarkdownEditorIntegrations.ts` | Shared Markdown editor drop/import, native drag-drop bridge, and hover preview integration hook plus testable helper utilities                                                                          | React hooks, Tauri drag-drop events, vault import wrappers                        |
| `components/previews/MarkdownLinkPreviews.tsx`       | Shared Markdown hover state and web/file preview routing in edit and read modes                                                                                                                         | shared file/web preview components                                                |
| `components/pdf/PdfSendTargetDialog.tsx`             | Reusable choose-target dialog for sending PDF quotes and snapshots into notes or the current canvas                                                                                                     | Dialog, Button                                                                    |
| `components/editor/useMarkdownEditorHandle.ts`       | Shared Markdown editor imperative handle hook and editing helpers for wrap/line/snippet/range mutations                                                                                                 | React imperative handle, CodeMirror selection mutations                           |
| `components/editor/MarkdownEditorContextMenu.tsx`    | Shared Markdown editor context-menu component and clipboard/formatting helpers for cut/copy/paste/select-all and inline formatting actions                                                              | Context menu primitives, clipboard integration                                    |
| `components/editor/NoteSnippetsDialog.tsx`           | List-detail dialog for vault/app reusable note snippets with placeholder-aware markdown bodies                                                                                                          | Dialog, Button, Input, Select, Textarea                                           |

Performance Batch 6 ownership and budgets are documented in
[Markdown, Math And Graph Performance](./markdown-math-graph-performance.md).
`NoteView` checkpoints immutable editor `Text` snapshots; the document session's
`flushPendingChanges` hook materializes them at persistence/merge/retention boundaries.
`lib/previewBlocks.ts` reconciles sanitized preview DOM and retained resources.
`mathPlotSpec.ts` contains lightweight metadata parsing; `mathPlotSampling.ts` and
`mathSolver.ts` execute in `math.worker.ts` through `mathWorkerClient.ts` and
`lib/boundedWorkerPool.ts`. `useMathPlotSamples.ts` owns cancellable sampling/cache;
`plotLifecycle.ts` owns visibility, WebGL admission/pixel limits and invalidation.
`graph/graphData.ts` owns cached adjacency, while `graphLayout.worker.ts` owns D3
simulation/positions; `GraphView.tsx` keeps keyed SVG nodes and camera state.
Icon search uses a sliced posting-index build and bounded LRU in `lib/nerdFontIcons.ts`.

**MarkdownEditorHandle** (ref interface):

```ts
{ insertAround(before, after), insertLine(prefix), insertSnippet(text), insertFootnote() }
```

Document spot links carry a vault ID, relative file path and a PDF page, media
time, heading, slide ID or worksheet cell. Markdown and chat open them through
the current account's vault inventory. Each viewer applies the position once
its content is ready.

**CodeMirror extensions active:**

- `markdown({ base: markdownLanguage, extensions: GFM, codeLanguages: languages })`
- `syntaxHighlighting(defaultHighlightStyle, { fallback: true })`
- `livePreviewPlugin` (inline decorations)
- `indentationPlugins` (indent guides, ASCII arrow ligatures, custom Tab indentation)
- `markdownEditorViewConfig` (compartment setup, state creation, and hot-reconfigure helpers)
- `snippetEngine` (placeholder-aware snippet sessions with Tab traversal)
- `mathShortcutHint` (muted inline exact/approximate shortcut discovery while editing a writable math block)
- `mathBlockCommands` (pane/revision-owned solver choices and read-only-safe display-math shortcuts for LaTeX structures, `Ctrl+Enter` exact solver insertion, `Ctrl+Alt+Enter` approximation, and inline variable chooser events for ambiguous equations)
- `mathSolver` (shared Nerdamer 2 scalar/equation evaluation; equation solutions use typed solution sets)
- `textMerge` (three-way line edits from `diffArrays`; preserves disjoint edits and returns conflicts for overlapping changes)
- `mathPlotSpec` / `MathPlot2D` / `MathPlot3D` (`%plot2d`/`%plot3d` metadata parsing plus 2D SVG and lazy-loaded 3D WebGL plot panels beneath display math)
- `slashCommands` (inline `/` command menu for structure, vault-file links, callouts, footnotes, and note snippets)
- `noteAuthoring` (callout/footnote/reference insertion helpers)
- `markdownEditorTheme` (shared editor theme and highlight style builders)
- `useMarkdownEditorIntegrations` (drop/import wiring, native drag-drop bridge, and hover preview helpers)
- `useMarkdownEditorHandle` (imperative editor handle wiring and editing helpers)
- `MarkdownEditorContextMenu` (clipboard/context-menu rendering and formatting actions)
- `autocompletion` with wikilink `[[` override
- `history`, `bracketMatching`, `closeBrackets`, `indentOnInput`, `lineNumbers`
- Custom theme compartment (rebuilt on theme/font/fontSize change)

### Board layers and output

Desktop Kanban and Canvas use `components/boards/BoardLayer.tsx` to create a
sibling file or link an existing document of the same kind. The editor store
keeps the path taken in each tab and trims the trail when returning to an
ancestor. Navigation uses the regular document save guard. A Kanban card has
one optional child reference separate from attachments. The shared reference
walker updates it on request during moves and deletion. A canvas child is a
regular file node. Removing a card or unlinking a board keeps the child file.

The lazily loaded `BoardOutputDialog` takes a snapshot of the active layer and
uses the slide print host and searchable PDF writer. Kanban paginates active
cards in groups of up to three columns. Canvas fits the whole diagram to a
sheet and loads vault previews independently of the viewport. The same
canvas drawing code renders one level of detail inside a parent card. It never
follows nested links or loads web embeds for output.

### Kanban

| File                                                  | Purpose                                                                                                                                               | Props                                                        | Key stores                                                                    | shadcn used                                |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------- | ------------------------------------------ |
| `components/kanban/KanbanBoard.tsx`                   | Board + Calendar + Timeline tabs, archive panel                                                                                                       | —                                                            | KanbanContext                                                                 | —                                          |
| `components/kanban/KanbanColumn.tsx`                  | Column with sortable cards, column settings                                                                                                           | column: KanbanColumn                                         | KanbanContext                                                                 | DropdownMenu, Popover, Dialog              |
| `components/kanban/KanbanCard.tsx`                    | Card visual + sortable + context menu                                                                                                                 | card, columnId, isOverlay?                                   | KanbanContext, kanbanStore, uiStore                                           | ContextMenu, Dialog                        |
| `components/kanban/KanbanAutomationsDialog.tsx`       | Board automations as a list-detail dialog; each rule edited as a When / If / Then sentence, presets                                                   | —                                                            | —                                                                             | list-detail-dialog, Select                 |
| `components/kanban/CardDialog.tsx`                    | Full card editor modal                                                                                                                                | card, columnId, onClose                                      | KanbanContext, kanbanStore, collabStore, noteIndexStore, editorStore, uiStore | Dialog, Popover, Calendar, Command, Select |
| `components/kanban/useCardDialogDraftSession.ts`      | Shared CardDialog draft/session hook for draft restore, debounced board flush, and current-column tracking                                            | KanbanContext updater, kanbanStore draft state               | —                                                                             |
| `components/kanban/useCardDialogActions.ts`           | Shared CardDialog move/archive/done/delete actions hook plus move-tags prompt state and pure board-mutation helpers                                   | KanbanContext updater, kanbanStore draft state, kanban types | —                                                                             |
| `components/kanban/useCardDialogChecklistComments.ts` | Shared CardDialog checklist/comments hook for checklist mutations, comment creation/removal, linked-card title resolution, and derived progress state | KanbanContext board data, kanban draft patching              | —                                                                             |
| `components/kanban/CardDialogSidebar.tsx`             | Shared CardDialog sidebar/meta section for priority, dates, assignees, column selection, archive/restore, and delete confirmation UI                  | CardDialog draft/actions props                               | Popover, Calendar, Select                                                     |
| `components/kanban/CardDialogTagsAttachments.tsx`     | Shared CardDialog tags and attachments section for tag editing, suggested tags, and vault-file attachment picker/open/remove actions                  | CardDialog draft/actions props, vault file list              | Popover, Command                                                              |
| `components/kanban/CardDialogChecklistComments.tsx`   | Shared CardDialog checklist and comments section for checklist progress/items, linked-card subtasks, and comment thread/posting UI                    | CardDialog draft/actions props, board card list              | Popover, Command                                                              |
| `components/kanban/CardDialogMoveTagsPrompt.tsx`      | Shared CardDialog move-tags confirmation dialog for applying missing column default tags after a move                                                 | CardDialog prompt/action props                               | Dialog, Button                                                                |
| `components/kanban/CalendarView.tsx`                  | Month/week/day calendar of dated cards                                                                                                                | —                                                            | KanbanContext, uiStore                                                        | — (react-day-picker)                       |
| `components/kanban/TimelineView.tsx`                  | 90-day Gantt-style timeline with drag-to-reschedule                                                                                                   | —                                                            | KanbanContext, uiStore                                                        | —                                          |

**KanbanCard context menu actions:** Edit, Mark done/incomplete, Move to column, Duplicate, Archive/Restore, Delete

**CardDialog sidebar fields:** Priority, Start date, Due date, Assignees, Column (Select), Archive/Restore, Delete

**Archive behavior:** `card.archived = true` + `card.archivedColumnId = col.id`. Card stays in column `cards[]` but is filtered from board/timeline/calendar with `!card.archived`. Archive panel in KanbanBoard shows all archived cards grouped by original column with Restore button.

**Timeline click-to-edit:** `wasMovedRef` tracks pointer movement during drag. If `endDrag` fires with zero day-delta, opens CardDialog via `setOpenCard` instead of writing dates.

**Column sort fields:** `none | name | priority | createdAt | startDate | dueDate | assignees`

### Collaboration

| File                                                     | Purpose                                                                                                                     | Key stores                           |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| `components/collaboration/CollabProvider.tsx`            | Presence broadcasting, peer refresh, chat sync                                                                              | collabStore, vaultStore              |
| `components/collaboration/PresenceBar.tsx`               | Peer avatar row                                                                                                             | collabStore                          |
| `components/collaboration/PeerList.tsx`                  | People grouped by where they are: this document, elsewhere (open their document), offline, you                              | collabStore                          |
| `components/collaboration/ChatPanel.tsx`                 | Chat thread + input                                                                                                         | collabStore                          |
| `components/collaboration/activity/ActivityPanel.tsx`    | Unified collaboration activity feed                                                                                         | collabStore, vaultStore, editorStore |
| `components/collaboration/ConflictDialog.tsx`            | Merge conflict resolution (ours vs theirs)                                                                                  | collabStore                          |
| `components/collaboration/HistoryPanel.tsx`              | Version timeline grouped by day for the active note / kanban / canvas: Save version (named), compare, restore               | collabStore, vaultStore, editorStore |
| `components/collaboration/presence/FollowController.tsx` | Follow mode: opens each document the followed person opens; the "Following" bar                                             | collabStore, editorStore, uiStore    |
| `components/vault/ManagerServersTab.tsx`                 | Vault manager Servers page: known servers with status, sign-in, details, connect                                            | serverStore, vaultStore              |
| `components/layout/SidebarVaultHeader.tsx`               | 48 px vault header for every sidebar panel; vault menu with Vault manager and Close vault                                   | vaultStore, uiStore                  |
| `components/collaboration/CollabPanel.tsx`               | Sidebar collaboration panel: People / History switch and Open team chat with the unread total (`lib/useChatUnreadTotal.ts`) | collabStore                          |

### Graph

| File                                   | Purpose                                                                                                                                                         | Props                                                                               | libs used         |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ----------------- |
| `components/graph/GraphView.tsx`       | Keyed SVG note graph with worker layout                                                                                                                         | notes, onNodeClick                                                                  | d3, module worker |
| `views/LogicDiagramView.tsx`           | Digital logic and rotatable electronic schematic editor with reusable components, multi-terminal wiring, explicit wire-splitting junctions, and SVG note export | VaultClient document sessions, live JSON collaboration, React Flow geometry helpers |
| `components/logic/schematicSymbols.ts` | Canonical ANSI/IEEE and IEC/DIN schematic symbol definitions, rotation-aware dimensions, terminal coordinates, and SVG transforms                               | logic diagram types                                                                 |

### Grid

| File                                   | Purpose                               | Key stores | shadcn used |
| -------------------------------------- | ------------------------------------- | ---------- | ----------- |
| `components/grid/GridCell.tsx`         | Single cell rendering any view type   | gridStore  | —           |
| `components/grid/GridLayoutPicker.tsx` | Layout selector buttons               | gridStore  | Tooltip     |
| `components/grid/WorkspaceBar.tsx`     | Workspace tabs + new workspace        | gridStore  | ContextMenu |
| `components/grid/SplitDropZones.tsx`   | Edge drop zones for tab-drag-to-split | gridStore  | —           |

**Grid layout types:** `single | split-h | split-v | 2x2 | cols-3 | cols-4 | main-side | side-main`
**Grid cell content types:** `empty | note | graph | canvas | kanban | settings`

### Sheet

Backing logic lives in `src/lib/sheet/` (`document.ts`, `operations.ts`,
`dataTools.ts`, `formulaFunctions.ts`, `useSheetSession.ts`); components here
are presentation and dialogs only.

| File                                                | Purpose                                                                          | shadcn used             |
| --------------------------------------------------- | -------------------------------------------------------------------------------- | ----------------------- |
| `components/sheet/SheetGrid.tsx`                    | Virtualized workbook grid with selection, editing, fill, and resize interactions | —                       |
| `components/sheet/SheetFormulaBar.tsx`              | Formula input bound to the shared function registry                              | Input                   |
| `components/sheet/SheetFormulaIntellisense.tsx`     | Function/named-range suggestion overlay for the formula bar                      | —                       |
| `components/sheet/SheetFormattingToolbar.tsx`       | Cell formatting controls for alignment, fonts, borders, and number formats       | Button, Select, Popover |
| `components/sheet/SheetWorksheetBar.tsx`            | Worksheet tabs with rename/reorder/delete context actions                        | ContextMenu             |
| `components/sheet/SheetFilterPopover.tsx`           | Per-column filter builder                                                        | Select, Popover         |
| `components/sheet/SheetFindDialog.tsx`              | Find/replace across the workbook                                                 | Dialog                  |
| `components/sheet/SheetTableDialog.tsx`             | Structured table definition over a range                                         | Dialog                  |
| `components/sheet/SheetNamedRangeDialog.tsx`        | Named-range creation and management                                              | Dialog                  |
| `components/sheet/SheetValidationDialog.tsx`        | Cell data-validation rules                                                       | Dialog                  |
| `components/sheet/SheetConditionalFormatDialog.tsx` | Conditional formatting rules                                                     | Dialog                  |
| `components/sheet/SheetProtectionDialog.tsx`        | Range/worksheet protection settings                                              | Dialog                  |
| `components/sheet/SheetAnalysisDialog.tsx`          | Chart and analysis configuration (`SheetChart`, `SheetChartKind`)                | Dialog                  |
| `components/sheet/SheetLinksDialog.tsx`             | Collab references and note-embed links from sheet cells                          | Dialog                  |
| `components/sheet/SheetDataConnectionsDialog.tsx`   | Snapshot data-connection management                                              | Dialog                  |
| `components/sheet/SheetCsvExportDialog.tsx`         | CSV export options, including formula-injection protection                       | Dialog                  |
| `components/sheet/SheetConversionReportDialog.tsx`  | Honest `.xlsx`/`.csv` conversion report by severity                              | Dialog                  |

### Ink

Backing logic lives in `src/lib/ink/` (`document.ts`, `operations.ts`,
`renderer.ts`).

| File                                    | Purpose                                                                                                                                                          | shadcn used                           |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `components/ink/InkCanvas.tsx`          | Stroke capture and tiled rendering surface; owns bounded HiDPI backing stores, pointer arbitration (`InkContactArbiter`), barrel-button and eraser-end detection | —                                     |
| `components/ink/InkToolRail.tsx`        | Floating tool rail; related tools grouped behind one button with a menu (brushes, selection, shape, text, insert, measure, inspect)                              | FloatingBar, RailButton, DropdownMenu |
| `components/ink/InkSidePanel.tsx`       | Layers, object alignment, and property editing panel                                                                                                             | Button, Select, Tabs                  |
| `components/ink/InkRichObjectLayer.tsx` | Overlay layer for rich objects (text, equations, links) above the stroke scene                                                                                   | —                                     |
| `components/ink/InkTextDialog.tsx`      | Text-object entry dialog                                                                                                                                         | Dialog                                |
| `components/ink/InkExportDialog.tsx`    | Page/selection/region export options plus worker progress and cancellation                                                                                       | Dialog, Select                        |
| `components/ink/NewDrawingDialog.tsx`   | First-class New Drawing lifecycle: page mode, background pattern, template                                                                                       | Dialog, Select                        |
| `components/pdf/PdfInkOverlay.tsx`      | Rotation-safe anchored `InkCanvas` adapter for immutable PDF pages; empty overlays mount only when annotation mode starts                                        | —                                     |
| `components/pdf/PdfInkToolbar.tsx`      | PDF-appropriate shared pens, eraser, selection, shapes, arrows, and stamps                                                                                       | Button, DropdownMenu                  |
| `components/image/ImageInkOverlay.tsx`  | Source-coordinate shared ink adapter over immutable image assets; empty overlays mount only when annotation mode starts                                          | —                                     |

`lib/ink/tiles.ts` sizes cache tiles as a pyramid (`tileSizeForScale`): tiles
halve in ink units as zoom rises so every tile is painted at exact screen
resolution under the 512 px backing-store cap, and `InkCanvas` composites them
unscaled on whole device pixels. `lib/ink/stroke.ts` draws the centre line as
a quadratic B-spline through sample midpoints, so sparse fast-stroke samples
render as curves rather than corners; stored samples are unchanged.

`lib/ink/export.ts`, `exportPrepare.ts`, and `exportRuntime.ts` plan deterministic
SVG/PNG/multi-page PDF output and report missing image/font dependencies.
`exportClient.ts` runs the bounded renderer in `exportWorker.ts`. Note insertion
rewrites a stable vault SVG containing source page/region metadata;
`MarkdownPreview` uses that metadata to reopen the editable `.ink` source.
`lib/pdfAnnotations.ts` migrates PDF sidecars to the anchored annotation
container and maps PDF points to ink units. `lib/pdfAnnotatedExport.ts`
composites PDF pages, semantic annotations, and ink into a bounded flattened
copy while preserving the original bytes and editable sidecar. Hosted PDF ink
uses version polling plus the encrypted replica pending-operation queue rather
than entering the immutable PDF file's Yjs content room.
`lib/viewAnnotations.ts` owns the capability registry, generic anchored-surface
adapter, and legacy `ImageOverlayDocument` v1 migration. Image and future deck
review sidecars persist through `VaultClient` and the hosted/offline
`viewAnnotations` operation. See
[Anchored View Annotation Adapter](./anchored-view-annotations.md).

Phase 10 hardening adds a paginated semantic-object navigator and keyboard
placement/transforms in `InkSidePanel.tsx` and `InkCanvas.tsx`.
`lib/ink/accessibility.ts` provides bounded names and document reading order
without creating DOM nodes for every freehand stroke. `lib/ink/invalidation.ts`
compares structurally shared scenes and invalidates only the old/new tile bounds
for ordinary edits, falling back to a full repaint for page, background, or
paint-order changes. The platform, accessibility, resource, and soak gates are
in [Digital Ink Release Validation](../build/digital-ink-release-validation.md).

### Deck (Presentations)

Framework-free domain in `src/lib/deck/` with the schema in `src/types/deck.ts`;
see the [Phase 0 Contract](../plans/presentation-phase0-contract.md). Phase 1
made `.deck` an ordinary vault document (create, open, browse, save, sync,
conflicts, history, references); Phase 2 added the scene editor; Phase 3 added
rich text, placeholders, themes, templates, and the master and layout editor;
Phase 4 added images, tables, charts, linked documents, and slide exports;
Phase 5 added presenting and PDF, handout, image, and print output; Phase 6
added live hosted editing; Phase 7 replaced PowerPoint export with a
first-party writer; Phase 8 added the Android viewer/presenter and phone
remote; Phase 9 added authored transitions and bounded object-animation
timelines. Phase 10 added an independent accessibility reading order, semantic
slide companion, authoring audit, heterogeneous workload/recovery/CRDT soak
gates, and the presentation release-validation matrix. General-release
hardening Phase 2 made text boxes content-first on click, moved object builds
into a dedicated click-step animation tree with a larger PowerPoint-aligned
effect vocabulary, and added an account-scoped active-show heartbeat so the
Android app can offer phone control without first opening the deck.
Desktop presenter mode opens each audience surface under a unique Tauri label
and event namespace. It creates the hidden WebView at the selected monitor's
logical viewport size, maps it, then targets that output with Tauri's native
`setFullscreenOnMonitor` API. This avoids a stale initial WebView allocation
while leaving fullscreen placement to the platform; Wayland compositors own
placement, and the same native path avoids mixed-DPI coordinate conversion on
X11, Windows, and macOS. Generation checks close late audience opens after
mode, display, or component-lifecycle changes. Playback SVGs are sized through
the animation-scope wrapper rather than relying on their 1280×720 intrinsic
dimensions, so basic and audience presentation fill their fitted surface at
every display scale.

Presentation preferences are persisted in `uiStore`: default slide-show or
presenter mode, preferred audience display, automatic phone-control opt-in,
direct WebRTC control, and whether a same-account phone may start the currently
open deck. The presenter uses the shared themed Select for display choice so
WebKitGTK never delegates that popup to unthemed native control chrome.

Phone commands normally negotiate a WebRTC data channel through same-account
deck awareness. Cloudflare STUN supplies address discovery where WebKit hides
host candidates; it does not relay presentation traffic. The channel is
DTLS-encrypted and carries bounded navigation and laser messages; the numbered
awareness protocol remains the fallback. Motion laser samples are transient and
never enter the document.
Phone-initiated start requests target a specific desktop awareness client and
work only while that desktop has the deck open and has opted in.

Edits are reversible operations previewed on a scratch deck during a gesture and
committed once, as one undo step and one save. Text editing holds a draft in a
`TextSession`, writes it to the document on a short idle timer, and folds one
session's writes into a single undo step.

| File                                                         | Purpose                                                                                                             |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `views/DeckView.tsx`                                         | Editor shell: toolbar, shortcuts, clipboard, undo/redo (`InkHistory`), text sessions, design mode; `deckViewStates` |
| `components/deck/DeckTextEditor.tsx`                         | First-party `contenteditable` adapter: intercepts `beforeinput`/clipboard/IME, applies `richText.ts`, redraws       |
| `components/deck/textDom.ts`                                 | Draws a resolved body into the editor (text nodes only) and maps DOM selection points to text offsets               |
| `components/deck/DeckTextToolbar.tsx`                        | Font, size, styles, colour, alignment, lists and levels, spacing, links, autofit, reset to layout                   |
| `components/deck/DeckInspector.tsx`                          | Design panel: object, slide, transition, accessibility, theme, master, and layout settings                          |
| `components/deck/DeckAnimationPane.tsx`                      | Independent object-animation tree grouped by automatic entry and click step, with effect and timing controls        |
| `components/deck/DeckDesignRail.tsx`                         | Master view rail: masters and their layouts with usage counts; duplicate and delete layouts                         |
| `components/deck/DeckLinkDialog.tsx`                         | Link to a web address or a slide; only `http(s)` and `mailto` addresses (`lib/deck/links.ts`)                       |
| `components/deck/DeckObjectToolbar.tsx`                      | Fill, outline, arrowheads, shape, opacity, flip/rotate; image, table, chart, and linked-document actions            |
| `components/deck/DeckTableDialog.tsx`, `DeckChartDialog.tsx` | Insert a table (blank or from a workbook range); edit chart data and its linked `.sheet` range                      |
| `components/deck/DeckVaultPicker.tsx`                        | Pick a vault file (images, documents), or bring an image in from the computer                                       |
| `components/deck/DeckStage.tsx`                              | Zoom/pan stage: hit testing, marquee, move/resize/rotate/crop gestures, snap guides, grid, rulers                   |
| `components/deck/DeckSlideRail.tsx`                          | Virtualized slide thumbnails with sections, multi-select, drag reorder, context menu                                |
| `components/deck/DeckSlide.tsx`                              | One resolved slide as inline SVG (page fonts), DOMPurify-sanitized as a second guard                                |
| `components/deck/DeckPresenter.tsx`                          | Slide show and presenter view: animation builds, notes, native output targeting, and race-safe audience recovery    |
| `components/settings/SettingsPresentationSection.tsx`        | Persisted presentation defaults, audience display, phone control, direct transport, and remote-start opt-in         |
| `lib/deck/directRemote.ts`                                   | Same-LAN WebRTC offer/answer and bounded data-channel messages                                                      |
| `lib/deck/remote.ts`                                         | Phone remote control over awareness: show state, numbered commands, same-account opt-in (Android companion)         |
| `lib/deck/activePresentation.ts`                             | Best-effort active-show heartbeat and cleanup for app-wide Android discovery                                        |
| `components/deck/DeckPlaybackSurface.tsx`                    | One slide with transient animation/transition, ink, laser, blank, and end-screen layers; shared by all show windows |
| `components/deck/DeckAudienceWindow.tsx`                     | The second-display window (`?deck-audience`): draws frames it is sent, sends keys and clicks back                   |
| `components/deck/DeckExportDialog.tsx`, `useDeckExport.ts`   | Export and print settings; PDF, handouts, PNG/SVG through native dialogs, with progress and cancel                  |
| `components/deck/DeckPrintHost.tsx`                          | Prints output pages as vector SVG through the system print dialog                                                   |
| `lib/deck/operations.ts`                                     | Reversible slide, notes, and element operations returning `{ result, inverse }` patches; slide, layout, or master   |
| `lib/deck/design.ts`                                         | Theme, master, and layout edits; layout switching; placeholders, prompts' sources, and reset-to-layout              |
| `lib/deck/templates.ts`                                      | Built-in designs (theme, master, six layouts) as ordinary content; `applyTemplate` restyles an existing deck        |
| `lib/deck/richText.ts`                                       | Offset-addressed edits on stored rich text (insert, delete, split, format, links, levels), matching `liveText.ts`   |
| `lib/deck/textCommands.ts`                                   | Toolbar/shortcut commands over a selection or whole bodies, read against the resolved style                         |
| `lib/deck/textSession.ts`                                    | One in-place editing session: draft body, selection, typing format, local undo                                      |
| `lib/deck/fonts.ts`                                          | Font picker choices and installed-font detection, so the editor shows which fallback draws                          |
| `lib/deck/tables.ts`                                         | Table rows, columns, merged spans, cell text and fill, scaling with the frame, row growth, range → table            |
| `lib/deck/sheetSnapshot.ts`                                  | `.sheet` range references, one-time range reads, range → chart data keeping series identity                         |
| `lib/deck/images.ts`, `embeds.ts`                            | Image intake with limits and hashes; note previews, slide-export paths, and note Markdown                           |
| `lib/deck/vaultAssets.ts`                                    | Vault I/O: stable-path image writes (local overwrite, hosted replace) and explicit sheet snapshots                  |
| `lib/deck/transform.ts`                                      | Slide geometry, hit testing, move/resize/rotate/crop, snapping, align, distribute                                   |
| `lib/deck/clipboard.ts`, `insert.ts`                         | Element copy/paste payload; new text boxes, shapes, lines, images, tables, charts, and linked documents             |
| `lib/deck/document.ts`                                       | Create (from a template), parse with repair-and-report, newer-version read-only, migration                          |
| `lib/deck/useDeckSession.ts`                                 | Load/save through `VaultClient` and `DocumentSessionController`; joins the live room for hosted decks               |
| `lib/deck/assets.ts`                                         | Every image a deck draws, for inline data-URL loading                                                               |
| `lib/deck/units.ts`                                          | The only unit conversions: deck units (1/100 pt, exactly 127 EMU), px, pt, inches, rotation                         |
| `lib/deck/validate.ts`                                       | Trust boundary: limits (incl. hosted JSON-entry cap), geometry, links, asset paths, group cycles; serialization     |
| `lib/deck/resolve.ts`                                        | Shared scene resolver: inheritance, fields, links, groups, paint order; editor prompts; layout and master scenes    |
| `lib/deck/textLayout.ts`                                     | Text layout (wrap, CJK breaks with kinsoku, lists, alignment incl. justify, auto-fit) behind a `DeckTextMeasurer`   |
| `lib/deck/geometry.ts`, `svg.ts`                             | Preset shape outlines and deterministic SVG output of a resolved slide; `fitSlide` placement                        |
| `lib/deck/output.ts`, `exportPdf.ts`                         | Output pages (slides or handouts with notes) as SVG plus text layer and links; rasterize to PDF; slide images       |
| `lib/deck/pdf.ts`, `textLayer.ts`                            | PDF writer: raster pages with an invisible, extractable text layer and links; text runs placed as drawn             |
| `lib/deck/playback.ts`                                       | Playback state: navigation skipping hidden slides, keys, swipes, blanking, timer, temporary ink                     |
| `lib/deck/animation.ts`                                      | Compiles stored cues into automatic/click build steps and scoped transient CSS without changing scene geometry      |
| `lib/deck/accessibility.ts`                                  | Bounded semantic labels/reading order plus alt-text, contrast, and missing-font audit                               |
| `lib/deck/presentWindow.ts`                                  | Audience window on a second display over Tauri events; display list and choice; full screen                         |
| `lib/deck/liveText.ts`                                       | `Y.Text` encoding of one rich-text body (runs as attributes, paragraph ends, empty runs on `pempty`)                |
| `lib/deck/liveDeckDocument.ts`                               | Deck live codec: JSON ↔ shared types, minimal reconcile (text character diff), three-way text merge                 |
| `lib/deck/liveDeckSession.ts`                                | Joins a hosted deck's live room over the shared provider and offline replica                                        |
| `crates/collab-live/src/deck.rs`                             | Server deck codec: seed/replace, materialize with order repair; fixtures pin both directions                        |
| `lib/deck/pptx/exportDeckToPptx.ts`                          | First-party `.pptx` writer: package, masters, layouts, slides, notes, theme, sections, media, charts                |
| `lib/deck/pptx/ooxml/`                                       | OOXML parts: XML helpers, theme, DrawingML text, shapes/pictures/tables/groups, charts and workbooks                |
| `lib/deck/pptx/exportWorker.ts`, `exportClient.ts`           | Export in a worker with progress and cancel; the export report (`exportReport.ts`)                                  |
| `components/deck/DeckExportReportDialog.tsx`                 | What a PowerPoint export kept exactly and what it approximated, flattened, omitted, or missed                       |
| `lib/deck/fixture.ts`, `budgets.ts`                          | Deterministic fixture and scale decks; performance budgets                                                          |
| `crates/collab-documents/src/deck.rs`                        | Server-side `.deck` validation; `references.rs` collects/rewrites deck references                                   |

The Rust validator is tested against `crates/collab-documents/fixtures/deck-fixture.deck`,
which `src/lib/deck/sharedFixture.test.ts` keeps identical to the TypeScript fixture.
`tools/deck-text-probe.html` compares the text engine with a platform's own layout.

### Logic And Circuit

Pure helpers, not React components, except `CircuitSweepPlot`. Runtime job
contracts live in `src/types/circuitRuntime.ts`; job polling is shared with
Android via `src/lib/circuitJobRunner.ts`.

| File                                         | Purpose                                                                                   |
| -------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `components/logic/logicDiagramComponents.ts` | Component definitions and port metadata for diagram nodes                                 |
| `components/logic/LogicPickers.tsx`          | Insert template and Insert component pickers (picker template, snapshot or linked insert) |
| `components/logic/logicDiagramFlow.ts`       | Mapping between persisted logic documents and React Flow models                           |
| `components/logic/logicDiagramEvaluator.ts`  | Digital logic evaluation including clock configuration                                    |
| `components/logic/logicTruthTable.ts`        | Truth-table derivation from nodes and wires                                               |
| `components/logic/logicDiagramTemplates.ts`  | Built-in starter diagrams (`LogicDiagramTemplate`)                                        |
| `components/logic/schematicSymbols.ts`       | Schematic symbol geometry per `SchematicSymbolSet` and rotation                           |
| `components/logic/CircuitSweepPlot.tsx`      | Plot for DC-sweep and transient circuit results (+ `CircuitSweepPlot.css`)                |

### Calendar

The calendar workspace itself is `views/CalendarPage.tsx`; this folder holds
only the relations editor.

| File                                        | Purpose                                                        | shadcn used           |
| ------------------------------------------- | -------------------------------------------------------------- | --------------------- |
| `components/calendar/CalendarRelations.tsx` | Attendee, attachment, and response editing for a calendar item | Button, Input, Select |

### Notifications

| File                                              | Purpose                                                                                                                                | shadcn used                                                |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `components/ui/app-dialog.tsx`                    | The shared dialog shape: sizes s/m/l, header with tinted glyph, scrolling body, footer strip, choice cards                             | Dialog, RadioGroup                                         |
| `components/ui/confirm-dialog.tsx`                | `confirmAction()` and its host: the themed replacement for `window.confirm`                                                            | app-dialog, zustand                                        |
| `components/ui/form-dialog.tsx`                   | Templates 2–3: `FormDialog`, `FormField`, `FormRow`, `FormSection` and `PromptDialog`                                                  | app-dialog                                                 |
| `components/ui/list-detail-dialog.tsx`            | Template 4: `ListDetailDialog`, `ListDetailRow`, `DetailRow`, `useKeepSelection`                                                       | app-dialog                                                 |
| `components/ui/picker-dialog.tsx`                 | Template 5: `PickerDialog` and `PickerRow` (search, scopes, list or grid, preview, keyboard picking)                                   | app-dialog, Input                                          |
| `components/ui/export-dialog.tsx`                 | Template 6: `ExportDialog` with format cards, option rows and a summary                                                                | form-dialog, RadioGroup                                    |
| `components/ui/review-dialog.tsx`                 | Template 7: `ChangeReviewDialog`, `ReportDialog`, `ReviewList`, `ReviewChip`                                                           | app-dialog                                                 |
| `components/ui/popover-patterns.tsx`              | Pop-over shell and patterns: `PopoverPanel` parts, search picker parts, `DatePanel`, `PopoverForm`                                     | Popover, Command, Calendar                                 |
| `components/ui/date-panel.tsx`                    | Pop-over pattern B: `DatePanel` (quick picks, month, clear, time), kept apart so the calendar loads only with it                       | Calendar, date-fns                                         |
| `components/layout/SyncCenter.tsx`                | One status-bar chip and panel for vault sync, hosted calendars, the server connection and document conflicts (hooks in `layout/sync/`) | syncStore, calendarStore, serverStore, documentStatusStore |
| `components/layout/DocumentReconciler.tsx`        | `useDocumentReconciliation` and the side-by-side review dialog (keep mine / use theirs / keep both)                                    | documentSessionController                                  |
| `components/notifications/NotificationCenter.tsx` | Notifications grouped by day with kind filters, unread marks, Mark all read and hover actions                                          | Popover, Button, ScrollArea                                |

### Previews

`MarkdownLinkPreviews` and `useMarkdownLinkPreviews` share hover handling across
editor and reading mode. The hook
resolves only existing vault files via `lib/markdownLinkPreview.ts` and classifies
formats through the IO-free `lib/filePreviewType.ts`. The file-tree renderer
accepts an `anchorRect`, target and side/below placement; it delays reads by
180 ms and uses the existing native/server preview caches and queues. Moving
within one link does not restart the delay; leaving, scrolling, resizing or
switching vault/document clears the hover. Started reads retain the existing
ignore-stale-result behavior; native cancellation remains O41 work.

The persisted `hoverWebLinkPreviewsEnabled` key now controls both file and website
link hovers. `webPreviewsEnabled` still gates website fetches independently, so
vault-file previews work with web fetching disabled. Embedded images are unchanged.

| File                                                  | Purpose                                                              |
| ----------------------------------------------------- | -------------------------------------------------------------------- |
| `components/previews/FileTreeHoverPreviewPopover.tsx` | Shared delayed preview for file-tree entries and Markdown file links |
| `components/previews/MarkdownLinkPreviews.tsx`        | Markdown link hovers via shared file/web renderers                   |
| `components/previews/WebLinkPreviewPopover.tsx`       | Preview for external web links                                       |

### Other

| File                                                | Purpose                                                                                                                                                            | libs used                                                                    |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| `components/layout/DocumentTopBar.tsx`              | Shared 48 px document header (status / meta slots, `DocumentMoreMenu`), the folding `DocumentToolStrip`, and button/menu-button/group primitives                   | Button                                                                       |
| `components/layout/CanvasChrome.tsx`                | Floating canvas/viewer controls: `FloatingBar`, `FloatingSeparator`, `RailButton` and `ZoomPill`, shared by Logic, Canvas, Ink, Deck, SVG, PDF and Image           | Tooltip, DocumentTopBar primitives                                           |
| `components/CommandPalette.tsx`                     | Cmd+K command palette                                                                                                                                              | cmdk                                                                         |
| `components/canvas/CanvasPickerDialog.tsx`          | Search-and-select dialog for adding note/file cards to the canvas                                                                                                  | Dialog, Command                                                              |
| `components/canvas/CanvasNodeTypes.tsx`             | Render-only canvas node card components for content cards plus planning/diagram nodes, exported as the `nodeTypes` map                                             | @xyflow/react, Badge, Input, Select                                          |
| `components/canvas/CanvasEdgeTypes.tsx`             | Render-only canvas edge components with curved/orthogonal routing plus flow-edge conversion helpers and exported `edgeTypes` map                                   | @xyflow/react                                                                |
| `components/canvas/CanvasPreviewUtils.ts`           | Canvas preview-state helpers for preview keys, markdown/text cleanup, and web/file preview shaping                                                                 | Canvas types, web preview cache                                              |
| `components/canvas/CanvasEdgeInspector.tsx`         | Selected-connection inspector panel for label, routing, line style, animation, marker, and delete controls                                                         | Button, Checkbox, Input, Select                                              |
| `components/canvas/CanvasNodeInspector.tsx`         | Selected-node inspector for planning-node title, description, metadata, linked path, and swimlane orientation editing                                              | Button, Input, Select, Textarea                                              |
| `components/canvas/CanvasToolbar.tsx`               | Document top-bar controls for content cards, planning-node insertion, presets, zoom, and fit/reset helpers built on the shared `DocumentTopBar` control primitives | Button, DropdownMenu, DocumentTopBar tokens                                  |
| `components/canvas/useCanvasViewportControls.ts`    | Shared canvas viewport controls and keyboard shortcut hook for pan, zoom, fit, reset, picker toggles, and delete actions                                           | React hooks, React Flow viewport API                                         |
| `components/canvas/useCanvasNodeCommands.ts`        | Shared canvas node creation and drop/picker command hook for content cards, planning nodes, and starter presets                                                    | React hooks, React Flow positioning                                          |
| `components/canvas/canvasPlanning.ts`               | Shared planning-node labels, defaults, and starter-preset builders for the mixed diagramming canvas                                                                | Canvas types                                                                 |
| `components/canvas/useCanvasPreviews.ts`            | Shared canvas preview state and hydration hook for web/file/note previews, external preview requests, and preview reset behavior                                   | React hooks, preview queues, Tauri wrappers, web preview cache               |
| `components/canvas/useCanvasDocumentSession.ts`     | Shared canvas document/session hook for initial load, external reload, autosave scheduling, conflict handling, and snapshot creation                               | React hooks, watcher events, Tauri wrappers, document session state          |
| `components/canvas/CanvasFlowNodeUtils.ts`          | Shared mapping helpers between persisted canvas nodes and React Flow node models                                                                                   | Canvas types, preview helpers, UI store mode                                 |
| `components/image/ImageViewUtils.ts`                | Shared image-view geometry, file/output, crop, overlay label, and dirty-state helpers                                                                              | Image types                                                                  |
| `components/image/ImageAnnotationsPopover.tsx`      | Annotation list popover for selecting and removing additive image overlays                                                                                         | Popover, Button                                                              |
| `components/image/ImageAdditiveToolbar.tsx`         | Additive-mode image toolbar for tool selection, color/stroke/text controls, and bake/delete actions                                                                | Button, Input, Popover, Select                                               |
| `components/image/ImageAdditiveStage.tsx`           | Additive image stage rendering for raster preview, arrow/pen/text overlays, and interaction forwarding                                                             | Image types, utility helpers                                                 |
| `components/image/ImagePermanentStage.tsx`          | Permanent image preview/crop stage plus crop footer controls                                                                                                       | Button, crop helpers                                                         |
| `components/image/ImagePermanentToolbar.tsx`        | Permanent image editing toolbar for rotate/crop/resize/lock/reset/save controls                                                                                    | Button, Input                                                                |
| `components/image/useImageDocumentSession.ts`       | Shared image document/session hook for initial load, additive overlay autosave, dirty-state syncing, permanent preview rendering, and final image save flows       | React hooks, Tauri wrappers, toast                                           |
| `components/image/useImageInteractions.ts`          | Shared image interaction hook for keyboard shortcuts, additive drafting, crop dragging, and text/arrow move-resize interactions                                    | React hooks, image geometry helpers                                          |
| `lib/rendering.ts`                                  | Shared interactive-canvas device-scale and backing-store pixel-budget policy for PDF, image, and Ink surfaces                                                      | —                                                                            |
| `components/settings/SettingsModal.tsx`             | Settings modal wrapper with tabs and top-level composition for settings sections                                                                                   | Dialog                                                                       |
| `components/settings/settingsControls.tsx`          | Shared settings UI helpers for section labels, option rows, and pill selectors                                                                                     | —                                                                            |
| `components/settings/SettingsAppearanceSection.tsx` | Appearance tab section for theme, accent color, interface font, and interface font size controls                                                                   | Separator, shared settings controls                                          |
| `components/settings/SettingsEditorSection.tsx`     | Editor tab section for editor font, indentation, and inline color preview controls                                                                                 | Separator, shared settings controls                                          |
| `components/settings/SettingsGeneralSection.tsx`    | General tab section for startup, web preview, and file-operation settings                                                                                          | Separator, shared settings controls                                          |
| `components/settings/SettingsDisplaySection.tsx`    | Display tab section for interface scale and motion settings                                                                                                        | Separator, shared settings controls                                          |
| `components/settings/SettingsCanvasSection.tsx`     | Canvas tab section for default web-card mode and preview auto-load settings                                                                                        | Separator, shared settings controls                                          |
| `components/settings/SettingsInkSection.tsx`        | Ink tab section for the brush, color, width, eraser, snapping, and hold-to-straighten defaults used when a drawing editor opens                                    | Separator, shared settings controls                                          |
| `components/settings/SettingsCalendarSection.tsx`   | Calendar tab section for date format, week-start, time-format, and preview settings                                                                                | Separator, shared settings controls                                          |
| `components/settings/SettingsProfileSection.tsx`    | Profile tab section for collaborator identity, presence color preview, user ID, and save action                                                                    | Input, Button, Separator, shared settings controls                           |
| `components/settings/SettingsServerSection.tsx`     | Minimal hosted-server connection flow; persists only the server URL and delegates credentials to typed Tauri commands                                              | Input, Button, shared settings controls                                      |
| `components/command-bar/commandBarUtils.ts`         | Shared command-bar parsing and helper utilities for mode detection, file/tab/view mapping, tree flattening, and mode placeholders                                  | Command bar shell, vault file tree                                           |
| `components/command-bar/commandBarActions.tsx`      | Shared command-bar action registry and executors for view switching, document creation, settings shortcuts, and editor insertion tools                             | Tauri wrappers, editor toolbar action dispatcher, toast                      |
| `components/command-bar/CommandBarModeContent.tsx`  | Shared command-bar mode-rendering layer for search, math, tags, file filters, actions, insert snippets/icons, and mode hints                                       | Command primitives, mode helpers, action registry, Nerd Font/snippet helpers |
| `components/command-bar/useCommandBarShell.ts`      | Shared command-bar shell hook for open/input state, hotkeys, programmatic open, reset behavior, debounced search wiring, and render context construction           | React hooks, store selectors, Tauri search wrapper                           |
| `components/settings/AboutTab.tsx`                  | App version/info                                                                                                                                                   | —                                                                            |
| `components/ui/AppLogo.tsx`                         | SVG app icon                                                                                                                                                       | —                                                                            |

---

## Stores

### `vaultStore` (`src/store/vaultStore.ts`)

```ts
// State
vault: VaultMeta | null
isVaultLocked: boolean
fileTree: NoteFile[]
recentVaults: VaultMeta[]   // persisted local vaults
isLoading: boolean

// Actions
openVault(path) | openHostedVault(vault) | createVault(...) | unlockVault(password)
refreshFileTree() | closeVault() | loadRecentVaults() | removeRecentVault(path)
```

File-tree CRUD, trash, search, reference inspection, and version-history
read/restore flows operate through `createVaultClient(vault)` so the same UI can
select the local Tauri adapter or hosted HTTP adapter. Hosted snapshot deletion
and history clearing are intentionally hidden because hosted snapshots are immutable.

### `serverStore` (`src/store/serverStore.ts`)

```ts
// State
connections: Record<string, ServerConnection> // per-origin status and vault inventory
isLoading: boolean
error: string | null

// Actions
refreshAll() | restoreAllSessions() | connect(serverUrl, username, password)
reconnect(serverUrl) | reauthenticate(serverUrl, password) | disconnect(serverUrl)
loadHostedVaults(serverUrl)
```

`ServerConnectionStatus` also reports whether the current session explicitly
allows untrusted TLS certificates. Verification remains enabled by default and
the opt-in is reused for every request in that native server session.

Linux stores boot-scoped sign-ins in kernel keyutils. **Keep me signed in across
reboots** saves the hosted refresh token in Secret Service. Startup, focus,
background sync and replica access use prompt-free operations. If the desktop
keyring is locked, Collab retries after it becomes available. **Restore saved
session** in the sign-in dialog allows an interactive unlock. Only a missing or
server-rejected session opens the password flow from Sync Center.

Native callers serialize login, restore, rotation and logout per server. The
live session retains a rotated token if its keystore write fails, and retries
the write before the next exchange. Linux checks durable storage before spending
a token and uses keyutils for same-boot recovery if the keyring locks during the
request. Replica and chat keys require durable storage on creation. Existing
kernel-only keys migrate on access to an unlocked keyring.

### `editorStore` (`src/store/editorStore.ts`)

```ts
// State
openTabs: OpenTab[]         // { relativePath, title, isDirty, savedHash }
activeTabPath: string | null
forceReloadPath: string | null

// Actions
openTab(relativePath, title?) | closeTab(path) | setActiveTab(path)
markDirty(path) | markSaved(path, hash) | setSavedHash(path, hash)
updateTabTitle(path, title) | renameTab(oldPath, newPath)
reorderTabs(from, to) | setForceReloadPath(path)

// Device-local per-document view state, never written into the document
noteViewStates | sheetViewStates | inkViewStates | deckViewStates
setDeckViewState(path, { slideId, zoom, slideRailOpen, notesOpen, selectedElementIds, inspectorOpen })
```

### `uiStore` (`src/store/uiStore.ts`)

```ts
// State (persisted except modal states)
activeView: 'editor' | 'graph' | 'canvas' | 'kanban' | 'calendar' | 'grid'
sidebarPanel: 'files' | 'search' | 'tags' | 'collab'
sidebarWidth: number        // px, min 160, max 400
isSidebarOpen: boolean
isSettingsOpen: boolean
isVaultManagerOpen: boolean
theme: 'dark' | 'midnight' | 'warm' | 'light'
accentColor: 'violet' | 'blue' | 'emerald' | 'rose' | 'orange' | 'cyan'
editorFont: 'geist' | 'inter' | 'serif' | 'mono'
fontSize: number            // px
scale: number               // UI zoom
dateFormat: DateFormat
weekStart: 0 | 1            // 0=Sunday, 1=Monday
timeFormat: system | 12-hour | 24-hour
confirmDelete: boolean
inkDefaultBrushKind: InkBrushKind
inkDefaultColor: string
inkDefaultWidth: number
inkDefaultEraserMode: 'stroke' | 'segment' | 'object'
inkDefaultEraserRadius: number
inkDefaultSnapToGrid: boolean
inkDefaultHoldToStraighten: boolean

// Helper
formatDate(date, format): string
```

### `noteIndexStore` (`src/store/noteIndexStore.ts`)

```ts
notes: NoteMetadata[]
isIndexing: boolean
setNotes(notes) | updateNote(meta) | removeNote(path) | setIndexing(bool)
```

### `noteSnippetStore` (`src/store/noteSnippetStore.ts`)

```ts
snippets: NoteSnippet[]
isLoading: boolean

loadSnippets(vaultPath) | saveSnippet(vaultPath, draft) | deleteSnippet(vaultPath, scope, snippetId)
```

### `collabStore` (`src/store/collabStore.ts`)

```ts
myUserId: string            // persisted in localStorage
myUserName: string          // persisted in localStorage
myUserColor: string
peers: PresenceEntry[]
conflicts: ConflictInfo[]
chatMessages: ChatMessage[]
activityEvents: ActivityEvent[]

setPeers | addConflict | dismissConflict | setMyProfile
setChatMessages | appendChatMessage | setActivityEvents | appendActivityEvent
```

### `gridStore` (`src/store/gridStore.ts`)

```ts
workspaces: GridWorkspace[] // { id, name, layout, cells[] }
activeWorkspaceId: string

createWorkspace | deleteWorkspace | renameWorkspace | setActiveWorkspace
setLayout(wsId, layout) | setCellContent(wsId, cellIdx, content)
swapCells | reorderCells | clearCell | activateSplit
```

Grid store operations that can unmount/remount a document use
`runDocumentNavigation`; deferred changes retain their originating workspace.
GridCell keys its editor subtree by vault/server, type and path. Responsive grid
fallback waits for saves before removing panes. Document status registrations
have per-pane owners while retaining the path-based status projection for UI;
navigation collects every mounted controller, including duplicate-file panes.
Native `commands/files.rs` uses weakly retained per-path locks around each note
compare/merge/publish operation. Canonical parent directories share locks across
path aliases. These are process-local locks, not an external-editor protocol.

### `kanbanStore` (`src/store/kanbanStore.ts`)

```ts
boardPath: string | null
cardId: string | null
columnId: string | null
draft: KanbanCard | null    // in-progress edit, survives view switches

setEditing(boardPath, cardId, columnId, draft)
updateDraft(draft) | clearEditing()
```

### `updateStore` (`src/store/updateStore.ts`)

```ts
status: 'idle' | 'checking' | 'available' | 'up_to_date' | 'downloading' | 'installing' | 'error'
updateInfo: UpdateInfo | null
downloadProgress: number    // 0–100
downloadedBytes | totalBytes | downloadSpeed: number
error: string | null
lastChecked: number | null

checkForUpdate() | startDownload() | reset()
```

### `calendarStore` (`src/store/calendarStore.ts`)

```ts
profileId: string | null
calendars: CalendarDefinition[]
subscriptions: CalendarSubscription[]
sourceItems | items: CalendarItem[]   // sourceItems = unmirrored, items = projected
visibleCalendarIds: string[]
range: { from, to, includeUnscheduledTasks? } | null
loading | saving | syncing: boolean
syncResults: CalendarOriginSyncResult[]
syncProgress: Record<string, CalendarSyncProgress>
conflicts: CalendarOperationFailure[]
mirrorGroups | mirrorConflicts | mirrorStatuses | mirrorProgress   // cross-location mirroring
error: string | null

initialize(profileId) | loadRange(from, to, includeUnscheduledTasks?)
syncHosted(origins) | retryConflict(id) | discardConflict(id) | removeHostedCache(origin)
refreshSubscription(id) | refreshSubscriptions(staleAfterMs?) | deleteSubscription(id)
listCalendarItems(calendarId) | importItems(calendarId, items) | searchItems(query, limit?)
setCalendarVisible(calendarId, visible)
```

### `syncStore` (`src/store/syncStore.ts`)

Hosted-vault offline replica state behind the status-bar indicator. Types come
from `src/lib/vaultReplica.ts`.

```ts
SyncRollup = 'synced' | 'syncing' | 'pending' | 'conflicts'   // what the indicator renders

vaultKey: string | null
status: SyncStatus
lastSyncedAt | offlineAvailableAt: string | null
pending: PendingOperation[]
failed: PendingOperationRecovery[]     // conflicts needing user resolution
access: VaultAccessState
isSyncing: boolean

refresh(vault) | syncNow(vault) | retry(vault, operationId) | discard(vault, operationId)
removeReplica(vault) | syncAllForServer(serverUrl)
refreshOfflineCopiesForServer(serverUrl, vaults) | clear()
```

### `syncTransferStore` (`src/store/syncTransferStore.ts`)

Progress rows for in-flight transfers; purely presentational, fed by `syncStore`.

```ts
SyncTransferDirection = 'upload' | 'download' | 'sync'
SyncTransferStatus    = 'active' | 'completed' | 'failed'
SyncTransfer  { id, vaultId, vaultName, direction, label, detail,
                completed, total, status, error, startedAt, updatedAt }

transfers: SyncTransfer[]
begin(transfer) → id | update(id, patch) | complete(id, label?) | fail(id, error)
clearFinished() | reset()
```

### `documentStatusStore` (`src/store/documentStatusStore.ts`)

Central registry so the shared status surface can render conflict/reconciliation
UI for whichever document is active. Type parameters are **erased at the store
boundary** — the surface treats documents opaquely.

```ts
RegisteredDocumentStatus {
  status: DocumentStatus
  controller?: DocumentSessionController<unknown>   // full reconciliation review
  snapshot?: DocumentSessionSnapshot<unknown>
  onSaveAsNew?: (localContent) => Promise<void>
  readOnly?: boolean
  onLoadRemote?: () => void
  onKeepLocal?: () => void
}

statuses: Record<string, RegisteredDocumentStatus>   // keyed by relativePath
setDocumentStatus(relativePath, status) | clearDocumentStatus(relativePath)
```

Registrants that supply only `status`/`onLoadRemote`/`onKeepLocal` still render
as a plain pill.

---

## Types

### `src/types/vault.ts`

```ts
VaultMeta       local | hosted discriminated metadata; missing kind means local
NoteFile        { relativePath, name, extension, modifiedAt, size, isFolder, children? }
NoteContent     { content, hash, modifiedAt }
WriteResult     { hash, conflict?: ConflictInfo }
RestoreConflictInfo { existingRelativePath, suggestedRelativePath }
TrashEntry      { id, originalRelativePath, deletedAt, deletedByUserId?, deletedByUserName?, itemKind, extension?, size, rootName, restoreConflict? }
PathChangePreview { oldRelativePath, newRelativePath, itemKind, operation, nestedItemCount, affectedReferencePaths[], blockedReason? }
ConflictInfo    { ourContent, theirContent, relativePath }
MemberRole      = 'viewer' | 'editor' | 'admin'
VaultMember     { userId, userName, role }
VaultConfig     { id, name, knownUsers: KnownUser[], owner?, members: VaultMember[], isEncrypted? }
KnownUser       { userId, userName, userColor, lastSeen }
```

### `src/types/note.ts`

```ts
Frontmatter     { title?, tags?, created?, modified?, assignee?, status?, [key: string]: any }
NoteMetadata    { relativePath, title, tags[], wikilinksOut[], modifiedAt, wordCount, hash }
SearchResult    { relativePath, title, excerpt, score, matchType }
```

### `src/types/noteSnippet.ts`

```ts
NoteSnippetScope = 'vault' | 'app'
NoteSnippet      { id, name, description?, scope, category?, body, updatedAt }
NoteSnippetDraft { id?, name, description?, scope, category?, body }
```

### `src/types/canvas.ts`

```ts
CanvasNode      note | file | text | web | process | decision | terminator | document | milestone | actor | group | swimlane | junction | crossing
PlanningMeta    { status?, priority?, ownerLabel?, dueDate?, milestoneLabel?, tags? }
CanvasEdge      { id, source, target, label?, routingStyle?, lineStyle?, animated?, markerStart?, markerEnd? }
CanvasData      { nodes[], edges[], viewport: { x, y, zoom } }
```

### `src/types/pdf.ts`

```ts
PdfHighlightRect { left, top, width, height }
PdfBookmark      { id, page, label?, createdAt, updatedAt }
PdfHighlight     { id, page, text, rects[], color?, note?, createdAt, updatedAt }
PdfViewerState   { lastPage?, lastZoomMode?, lastZoom?, lastLayoutMode?, lastRotation? }
PdfSidecarState  { schemaVersion?, bookmarks[], highlights[], textAnnotations[], pageComments[], ink?, viewerState? }
```

### `src/types/collab.ts`

```ts
PresenceEntry   { userId, userName, userColor, activeFile, cursorLine, lastSeen, appVersion, status?, transportKind?, sessionMode?, awareness? }
ChatMessage     { id, userId, userName, userColor, content, timestamp }
ActivityEvent   { id, eventType, timestamp, actorId?, actorName?, relativePath?, targetUserId?, targetUserName?, targetRole?, message?, transportKind?, sessionMode? }
SnapshotMeta    { id, relativePath, authorId, authorName, timestamp, hash, label? }
```

### `src/types/kanban.ts`

```ts
KanbanComment   { id, userId, userName, userColor, content, timestamp }
ChecklistItem   { id, text, checked, cardRef? }
KanbanCard      { id, title, description?, relativePath?, childBoardPath?, assignees[], tags[],
                  startDate?, dueDate?, createdAt?, priority?, comments[],
                  checklist[], isDone?, archived?, archivedColumnId? }
ColumnSortField = 'none' | 'name' | 'priority' | 'createdAt' | 'startDate' | 'dueDate' | 'assignees'
KanbanColumn    { id, title, color?, autoComplete?, sort?, hideFromTimeline?,
                  isDoneDestination?, defaultTags?, cards[] }
KanbanBoard     { columns[] }
```

### `src/types/image.ts`

```ts
ImageOverlayTool  | ImageLineStyle
NormalizedPoint       { x, y }              // 0–1, resolution-independent
ImageTextOverlay | ImageArrowOverlay | ImagePenOverlay
ImageOverlayItem      = union of the three above
ImageOverlayDocument  legacy v1 input migrated into InkAnnotationDocument
ImageCropRect | PermanentImageEdits         // destructive edits, not overlays
```

### `src/types/sheet.ts`

Workbook document model (391 lines). Ids are branded string aliases.

```ts
SheetValueType | SheetErrorCode
SheetRowId | SheetColumnId | SheetWorksheetId | SheetStyleId | SheetCellKey
SheetRow | SheetColumn | SheetCell | SheetCellAttachment | SheetRange
SheetHorizontalAlign | SheetVerticalAlign | SheetBorderStyle
SheetBorderSide | SheetBorders | SheetStyle
```

### `src/types/sheetFormula.ts`

Boundary contract for the native formula engine — request/response only, no
evaluation logic.

```ts
SheetFormulaComputedValue | SheetFormulaValueMap
SheetFormulaCellInput | SheetFormulaWorksheetInput
SheetFormulaEvaluationRequest → SheetFormulaEvaluationResponse { SheetFormulaComputedCell[] }
```

### `src/types/sheetConversion.ts`

Bounded `.xlsx`/`.csv` import/export. External formats are **conversion targets,
not live document models** — see [`.sheet` Conversion Support Matrix](./sheet-conversion.md).

```ts
SheetConversionSeverity | SheetConversionNote | SheetConversionReport
SheetExportFormat | SheetImportOptions | SheetImportResult
SheetExportRange | SheetExportComputedValue | SheetExportOptions | SheetExportResult
```

### `src/types/ink.ts`

```ts
InkPageMode | InkBackgroundPattern | InkPageBackground | InkLayer
InkSampleChannels | InkSample          // frozen Phase 0 input contract
InkBrushKind | InkDashStyle | InkBrushParameters | InkBrushPreset
InkBounds | InkTransform | InkObjectLink
InkStroke | InkShape | InkConnector     // all extend InkObjectBase
InkShapeKind | InkArrowhead
```

### `src/types/logicDiagram.ts`

Covers both the digital logic editor and the electrical/schematic model (564 lines).

```ts
LogicDiagramMode | SchematicRotation | SchematicSymbolSet
LogicGateKind | ElectronicComponentKind | LogicNodeKind
LogicComponentInstanceMode | LogicComponentPortDirection
LogicComponentPort | LogicComponentDefinition | LogicClockConfig
SchematicElectricalParameters
LogicCircuitProbeKind | LogicCircuitProbe
LogicDcSweepConfig | LogicSourceWaveform | LogicTransientConfig | LogicSimulationConfig
```

Job/result contracts for actually running a simulation live separately in
`src/types/circuitRuntime.ts`.

### `src/types/calendar.ts`

Largest type module (957 lines); mirrors the `collab-calendar` crate model.

```ts
CalendarItemKind | CalendarAvailability
CalendarTaskPriority | CalendarTaskStatus
CalendarAttendanceResponse | CalendarAttendeeRole | CalendarAttendee
CalendarLocation | CalendarEventLocation | CalendarTimeValue
CalendarRecurrence | CalendarReminder
CalendarReminderScheduleEntry | CalendarReminderScheduler
CalendarAttachment | CalendarSourceBinding
CalendarEvent | CalendarTask           // both extend CalendarItemBase
```

### `src/types/notification.ts`

```ts
NotificationCategory | NotificationKind | NotificationChannel
NotificationPrivacyLevel | NotificationPriority | NotificationDestination
NotificationAction | NotificationEnvelope
NotificationState | NotificationRecord
NotificationReconciliationRequest → NotificationReconcileResult
NotificationActionToken | ConsumedNotificationAction
NotificationPermissionStatus | NotificationPresentation
NotificationForegroundContext → ForegroundNotificationDecision
```

The shared runtime contract lives in `src/lib/notificationContract.ts`.

### `src/types/widget.ts`

Android launcher widgets; the native side is `src-tauri/src/widgets.rs`.

```ts
WidgetKind | WidgetEntryKind | WidgetPrivacy
WidgetCaptureAction | WidgetTaskSource | WidgetTaskDue | WidgetTaskCompletion
WidgetDisplayOptions | WidgetActionOptions | WidgetTaskOptions
WidgetCaptureOptions | WidgetShortcutOptions | WidgetPinnedTarget
WidgetSyncState | WidgetSyncSummary | WidgetSyncAccount
WidgetConfiguration | WidgetAppearanceSnapshot
```

### `src/types/svg.ts`

Vector scene model behind `SvgVectorView`.

```ts
SvgPrimitiveType | SvgEditableType
SvgStyle | SvgRect | SvgNode | SvgSlot | SvgScene
```

### `src/types/template.ts`

```ts
TemplateSource          // built-in | vault | app
KanbanTemplate | KanbanFilterPreset | KanbanAutomationPreset
LogicComponentTemplate
```

---

## IPC Commands

All commands in `src/lib/tauri.ts → tauriCommands`. Rust handlers in `src-tauri/src/commands/`.

Shared local/hosted file and document operations go through
`src/lib/vaultClient.ts`. Construct clients with `createVaultClient`; use its
optional callable runtime capabilities for mode-specific behavior such as
filesystem watching, local encryption, external asset import, local archive
export, and authenticated hosted assets.

Circuit job contracts live in the pure `src/types/circuitRuntime.ts` module.
Desktop and Android both use `src/lib/circuitJobRunner.ts` for staged native-job
polling and `src/lib/circuitErrorText.ts` for structured diagnostics; platform
modules only provide typed Tauri command adapters and presentation.

### Vault

```
openVault(path)                                             → VaultMeta
createVault(path, name, ownerUserId?, ownerUserName?, ownerUserColor?)  → VaultMeta
getRecentVaults()                                          → VaultMeta[]
removeRecentVault(path)                                    → void
renameVault(vaultPath, newName)                            → VaultMeta
exportVault(vaultPath, destPath)                           → void
showOpenVaultDialog()                                      → string | null
showSaveDialog(defaultName)                                → string | null
```

### Encryption

```
unlockVault(vaultPath, password)                           → void
enableVaultEncryption(vaultPath, password)                 → void
disableVaultEncryption(vaultPath, password)                → void
changeVaultPassword(vaultPath, oldPassword, newPassword)   → void
```

### Files

```
listVaultFiles(vaultPath)                                  → NoteFile[]
readNote(vaultPath, relativePath)                          → NoteContent
writeNote(vaultPath, relativePath, content, expectedHash?) → WriteResult
createNote(vaultPath, relativePath)                        → NoteFile
moveNoteToTrash(vaultPath, relativePath, deletedByUserId?, deletedByUserName?) → TrashEntry
listTrashEntries(vaultPath)                                → TrashEntry[]
restoreTrashedItem(vaultPath, entryId, targetRelativePath?) → string
purgeTrashedItem(vaultPath, entryId, removeReferences?)    → void
purgeAllTrash(vaultPath)                                   → void
deleteNote(vaultPath, relativePath, removeReferences?)     → void
previewRenameMove(vaultPath, oldPath, newPath)             → PathChangePreview
renameNote(vaultPath, oldPath, newPath)                    → void
createFolder(vaultPath, relativePath)                      → void
readPdfSidecarState(vaultPath, pdfRelativePath)            → PdfSidecarState
writePdfSidecarState(vaultPath, pdfRelativePath, state)    → void
```

### Templates / Snippets

```
listKanbanTemplates(vaultPath?)                            → KanbanTemplate[]
saveKanbanTemplate(vaultPath, template)                    → KanbanTemplate
deleteKanbanTemplate(vaultPath, scope, templateId)         → void
listNoteSnippets(vaultPath?)                               → NoteSnippet[]
saveNoteSnippet(vaultPath, snippet)                        → NoteSnippet
deleteNoteSnippet(vaultPath, scope, snippetId)             → void
```

### Index

```
buildNoteIndex(vaultPath, force?)                          → NoteMetadata[]
getBacklinks(vaultPath, relativePath)                      → string[]
searchNotes(vaultPath, query)                              → SearchResult[] (bounded quick-open)
searchNotesPage(vaultPath, query, offset, limit)            → SearchPage
updateNoteIndex(vaultPath, paths)                          → NoteIndexDelta
listVaultPaths(vaultPath, paths)                           → {relativePath, node | null}[]
```

### Watcher

```
watchVault(vaultPath)                                      → void  (emits: vault:file-created/deleted/renamed/modified)
unwatchVault()                                             → void
```

### UI

```
setUiZoom(zoom)                                            → void
isAppImage()                                               → boolean
```

### Update

```
checkForUpdate()                                           → UpdateInfo
downloadAndInstall()                                       → void  (emits progress events)
```

### Collab — Presence

```
writePresence(vaultPath, userId, entry: PresenceEntry)     → void
readAllPresence(vaultPath)                                 → PresenceEntry[]
clearPresence(vaultPath, userId)                           → void
```

### Collab — Vault Config / Users

```
getVaultConfig(vaultPath)                                  → VaultConfig
registerKnownUser(vaultPath, userId, userName, userColor)  → VaultConfig
```

### Collab — Chat

```
sendChatMessage(vaultPath, message: ChatMessage)           → void
readChatMessages(vaultPath, limit)                         → ChatMessage[]
```

### Collab — Activity

```
appendActivityEvent(vaultPath, event: ActivityEvent)       → ActivityEvent
readActivityEvents(vaultPath, limit, relativePath?)        → ActivityEvent[]
```

### Collab — Snapshots / History

```
createSnapshot(vaultPath, relativePath, content, authorId, authorName, label?) → SnapshotMeta
listSnapshots(vaultPath, relativePath)                     → SnapshotMeta[]
readSnapshot(vaultPath, relativePath, snapshotId)          → string
restoreSnapshot(vaultPath, relativePath, snapshotId, restoringUserId, restoringUserName) → WriteResult
```

---

## Server Password Recovery

`apps/admin-web/src/PasswordReset.tsx` provides the admin link dialog and public
recipient form. `App` routes fragment reset links before authentication. Issuance,
revocation, and redemption handlers are in `crates/collab-server/src/api.rs` with
routes and an IP rate-limit bucket in `app.rs`. Migration 0034 stores hashed,
expiring reset links bound to user IDs and credential change timestamps.
Credential row locks serialize issuance/revocation/redemption; consuming a link,
changing the password, and revoking sessions commit atomically. See
[Admin Web](../server/admin-web.md#admin-issued-password-reset-links).

## Rust Backend

The repository root is a Cargo workspace:

| Path                          | Responsibility                                                                                                                                                                                                                                                                                                                  |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `crates/collab-circuit/`      | First-party MIT circuit model, endpoint/junction net compiler, source maps, validation, DC/sweep/transient numerics, and the bounded linear complex AC sweep core shared by desktop and Android                                                                                                                                 |
| `crates/collab-archive/`      | IO-free portable archive path validation, import-tree planning, export materialization, size/entry budgets, and backup root/manifest checks shared by server and native adapters                                                                                                                                                |
| `crates/collab-core/`         | Low-level shared path/name normalization, hashing, and byte-encryption primitives                                                                                                                                                                                                                                               |
| `crates/collab-documents/`    | Framework-free bounded document classification/validation, note/Kanban/canvas references, Kanban/PDF capability semantics, and canvas inspection                                                                                                                                                                                |
| `crates/collab-live/`         | Framework-free bounded Yrs update/replay, state-vector/diff, compaction, text/structured conversion, merge, recovery, and materialization policy shared by server and native replica boundaries                                                                                                                                 |
| `crates/collab-net-policy/`   | IO-free outbound URL, resolved-address, redirect-origin, response-budget, and timeout policy shared by native previews/subscriptions and hosted calendar feeds                                                                                                                                                                  |
| `crates/collab-protocol/`     | Shared server response DTOs, error envelope, and protocol versions                                                                                                                                                                                                                                                              |
| `crates/collab-vault-domain/` | IO-free vault metadata snapshots and deterministic mutation, path, state-transition, optimistic-sequence, reference-impact, quota, idempotency, and conflict decisions                                                                                                                                                          |
| `crates/collab-replica/`      | Encrypted native hosted-vault offline replica, pending mutation queue, and document/asset/CRDT/logic-component caches                                                                                                                                                                                                           |
| `crates/collab-sheet/`        | Collab-owned spreadsheet boundaries: the formula engine wrapper (`formula.rs`, isolating `formualizer`) and bounded `.xlsx`/`.csv` conversion (`convert/`). No engine, error, or value type from the third-party engine may reach the `.sheet` schema, IPC, or UI — replacing the engine must stay a change to this crate alone |
| `crates/collab-database/`     | Driver-free Phase 0 database contract: exact values, capabilities, schema/edit validation, pinned session transitions, safe errors and bounded result credit window; consumed by the desktop native database adapter                                                                                                            |
| `crates/collab-calendar/`     | Shared user-calendar wire model and profile-scoped SQLite store with indexed range queries, pending operations, optimistic item revisions, cross-location mirror groups/anchors/conflicts, and atomic local generated-Kanban projection replacement                                                                             |
| `crates/collab-server/`       | Standalone Axum server, PostgreSQL migrations, hosted-vault authorization/storage APIs, owner-scoped calendar/CalDAV APIs, runtime calendar quota/request controls, aggregate-only calendar operations health, health checks, and blob storage                                                                                  |
| `src-tauri/`                  | Native Tauri application adapter and local-vault commands                                                                                                                                                                                                                                                                       |
| `compose.yaml`                | Local PostgreSQL, server, and Caddy gateway stack                                                                                                                                                                                                                                                                               |
| `Dockerfile.server`           | Cached multi-stage server image build                                                                                                                                                                                                                                                                                           |
| `apps/admin-web/`             | Focused Collab-style server administration React app served below `/admin/`                                                                                                                                                                                                                                                     |

### Shared Crate Boundaries

The table above is the current source of truth. The
[Rust Crate Boundary Refactor Plan](../archive/rust-crate-boundary-refactor-plan.md)
records the completed extraction of `collab-net-policy`, `collab-documents`,
`collab-vault-domain`, `collab-archive`, and `collab-live`.

The desktop database adapter lives in `src-tauri/src/database/` (registry,
versioned native credential references and fixed parameterized metadata reads),
with main-window-only IPC in `commands/database.rs`. Its concrete SQL Server driver
is a desktop-target-only dependency. `types/database.ts` and typed wrappers in
`lib/tauri.ts` expose metadata/opaque handles. `views/DatabasePage.tsx` and
`components/database/` load through `deferredViews` only when the `databases`
page-level view opens, independent of vault/document tabs. App profile changes
invalidate native workspace tokens and sockets. Saved metadata stays native;
passwords never enter persisted frontend stores. Phase 2 adds `database/query.rs` workers and typed poll/cancel/history/export IPC.
`crates/collab-database/src/sql.rs` owns lexical GO/selection boundaries.
`components/database/QueryPanel`, `SqlEditor` and `ResultGrid` provide execution,
completion and virtualized read-only values. `lib/database/completionCatalog.ts`
keeps permission-scoped metadata in its owning query tab. The CodeMirror source
in `components/database/sqlCatalogCompletion.ts` resolves table, schema, column
and alias candidates from that catalog. Native adapters classify engine errors
before IPC, and `lib/databaseErrors.ts` supplies the messages and source locations.
The SQL, Markdown, and fenced code block
editors share suggestion styles and Lucide glyphs from
`components/editor/editorCompletionTheme.ts` and `editorCompletionIcons.ts`.
`lib/database/queryStore.ts` retains
bounded session caches and ordered pulls across view switches;
`lib/databaseLifecycle.ts` exposes a lightweight draft guard to quit/profile flows.
Phase 3 adds `database/edit.rs` with native table snapshots, metadata and
concurrency validation, and a dedicated Apply transaction. `TableEditDialog`
reuses the virtual result grid, and `lib/database/tableEditing.ts` handles staged
changes, refreshes, and commit outcomes in the session store. Fixed manual
transaction actions stay on the pinned query session.
Phase 4 adds the desktop SQLite driver in `database/sqlite.rs` and keyed grid
edits in `database/sqlite/edits.rs`. The registry binds each picker-owned local
file to a native session with the shared query stream. SQLite completion,
metadata and table edits reuse the database workspace. Explicit vault imports
use SQLite's online backup API and the binary asset path. The server validates
SQLite attachment headers and stores them without a text or live-document
type. The file tree saves a new local copy for editing.
Phase 5 adds the desktop-only SQLx MariaDB adapter in `database/maria.rs`
and staged table edits in `database/maria/edit.rs`. The network registry
dispatches SQL Server and MariaDB under the same credential, binding and
session limits. MariaDB runs one prepared statement per request and probes
the current database and transaction state. Its grid uses short-lived
connections, table metadata locks, and row locks to verify a trigger-free
InnoDB target and original values before committing. Older saved connection
profiles default to SQL Server.
Phase 6 adds structured DDL in `database/schema.rs`, network apply guards in
`database/schema/network.rs`, and SQLite validation and bounded rewrites in
`database/sqlite/schema_changes.rs`. The native tab issues and consumes preview
IDs. Network DDL uses a dedicated connection. SQLite applies on its pinned file
with a writer transaction. `components/database/SchemaEditor.tsx` drives preview,
confirmation and metadata refresh.
The database sidebar groups live sessions under saved connection profiles in
a bounded top section. Authentication controls appear for the selected
disconnected profile. The remaining sidebar space scrolls the SQL Server tree
in `components/database/ServerObjectExplorer.tsx`.
Catalog branches load on demand through the existing paged metadata IPC.
Requests for a different catalog open a bounded, short-lived connection with
the same login and connection settings as the sidebar's active server.
The query editor and output use vertically resizable panels. Query failures
select the Messages tab and preserve the existing result frames.
The native SQL Server dependency uses the documented bounded-diagnostics patch in
`vendor/mssql-tds`. See [Database queries](./database-queries.md).
See [Database workspace](./database-workspace.md) for ownership and native gaps.

Driver comparison experiments remain in the separate locked
`tools/database-driver-spike/` workspace, driven by
`scripts/database-driver-spike.py`; `--native-adapter` additionally exercises the
production registry against owned SQL Server fixtures. See the
[database Phase 0 contract](../plans/database-editor-phase0-contract.md) for driver
selection and the platform matrix.

Phases 0-6 are complete. `pnpm rust:boundaries` enforces the allowed workspace graph
through `cargo metadata`; every new workspace crate must be added to that
policy and domain crates cannot depend on adapter, platform, or persistence
frameworks. Portable behavior is first isolated and characterized in private
adapter modules; native sidecars remain in `commands/files/sidecars.rs` because
they have one filesystem-owning consumer. Shared crates must remain free of Tauri,
Axum, SQLx, PostgreSQL, concrete filesystem/storage backends, and operating
system integration. `collab-calendar` retains its explicit SQLite-store
exception. `collab-core` should converge on low-level path, name, hashing, and
byte-encryption primitives rather than accepting more document behavior.
`collab-net-policy` owns pure allow/deny and budget decisions; DNS lookup,
address pinning, request execution, and response streaming remain in the native
and server adapters.
`collab-documents` owns portable parsing and semantic decisions; filesystem,
database, authorization, revision, and transport orchestration remain in the
native and server adapters.
`collab-vault-domain` owns portable metadata mutation plans and conflict
classification; PostgreSQL transactions, filesystem changes, blob persistence,
authorization lookup, and watcher suppression remain adapter responsibilities.
`collab-archive` owns metadata-only archive validation and deterministic
import/export plans; ZIP/TAR decoding, streaming, decompression, filesystem and
blob IO, and persistence transactions remain adapter responsibilities.
`collab-live` owns Yrs document conversion and bounded state/update decisions;
WebSockets, room lifecycle, authorization, awareness, persistence, and
materialization scheduling remain adapter responsibilities.
Its `text_merge.rs` also owns conservative line merging for native note saves
and server live/REST reconciliation. Unchanged boundaries are trimmed and line
slices borrowed; a flat LCS table is capped at 1M `u32` cells (4 MiB). Combined
inputs are limited to 8 MiB/128k lines, both diffs to 2M cells and line comparisons
to 64 MiB of work. Equal/unchanged inputs take a linear fast path. Over-budget or
overlapping edits return the existing conflict result, preserving current disk
or server content and expected-version checks. The opt-in
`crates/collab-live/examples/text_merge_benchmark.rs` uses synthetic fixtures;
it does not measure WebView latency or process RSS.

`src-tauri/src/`

| File                              | Responsibility                                                                                                                                                                                                                                                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `main.rs`                         | Windows subsystem and call into `collab_lib::run()`                                                                                                                                                                                                                                                                            |
| `lib.rs`                          | Plugin registration (updater, opener, dialog, fs), all command registrations, Linux GTK gesture zoom suppression, and the on-demand WebKitGTK acceleration policy with `COLLAB_WEBKIT_ACCELERATION` diagnostic override                                                                                                        |
| `test_support.rs`                 | Shared backend test helpers for temp-vault setup, collab directory bootstrap, and fixture file IO                                                                                                                                                                                                                              |
| `state/mod.rs`                    | `AppState` — active vault path, file watcher handle, note index cache, bounded circuit-worker registry, and memory-only native server access session via `parking_lot` locks                                                                                                                                                   |
| `hosted_client.rs`                | HTTP client for hosted-server REST calls shared by desktop and Android                                                                                                                                                                                                                                                         |
| `hosted_session.rs`               | Native hosted-session orchestration shared by desktop and Android command modules                                                                                                                                                                                                                                              |
| `server_token_store.rs`           | OS credential-store persistence for refresh tokens; access tokens stay memory-only                                                                                                                                                                                                                                             |
| `notifications.rs`                | Platform-independent notification core: envelopes, state machine, scheduling, reconciliation, action tokens                                                                                                                                                                                                                    |
| `desktop_notifications.rs`        | Desktop notification delivery adapter                                                                                                                                                                                                                                                                                          |
| `android_notifications.rs`        | Android notification delivery adapter, incl. channels and exact-alarm handling                                                                                                                                                                                                                                                 |
| `android_jni.rs`                  | JNI 0.21 helpers (0.22 native-entrypoint/lifetime migration deferred) for calling the companion app's Kotlin secret store and platform services                                                                                                                                                                                |
| `widgets.rs`                      | Android launcher-widget engine: configuration, snapshot build/publish, actions, diagnostics (largest Rust file at ~6.3k lines)                                                                                                                                                                                                 |
| `background/mod.rs`               | Background coordinator: bounded job scheduling and lifecycle                                                                                                                                                                                                                                                                   |
| `background/models.rs`            | Job, server, and settings models for the coordinator                                                                                                                                                                                                                                                                           |
| `background/persistence.rs`       | Coordinator state persistence                                                                                                                                                                                                                                                                                                  |
| `background/sync.rs`              | Headless vault sync jobs                                                                                                                                                                                                                                                                                                       |
| `background/calendar_sync.rs`     | Headless calendar sync jobs                                                                                                                                                                                                                                                                                                    |
| `background/notification_sync.rs` | Headless notification sync jobs                                                                                                                                                                                                                                                                                                |
| `background_lifecycle.rs`         | Desktop tray/lifecycle integration for background running                                                                                                                                                                                                                                                                      |
| `background_observer.rs`          | Bridges background coordinator activity to the webview                                                                                                                                                                                                                                                                         |
| `commands/vault.rs`               | Vault CRUD, recents (~/.config/collab/recents.json, max 20), vault.json config                                                                                                                                                                                                                                                 |
| `commands/calendar.rs`            | Profile-scoped calendar CRUD, bounded item/mirror queries, atomic item writes, pending operations, sync state, mirror group/anchor/conflict persistence, local generated-Kanban replacement, and transactional hosted change-page application over `collab-calendar`                                                           |
| `commands/server.rs`              | Hosted-server connection/login/refresh/logout and OS credential-store refresh-token storage                                                                                                                                                                                                                                    |
| `commands/replica.rs`             | Thin Tauri command boundary over `collab-replica`, including hosted logic-component library cache reads/writes                                                                                                                                                                                                                 |
| `commands/circuit.rs`             | Typed first-party circuit runtime over `collab-circuit`; exposes bounded native DC/sweep/transient start, staged status, cancellation, compact DC results, retained chunked sweep/transient results, explicit job disposal, plus the compatibility synchronous DC command, probe values, source maps, and topology diagnostics |
| `commands/files.rs`               | File CRUD, trash/restore/purge flows, rename/move previews, file-reference queries, reference rewrites, WalkDir traversal (filters .collab/, hidden files, non-.md/.canvas/.kanban), SHA256 hash                                                                                                                               |
| `commands/files/sidecars.rs`      | Image overlay, PDF sidecar, and document-preview cache commands plus their stable hidden-path and serialization rules                                                                                                                                                                                                          |
| `commands/index.rs`               | Frontmatter extraction, wikilink parsing, fuzzy search (fuzzy-matcher crate)                                                                                                                                                                                                                                                   |
| `commands/templates.rs`           | Kanban template CRUD plus vault/app note snippet CRUD and scope-aware persistence                                                                                                                                                                                                                                              |
| `commands/watcher.rs`             | notify-debouncer-mini → Tauri events vault:file-{created,deleted,renamed,modified}                                                                                                                                                                                                                                             |
| `commands/chat.rs`                | Native encrypted account-scoped chat outbox, bounded persistence and UUID-preserving retries                                                                                                                                                                                                                                   |
| `commands/collab.rs`              | Presence JSON, vault config R/W with role checks, chat files, activity log, snapshot manifest                                                                                                                                                                                                                                  |
| `commands/crypto.rs`              | AES-GCM encryption, Argon2 key derivation                                                                                                                                                                                                                                                                                      |
| `commands/ui.rs`                  | GTK zoom (Linux), AppImage detection                                                                                                                                                                                                                                                                                           |
| `commands/update.rs`              | Tauri updater plugin, async download with progress                                                                                                                                                                                                                                                                             |
| `commands/web.rs`                 | Remote link preview fetching with redirect controls, local-target blocking, content-type handling, and bounded HTML body reads                                                                                                                                                                                                 |
| `commands/sheet.rs`               | Native `.sheet` formula evaluation (`sheet_formula_evaluate`, `sheet_formula_release`) over `collab-sheet`                                                                                                                                                                                                                     |
| `commands/sheet_convert.rs`       | Bounded `.xlsx`/`.csv` import/export (`sheet_convert_import`, `sheet_convert_export`) with conversion reports                                                                                                                                                                                                                  |
| `commands/ocr.rs`                 | OCR language-pack lifecycle plus image recognition (`recognize_image_data_url`, `..._words`)                                                                                                                                                                                                                                   |
| `commands/notifications.rs`       | Notification inbox, preferences, read/dismiss/snooze/retry, action tokens, permission and Android exact-alarm flows                                                                                                                                                                                                            |
| `commands/background.rs`          | Background runtime probe, server registry, job run/get/list/cancel/aggregate, settings, and Android WorkManager reconciliation                                                                                                                                                                                                 |
| `commands/widgets.rs`             | Widget configuration CRUD, snapshot build/publish/read, appearance, sync accounts, diagnostics, action preparation                                                                                                                                                                                                             |
| `commands/live_ws.rs`             | Live co-editing WebSocket transport (`live_ws_connect`, `live_ws_send`, `live_ws_close`)                                                                                                                                                                                                                                       |
| `commands/mobile.rs`              | Android-only app-data probe, exit, and pending-destination handoff                                                                                                                                                                                                                                                             |
| `models/`                         | Rust structs mirroring TypeScript types (serde Serialize/Deserialize, camelCase rename)                                                                                                                                                                                                                                        |

**Collab file layout inside `.collab/`:**

```
.collab/
  vault.json                          VaultConfig
  presence/{userId}.json              PresenceEntry
  chat/messages.json                  ChatMessage[]
  activity/events.json                ActivityEvent[]
  history/{pathKey}/                  Snapshot index + .snap content
  templates/kanban/                   Vault-scoped kanban templates
  templates/notes/                    Vault-scoped note snippets
  pdf/{encoded}.json                  PDF semantic annotations / anchored ink / viewer state sidecars
  trash/entries/{entryId}.json        Trash metadata
  trash/items/{entryId}/...           Trashed payloads
```

---

## Theming

Injected on `<html>` by `App.tsx`. Values use OKLCH color space.

### Themes (`uiStore.theme`)

| Theme      | `--background`          | `--card`                | Character      |
| ---------- | ----------------------- | ----------------------- | -------------- |
| `dark`     | `oklch(0.17 0.015 264)` | `oklch(0.20 0.015 264)` | Charcoal-slate |
| `midnight` | `oklch(0.07 0.00 0)`    | `oklch(0.10 0.00 0)`    | True black     |
| `warm`     | `oklch(0.11 0.02 60)`   | `oklch(0.14 0.02 60)`   | Warm brown     |
| `light`    | `oklch(0.97 0 0)`       | `oklch(1.00 0 0)`       | Off-white      |

### Accent colors (`uiStore.accentColor`) → `--primary`

| Key       | OKLCH                  | Hex       |
| --------- | ---------------------- | --------- |
| `violet`  | `oklch(0.68 0.22 293)` | `#a78bfa` |
| `blue`    | `oklch(0.65 0.19 237)` | `#60a5fa` |
| `emerald` | `oklch(0.72 0.17 162)` | `#34d399` |
| `rose`    | `oklch(0.66 0.22 13)`  | `#fb7185` |
| `orange`  | `oklch(0.72 0.18 50)`  | `#fb923c` |
| `cyan`    | `oklch(0.74 0.14 200)` | `#22d3ee` |

### Key CSS variables (`App.css` + `App.tsx`)

```
--background          Main bg
--foreground          Main text
--card                Surface/card bg
--primary             Accent (from accentColor)
--primary-foreground  Text on accent bg
--muted               Subdued bg
--muted-foreground    Subdued text
--border              Border color
--input               Form input bg
--sidebar             Sidebar bg
--glass-bg            rgba overlay (dark: 80% opacity)
--glass-bg-strong     rgba overlay (dark: 93% opacity)
--glass-blur          12px
--editor-selection    CodeMirror selection (derived from --primary)
--editor-selection-dim  Unfocused selection
```

### Fonts (`uiStore.editorFont`)

| Key     | CSS                                |
| ------- | ---------------------------------- |
| `geist` | `'Geist Variable', sans-serif`     |
| `inter` | `'Inter', sans-serif`              |
| `serif` | `Georgia, serif`                   |
| `mono`  | `'Geist Mono Variable', monospace` |

Body and CodeMirror fonts are kept in sync with `uiStore.editorFont`.

---

## Feature Map

How features map to source files:

| Feature                                    | Primary files                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Note editing                               | `views/NoteView.tsx`, `components/editor/MarkdownEditor.tsx`, `components/editor/livePreview.ts`, `components/editor/slashCommands.ts`, `components/editor/snippetEngine.ts`, `components/editor/mathBlockCommands.ts`, `components/editor/mathSolver.ts`, `components/editor/mathPlotSpec.ts`, `components/editor/MathPlot2D.tsx`, `components/editor/MathPlot3D.tsx` |
| Note snippets                              | `components/editor/NoteSnippetsDialog.tsx`, `store/noteSnippetStore.ts`, `commands/templates.rs`                                                                                                                                                                                                                                                                       |
| Footnotes / references helpers             | `components/editor/noteAuthoring.ts`, `components/editor/useMarkdownEditorHandle.ts`, `components/editor/slashCommands.ts`                                                                                                                                                                                                                                             |
| Vault file linking in notes                | `lib/vaultLinks.ts`, `components/editor/slashCommands.ts`, `components/editor/useMarkdownEditorIntegrations.ts`, `components/previews/MarkdownLinkPreviews.tsx`                                                                                                                                                                                                        |
| PDF workspace tooling                      | `views/PdfView.tsx`, `components/pdf/PdfSendTargetDialog.tsx`, `lib/pdfWorkspace.ts`, `types/pdf.ts`, `commands/files.rs`                                                                                                                                                                                                                                              |
| Code block syntax highlighting             | `MarkdownEditor.tsx` (codeLanguages: languages from @codemirror/language-data)                                                                                                                                                                                                                                                                                         |
| Markdown preview                           | `components/editor/MarkdownPreview.tsx` (markdown-it + highlight.js + KaTeX), `lib/mermaidRenderer.ts` (shared lazy Mermaid SVG rendering for desktop and mobile)                                                                                                                                                                                                      |
| File tree                                  | `components/vault/FileTree.tsx`, `commands/files.rs`                                                                                                                                                                                                                                                                                                                   |
| Vault trash / restore                      | `components/vault/FileTree.tsx`, `components/vault/TrashPanel.tsx`, `components/vault/VaultDialogs.tsx`, `commands/files.rs`                                                                                                                                                                                                                                           |
| File reference details                     | `components/vault/FileTree.tsx`, `components/vault/FileReferencesPanel.tsx`, `commands/files.rs`                                                                                                                                                                                                                                                                       |
| Rename / move preview                      | `components/vault/FileTree.tsx`, `components/vault/VaultDialogs.tsx`, `commands/files.rs`                                                                                                                                                                                                                                                                              |
| Note search                                | `components/vault/SearchPanel.tsx`, `commands/index.rs` (fuzzy-matcher)                                                                                                                                                                                                                                                                                                |
| Tag browser                                | `components/vault/TagsPanel.tsx`, `noteIndexStore`                                                                                                                                                                                                                                                                                                                     |
| Graph view                                 | `views/GraphPage.tsx`, `components/graph/GraphView.tsx`, `components/graph/graphData.ts`, `components/graph/graphLayout.worker.ts`                                                                                                                                                                                                                                     |
| Kanban board                               | `views/KanbanPage.tsx`, `components/kanban/KanbanBoard.tsx`, `KanbanColumn.tsx`, `KanbanCard.tsx`                                                                                                                                                                                                                                                                      |
| Kanban card editing                        | `components/kanban/CardDialog.tsx`                                                                                                                                                                                                                                                                                                                                     |
| Kanban archive                             | `types/kanban.ts` (archived/archivedColumnId), `KanbanBoard.tsx` (ArchivePanel), `KanbanCard.tsx` (context menu), `CardDialog.tsx` (sidebar button)                                                                                                                                                                                                                    |
| Kanban calendar                            | `components/kanban/CalendarView.tsx` (react-day-picker)                                                                                                                                                                                                                                                                                                                |
| Kanban timeline                            | `components/kanban/TimelineView.tsx`                                                                                                                                                                                                                                                                                                                                   |
| Timeline drag-to-reschedule                | `TimelineView.tsx` (initDrag/moveDrag/endDrag, wasMovedRef for click detection)                                                                                                                                                                                                                                                                                        |
| Multi-workspace grid                       | `views/GridView.tsx`, `components/grid/`, `store/gridStore.ts`                                                                                                                                                                                                                                                                                                         |
| Presence/collaboration                     | `components/collaboration/CollabProvider.tsx`, `commands/collab.rs`                                                                                                                                                                                                                                                                                                    |
| Chat                                       | `components/collaboration/ChatPanel.tsx`, `collabStore`, `collab.rs`                                                                                                                                                                                                                                                                                                   |
| Activity feed                              | `components/collaboration/activity/ActivityPanel.tsx`, `collabStore.activityEvents`, `collab.rs`                                                                                                                                                                                                                                                                       |
| Conflict resolution                        | `components/collaboration/ConflictDialog.tsx`, `collabStore.conflicts`                                                                                                                                                                                                                                                                                                 |
| Snapshot history (notes / kanban / canvas) | `components/collaboration/HistoryPanel.tsx`, `collab.rs` (createSnapshot/listSnapshots/restoreSnapshot)                                                                                                                                                                                                                                                                |
| Vault encryption                           | `components/vault/VaultUnlockModal.tsx`, `VaultManagerModal.tsx`, `commands/crypto.rs`                                                                                                                                                                                                                                                                                 |
| App updates                                | `store/updateStore.ts`, `commands/update.rs`                                                                                                                                                                                                                                                                                                                           |
| Theming                                    | `App.tsx` (CSS var injection), `uiStore` (theme/accentColor), `App.css`                                                                                                                                                                                                                                                                                                |
| Command palette                            | `components/CommandPalette.tsx` (cmdk)                                                                                                                                                                                                                                                                                                                                 |
| User calendar                              | `views/CalendarPage.tsx`, `components/calendar/CalendarRelations.tsx`, `store/calendarStore.ts`, `lib/calendarRecurrence.ts`, `lib/calendarIcs.ts`, `lib/calendarSync.ts`, `lib/calendarMirroring.ts`, `lib/calendarTimedLayout.ts`, `commands/calendar.rs`, `crates/collab-calendar/`                                                                                 |
| Calendar ↔ Kanban projection               | `lib/kanbanCalendarProjection.ts`, `commands/calendar.rs`                                                                                                                                                                                                                                                                                                              |
| CalDAV / app passwords                     | `crates/collab-server/src/caldav.rs`, `calendar_api.rs`, `calendar_feeds.rs`                                                                                                                                                                                                                                                                                           |
| Spreadsheets (`.sheet`)                    | `views/SheetView.tsx`, `components/sheet/`, `lib/sheet/` (`document.ts`, `operations.ts`, `dataTools.ts`, `formulaFunctions.ts`, `useSheetSession.ts`), `types/sheet.ts`, `commands/sheet.rs`, `crates/collab-sheet/`                                                                                                                                                  |
| Sheet import/export                        | `lib/sheet/conversion.ts`, `lib/sheet/export.ts`, `components/sheet/SheetConversionReportDialog.tsx`, `commands/sheet_convert.rs`, `crates/collab-sheet/src/convert/`                                                                                                                                                                                                  |
| Digital ink (`.ink`)                       | `views/InkView.tsx`, `components/ink/`, `lib/ink/` (`document.ts`, `operations.ts`, `renderer.ts`, `pointer.ts`, `tiles.ts`, `spatialIndex.ts`), `types/ink.ts`                                                                                                                                                                                                        |
| Logic diagrams                             | `views/LogicDiagramView.tsx`, `components/logic/logicDiagram*.ts`, `logicTruthTable.ts`, `schematicSymbols.ts`, `types/logicDiagram.ts`                                                                                                                                                                                                                                |
| Circuit simulation                         | `components/logic/CircuitSweepPlot.tsx`, `lib/circuitJobRunner.ts`, `lib/circuitSweepRunner.ts`, `lib/circuitTransientRunner.ts`, `lib/circuitErrorText.ts`, `types/circuitRuntime.ts`, `commands/circuit.rs`, `crates/collab-circuit/`                                                                                                                                |
| SVG vector editing                         | `views/SvgVectorView.tsx`, `lib/svgDocument.ts`, `types/svg.ts`                                                                                                                                                                                                                                                                                                        |
| Image annotations                          | `views/ImageView.tsx`, `components/image/`, `types/image.ts`, `commands/files/sidecars.rs`                                                                                                                                                                                                                                                                             |
| OCR                                        | `commands/ocr.rs`, `scripts/prepare-ocr-assets.mjs` (tesseract.js assets are prepared before `dev`/`build`)                                                                                                                                                                                                                                                            |
| Live co-editing                            | `lib/liveDocumentSession.ts`, `lib/liveSocket.ts`, `lib/liveAwareness.ts`, `lib/liveJsonDocument.ts`, `lib/liveInkDocument.ts`, `lib/deck/liveDeckDocument.ts`, `lib/useLiveDocumentStatus.ts`, `commands/live_ws.rs`, `crates/collab-live/`, `crates/collab-server/src/ws.rs`                                                                                         |
| Document session / conflicts               | `lib/documentSessionController.ts`, `store/documentStatusStore.ts`                                                                                                                                                                                                                                                                                                     |
| Offline sync (hosted vaults)               | `store/syncStore.ts`, `store/syncTransferStore.ts`, `lib/vaultReplica.ts`, `commands/replica.rs`, `crates/collab-replica/`                                                                                                                                                                                                                                             |
| Hosted server connection                   | `store/serverStore.ts`, `components/settings/SettingsServerSection.tsx`, `commands/server.rs`, `src-tauri/src/hosted_client.rs`, `hosted_session.rs`, `server_token_store.rs`                                                                                                                                                                                          |
| Notifications                              | `components/notifications/NotificationCenter.tsx`, `lib/notificationContract.ts`, `types/notification.ts`, `commands/notifications.rs`, `src-tauri/src/notifications.rs`, `desktop_notifications.rs`, `android_notifications.rs`                                                                                                                                       |
| Background running                         | `commands/background.rs`, `src-tauri/src/background/`, `background_lifecycle.rs`, `background_observer.rs`                                                                                                                                                                                                                                                             |
| Android launcher widgets                   | `types/widget.ts`, `commands/widgets.rs`, `src-tauri/src/widgets.rs`, `apps/mobile-android/src/components/WidgetSettingsSection.tsx`                                                                                                                                                                                                                                   |
| Android companion app                      | `apps/mobile-android/`, `commands/mobile.rs`, `src-tauri/src/android_jni.rs`, `scripts/mobile-build-frontend.mjs`                                                                                                                                                                                                                                                      |

---

## Shadcn Components Installed

Located in `src/components/ui/`. Install new ones with `pnpm dlx shadcn@latest add <name>`.

| Component           | File                     | Used in                                                                                              |
| ------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------- |
| Button              | `button.tsx`             | Throughout                                                                                           |
| Input               | `input.tsx`              | Forms, search                                                                                        |
| Textarea            | `textarea.tsx`           | CardDialog, NoteView                                                                                 |
| Badge               | `badge.tsx`              | TagsPanel, card priority                                                                             |
| Avatar              | `avatar.tsx`             | Presence, assignees                                                                                  |
| Tooltip             | `tooltip.tsx`            | ActivityBar, toolbars                                                                                |
| Popover             | `popover.tsx`            | CardDialog dates, column color picker                                                                |
| Tabs                | `tabs.tsx`               | SettingsModal, VaultManagerModal                                                                     |
| Dialog              | `dialog.tsx`             | CardDialog, VaultDialogs, destination picker                                                         |
| DropdownMenu        | `dropdown-menu.tsx`      | KanbanColumn settings                                                                                |
| Sheet               | `sheet.tsx`              | Mobile sidebar                                                                                       |
| ContextMenu         | `context-menu.tsx`       | KanbanCard, FileTree, TabBar                                                                         |
| Select              | `select.tsx`             | CardDialog column selector                                                                           |
| Slider              | `slider.tsx`             | Ink brush opacity and stabilization                                                                  |
| ColorPicker         | `color-picker.tsx`       | App-wide full-range HSV/hex/opacity colour selection; shared conversion math lives in `lib/color.ts` |
| Field / Label       | `field.tsx`, `label.tsx` | Accessible form grouping and labels used by composite controls                                       |
| Calendar            | `calendar.tsx`           | CardDialog date pickers                                                                              |
| DatePicker          | `date-picker.tsx`        | Shared Calendar/Popover date field used by account Calendar and future forms                         |
| TimePicker          | `time-picker.tsx`        | Shared modal 12/24-hour time field used by account Calendar and future forms                         |
| Checkbox            | `checkbox.tsx`           | Binary form settings including all-day calendar items                                                |
| Separator           | `separator.tsx`          | Menus                                                                                                |
| ScrollArea          | `scroll-area.tsx`        | Panels                                                                                               |
| InputGroup          | `input-group.tsx`        | Search inputs                                                                                        |
| Progress            | `progress.tsx`           | Update download                                                                                      |
| Command             | `command.tsx`            | CommandPalette, note/card pickers                                                                    |
| Sonner              | `sonner.tsx`             | Toast notifications                                                                                  |
| ResizablePanelGroup | `resizable.tsx`          | AppShell sidebar resize                                                                              |

## Personal Conversation Boundary

`crates/collab-protocol/src/conversation.rs` owns portable DTOs and owner/content/
join-sequence policy; `collab-server/src/api/conversations.rs` is the PostgreSQL/
Axum adapter. Migration 0036 separates personal conversations from hosted vaults.
Administration never substitutes for membership, and user disable/delete guards
protect the last active group owner. Per-conversation message and global event
cursors are decimal strings; transactions order commit-visible allocation.

`src/types/conversation.ts`, `src/lib/conversations.ts` and
`src/lib/useConversationInbox.ts` own the shared client contract and bounded inbox.
`useHostedChat` accepts a transport adapter so personal messages retain the same
identity guards, bounded history and persist-before-send semantics as vault chat.
`src/components/conversations/` supplies the shared collaboration workspace and
scoped CSS. `ConversationAccounts` owns account-keyed selection, the bounded inbox,
notification destinations and a persistent secondary sidebar beside the thread.
`ConversationToolbar` provides server/account switching with authenticated account
avatars and debounced, identity-bound people search. Selecting a person calls the
canonical direct-conversation endpoint, so an existing DM is reused. Suggestions
come from the live bounded directory; only the last five opened people (user ID,
username and display name) are stored locally, separately for each server/account,
and may be removed or cleared. Reopening one still goes through the canonical
direct-conversation endpoint. Inbox summaries carry an optional server-truncated
`lastMessage` preview with `lastMessageAt`/`lastMessageOwn`, limited to messages
visible since the caller joined. `ConversationVisuals` holds the shared
name-tinted avatars; `chatFormat` holds the pure helpers (Markdown rendering via
markdown-it with HTML disabled plus DOMPurify, plain-text previews, toolbar
selection edits, list/message times). `src/lib/userAvatars.ts` caches
authenticated avatar data URLs per server/user for five minutes, including
misses, rather than trusting a session's `hasAvatar` flag.
`ConversationComposer`, `ConversationMessage` and `EmojiPicker` implement the
formatting toolbar, message actions and curated emoji set. Message edits,
deletions and reactions bump a per-conversation `revision` (migration 0038);
`useHostedChat` sends its last revision as `changes` on each poll and the server
returns `changed` messages at or before the `after` cursor, so held messages
update without reloading history. Only senders may edit or delete; deletion
keeps the row (sequence, read position and replies stay stable) and drops its
text and reactions. Replies are validated against the reader's visible history
and survive outbox retries through `PendingChatMessage.replyTo`.
`src/store/chatPreferences.ts` is the persisted, sanitized device-local chat
preference store shared with Android (it migrates the earlier `collab.chat-layout`
key); the workspace exposes the choices as `data-*` attributes that
`conversations.css` styles. `SettingsChatsSection` and the Android
`ChatSettingsSection` edit it alongside `ChatStylePreview`. Pins are per-member
`pinned_at` columns (migration 0039) behind `PUT /conversations/{id}/pin` and
`PUT /teams/{id}/pin`, capped at 20 each; the inbox loads `?pinned=true`
separately so pins show regardless of paging. `ConversationPreferences` keeps
only recent people. `TeamSidebar` polls the
bounded team page and channels of one expanded team only, with visibility, identity
and stale-response guards. Team management opens in the content pane, and group
creation has removable recipient chips and a fixed action footer.
On narrow screens the list and content become separate panes; the thread Back
control returns to the list. Desktop navigation back to files uses the activity rail.
Account switches unmount directory, thread and creation state. `ChatsPage` is a page-level `chats` view embedded in AppShell for unlocked vaults
and available standalone without a vault or while a vault is locked;
`ConversationsScreen` adapts Android accounts and Back-stack registration.

`conversationNavigation.ts` stores only a transient, server/account-scoped
notification destination. `hosted_conversation_request` restricts path/method,
retains native tokens and checks expected user plus optional notice account key.
The directory wrapper also accepts an expected user. `commands/chat.rs` adds an
explicit conversation outbox namespace, preserving existing vault file/key names.
Personal message notices contain generic text and revalidate membership on open.

## Teams And Channel Libraries

`collab-protocol/src/team.rs` owns portable team/member/channel DTOs and owner
policy. `collab-server/src/api/teams.rs` is the PostgreSQL/Axum adapter; migration
0037 adds teams, memberships and channel-to-conversation/library associations.
Team mutations use the same commit-order advisory lock as personal conversations.
Public membership is materialized into conversation membership; private membership
is explicit. Channel conversation access additionally checks active team/channel
state. Group mutation endpoints reject channels, which must use team APIs.

`src/types/team.ts`, `src/lib/teams.ts`, and `src/components/teams/TeamWorkspace.tsx`
provide shared request contracts and controls. `ConversationAccounts` adapts native
requests/directory lookup and team sidebar/management navigation; account-keyed mounts
prevent cross-server state reuse. The same controls are imported by admin-web's
`TeamsPage.tsx`; its HTTP adapter supplies cookie/CSRF authentication and bounded
browser channel history with transient pending sends. The web Vite/TypeScript
aliases resolve shared UI imports to root `src/`. Android's native `ServerUser`
shape includes optional server role for backwards-compatible cached statuses.

`hosted_conversation_request` now has separate exact conversation/team route and
method allowlists; expected native account identity remains mandatory. Tokens stay
native. Channel notifications retain the conversation destination plus optional
team context, validated against current membership before opening. Native channel
threads use the existing encrypted conversation outbox namespace.

`resolve_vault_capabilities` first checks any linked channel's active membership,
before owner/admin shortcuts and existing grant composition. REST, preview, replica
and WebSocket paths consuming that resolver share this added boundary. Library
association retains the existing vault custodian and grants; detachment is explicit
and audited. Team ownership does not automatically grant file permissions.

Linked library vaults must be detached before soft or permanent vault deletion.
Association and deletion lock the vault row to prevent a concurrent link from
leaving a pending-delete library. Restore archived vaults before detaching them.

### Desktop Session And Navigation Performance

`DocumentPane` scopes desktop controller retention and pane-local view geometry by
vault/document/type/pane. `documentSessionRetention.ts` keeps serialized controller
checkpoints only (64 clean entries/16 MiB, with exceptional unsaved recoveries
pinned). `DocumentSessionController.initialize` revalidates through the remote
policy; explicit `load` still resets for history/reload actions. The binding drops
parsed documents and view callbacks on unmount; the save-gated navigation path
remains the primary protection for edits. `useDocumentResourceLifecycle` clears
idle plaintext/read resources and retires shared provider identities at vault,
lock and authorization boundaries. Mounted holders retain save/leave ownership
until final release; retired handles cannot be reused by new sessions.

`sharedDocumentResources.ts` coalesces in-flight VaultClient reads without a
settled-result cache. Asset byte reads use `shareAbortableDocumentRead`: callers share one
native read but keep their own abort signal, and the shared read is cancelled
only when every caller has aborted (a StrictMode remount must not fail the
viewer that is still waiting). Its refcounted resource pool backs shared live Yjs providers;
structured sessions use pane-specific transaction origins. Note/sheet/ink/deck
view maps use `path\0pane` keys for grid geometry and retain 128 closed entries
per format plus open-file state. Rename migrates those keys; deletion prunes them.

`deferredPersistence.ts` delays encoding as well as writing editor-storage for
300 ms, with page-hide/hidden-document/native-quit flushes. `closeTabs` gates once
and publishes one metadata transaction. Common shell surfaces select individual
store fields; GridView selects only the active workspace. `useSidebarResize`
paints a local CSS custom property once per frame and commits width on release;
GridView coalesces ResizeObserver geometry while preserving save-before-unmount.
See [session performance](./session-performance.md) for acceptance boundaries.

## Native And Background Performance Ownership

[Performance Batch 9](./native-background-performance.md) completes O64–O70;
installed acceptance and tagged-release evidence remain distinct.

- `commands/live_queue.rs` owns bounded native socket frames/bytes and awareness
  coalescing. `liveSocket.ts` bounds in-flight IPC and reconnects on durable
  rejection, preserving the provider's state-vector replay. `live_ws.rs` enforces
  connection/send limits and reports native writer failure.
- `liveDocumentSession.ts` persists acknowledged state-vector deltas between
  compacted checkpoints. `ReplicaStore` appends encrypted framed records,
  serializes generations per document, repairs torn tails, preserves unreadable
  generations and publishes checkpoints before journal retirement. New
  `replica_append_crdt_update`/`replica_read_crdt_updates` commands validate/scoped
  storage; the latter reads checkpoint and journal coherently. Existing snapshot
  commands and pending-operation format remain supported.
- `CalendarSyncCoordinator` reuses `vaultTreeIndex`, bounded revision-aware sources
  and per-scope `CoalescedTask` owners. Events in flight schedule a trailing pass;
  failed publication and profile/privacy changes cannot establish stale baselines.
  `calendarSync.ts` also shares work by hosted profile/server/account origin.
- `backgroundPolls.ts` owns one nearest-deadline clock and wake listener set for
  desktop polls; each subscription has visibility/connectivity, single-flight,
  failure backoff and disposal rules. `background_lifecycle.rs` instead follows
  native reminder deadlines and explicit settings/job/notification wakeups, so
  tray reminders remain independent of the hidden renderer.
- Circuit results have aggregate/per-job retained-byte estimates and idle expiry;
  active solvers retain their existing resource guards. `drag_staging.rs` owns
  private locked drag directories, explicit release, grace and bounded scavenging.
- `performanceDiagnostics.ts` and native `performance.rs` provide opt-in bounded
  records without payload/path/token logs. Diagnostic-only Settings controls in
  `PerformanceDiagnosticsControls.tsx` capture/export scenarios without a developer
  console, retaining captures across Settings remounts. `scripts/desktop-performance-gate.mjs`
  and its budget file validate native reports. The separate manual Native Performance
  Qualification workflow checks version-matched reports in
  `docs/build/performance-evidence/<tag>/`. Desktop build/publication jobs depend
  only on release-version validation; diagnostic candidate builds remain available. Native process memory
  excludes webview/worker/GPU allocations, which need separate release evidence.

### SQLx SQLite security backport

`vendor/sqlx-sqlite/` retains the published SQLx 0.9.0 driver source with only
its `libsqlite3-sys` requirement changed to the patched 0.39 release line. The
root Cargo patch selects it, and the directory is excluded from workspace
membership. Its archive provenance and source/license checksums are checked by
`scripts/sqlite-dependency-patch.test.ts`. See
[the backport removal conditions](../../vendor/sqlx-sqlite/UPSTREAM.md) and
[security tracking](../build/security-advisories.md).
