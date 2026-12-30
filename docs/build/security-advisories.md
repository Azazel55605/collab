# Security Advisory Tracking

This document tracks every dependency security advisory that the project's
automated scans currently surface but that is **not yet resolved by an upgrade**,
along with the reasoning for each accepted risk. It is the human-readable
companion to the machine-readable ignore lists in
[`.cargo/audit.toml`](../../.cargo/audit.toml) and
[`pnpm-workspace.yaml`](../../pnpm-workspace.yaml): every advisory ignored there
must have a corresponding entry here explaining _why_ and _what would let us
drop the ignore_.

Keep these files in sync. When you add or remove an audit ignore, update the
matching entry below in the same change.

## How scanning works

The `Security Scan` workflow (`.github/workflows/security-scan.yml`) runs:

- `cargo audit` over the Rust workspace lockfile, honoring the ignore list in
  `.cargo/audit.toml`. A **vulnerability** fails the job (exit 1);
  **informational** advisories (`unsound`, `yanked`) are reported as
  non-failing warnings.
- `pnpm audit --audit-level high --ignore-registry-errors` over the JavaScript
  dependencies, using the pinned pnpm 11 toolchain.
- Trivy over the built server container image (`HIGH`/`CRITICAL`, fixable only).

Prefer fixing an advisory with a dependency upgrade. Only add an ignore when
there is genuinely no upgrade path (the fix is unreleased, or a pinned upstream
crate blocks it) **and** the vulnerable code path is not reachable in a way that
matters for this project.

## Accepted (ignored) advisories

These advisories fail the scan unless ignored, so each entry is an explicit,
documented decision. An ignore is not a substitute for remediation: when the
registry version remains vulnerable but the installed package is locally
patched, the patch and a regression test must be committed alongside it.

### GHSA-vfj7-8cjw-p6xm — `braces` 3.0.3 (nested-pattern stack exhaustion)

- **Severity:** high. Deeply nested brace patterns can exhaust the Node.js call
  stack in the recursive compiler and expander.
- **Dependency path:** `shadcn` → `fast-glob` → `micromatch` → `braces`, with a
  second path through `shadcn` → `ts-morph` → `@ts-morph/common`.
- **Why the installed code is fixed:** `patches/braces@3.0.3.patch` rejects brace
  nesting beyond 100 levels while parsing, before either recursive walker sees
  the AST. `scripts/security-dependency.test.ts` exercises both compiler and
  expander paths with the adversarial shape.
- **Why the audit ignore remains necessary:** no fixed `braces` release is
  published. pnpm's registry audit evaluates the `3.0.3` version label and does
  not inspect the reproducible local patch, so it otherwise reports the
  mitigated package as vulnerable.
- **Remove the ignore and patch when:** upstream publishes a fixed release and
  the `micromatch` dependency range resolves to it.

There are currently no Rust advisory ignores. The RSA dependency was removed
from the resolved graph by the SQLx upgrade described below. The desktop
MariaDB adapter uses that SQLx 0.9 transport. The local SQLite editor shares the
fixed bundled SQLite library with SQLx.

## Dependency updates for PR #177

The JavaScript scan flagged one critical and three high advisories. The
lockfile now resolves Vite to 8.3.7 and both the direct and Mermaid copies
of DOMPurify to 3.5.2. The overrides for `parse5` 8.1.1 and `es-toolkit`
1.53.1 stay within the ranges declared by jsdom and Mermaid.

The Rust lockfile updates `serde_json` to 1.0.157 (RUSTSEC-2026-0649,
RUSTSEC-2026-0650 and RUSTSEC-2026-0659), `zbus` to 5.19.2
(RUSTSEC-2026-0724 and RUSTSEC-2026-0740) and `zvariant` to 5.15.2
(RUSTSEC-2026-0741).

Both audits passed with unchanged thresholds and ignore lists. The npm
audit reported 15 moderate and four low findings. Cargo reported 19
warnings, including the maintenance notices below.

## Dependency updates for PR #116 (2026-11-10)

The failing dependency job reported one critical and ten high-severity findings.
The lockfile now resolves the affected packages to these patched releases:

