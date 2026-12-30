# Open Development Work

Last reviewed: 2026-11-10

This is the entry point for unfinished Collab projects. Detailed requirements,
implementation notes, and acceptance criteria remain in their canonical plan
documents; this file summarizes what is still necessary and prevents completed
work from being mistaken for an active roadmap item.

## Status Vocabulary

- **Draft**: an implementation plan awaiting review.
- **In progress**: implementation is actively incomplete.
- **Testing**: implementation exists, but a stated validation gate remains.
- **Not started**: accepted work with a defined plan and no implementation yet.
- **Planned**: intended follow-on work whose implementation has not begun.
- **Deferred**: intentionally outside the current delivery sequence.
- **Ideas only**: product exploration, not a committed implementation plan.
- **Recurring**: an operational or release gate that never becomes permanently
  complete.

## Open Project Summary

| Project                           | Current status                     | Remaining work                                                                                                                                                                                                                                                                                                                                                                                                      | Canonical document                                                                                                                        |
| --------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Markdown pagination               | Testing                            | Editable Pages mode and paginated print preview are implemented. The PDF preview renders embedded note images and preserves extra blank lines between blocks. Installed native editing and printing acceptance remains.                                                                                                                                                                                             | [Markdown Pagination](./markdown-pagination.md)                                                                                           |
| Advanced Tables                   | Testing                            | Build the native `.sheet` domain, desktop editor, formulas, data tools, hosted collaboration, mobile experience, and final bounded XLSX/CSV conversion phase.                                                                                                                                                                                                                                                       | [Advanced Tables Plan](./advanced-tables-plan.md)                                                                                         |
| Database editor                   | Testing                            | SQL Server, SQLite and MariaDB query, row and schema editing are implemented. SQL Server supports an explicit per-connection certificate exception with required TLS. The object tree, resizable query area, account-scoped SQL suggestions and query diagnostics await installed desktop acceptance. Phase 7 tracks failure-mode hardening and packaged performance.                                               | [Database Editor Plan](./database-editor-plan.md), [Release Validation](../build/database-release-validation.md)                          |
| Source editor                     | Phase 3 testing                    | Expanded source formats, editor tools and source search are implemented. Verify packaged desktop behavior and hosted reconnect against an upgraded server.                                                                                                                                                                                                                                                          | [Source Editor](./source-editor-plan.md), [Phase 0 Contract](./source-editor-phase0-contract.md)                                          |
| Media playback and library        | Phase 4 native qualification       | Desktop subtitle timing, queues and playlists, local MP4 chapters, OS media controls, picture-in-picture, WAV waveforms and a 4K verification fixture are implemented. Qualify each in installed WebViews alongside sustained high-bitrate playback, restart resume, and hosted seeks and reconnect.                                                                                                                | [Media Playback And Library Plan](./media-playback-plan.md#phase-4--follow-on-surfaces-and-polish)                                        |
| Teams, chats and shared libraries | In progress                        | Vault chat plus desktop/Android direct/group inboxes, join-time history, unread and notifications are under validation. Teams/channels and opt-in library association are implemented across desktop/web/Android and under validation. Desktop/Android chat navigation now includes account avatars, people search and configurable chat/team sidebars. Next: authenticated browser libraries; ACLs/sharing follow. | [Teams, Chats, And Shared File Libraries](./teams-chat-and-file-sharing-plan.md)                                                          |
| Full mobile app                   | Planned / baseline release testing | Deliver independent Android local vaults, common document adapters, touch authoring, file/preview workflows, platform integration and later text collaboration. Existing companion Phase 7 device/release checks remain prerequisites and recurring gates.                                                                                                                                                          | [Full Mobile App Overhaul](./mobile-full-app-plan.md), [Companion Baseline](./android-companion-app-plan.md)                              |
| Electronic circuit simulation     | In progress / planned              | Finish remaining schema/runtime details and AC integration, then mixed-signal simulation, derived-result caching/collaboration policy, numerical hardening, and release validation.                                                                                                                                                                                                                                 | [Electronic Circuit Simulation Plan](./electronic-circuit-simulation-plan.md)                                                             |
| Logic and circuit diagram editor  | In progress umbrella               | Phases 0-5.1 are complete. Phase 6 is the circuit-simulation program above and should not be counted as a separate implementation stream.                                                                                                                                                                                                                                                                           | [Logic And Circuit Diagram Editor Plan](./logic-circuit-diagram-plan.md)                                                                  |
| User calendar                     | Testing                            | Complete the Phase 9 maintained external-client CalDAV interoperability matrix. Cross-location mirroring, hardening/restore drills, and notification delivery are complete.                                                                                                                                                                                                                                         | [User Calendar Feature Plan](./user-calendar-feature-plan.md)                                                                             |
| Collab Presentations              | Phase 10 testing                   | Phases 0-10 are implemented, including bounded accessibility semantics/audits, heterogeneous performance and malformed-file gates, recovery/CRDT soak coverage, and a release-validation matrix. Physical platform, screen-reader, package, crash/encryption/history/resource-soak, Android, PowerPoint, Google Slides, and Keynote evidence remains open.                                                          | [Collab Presentations Plan](./presentation-tool-plan.md), [Release Validation](../build/presentation-release-validation.md)               |
| Digital ink and annotation        | Phase 10 testing                   | Phase 10 code and automated hardening are implemented. Complete the physical platform/input/accessibility/resource matrix and multi-client release soak before sign-off.                                                                                                                                                                                                                                            | [Digital Ink And Annotation Plan](./digital-ink-and-annotation-plan.md), [Release Validation](../build/digital-ink-release-validation.md) |
| Flatpak distribution              | Planned                            | Choose self-hosted Flatpak versus direct Flathub, remove build-time network dependence for Flathub, audit permissions, add publishing/signing, and write public-channel installation docs.                                                                                                                                                                                                                          | [Flatpak Distribution Plan](./flatpak-distribution-plan.md)                                                                               |

### Linux hosted credential acceptance

- [x] Route automatic restore, token rotation and encrypted replica access through prompt-free Linux credential operations. Manual restore and password sign-in use the saved server’s storage preference.
- [x] Verify that repeated reads leave a disposable GNOME login keyring locked and that a new daemon and client recover the rotated credential after login.
- [ ] Verify the packaged desktop app across a Hyprland logout, reboot and screen lock with a remembered hosted account and pending offline edits. Check that unlock resumes sync and explicit logout clears the saved session.

### Desktop board layers and output

- [x] Verify the 0.9.6 desktop, server and admin web manifests and Android 0.8.9 (8009). Both [dependency audits](../build/security-advisories.md#dependency-updates-for-pr-177) passed with the existing scan policy.
- [x] Add same-vault Kanban sub-boards and canvas child cards, with a one-level miniature, return trail and motion preferences.
- [x] Add a print preview and direct PDF export for the active layer in each view.
- [x] Exercise creation, linking, nested edits, return navigation, unlinking and reduced motion in Chromium with an in-memory vault. Compare print output and exported PDFs for a four-page A4 board and a Letter canvas with an embedded image and child diagram.
- [ ] In a packaged desktop build, edit and reopen multiple levels, move a linked folder and refresh the parent preview. Check returning through breadcrumbs with reduced motion enabled.
- [ ] In a hosted vault, verify create, link, unlink and read-only access from two accounts. Check offline saves and reconnect.
- [ ] Compare native printing and exported A4 and Letter PDFs for a long filtered board and a canvas with offscreen cards, nested diagrams and image previews.

### Desktop workspace workflow acceptance

- [x] Combined the seven review branches and tested SQL table copying, reopening a closed document, linked-note extraction, missing image references, document locations, chat message lookup, and repeated starts of the same lecture.
- [ ] In a packaged desktop build, copy a query result into lecture notes, extract a paragraph, then close and reopen the handout at its saved page. Repair a moved image in print preview and check the exported PDF.
- [ ] With two hosted accounts, follow a document location and a Kanban card’s source message from each account. Verify what each reader sees before and after their access changes.
- [ ] Start two occurrences of the same calendar series with a template, handout, and SQL script. Reopen each occurrence and check its note and attachments after an app restart.

### Desktop Performance And Correctness Audit

- [x] Close desktop file tabs on middle-button release and consume the gesture through release over another pane.
- [x] Reproduced the unintended paste on the original tab bar with WebKitGTK 2.54.4, GTK 3 and a private X11 primary selection. Active and background closes, release over the editor and an intentional editor paste passed with the fix.
- [ ] Confirm the gesture in a packaged Hyprland session with the user's clipboard configuration.

Reviewed separately on **2026-10-14**. The
[desktop audit](../audits/desktop-performance-and-bugs-2026-10-14.md) is complete:
8 bug entries, 10 investigation items and 70 optimization opportunities with
source references and validation targets. **B01–B08 corrections are implemented;
native acceptance and follow-up design remain open**
in [Desktop Audit Fixes](./desktop-audit-fixes.md). Batch 1 implements guarded
save-before-navigation, Unicode/search/listener fixes, unique staging writes,
PDF lifetime/view settings, preview revision checks and canvas pixel bounds,
plus initial native-drop, legacy-chat and Kanban overflow corrections. The user
confirmed the external-drop follow-up working. Batch 2 adds replica reopening and
offline-marker/checkpoint preservation, native-to-view refresh notifications,
coalesced sync, cache-first annotations and pending-edit protection. Batch 3 adds
canvas load/save/checkpoint guards and gesture serialization, bounded preview
queues/revision caches, rendered internal thumbnails, PDF resource reuse and
scroll restoration, safe hosted source refresh, shared UI controls and dynamic
file-tree context. On **2026-10-19**, after merging PR #96 and updating the installed git build,
the user reports the recurring canvas live-edit/save issue is no longer observed
and the application feels substantially faster, especially with repeated/stale
loading removed. This closes the reported live-editing symptom; measured
performance, navigation/reopen/restart and the broader native acceptance matrix
remain open. **Hosted non-live canvas saving also passed the user retest on
2026-10-19:** after confirming the server had not received the merged fixes,
the user updated the test server and reports the issue appears fixed. This
closes the reported recurring-conflict symptom. Batch 4 scopes note-index/file-tree/snippet
publication, coalesces index jobs, escapes Markdown render errors and upgrades
the dependencies flagged by PR #96's security scan. Batch 5 guards grid document
replacement/workspace/layout/resize transitions, retains every pane's save
registration, and serializes local compare-and-write operations within the app
process. Batch 6 makes local preview metadata/payload publication atomic and
integrity-checked, and serializes OCR initialization/jobs/language changes with
per-worker progress and idle ownership. Batch 7 shares formula runtime ownership
between desktop/Android, orders release after submitted work, coalesces trailing
requests and isolates late results/workbook lifetimes. Native global formula
locking/scheduling and explicit volatile recalculation remain open. Current checkboxes in the desktop audit and reported-regression
supplement distinguish implemented, partial and open work. Native acceptance,
process-death recovery and full-fidelity asset thumbnails remain open. Batch 8
adds bounded memory-only OCR result retention, native normal-quit save gating and
stale/deleted-file write checks. Batch 9 completes R03 app-owned mutation
coordination across namespace/document/restore/import/export/encryption paths.
External-writer atomicity and durable recovery remain separate
[planned follow-up work](./local-file-external-writer-recovery.md);
extensionless wikilink rename resolution is tracked separately in Batch 9.
R09 is a confirmed hosted indexing capability gap requiring feature work.
Performance and broader UI inventories remain separate from bug corrections.
Prioritize pending-edit loss during navigation, Unicode search panics, native
staging collisions, PDF resource cleanup, stale searches/listeners, and bounded
merge/index/asset work. Establish native measurements before claiming speedups.
This is an audit backlog, not a replacement for the other product plans.

The first performance implementation batch (**2026-10-20**, O64) consolidates
native/server text merging with explicit input/work budgets and a 4 MiB diff
table ceiling. Over-budget cases retain the existing conflict policy. O70 gains
an opt-in synthetic merge benchmark; native latency/RSS and the broader
measurement release gate remain open. See the batch tracker for validation.
The next batch (**O01/O04**, 2026-10-20) defers shell/grid/chat/print views and
consolidates desktop/Android PDF consumers on one compatibility runtime/worker.
O09 gains production-manifest reporting and boundary assertions. Artifact-size
reductions are recorded separately from outstanding native startup/first-use,
worker-memory and full PDF-feature acceptance.
The **Startup, Bundles And Packaged Assets** implementation category is now
complete (**O01–O09**, 2026-10-20): root modals and the glyph catalog are deferred,
uncommon Markdown grammars load on demand, duplicate font formats are removed,
offline OCR assets are integrity-checked, and production asset budgets gate both
desktop builds and CI. Chromium exercised the feature paths and offline WASM
OCR; Linux WebKitGTK loaded all view modules and rendered PDF fixtures. Native
launch/heap timing, installed asset URLs and the remaining physical platform
matrix stay open under release acceptance/O70, not hidden as completed tests.
See [Startup Performance](../desktop/startup-performance.md) and Performance
Batch 3 in the implementation tracker. The **React State, Session Ownership And Navigation (O10–O16)** category is implemented
(**2026-10-20**) in Performance Batch 4: narrow subscriptions, deferred/bounded view metadata,
transactional tab close, serialized detached session recovery, shared pane read/live
resources and local frame-coalesced resize geometry. Validation and outstanding
native acceptance are tracked there. **Vault Listing, Indexing And Search (O17–O28)** is implemented in Performance
Batch 5: path deltas, persistent encrypted-aware local search records, result
paging, reverse links, bounded native workers, windowed tree rows, revision maps
and attachment discovery. See [validation and remaining native acceptance](../desktop/vault-listing-performance.md).
**Markdown, Math And Graph (O29–O36)** is implemented in Performance Batch 6:
transaction checkpoints, retained preview blocks/assets, bounded math workers,
visibility-budgeted plots, on-demand WebGL, worker graph layout and bounded icon
search. See [budgets, evidence and outstanding native acceptance](../desktop/markdown-math-graph-performance.md).
**Previews, PDF, Images And OCR (O37–O51)** is implemented in Performance Batch 7
(**2026-10-21**): scoped binary assets, shared cancellable previews, native
thumbnails, PDF canvas/cache budgets, disposable disk GC, image workers, bounded
native OCR/downloads, and account-aware avatar refresh. O39/O47 remain implemented;
O48 remains superseded by R08. See [limits, evidence and native acceptance](../desktop/previews-pdf-images-ocr-performance.md).
**Structured Editors, History And Export (O52–O63)** is implemented in Performance
Batch 8 (**2026-10-21**): structured checkpoints, incremental/cancellable formula
IPC, byte-bounded undo, structural indexes, visibility-owned media, incremental
ink/graph derivation and transferable exports with atomic binary publication.
See [budgets, evidence and outstanding native acceptance](../desktop/structured-editors-history-export-performance.md).
**Native Storage, Collaboration, Calendar And Background Work (O64–O70)** is
implemented in Performance Batch 9 (**2026-10-21**); O64 was already implemented.
Bounded/recoverable sockets, encrypted CRDT deltas, incremental calendar work,
shared/deadline polling, completed-result/drag leases and opt-in diagnostics are
shipped. Separate opt-in qualification requires real version-matched performance
reports for Linux, Windows and macOS; desktop builds do not depend on those reports. See [limits and qualification procedure](../desktop/native-background-performance.md).
**O01–O70 are checked off** (O48 superseded). Native release acceptance remains
open: installed/physical platform tests, multi-client offline/reconnect/conflict
soak and the measurement matrix require actual evidence. No cross-platform RSS,
GPU or startup certification is inferred from unit/build success.

The **UR15 UI flicker follow-up (2026-10-20)** removes routine folder/sidebar/view
and settings-category entrance fades while preserving document keys and menu
motion. The modal follow-up also removes shared dialog/backdrop fades and
Settings’ extra entrance after user confirmation of remaining modal flashes.
Chromium and offscreen Linux WebKitGTK keep the changed content opaque; installed compositor/user confirmation remains open. See the
[implementation tracker](./desktop-audit-fixes.md#ui-flicker-follow-up--ur15).

The **Markdown follow-up UR16–UR18 (2026-10-20)** bounds math/merge dialogs,
removes growing blank code-block space, and reuses file-tree previews for file
links in Markdown editing/reading views. Repository and rendered Chromium/WebKit
checks pass; installed native acceptance remains open in the
[implementation tracker](./desktop-audit-fixes.md#markdown-layout-and-file-link-previews--ur16ur18).
The separate O29–O36 batch is implemented; broader preview performance findings retain their checklist status.

### Web Interface Performance And Correctness Audit

Reviewed separately on **2026-10-14**. The
[web interface audit](../audits/web-interface-performance-and-bugs-2026-10-14.md)
is complete: 9 bug entries, 8 investigation items and 45 optimization
opportunities covering the browser account/admin interface and the server
workloads it calls. **Fix implementation is not started.** Prioritize stale
refreshes, truthful logout/permission errors, storage resilience, modal/select
keyboard behavior, stable permission rows and unsaved backup settings. Then
reduce polling fan-out and bound archive memory. Live browser, database and
multi-client profiling remain required; this is not a full server product audit.

### Android Performance And Correctness Audit

Reviewed separately on **2026-10-14**. The
[Android audit](../audits/mobile-performance-and-bugs-2026-10-14.md) is complete:
9 bug entries, 10 investigation items and 50 optimization opportunities across
the companion frontend, Android/native adapters and shared workloads.
**Targeted shared implementation has begun:** desktop batch 7 repairs mobile
MR07 formula ownership/release ordering. The wider Android backlog remains open.
Prioritize stale vault loads, permanent
autosave retry loops, URI upload routing, unsaved note exits, scoped destinations,
safe download completion and cumulative response limits. Then reduce hidden
polling/resume duplication and measure startup/PDF/transfer memory. Device,
release, process-death, accessibility and battery evidence remain open. This
backlog supplies acceptance contracts for the full mobile overhaul; it does not
claim standalone local vaults or editor parity are implemented.

### Reported Regressions Across The App

The [reported-issue reconciliation](../audits/reported-regressions-2026-10-14.md)
tracks **14 user reports**: the 13 received on **2026-10-14** and the
**2026-10-15** math-block evaluation keyboard-shortcut failure (UR14). Existing
audit IDs are preserved, with reported gaps tracked under UR01–UR14. **Desktop fix implementation is
in progress** in [Desktop Audit Fixes](./desktop-audit-fixes.md). Prioritize
canvas save reliability, cache-first/offline freshness,
external-drop targeting, PDF state retention and measured canvas/preview latency.
The backlog also includes rendered internal previews, shared UI consistency,
legacy chat/sidebar navigation, Kanban scrolling and mobile drawing-mode
reconciliation. UR14 is confirmed working by the user on 2026-10-19; a muted math-block shortcut
hint and full-editor keyboard/undo/ownership guards are implemented. No cause is
claimed for the earlier transient failure.
Platform reproduction remains required; existing cache-first,
auto-refresh, scrolling and shared ink mechanisms should be repaired/extended
rather than assumed absent.

### Completed Accounts And Collaboration Expansion

Accounts and the original internal-preview delivery are complete and
[archived](../archive/accounts-and-previews-plan.md), including desktop and
Android server profile editing. Admin-issued password reset links are also
implemented. Native picker/lifecycle checks remain recurring release gates.

- **Testing**: shared cursor-based vault chat, send permissions, idempotent
  retries, native encrypted outbox and Android chat UI. Physical lifecycle and
  Keystore evidence remains a release gate.
- **Testing**: desktop/Android direct and group inboxes, join-time history,
  monotonic unread/read positions, ownership protection and message notices.
  Physical/native lifecycle and multi-device delivery checks remain.
- **Testing**: admin-created teams, public/private channels, explicit team roles,
  archive/restore, audited oversight and opt-in library association across web,
  desktop and Android. Physical multi-device/live-session release checks remain.
- **Not started**: authenticated browser libraries and organization-owned vault
  custodian transfer. Existing library associations retain their custodian and grants.
- **Planned**: folder/file ACLs and authenticated share links. Anonymous guests,
  document workflows and voice/video remain **Deferred**.

The expansion sequence and open product decisions are in
[Teams, Chats, And Shared File Libraries](./teams-chat-and-file-sharing-plan.md).
Mobile delivery uses that shared model through the new full-app plan.

### Document Preview Expansion

**Planned**, outside the completed original preview scope:

1. Measure cold/warm generation, transfer, memory and Android timings against
   maintained fixtures before setting production budgets or claiming speedups.
2. Add scene-faithful deck/ink/worksheet thumbnails in bounded workers, retaining
   summaries as fallback. Do not execute document scripts or fetch arbitrary URLs.
3. Add server PDF/resized-image generation with explicit decoder dependencies,
   process isolation, time/memory limits and deployment validation.
4. Add conditional responses and bounded account-scoped client caching.
   Authorization, offline-copy permissions, logout and replica removal govern
   access and retention; cached content must not bypass permission denial.
5. Add Android file-list previews and optional generation after committed
   revisions, without eagerly rendering entire vaults. The Android portion is
   owned by [mobile Phase 3](./mobile-full-app-plan.md#phase-3--file-workflows-and-previews).

The archived account/preview contract remains the implemented baseline; fuller
rendering and server PDF/image support have not shipped through this plan.

## Recommended Dependency Order

1. Deliver the teams/chat/library shared contracts before the full mobile
   overhaul consumes them. Carry forward the Android lifecycle/release matrix;
   local-vault Phase 0 follows this collaboration foundation.
2. Route future server/native feed, map, webhook, or preview integrations
   through the completed shared outbound-network policy.
3. Complete the calendar Phase 9 maintained external-client interoperability
   matrix.

Circuit simulation and Flatpak distribution can proceed independently, subject
to normal release and platform capacity.

Advanced Tables is also an independent product stream. Its Phase 0 technical
proof should precede any editor implementation because formula-engine,
virtualization, and licensing choices determine the feasible workbook limits.

Collab Presentations is in Phase 10 release testing. The native `.deck` domain,
desktop editor, presentation mode, collaboration, Android viewing, export,
animation, accessibility semantics, and automated hardening are implemented.
The remaining gate is the physical platform, assistive-technology, package,
third-party application, recovery, security, and resource-soak matrix in the
[Presentation Release Validation](../build/presentation-release-validation.md).

Digital Ink and Annotation is a planned cross-platform product stream. Its
Phase 0 must prove real pen/tablet input, bounded low-latency stroke rendering,
and deterministic vector/raster export. The standalone `.ink` editor should be
implemented before existing PDF and image annotations migrate to its shared
engine.

## Project Details

### Full Mobile App

The source audit is complete; overhaul implementation has not begun. The
[full-app plan](./mobile-full-app-plan.md) owns the delivery sequence:

- Phases 0-2, **Not started**: contracts/device proof, standalone local vaults,
  backup/recovery, and migration of existing editors. This is the first release
  milestone; a server must be optional.
- Phases 3-4, **Planned**: file organization/search/recovery, Android previews and
  touch authoring depth, delivered as separate editor projects.
- Phase 5, **Planned**: text collaboration using the teams/chat server plan.
- Phase 6, **Planned / recurring release gates**: Android file integration,
  accessibility/tablet behavior, migrations, device evidence and distribution.
- iOS, **Deferred discovery**: separate feasibility and release plan required.

The old companion Phase 7 remains **Testing / release work** for lifecycle,
signing, reproducible packaging, error handling and public reverse proxies;
carry its unfinished evidence into the new release matrix. The old Phase 8
expansion bucket is superseded, not an additional implementation stream.
Background sync, notification delivery and widgets remain implemented and
archived; their physical device/release matrices must still be maintained.

### Advanced Tables

Open tracker entries:

- Phases 0-2, **Complete**: the `.sheet` schema, bounded formula boundary,
  document domain, virtualized desktop editor, and normal vault lifecycle are
  implemented.
- Phases 3-9, **Testing**: formulas, spreadsheet interactions, data tools,
  hosted/offline collaboration, charts/analysis, Collab references, note
  embeds, snapshot data connections, the mobile workbook experience, and
  release hardening are implemented and remain under integration and physical
  multi-client testing. Phase 8's remaining gate is large-sheet memory and
  process-recreation validation on physical Android devices. Phase 9's
  remaining gate is filling in the Windows, macOS, and Android rows of
  [Advanced Tables Release Validation](../build/advanced-tables-release-validation.md)
  from real runs on those platforms.
- Phase 10, **Testing**: bounded native `.xlsx`/`.csv` import into a new
  `.sheet`, `.xlsx`/`.csv` export, honest conversion reports, and CSV
  formula-injection protection are implemented, with the support matrix
  published in
  [`.sheet` Conversion Support Matrix](../desktop/sheet-conversion.md).
  External formats remain conversion targets rather than live or losslessly
  compatible document models. The remaining gate is validating conversion
  against files produced by Excel, LibreOffice, Google Sheets, and Numbers.

### Collab Presentations

Open tracker entries:

- Phase 0, **Testing**: the `.deck` schema, units, and limits are frozen, and
  shared scene rendering, text layout, same-text-box live collaboration, the
  Lexical evaluation, PDF/image output, and PowerPoint export are proven — see
  the [Phase 0 Contract](./presentation-phase0-contract.md). Open: the text
  probe in the Linux (WebKitGTK), Windows, and Android app WebViews, and the
  exported fixture in PowerPoint and Google Slides.
- Phase 1, **Complete**: `.deck` is an ordinary local and hosted vault document
  — creation, validation on client and server, references, history, sessions,
  view state, and a display-and-navigate `DeckView`.
- Phase 2, **Complete**: the desktop scene editor — slide rail, stage zoom and
  pan, selection and transforms, crop, grouping, ordering, alignment,
  snapping, rulers, keyboard, clipboard, and bounded undo/redo.
- Phase 3, **Complete**: in-place rich-text editing with a toolbar, lists,
  links, spacing, auto-fit, font-fallback display, and CJK line breaking;
  placeholder prompts, overrides, reset, and layout switching; theme editing;
  the master and layout editor; speaker-notes editing; and four built-in
  designs as ordinary deck content.
- Phase 4, **Complete**: the full shape gallery, lines with arrowheads and
  endpoint editing, images (vault, file, paste, drop), editable tables,
  charts with explicit `.sheet` range snapshots and refresh, linked-document
  previews, and stable slide exports for notes.
- Phase 5, **Complete**: slide show and presenter view (notes, timer, next
  slide, display choice, recovery when the audience window is lost), ink,
  laser, and blank screens that never change the deck unless kept, PDF with
  a searchable text layer, handouts with notes, slide images, and print.
- Phase 6, **Complete**: live hosted editing through `LiveDocumentKind::Deck`
  with a deck codec shared by desktop and server (rich text as `Y.Text`,
  atomic geometry, order repair), draft rebasing for two people in one text
  box, presence on slides and objects, viewers following live, and offline
  edits through the shared replica.
- Phase 7, **Complete**: compatible PowerPoint export through a first-party
  OOXML writer in a worker, with masters and layouts, the deck theme, groups,
  fields, native charts and tables, formatted notes, an export report, and a
  LibreOffice visual comparison. PowerPoint and Google Slides checks remain
  release validation items.
- Phase 8, **Complete except physical-device release checks**: Android viewing,
  presentation, following, and opted-in phone remote control are implemented;
  remotely enabled shows are discovered app-wide through a same-account
  floating bubble and route directly into the matching deck and remote.
  Same-LAN WebRTC control now carries commands and a calibrated Android motion
  laser directly when possible, with awareness relay fallback. Presentation
  settings persist defaults and opt-ins, and a phone may start a deck already
  open on a specifically targeted, opted-in desktop. Physical multi-vendor
  sensor and network-topology evidence remains open.
- Phase 9, **Complete**: bounded slide transitions and object animation
  timelines are authored and played across the main and audience windows;
  PowerPoint exports the compatible transition subset and reports animation
  omissions.
- Phase 10, **Testing**: automated performance, malformed-file, accessibility,
  recovery, and collaboration hardening is implemented. Complete the physical
  platform, assistive-technology, packaging, encryption/history/crash, resource
  soak, and third-party application matrix in
  [Presentation Release Validation](../build/presentation-release-validation.md).
- General-release hardening Phase 1, **Complete**: the formatting row no longer
  moves the canvas when selection changes, blank-canvas arrow navigation is
  focusable, resolved fonts gain bundled/platform fallbacks, and native
  fullscreen presentation fits the generated playback SVG through its animation
  wrapper. Multi-monitor behavior remains in the physical release matrix.
- General-release hardening Phase 2, **Complete**: a first click edits text
  boxes with keyboard focus retained by the in-place editor, object builds have
  a dedicated automatic/click-step animation tree, and playback accepts 36
  PowerPoint-aligned entrance, emphasis, and exit effects. PPTX export continues
  to report object animations as omitted until that interchange subset is
  implemented and validated.
- Phase 11, **Deferred**: bounded PPTX import into a new `.deck`; import is not
  required for the first production release.

### Digital Ink And Annotation

Open tracker entries:

- Phases 0-5, **Complete**: the frozen schema/input contract, physical device
  validation, shared ink domain, first-class New Drawing lifecycle,
  desktop/mobile editors, and advanced tools.
- Phases 6-7, **Complete**: hosted/offline collaboration and source-linked,
  deterministic PNG/SVG/PDF export.
- Phases 8-9, **Complete**: PDF and image annotations use the shared engine,
  including capability-driven anchored-view adapters, hosted/offline
  persistence, and explicit flattened-copy export.
- Phase 10, **Testing**: accessibility and targeted-rendering changes plus the
  automated malformed-content, scale, recovery, and CRDT soak gates are in;
  physical platform/input/resource evidence remains the release blocker.
- Phase 11, **Deferred after evaluation**: handwriting/math recognition has no
  suitable cross-platform offline engine, and bounded InkML interchange is not
  required for 0.8.0. Revisit only in response to concrete demand.

### Electronic Circuit Simulation

Open tracker entries:

- Phase 6.1, **In progress**: reconcile the tracker with the electrical model
  capabilities already implemented and finish any remaining document-model
  acceptance work.
- Phase 6.4, **In progress**: finish runtime integration details, including any
  progress behavior still deferred by the current polling model.
- Phase 6.6, **In progress**: nonlinear DC-bias small-signal linearization,
  retained native AC jobs, persisted analysis configuration, transfer-function
  normalization, and Bode UI.
- Phase 6.7, **Planned**: mixed-signal bridges and deterministic scheduling.
- Phase 6.8, **Planned**: local derived-result caching and collaboration rules.
- Phase 6.9, **Planned**: numerical hardening, stress/fixture coverage, platform
  budgets, documentation, and release gates.

The logic-editor plan's Phase 6 points to this same workstream.

### User Calendar

Open tracker entries:

- Phase 9, **Testing**: hosted discovery, collection/report/sync-token support,
  ETag-guarded resources, shared operation-log writes, recurrence resources, and
  revocable app passwords are implemented. DAVx5, Thunderbird, Apple Calendar,
  and one additional maintained client still require interoperability testing.

### Flatpak Distribution

The local Flatpak build is a working packaging baseline. Public distribution is
unfinished. Resume by choosing the target channel, then update the plan with a
status tracker once that decision has been made.

## Completed Plans

These documents are retained for architecture and implementation history but
have no open tracked phases:

- [Document Session And Collaboration Stability Plan](../archive/document-session-collaboration-plan.md)
- [Background Running Plan](../archive/background-running-plan.md)
- [Background Running Phase 0 Contract](../archive/background-running-phase0-contract.md)
- [Notification System Plan](../archive/notification-system-plan.md)
- [Notification System Phase 0 Contract](../archive/notification-system-phase0-contract.md)
- [OCR Implementation Plan](../archive/ocr-implementation-plan.md)
- [Rust Crate Boundary Refactor Plan](../archive/rust-crate-boundary-refactor-plan.md)
- [Rust Crate Boundary Phase 0 Baseline](../archive/rust-crate-boundary-phase0-baseline.md)

The logic editor's completed phases remain documented in its plan, while its
only open phase is represented by the circuit-simulation workstream above.

## Recurring Maintenance

The following are ongoing release/operations work rather than finite feature
projects:

- [Security Advisory Tracking](../build/security-advisories.md): accepted dependency
  advisories and removal conditions.
- [Release Security Review](../server/security-review.md): repeat before releases
  and after high-risk server changes.
- [Versioning And Releases](../build/versioning-and-releases.md): release-channel and
  version-alignment procedure.

## Keeping This Index Current

When a project phase changes:

1. Update the canonical plan's progress tracker first.
2. Update the matching summary and remaining-work text here.
3. Move fully completed plans to the completed section.
4. Do not list incidental `TODO` comments or speculative ideas as committed
   projects.
5. Review this document as part of release preparation.