| Package                          | Previous release | Fixed release | Resolution                                                                                                                                            |
| -------------------------------- | ---------------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dompurify` (Mermaid dependency) | 3.4.16           | 3.4.17        | Raise the existing compatible override to match the direct dependency.                                                                                |
| `body-parser`                    | 2.3.0            | 2.4.0         | Compatible with Express 5.3's `^2.3.0` requirement.                                                                                                   |
| `undici` 7                       | 7.30.0           | 7.30.1        | Raise the existing override within the parents' Undici 7 ranges.                                                                                      |
| `systeminformation`              | 5.33.15          | 5.33.16       | Patch update within dotenvx's declared range.                                                                                                         |
| `zod` 4                          | 4.6.5            | 4.6.7         | Dedupe the older ESLint dependency onto the already-used fixed release.                                                                               |
| `happy-dom`                      | 20.14.6          | 21.0.4        | Upgrade the Lexical packages together from 0.52.0 to 0.53.0; the new headless parent explicitly requires `^21.0.4`. Vitest permits this peer version. |

In particular, [the Happy DOM host-code-execution fix](https://github.com/advisories/GHSA-834v-8h66-3h79)
is in 21.0.4, so upgrading only to 20.14.7 would leave a high-severity finding.
The Lexical parent upgrade avoids forcing an unsupported Happy DOM major through
an override. Lexical remains a development/evaluation dependency.

A fresh registry audit of the updated lockfile reports **zero high and zero
critical findings**, with six moderate and three low findings remaining. These
remain visible at the existing CI threshold; no advisory ignore or scan setting
was added or weakened. The existing reproducible `braces` patch/ignore remains.

### Rust audit findings reached after the JavaScript fixes

A freshly fetched RustSec database also found two vulnerabilities in the old
lockfile; the failing CI run had stopped before executing its Rust audit step.

- **RUSTSEC-2026-0385:** `ctutils` 0.4.3 may generate non-constant-time secret
  comparisons. A compatible lockfile update selects 0.4.8 (fixed in 0.4.4).
- **RUSTSEC-2026-0459:** bundled SQLite can expose uninitialized page-cache
  memory when opening crafted database/WAL pairs. SQLx 0.9.0 accepts
  `libsqlite3-sys >=0.30.1, <0.38.0`, excluding the fixed 0.39 release line.
  The [manifest-only SQLx SQLite backport](../../vendor/sqlx-sqlite/UPSTREAM.md)
  permits only `>=0.39.0, <0.40.0`; the driver source and licenses remain
  byte-identical to the published archive and are checksum-tested.

The backport preserves bundled SQLite and all calendar/local-store functionality.
No Rust advisory ignore is added. Native desktop/Android database acceptance
remains a release requirement after rebuilding with the new bundled SQLite.

## TLS verification advisories resolved in PR #108 (2026-10-21)

The refreshed CI database found three vulnerabilities missed by the earlier
local scan against a cached database:

| Advisory                                                                                                                                     | Affected lockfile release | Patched release now locked |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | -------------------------- |
| [RUSTSEC-2026-0382](https://rustsec.org/advisories/RUSTSEC-2026-0382) — certificate verification may accept distrusted intermediates         | `rustls-webpki` 0.103.15  | **0.103.16**               |
| [RUSTSEC-2026-0381](https://rustsec.org/advisories/RUSTSEC-2026-0381) — bundled roots permit trust in distrusted emSign intermediates        | `webpki-roots` 1.0.6      | **1.0.10**                 |
| [RUSTSEC-2026-0383](https://rustsec.org/advisories/RUSTSEC-2026-0383) — bundled certificates permit trust in distrusted emSign intermediates | `webpki-root-certs` 1.0.6 | **1.0.10**                 |

These are compatible lockfile updates within the existing parents' dependency
ranges. No TLS verification is disabled, and no advisory ignore is added. The
existing explicit per-server invalid-certificate option is unchanged. Rebuild
native desktop/Android and server artifacts to consume the fixed dependencies.
Validation uses a freshly fetched RustSec database; a cached `--no-fetch` scan is
not evidence that the latest published advisories are absent.

## ZIP extraction vulnerabilities resolved in the 2026-10-19 PR #96 follow-up

The refreshed PR scan found three vulnerabilities in `zip` 4.6.1:

- **RUSTSEC-2026-0367:** extraction preserves attacker-supplied SUID/SGID bits.
- **RUSTSEC-2026-0368:** extraction can create symlinks outside its destination.
- **RUSTSEC-2026-0369:** extraction can change permissions through those symlinks.

All workspace ZIP users now resolve to **9.0.5** (patched in `>= 9.0.0`).
The Windows Tauri updater calls the affected extraction API. Upstream updater
2.13.1 and 2.14.0 still require ZIP 4, so a lockfile-only update cannot remove it.
The narrowly scoped [vendored updater backport](../../vendor/tauri-plugin-updater/UPSTREAM.md)
changes only that dependency requirement to ZIP 9. The original 2.13.1 Rust
source, permissions, build script and licenses remain unchanged and have a
checksum regression; its version still matches the JavaScript bindings.
No update format is disabled and no Rust audit ignore is added. Extraction
regressions exercise external symlink rejection and privileged permission-bit
stripping. Remove the backport when compatible upstream updater support lands.
Native signed-update acceptance remains required before release.
The XLSX and hosted vault importers propagate ZIP 9's fallible entry-name decoding
errors instead of skipping malformed entries; conversion fixtures use the same
updated API.

The refreshed local audit reports **zero vulnerabilities and six informational
warnings**, listed below. `.cargo/audit.toml` remains empty of ignores.

## Vulnerabilities resolved in the 2026-10-15 PR #96 follow-up

The failing PR dependency scan reported **nine Rust vulnerabilities**. Compatible
lockfile upgrades resolve all nine without adding audit ignores:

- **`quinn-proto` 0.11.15 → 0.11.18** resolves
  [RUSTSEC-2026-0338](https://rustsec.org/advisories/RUSTSEC-2026-0338.html),
  [RUSTSEC-2026-0339](https://rustsec.org/advisories/RUSTSEC-2026-0339.html),
  [RUSTSEC-2026-0340](https://rustsec.org/advisories/RUSTSEC-2026-0340.html),
  [RUSTSEC-2026-0341](https://rustsec.org/advisories/RUSTSEC-2026-0341.html) and
  [RUSTSEC-2026-0342](https://rustsec.org/advisories/RUSTSEC-2026-0342.html).
  These cover peer-triggered panics and bypasses of receive/reassembly memory
  limits. The compatible update also resolves its newer random-number helper
  dependencies within the same lockfile.
- **`rustls` 0.23.45 → 0.23.46** resolves
  [RUSTSEC-2026-0346](https://rustsec.org/advisories/RUSTSEC-2026-0346.html),
  [RUSTSEC-2026-0347](https://rustsec.org/advisories/RUSTSEC-2026-0347.html),
  [RUSTSEC-2026-0348](https://rustsec.org/advisories/RUSTSEC-2026-0348.html) and
  [RUSTSEC-2026-0349](https://rustsec.org/advisories/RUSTSEC-2026-0349.html).
  These address session-secret debug output, rejected-ECH buffering,
  unauthenticated certificate-decompression allocation and key-exchange downgrade
  handling.

That scan reported **zero vulnerabilities**, with three informational warnings
at that time. `.cargo/audit.toml` still ignores
nothing. The PR's JavaScript and container vulnerability checks passed before
this follow-up; the failing check was the Rust dependency audit.

## Vulnerabilities resolved in the 2026-10-07 review

- **GHSA-68fv-2mgg-jv7q — `source-map-js` (high).** Raised from **1.2.1**
  to **1.2.2**, within PostCSS and Tailwind's declared `^1.2.1` range.
- **GHSA-6qxp-vccf-f47h — `@modelcontextprotocol/sdk` (high).** Raised from
  **1.30.1** to **1.31.0**, within `shadcn`'s `^1.26.0` range. This corrects
  OAuth authorization-server credential handling in the development CLI.
- **DOMPurify's newly reported low advisories.** The old override forced
  Mermaid's sanitizer to **3.4.13**, despite the direct dependency already
  requesting **3.4.16**. Both paths now resolve to **3.4.16**.
- **Moderate `hono`, `ip-address`, and `postcss-selector-parser` findings.**
  Compatible overrides now resolve to **4.13.7**, **10.7.1**, and **7.1.6**
  respectively. No parent dependency range is overridden with an unsupported
  major version.
- **RUSTSEC-2023-0071 — `rsa` (Marvin timing side-channel).** SQLx **0.9.0**
  makes RSA authentication optional in `sqlx-mysql`. The desktop MariaDB
  adapter uses verified TLS without that optional RSA feature. `rsa` is absent
  from `Cargo.lock`. The corresponding audit
  ignore was removed. The upgrade replaces the old combined
  `runtime-tokio-rustls` feature with `runtime-tokio` and `tls-rustls-ring`.
  SQLx 0.9 also requires literal SQL or a reviewed builder: calendar cleanup
  now uses fixed statements, retention intervals use bound parameters, and
  SQLite schema version assignment appends only the internal integer constant.
  This is dependency removal, not a claim that RSA itself has been patched:
  [RustSec](https://rustsec.org/advisories/RUSTSEC-2023-0071.html) still lists
  no patched version, including the prerelease line. The previous statement
  that `0.10.0-rc.*` fixed the advisory was incorrect. If the optional SQLx RSA feature
  is ever enabled, reassess the advisory rather than restoring the ignore.

## Informational warnings (non-failing)

`cargo audit` also reports `unsound`, `unmaintained`, and `yanked` advisories as
**warnings**. These do **not** fail the scan, so they are deliberately **not**
added to the `.cargo/audit.toml` ignore list — suppressing them would only hide
future signal without changing CI. We still fix any that have an upgrade path and
track the rest here.

### Resolved by upgrade

- **RUSTSEC-2026-0190 — `anyhow` (`unsound`).** `anyhow` 1.0.102 was bumped to
  **1.0.103** (patched in `>= 1.0.103`). `anyhow` is a direct workspace
  dependency, so this was a clean fix.
- **RUSTSEC-2026-0097 — `rand` (`unsound`).** The workspace resolves three `rand`
  versions; the advisory is fixed in `>= 0.8.6` / `>= 0.9.3` / `>= 0.10.1`.
  `rand` 0.8.5 was bumped to **0.8.6** and `rand` 0.9.4 is already patched (the
  older 0.7.3 instance is not reported by the current advisory database).
- **`unicode-segmentation` `yanked`.** Bumped from the yanked `1.13.1` to
  **1.13.3**.
- **RUSTSEC-2026-0194 and RUSTSEC-2026-0195 — `quick-xml` (XML parsing DoS).**
  Bumped Tauri's transitive `plist` from **1.8.0** to **1.10.0**, which moves
  `quick-xml` from **0.38.4** to **0.41.0** (patched in `>= 0.41.0`). The
  matching ignores were removed from `.cargo/audit.toml`.
- **`spin` `yanked`.** Bumped from the yanked **0.9.8** to **0.9.9**.
- **RUSTSEC-2026-0221 — `event-listener` (`unsound`).** Raised from
  **5.4.1** to **5.4.2**, the first patched release. No ignore was added.

### Remaining warnings

These are the warnings emitted by the refreshed advisory database and current
lockfile. Earlier lists of GTK3/unic/rand warnings are not a substitute for a
current scan.

- **RUSTSEC-2024-0429 — `glib` 0.18.5 (`unsound`).** The affected
  `VariantStrIter` iterator is fixed in `>= 0.20.0`. Collab does not use that
  iterator. Tauri's GTK3/WebKitGTK stack, and our Linux gesture/hardware
  acceleration integration, require the 0.18 type family. Updating only our
  direct dependency to `glib` 0.22 does not update GTK's types and cannot clear
  the transitive 0.18 instance. A compatible upstream GTK runtime migration or
  reviewed backport is needed.
- **RUSTSEC-2024-0436 — `paste` 1.0.15 (`unmaintained`).** Lofty brings in
  this build-time macro dependency for desktop audio metadata.

- **Tauri tooling (`unmaintained`).** `proc-macro-error` 1.0.4
  (RUSTSEC-2024-0370) remains through upstream dependencies; there is no
  selectable compatible maintained release. `fxhash` is absent from the
  refreshed lockfile after the Rust major migrations.
- **RUSTSEC-2026-0215 — `smallstr` 0.3.1 (`unmaintained`).** Pulled by `yrs`
  0.28.0 in the shipped collaboration runtime. Replacing it requires upstream
  `yrs` changes or a reviewed fork; `compact_str`/`smol_str` are different APIs,
  not drop-in lockfile substitutions. This is not a build-time-only dependency.
- **RUSTSEC-2026-0370 / RUSTSEC-2026-0371 / RUSTSEC-2026-0372 — `zvariant`
  5.15.2, `zbus_names` 4.3.5 and `zvariant_derive` 5.15.1 (`unmaintained`).**
  These remain in Tauri's desktop integration dependency graph. They require a
  coordinated upstream D-Bus dependency migration; they are not suppressed.

The `httpmock` 0.8 migration removes `async-std` and its
RUSTSEC-2025-0052 warning. No new Rust audit ignores were added. GLib stays
on the GTK3-compatible 0.18 family; JNI stays on 0.21 because 0.22 requires
a separate migration of Android native entrypoints and reference lifetimes.

## npm advisories below the failing threshold

`pnpm audit` fails CI at `high` and above. The project currently reports **no
unmitigated high or critical** npm advisory. The patched high advisory above and
the moderate/low remainder are recorded here so they remain visible decisions
rather than background noise.

Transitive fixes are applied through the `overrides` block in
`pnpm-workspace.yaml` (pnpm 11 no longer reads `pnpm.overrides` from
`package.json`). The rule for that block: an override may only raise a package to
a version its own parent's declared semver range **already permits** — that is a
forced dedupe, not an unsupported upgrade. An advisory whose fix falls outside
the parent's range needs the parent upgraded instead, and does not belong there.

The previously documented moderate `shadcn` subtree findings and low
`esbuild`/`@babel/core` findings are absent from the current scan. Compatible
fixes remain in the lockfile/override policy. `shadcn` stays installed because
`src/App.css` imports `shadcn/tailwind.css`; its CLI code is not shipped.

### Resolved by the npm major migration

**`diff` — GHSA-73rr-hh4g-fpgx** is resolved by `diff` 9.0.0. The removed
`merge` export is replaced with a line-edit three-way merge using `diffArrays`.
Overlapping edits remain conflicts; disjoint edits preserve both sides and
line endings. Regression tests cover insertions, deletions, adjacent edits,
multiple edits, repeated lines, Unicode, and trailing-newline changes.

### `katex` — GHSA-238p-pmpm-9mq7 (trust bypass after prototype pollution)

- **Severity:** low. Pre-existing prototype pollution can bypass KaTeX trust
  restrictions; this advisory does not itself provide prototype pollution.
- **Dependency paths:** direct `katex` **0.16.47** and `mermaid` **12.1.0**
  → `katex` **0.16.47**.
- **Fix:** `katex >= 0.18.2`. Mermaid 12's `^0.16.47` range does not permit
  that release. Do not force an incompatible override; upgrade the parent and
  validate Markdown/math/diagram behavior together. Mermaid 12 still requires the vulnerable KaTeX line, so this advisory
  remains after the tested major migration.
- **Remove this entry when:** both direct and Mermaid paths resolve to a
  patched release after that migration.

## Initial Dependabot PR review (2026-10-07)

The table preserves the initial review, before the compatibility repairs in
#76 and #78. Current remediation is described above and in those PRs.
Compatible Rust updates merged separately as #80.

| PR                                                                            | Local evidence                                                                                                                                                                                      | Recommendation                                                                                                |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| [#75](https://github.com/Azazel55605/collab/pull/75), Rust compatible updates | Workspace compilation passed. Its older container scan reported 29 fixable OS findings; PR #79's later container scan passed with the same Dockerfile.                                              | Rebase/rebuild against the security fixes and require fresh security checks before merge.                     |
| [#76](https://github.com/Azazel55605/collab/pull/76), Rust major updates      | `cargo check --workspace --locked` fails: quick-xml 0.42 changes `local_name()` from bytes to text, breaking SVG validation in `collab-documents`. Further native/API migrations remain unverified. | Split into reviewed migrations; do not merge as-is. Frontend/boundary CI does not establish Rust compilation. |
| [#77](https://github.com/Azazel55605/collab/pull/77), npm compatible updates  | TypeScript 5.9 rejects the inferred `Uint8Array<ArrayBuffer>` assignment in `src/lib/ink/transaction.test.ts:193`. Its failed dependency job was interrupted while installing cargo-audit.          | Fix the test type, rebase security fixes, then run all frontend surfaces and fresh scans.                     |
| [#78](https://github.com/Azazel55605/collab/pull/78), npm major updates       | Type checks fail for removed `diff.merge`, MarkdownIt typing, Nerdamer parser APIs, and DayPicker props/class names. CI runs were cancelled.                                                        | Split tooling/editor/UI migrations; preserve three-way merge behavior before upgrading `diff`.                |

## Review cadence

Re-check these entries whenever Tauri, `sqlx`, `plist`, `vite`, or `mermaid` are
upgraded, and at minimum before each tagged release. Drop any ignore whose upstream fix has
shipped, and delete the corresponding entry here. Also re-scan the non-failing
warnings for newly available upgrades (e.g. a maintained fork or a Tauri release
that moves off GTK3 / old `phf`).

_Last reviewed: 2026-10-21._
