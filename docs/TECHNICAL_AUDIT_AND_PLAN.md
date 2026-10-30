# DJ Setlist Explorer: technical audit and development plan

Status: proposed; review required before application migration. Prepared October 27, 2026 (America/Los_Angeles). Starting work item: [Issue #1](https://github.com/TShults89/dj-setlist-explorer/issues/1).

## 1. Recommendation and review boundary

Preserve the alpha and migrate it incrementally. Keep the current UI, all 11 energy profiles, artist and genre guidance, editing tools, both song lock modes, refresh, and portable offline snapshots. The current application is a useful working prototype, but is not ready for other DJs to trust with their only saved set.

The first implementation milestone should produce a sanitized, behavior-characterized source project and an equivalent offline HTML build. Fix privacy and data-loss defects in separate, test-backed changes. Do not combine structural extraction with a new generator, framework rewrite, broad genre redesign, or audio-analysis feature.

This document proposes architecture, issues, tests and release gates. It does not implement them. Approval of the plan should authorize the small PR sequence in section 9; Issue #1 remains open until its implementation acceptance criteria pass. Later enhancements require their own issues and review.

## 2. Evidence and limitations of this audit

Reviewed the attached alpha in full, including its single embedded script, UI and persistence paths. Input: 991,005 bytes, 1,287 text lines, one application script, 3,196 embedded track records. No individual tracks, private paths, library export or source HTML are included here.

Reviewed repository `main` at commit `7d7c4fb56ecb92c770ea9b9a817fd2ec090bb821`: README, `docs/PRIVACY.md`, `docs/ALPHA_ROADMAP.md`, `.gitignore`, Issue #1 and its empty comment history. The current tree contains those four files and no application code, package manifest, fixtures, tests or CI. No `AGENTS.md` appears in that tree. The tree review is not a complete forensic scan of all historical commits, branches, caches or artifacts.

Executed 13 isolated Node VM checks using synthetic records and the existing function bodies, with minimal DOM/storage stubs. Five checks exercised healthy core behavior; eight reproduced specific defects listed below. This is diagnostic characterization, not an installed automated regression suite and not browser certification. A Playwright launch was attempted, but its browser executable is absent. XML DOM parsing, file download/reopen, drag/touch, clipboard and real browser storage therefore remain browser-verification tasks. No listening evaluation or real Rekordbox round-trip was performed.

Evidence labels below:

- **R**: reproduced with synthetic Node checks.
- **S**: established by source inspection; browser-level effects still need integration reproduction.
- **V**: validation gap or product limitation, not a claimed reproduced defect.

Line references below refer to the attached alpha, not future extracted source. Keep this private baseline unchanged outside Git; create a separate sanitized baseline for comparison.

## 3. Existing feature inventory and preservation contract

| Area | Existing behavior to preserve | Source anchors |
| --- | --- | --- |
| Offline operation | Single HTML, inline CSS/JS, local processing; no external runtime assets or application network requests found | 1–138 |
| XML import | File selection; `DOMParser`; `DJ_PLAYLISTS`/`COLLECTION` checks; malformed/empty/count-mismatch rejection; replacement, summary of added/removed IDs; one-step library undo | 1064–1106, 1170–1207 |
| Catalog audit | Source identity, import time, active count, local/Apple counts, catalog signature, warnings; explicit source selection rather than automatic cached-library replacement | 1021–1060, 1280–1284 |
| Track metadata | ID, title, artist, genre, average BPM, key, duration, stream/sample flags, play count, bitrate, kind, date, year, label; location used for classification but discarded | 1076–1084 |
| Library browser | Search title/artist/genre/ID/BPM/raw key; first 50 results and incremental show-more; local/Apple/sample labels; add eligibility | 801–806, 919–920 |
| Timing controls | 30–180 minutes, 60/90/120 presets; starting BPM 118–130, peak BPM 126–136; average interval 2.5–5 minutes | 92, 807–812 |
| Energy profiles | 11 curves, mini previews, explanatory text, desired-energy curve, estimated track-energy overlay, phase labels | 161–178, 226–267, 779–796 |
| Genre direction | DJ-led, House + Tech House, Explore electronic; families and adjacency; unknown-tag handling and non-electronic exclusions | 179–242, 310–328 |
| Artist guidance | Search and suggestions, multiple artist chips (up to 12), credit splitting/normalization, metadata-derived genre/label/BPM profiles, absent-artist genre proxy, influence slider, preferred-track option, preset suggestions | 330–392, 990–999 |
| Artist preferences | Browser persistence plus JSON download/load and clearing | 393–397 |
| Energy ratings | Per-track manual 1–10 override or return to estimate; browser and HTML snapshot persistence | 243–268, 1001, 1158 |
| Set generation | Duration/interval-based count bounded to 7–70, eligible pool, duplicate suppression, deterministic variation, artist spacing, play-count preference, target BPM/energy, previous/next protected-song context, local smoothing | 270–328, 717–764 |
| Transition guidance | Camelot conversion and same/relative/adjacent-key checks; tempo deltas, harmonic count, BPM span; energy deviation/jump/direction warnings | 156–160, 778–796 |
| Swapping | Suggested alternatives considering both neighbors; full-library search; duplicate/stream/sample/BPM checks; relative-slot legacy pins; unpin, clear pins, undo | 400–405, 489–561, 980–988 |
| Adding/removing | Add from browser; three ranked placements or arbitrary position; retain other tracks; highlight new row; recalculate average interval; remove down to two tracks | 666–715, 575 |
| Manual arrangement | Pointer drag/touch, up/down, position selector, native drag handlers; persistent manual order, undo, return to automatic; manual membership/order preserved through controls and variations | 564–578, 767–777, 941–979 |
| Move assistance | Optional neighbor replacements, rebuild around moved anchor, protect other chosen songs, restore pre-rebuild set, dismiss assistance | 580–665, 927–939 |
| Song locks | Not locked, Keep Song (identity retained, movable on refresh), Lock Position (fixed slot); counts, unlock all; legacy swap pins treated as protected | 406–487 |
| Refresh/discovery | Two refresh buttons; replace unlocked songs; balanced/fresh/deep modes; bounded rotation history, reset history, sparse-pool repeat relaxation; status messages, restore previous set | 717–764, 815–918 |
| Other controls | Generate variation; reset controls; automatic saved-order invalidation when selection inputs change | 150–155, 917–918 |
| Portable persistence | Save updated HTML with catalog, preferences, settings, energy ratings, order, pins, locks, history; automatic exact-order snapshot; previous-HTML settings migration without executing uploaded code or replacing active library | 1000–1017, 1147–1169, 1208–1278 |
| Browser persistence | Best-effort localStorage for preferences, ratings, locks, pins, manual order; IndexedDB write of imported catalog; stored-library restore helper exists but is deliberately not invoked on startup | 393–411, 569–570, 1107–1146, 1282–1284 |
| Sharing output | CSV download and clipboard copy, including IDs, metadata, timing suggestions, artist fit and lock status | 921–923 |

Profile IDs are part of the persistence contract: `two` (two peaks with breather), `build` (progressive build), `late` (late peak/sunrise), `festival` (festival/impact), `warmup` (opening), `steady` (rolling groove), `waves` (three waves), `peak` (peak time with releases), `journey` (storytelling), `after` (after-hours/hypnotic), `closing` (cooldown).

Preserve the distinction between automatic and manual mode, explicit overrides and automatic eligibility, Keep Song and fixed position, and portable HTML versus browser convenience storage. Document conflicting behavior before changing it. A parity test must not canonize a known defect; mark intentional bug fixes explicitly in the PR and release notes.

## 4. Findings and proposed issue backlog

Priorities: **P0** blocks sharing the source/build or trusting saved work; **P1** blocks private beta reliability or musical credibility; **P2** supports broader beta/1.0. These are proposed issue titles and scopes, not newly created GitHub issue numbers. Link implementation issues to #1 after review.

| ID / priority | Evidence and failure | Consequence and required correction |
| --- | --- | --- |
| A01 / P0 | **S** Embedded real catalog at 139–145; catalog counts/source names also hard-coded in UI. Current ignore patterns do not match every saved filename (`DJ_Setlist_Explorer_Library_*.html` is an example). | Strip catalog and embedded user state before any application upload. Add layered privacy checks, an empty production catalog, clearly synthetic fixtures and artifact scanning. `.gitignore` alone is insufficient. |
| A02 / P0 | **R** `downloadUpdatedHtml` uses user-derived JSON as the replacement-string argument to `String.replace` (1159–1160). A synthetic title `$&` reinserts the old matched catalog block. `$'` and dollar-backtick can inject surrounding source. | Saved HTML can be corrupted and can contain the prior embedded catalog even after library replacement. Short-term: use callback replacements and adversarial tests for both blocks. Then stop rewriting executable source; serialize a separate data payload. Reopen-test every output. |
| A03 / P0 | **R/S** `applyLibrary` assigns the new library and modifies state before rendering; injected render failure leaves the new library active. Import catch nevertheless says the old library is unchanged (1089–1105, 1187–1199). Undo captures library/info only. | Import/undo are not atomic across library, set, settings and histories. Stage parse/normalize/reconcile/render validation first; commit one state transition. Roll back memory, UI and persistence together on failure; preserve exact pre-import order and references. |
| A04 / P0 | **R** `generate` breaks at the first empty candidate slot (758), before later fixed/keep slots. Three eligible records with a protected song at slot 20 produce a set without the protected song. | Never report success while dropping a protected identity. Resolve capacity before selection; include protected tracks even in a short set, or reject the operation with an actionable conflict and leave the old set intact. Define impossible fixed-slot behavior explicitly. |
| A05 / P0 | **S** State uses bare TrackIDs and global localStorage keys. XML missing IDs get row-index IDs; duplicates are not rejected (1081, 1086). Library replacement leaves old locks/pins/manual order/ratings and undo stacks; previous-HTML restore matches IDs alone. | Different DJs/exports can accidentally inherit unrelated ratings, locks or songs. Use collection-scoped identity and explicit reconciliation. Report missing/ambiguous tracks; never map solely by colliding ID or quietly discard chosen songs. |
| A06 / P0 | **S** Previous HTML restore mutates controls before complete validation, then filters missing order/locks/pins (1243–1277). Any later error leaves partial changes despite failure wording. No schema, profile whitelist or numeric range validation. | Malformed saved state can crash render or partially replace work. Parse and validate into a temporary model; preview unresolved references; import atomically. Keep legacy files readable through a dedicated adapter. |
| A07 / P1 | **R/S** Undo snapshots do not consistently capture exact automatic order. `pushUndo` and `pushManualUndo` record `null` for automatic mode, so undo can regenerate rather than restore a portable automatic snapshot. Refresh failure restores portions of cfg but not `playlist`, automatic snapshot or rendered UI (874–882). | Use one complete session snapshot/command history with library revision, exact selected IDs, modes, controls, constraints and relevant history. Test exact equality after each undo/restore/failure. Refresh's delayed callback also needs a revision check if an import/edit happens before it runs. |
| A08 / P1 | **R** Duplicate normalization strips all non-ASCII characters, truncates to 65 characters, and removes mix descriptors (321). Distinct Unicode tracks normalize to the same empty value. | Suppresses legitimate songs and can starve generation. Separate exact identity from a warning-level possible-version match; retain Unicode and mix/version distinctions. Never deduplicate an entire non-Latin library to one record. |
| A09 / P1 | **R/S** All 11 curves are present, but estimated energy is largely a genre constant plus a tiny BPM term (243–249). Repeated genre values cannot express large rises/releases; estimates generally cannot reach a 9–10 peak. Generic BPM rises even on closing/after-hours profiles (178). | Curves are intentions, not proof of achieved musical quality. Measure achievable range, use manual ratings first, expose unmet targets, and evaluate listening outcomes. Preserve profile options; review tempo/profile interaction separately. |
| A10 / P1 | **S** Multiple inconsistent style systems (`tagType`, `genreFamily`, manual genre choices). A `groovy` manual proxy is stored under a family key the family matcher does not use. Artist affinity in `quality` is independent of influence=0. Turning preferred-track inclusion off excludes direct artists rather than merely removing a bonus. | Some controls behave unexpectedly. Establish a shared taxonomy and explicit control semantics; test influence endpoints, absent artists and multiple references. Suggested swaps still restrict to house-oriented tags at 539 and carry house bias in 514–515 even in Explore mode. |
| A11 / P1 | **S/V** Count and all displayed starts are arithmetic duration/count, not usable audio spans (717, 796, 921). Add/remove changes displayed interval; many short songs can still appear to fill a long set. Cues, beat grids and overlaps are ignored. | A planned 90-minute set is not verified playable for 90 minutes. First label assumptions and flag insufficient material; later model audible spans, overlap, cue confidence and timing ranges. Do not add full durations while also subtracting arbitrary intervals. |
| A12 / P1 | **S** XML number coercion uses `Number(...) || 0`, accepts infinities/negative values and has no XML size/count/depth limits. Sample cutoff is <90 seconds during import but <100 in eligibility. Apple detection includes an English `unknown format` heuristic; other streaming schemes can be labeled local. | Validate finite/ranged metadata; retain unknowns with explicit reasons rather than silently coercing. Reject duplicate/missing IDs or offer unambiguous generated internal identity with warnings. Bound file processing, reject DTD/entity declarations, and distinguish local/known stream/unknown location. Do not claim physical file availability. |
| A13 / P1 | **S** Add-position option labels interpolate titles directly into `innerHTML` (701); most other strings are escaped. HTML restore validation permits weakly typed state. CSV quoting escapes quotes but does not neutralize spreadsheet formulas (921). | Treat metadata as untrusted: text nodes/DOM construction at UI sinks, no uploaded code execution, script-safe snapshot encoding, strict schemas. Test HTML payloads and formula prefixes. Exact code-execution exploit at the option sink was not established in this audit. |
| A14 / P1 | **R/S** Catalog signature hashes only ID/title/stream, ignoring BPM, key, artist, duration etc. (1023–1029). Import verification compares the active array with the same parsed array after assignment (1190–1192). | Signature is not a strong full-catalog integrity check. Version canonical normalized catalog serialization and hash it; separate identity, content revision and UI checksum. Verify a serialized/reopened payload, not merely two references to the same data. |
| A15 / P1 | **S/V** Browser persistence catches errors silently. IndexedDB catalog is written but intentionally not restored. Closing without snapshot may lose settings/history/exact automatic order; multiple localStorage writes can leave mixed versions. | Browser cache is convenience, portable save is durable transfer. Show unsaved/storage-failure state, provide atomic versioned session saves and explicit restore selection. Keep current deliberate no-silent-library-fallback behavior. `file:` localStorage behavior varies by browser; do not depend on it. |
| A16 / P1 | **R/S** Preference JSON influence=0 becomes 75 through `Number(...) || 75` (397). Previous HTML migration does not restore variation; some restored controls/history are not written back to browser storage. Snapshot clones live DOM, including transient modal/loading/search state. | Validate and round-trip every supported field, including zero, false and null. Serialize canonical state, not incidental DOM. Test save while modal is open and ensure reopened app starts in a usable state. |
| A17 / P2 | **R/S** Numeric coercion in `hash` gives all nonnumeric IDs the same jitter (322). Rotation capacity counts records before uniqueness/artist exclusions, so enforced rotation can still exhaust a seemingly adequate pool (728–735). | Hash full strings; make seed explicit. Determine feasible unique eligible capacity after all hard constraints; relax novelty before musical/identity constraints with an explanation. |
| A18 / P1 | **V/S** Tempo controls and pool focus exclude many other genres/tempos, and direct artist profiles only use 108–150 BPM. Unknown genre/key handling, aliases, multi-credit artists and taxonomy have no regression suite. Rendering regenerates the full set and large HTML repeatedly. | Private beta must state current electronic/house-centered scope. Test diverse synthetic catalogs; benchmark before adding workers/caching. Future broad-tempo support is an explicit enhancement, not a hidden promise of “any DJ.” Any user's valid XML should import even when no tracks meet current generation settings. |
| A19 / P2 | **S/V** Dialogs close on Escape and restore focus, but no focus trap/inert background is implemented. Touch, keyboard-only flows, screen-reader status, high zoom and large-library responsiveness are unverified. | Add accessible modal behavior, maintain keyboard reorder alternatives and announce results. Measure real browsers on Mac/Windows. WebKit automation is not a substitute for actual Safari smoke testing. |
| A20 / P2 | **S/V** CSV/copy are planning outputs; paths, playlist hierarchy, cues/grids are discarded. There is no Rekordbox XML/M3U export, named multi-set saving, audio playback, file existence check or audio analysis. | Document these as absent/future features. Future exports need local path permission/provenance, format validation and a disposable Rekordbox collection test. Never imply CSV can load a playable USB. |

Existing strengths: uploaded old HTML is parsed as data rather than evaluated; most rendered metadata is escaped; malformed XML checks and explicit source status already exist; refresh has an all-protected guard and a restore path; fixed versus movable locks have separate machinery; no runtime external service dependency was found. Preserve these while repairing their edges.

## 5. Proposed modular JavaScript architecture

Keep vanilla JavaScript and the current markup/styles initially. Use ES modules in source, JSDoc domain types and schema validation at boundaries; a framework or TypeScript conversion is not required to solve the current problems.

| Module boundary | Responsibility and constraints |
| --- | --- |
| `src/domain/track.js`, `catalog.js`, `session.js` | Track, Catalog, SetPlan, settings, provenance, revisions, constraints; constructors/validators; no DOM or storage |
| `src/import/rekordbox.js`, `legacy-html.js` | Parse inert XML or legacy snapshot data; normalize; return candidates, diagnostics and reconciliation report; never modify current session |
| `src/music/keys.js`, `genres.js`, `artists.js`, `energy.js` | One taxonomy and explicit unknowns; key relations, artist guidance, manual-versus-estimated energy; provenance/confidence |
| `src/planning/profiles.js`, `eligibility.js`, `scoring.js`, `generator.js`, `timing.js` | Pure profile curves, explainable component scores, feasibility/constraint solving, seeded selection, timing assumptions; return plan plus warnings |
| `src/editor/commands.js`, `history.js`, `constraints.js` | Add/remove/move/swap, fixed/movable locks, reflow, refresh and exact undo/restore; one action produces one validated next state |
| `src/state/store.js`, `selectors.js` | Own session state; revision-checked transactions; explicit effects after commit. Rendering must never generate or modify a set |
| `src/persistence/browser.js`, `snapshot.js`, `schema.js`, `migrations.js` | Versioned canonical state, best-effort cache, portable HTML/JSON, legacy adapter; storage outcomes visible; no implicit source changes |
| `src/export/csv.js` | Correct quoting, formula safety, labels/assumptions; future XML/M3U separate and deferred |
| `src/ui/` and `src/styles/` | Current controls, chart, tables, dialogs, event adapters, accessibility; render state/dispatch commands; no musical scoring |
| `src/main.js`, `scripts/build-offline.mjs` | Wire dependencies; reproducible single-file distribution; no user-data access during build |

Core contracts: `parseXml(text) -> {catalogCandidate, diagnostics}`; `reconcile(session, catalogCandidate) -> {candidateSession, unresolved, conflicts}`; `generate(catalog, settings, constraints, history, seed) -> {plan, diagnostics}`; `applyCommand(session, command) -> {nextSession, inverseOrSnapshot}`. These describe boundaries, not a request to replace all functions at once.

Model source TrackID separately from internal identity: catalog identity plus source ID is the minimum namespace. Keep a stable user-session catalog identity across confirmed updates; use a distinct content revision for metadata changes. File paths may support reconciliation locally but must never be logged or committed. A changed ID may be suggested as a match using several fields, not silently accepted. Never merge versions solely by normalized title/artist; preserve Unicode. Missing or ambiguous matches require a visible resolution, skip report or cancelled import.

Represent constraints explicitly: movable song identity, fixed slot, and legacy relative pin adapter. Define precedence: explicit manual command can intentionally change a chosen position; refresh preserves constraints; automatic generation cannot silently resolve conflicts by moving fixed locks or dropping songs. Shrinking a set below a fixed slot or below the protected count must explain the conflict before replacing the set.

### Offline build and portable state

Use a small bundler such as esbuild to compile ES modules into one classic IIFE script. Inline that script, CSS and static assets into a deterministic HTML template. No runtime module fetch, CDN, backend, service worker or network request is needed. The official esbuild API documents IIFE browser bundles and inline script/style escaping [E1]. Keep dependency versions and Node version pinned through the package manifest/lockfile when implementation begins.

Develop with modules and a local server; acceptance tests must also open the built artifact via `file://` with networking blocked. The distributed file must not need Node or an installer.

Separate runtime code from a schema-versioned inert JSON payload, for example a dedicated `script type="application/json"` data node. Escape `<` so an embedded `</script>` cannot terminate it; validate before reading. Save from a clean template or a clone that clears transient UI and replaces only the data node. Never interpolate data into executable code or use a user string as a regex replacement template. Keep original alpha markers readable in the legacy importer.

Ship a clean HTML with an empty catalog and an optional explicitly synthetic demo. A user-created HTML snapshot intentionally contains that user's catalog and settings for offline portability; make that visible at save time. Never upload it automatically or treat it as a release artifact. Offer separate portable session JSON as a later additive format, preserving existing HTML save/restore.

## 6. Privacy and sanitization strategy

1. Preserve the original attachment privately and unchanged. Do not copy it into a Git worktree or attach it to a GitHub issue/PR. Build a sanitized working copy outside Git first.
2. Replace the entire library block, embedded library info, artist preferences, controls, ratings, pins, locks, manual order and history. Search UI text, fallback tables, examples, source comments and filenames for owner-specific remnants. Real public artist examples should be reviewed as intentional product defaults, not mechanically inherited from the owner's preferences. Do not anonymize real tracks one field at a time.
3. Generate fictional records independently: `Synthetic Track 001`, `Fictional Producer 01`, fictional labels/paths. Include non-Latin text and distinct mix versions. Never derive fixtures from real titles, artists, labels, IDs, play counts, dates or export filenames. Keep synthetic provenance documentation and deterministic fixture seeds.
4. Add explicit ignored directories for user XML, private snapshots, exports, screenshots and local reports. Ignore generic user-save patterns and output directories. Current `*.xml` also blocks legitimate fixture XML: add a narrowly scoped exception for reviewed `tests/fixtures/synthetic/*.xml` (and ensure parent directories are not ignored). Do not broadly unignore XML or HTML.
5. Before the first source commit, inspect staged content and run privacy checks across every staged file including inline JSON/HTML, tests, lockfiles, source maps and generated artifacts. Scan for local URI/path patterns, owner-specific tokens and catalog-like blobs; validate fixture catalogs against the synthetic generator. Use allowlisted synthetic paths and reviewed exceptions. Heuristic scans reduce risk but cannot prove arbitrary metadata is synthetic.
6. Repeat scan in required CI before publishing any artifact. Fail releases if production default state is nonempty or contains personal preferences. Do not upload private test artifacts, browser traces, XML, snapshots or crash dumps. Synthetic-only CI is mandatory; use scrubbed opt-in diagnostics for beta feedback.
7. Review existing tracked files and reachable history before expanding access. No catalog is in the reviewed current tree; do not claim all history is clean without checking it. If leakage is found, stop distribution and agree a cleanup/history-remediation plan; deleting the tip does not remove historical data.
8. User imports remain on device. Browser stores and snapshots contain private metadata, not just audio-free “safe” files. Provide explicit local delete/reset and persistence/export explanations before beta. No telemetry or remote analysis is required for this architecture.

## 7. Musical quality as a release requirement

The generator is currently a greedy weighted metadata ranker plus local exchanges, not an audio-aware DJ. Harmonic compatibility is a useful hint; it cannot establish a good transition. An impressive percentage or a smooth target chart must not imply that the tracks actually deliver that musical arc.

The official Rekordbox XML format supports average BPM, key, duration, metadata, optional tempo/beat-grid entries and position marks (cues/loops), plus playlist structure [R1]. This importer retains only selected track attributes and ignores grids, cues and playlists. A star rating or a cue name is not a calibrated energy value. XML does not provide a reliable standardized sonic-energy, groove, vocal-density, phrasing, breakdown or transition-quality measurement. That is a limitation of what this metadata can establish, not a reason to remove useful guidance.

| Musical dimension | Safe input/use | Missing evidence and product response |
| --- | --- | --- |
| Intensity / arc | DJ manual energy rating; weak genre/BPM estimate with source label | No measured perceived intensity or section-specific dynamics; show uncertainty and unachievable-target warnings |
| Groove / style | DJ genre/reference tags and label associations | Same BPM/key can have different swing, rhythm and bass movement; retain explicit user judgment and auditions |
| Harmony | Known key relation, unknown-key state | Key detection can be wrong; pitch change/key-lock behavior matters; never require 100% harmonic adjacency |
| Phrase / structure | Optional grid and named cues if available and validated | Grid/cue metadata does not guarantee compatible phrases or useful mix-out sections; don't infer universal 16/32-bar structure |
| Vocals / density | Optional future DJ annotation | XML cannot establish vocal clashes, bass conflicts or arrangement density; avoid fabricated confidence |
| Timing | Duration, planned entry/exit and overlap assumptions | No actual performance/crowd timing; show estimates and bounds rather than false precision |
| Playability | Local/stream/unknown reference classification | XML cannot prove file existence, service availability or deck support; call these references, not verified audio |

Incremental musical work: first expose score components and unmet goals; then unify taxonomy/constraint policies; then calibrate energy/transition weights with manual ratings and listening. Only consider beam search or audio analysis if a benchmark demonstrates the need. Do not reward fresh discovery enough to force obviously poor transitions. Hard identity/lock constraints outrank novelty; musical preferences may relax only with a clear reason.

Create an 11-profile benchmark protocol. For each profile, compare a DJ-curated reference and a generated plan using matched constraints. At least three DJs should independently score arc, opening/closing appropriateness, groove continuity, adjacent transitions, variety and practical mixability on a 1–5 rubric. Use fictional musical labels/assigned energy in CI; real listening sessions remain private and off GitHub. Store only aggregate scores and non-identifying feedback in the repo. Synthetic tests verify behavior, not sonic quality.

Proposed beta musical gate, subject to owner calibration: median at least 4/5 in arc and mixability for every profile, no unresolved severe transition objection from two reviewers, and no regression versus the approved baseline. Document exceptions and reviewer disagreement instead of hiding them in an average. Profiles with insufficiently varied/rated material must report that limitation. No curve-fit target should override a fixed lock or the DJ's manual choices.

## 8. Automated test strategy and acceptance criteria

Use Vitest (or equivalently focused JS unit tests) for pure domain logic and Playwright for integration against development and built offline HTML. Official docs describe Vitest's JS test workflow and Playwright's Chromium/Firefox/WebKit coverage [E2, E3]. Select/pin compatible versions during implementation. Run critical parity tests on every PR; run larger catalog and full browser matrices on release candidates. The audit's 13 VM checks are starting repro cases to convert, not a substitute for these suites.

Fixture families: empty, 1–6 sparse, 25, 180 mixed, approximately 3,200 representative, 10,000 and 50,000 stress records. Exercise duplicate/missing IDs, metadata gaps, non-Latin text, accents, multiple artists, long titles, mix variants, 0/negative/infinite numbers, 90–100 second boundary cases, local/stream/unknown references, variable tempo and cues, malformed/truncated/DTD XML, script-like strings, replacement tokens and malformed legacy state. None may contain actual music metadata. Cover all 11 profiles across multiple seeds and directions; include energy-rated synthetic catalogs with intentionally feasible and infeasible arcs.

| Test contract | Required acceptance |
| --- | --- |
| Privacy/build | Clean checkout installs from lockfile, tests and builds with documented commands. Production build has no owner catalog/preferences, remote resources or secret/private paths. Only reviewed synthetic fixtures are tracked. CI scans source and release HTML. |
| Clean start | Empty catalog loads without crash, misleading counts or a fabricated generated set; import is available. Explicit demo uses labeled fictional data. |
| XML success | All supported track entries are indexed or explicitly counted as excluded/quarantined; active source/counts match normalized input; no old-catalog fallback. Apple references excluded by default and retained only when enabled before reimport. Original XML unchanged. |
| XML failure/undo | Malformed, wrong-root, empty, mismatched-count, duplicate-ID and nonfinite-number policy tested. Failure or undo restores exact library revision, ordered set, locks, ratings, settings and histories. Inject rendering/storage failures. No success text after partial replacement. |
| Identity/reconciliation | Two libraries sharing the same TrackID never inherit each other's annotations/locks. Removed/reassigned IDs produce a visible report; no silent substitutions. Same collection updates preserve confirmed matches. |
| Artist direction | 0 and 100 influence, absent artist proxies, multi-artist credits, feature option, all three directions and JSON round-trip are explicit and tested. Zero stays zero. Style remains library-driven without owner-specific assumptions. |
| All profiles | Each persisted profile ID loads; targets are finite/bounded; preview, section text and generator use the same definition. Golden target curves freeze current shapes before separate approved musical changes. Feasible rated fixtures show intended rises/releases; infeasible ones warn. |
| Generation | Fixed seed/input produces identical ordered IDs. No duplicate exact identity. Unicode titles and distinct versions remain usable. Empty/small/filtered pools return explicit shortfall or conflict; never silently drop protected songs. |
| Keys/BPM | Table tests for supported keys, accidentals, 1/12 wrap, relative keys, same key, incompatible and unknowns. Missing key never becomes “compatible.” Tempo differences and assumptions remain visible. Unknown formats do not crash. |
| Swaps/add/remove | First/middle/last slots, suggestions and full search use documented eligibility; both neighbors influence ranking. Add preserves existing membership/order, remove respects minimum rule, exact undo works; duplicates prevented without over-merging. |
| Reorder/reflow | Pointer/touch, buttons and selector produce the same order. Controls/variations preserve manual order. Reflow retains anchor and protected songs; decline/cancel/failure changes nothing; restore returns exact pre-rebuild state. |
| Locks | Keep Song stays present and may move to improve fit; Lock Position retains its index on refresh. Legacy pins round-trip. All-protected refresh is a no-op. Collision, shorter count, removed track, pool exhaustion and protected count overflow have explicit outcomes. |
| Refresh/history | Both buttons behave alike. Large feasible pool gives new unlocked selections; sparse pool relaxes repetition with explanation. Locks outrank discovery. Restore is exact. Exception and stale delayed operation leave no partially committed set. |
| Portable HTML | Save, reopen via `file://` with networking blocked, compare full normalized session and ordered IDs. Repeat after edits/refresh and modal-open save. Escape `$&`, dollar-backtick, `$'`, `</script>`, quotes, Unicode and line separators. No old catalog reappears. |
| Previous HTML | Parse supported legacy markers as inert data; never execute uploaded code or replace active catalog. Validate all state before commit. Missing/ambiguous references get a report; reject corrupt/oversized input without changing current session. |
| Browser persistence | Cache unavailable, quota failure, invalid JSON, stale cache, multiple tabs/revisions, moved HTML and different collection cases covered. Embedded explicit snapshot wins; failure is visible; portable save works without browser storage. |
| CSV/clipboard | Correct quotes/newlines/Unicode/BOM; spreadsheet formula neutralization; planning times and locks agree with current set. Clipboard failure offers working CSV fallback. No unsupported Rekordbox import promise. |
| Accessibility/security | Dialog focus contained/restored; keyboard-only and high-zoom editing usable; metadata treated as text; no file import executes code; no app network requests. |
| Timing | Displayed planning assumptions consistent after add/remove; flag impossible source durations. Later timing engine tests exact intervals/overlaps separately, including first/last track handling. |

Proposed performance budgets on a recorded reference laptop: 10k-track generation/refresh p95 under 2 seconds and search response under 200 ms; 50k-track import under 10 seconds with progress and no state loss. These are unmeasured targets, not current claims. Capture CPU/browser/version/fixture/seed, benchmark cold and warm runs, then calibrate once before making them release gates. Add workers or indexes only if profiling justifies them.

CI plan: install locked dependencies; lint/static checks; privacy scan; pure tests; build single HTML; Chromium offline integration; Firefox/WebKit critical save/import/lock tests; scan artifacts and upload synthetic-only results. Use full browser/release matrix before tags, minimal token permissions, pinned action revisions and no private fixtures or secrets. Protect `main` with review and required checks where the repository's plan supports it. Avoid a blanket coverage target in place of invariant tests; require explicit cases for each critical failure path.

### Diagnostic results obtained during this audit

Healthy checks: default synthetic generation produced 25 unique IDs; all 11 profiles produced finite targets/nonempty sets; Camelot wrap/relative/unknown behavior passed examples; manual energy override won; fixed slot and movable identity were retained in a sufficiently large pool.

Confirmed bug checks: Unicode duplicate collapse; nonnumeric-ID jitter collision; unchanged signature after BPM/key/artist changes; zero-influence fallback to 75; `$&` reinsertion of old synthetic catalog; late fixed-lock loss under pool exhaustion; late Keep Song loss under pool exhaustion outside optimization mode; active library mutation after injected rendering failure. All 13 assertions passed, including assertions intentionally demonstrating bad behavior. These results do not mean the application passes 13 regression requirements.

## 9. Incremental implementation sequence for Issue #1

| PR | Bounded change | Review evidence / exit criterion |
| --- | --- | --- |
| 0 (this plan) | Documentation-only audit and proposed backlog | Owner reviews preservation contract, risk ordering and scope. No app/source migration. |
| 1 | Sanitized alpha baseline, fictional fixture generator, package/CI skeleton and privacy checks | No private catalog/state anywhere in diff or built artifact; frozen existing features inventoried; baseline runs with synthetic data. Keep known defects visible as repros. |
| 2 | Build pipeline and equivalent one-file artifact; extract CSS/template and entrypoint, then pure key/profile/metadata functions | Same UI/controls; current profile curves and healthy deterministic baseline retained; offline open test passes. Do not retune scoring in extraction. |
| 3 | Atomic import and collection-scoped identity, validation, reconciliation, complete undo | A03/A05/A06/A12 failures have meaningful passing tests; arbitrary user's XML imports safely; missing data reported. |
| 4 | Versioned payload serialization and legacy restore adapter; exact save/reopen plus full state undo | A02/A07/A14–A16 tests pass; no source-text rewriting dependency; original save capability preserved. Prior-format compatibility documented. |
| 5 | Extract generator/editor boundaries and fix protected-song feasibility; full feature/browser parity | A04 and all editing/lock/refresh cases pass; no render-driven selection; synthetic matrices cover sparse and large catalogs. |

Move a defect correction earlier if it blocks safe validation, but keep extraction and intentional behavior changes in separate commits/PRs. Each PR should state which behaviors are unchanged, which documented defects changed, test evidence, and remaining limitations. Avoid closing #1 through “Closes #1” on this planning PR.

Issue #1 completion gate: sanitized modular source and synthetic fixtures; reproducible standalone build; tests for import, previous HTML, artist guidance, all 11 profiles, swaps, add/remove/reorder/reflow, refresh/restore and both lock modes; privacy scan green; exact save/reopen and no silent data replacement; owner verifies parity against the private original. Future musical refinements, multiple named sets and Rekordbox export remain separate work.

## 10. Roadmap and release gates

| Stage | Prioritized work | Gate to advance |
| --- | --- | --- |
| Alpha foundation | Issue #1 / PRs 1–5; A01–A08, A12–A16; frozen baseline and offline build | All P0 closed; critical parity, privacy, import/save/undo/lock tests green; reviewable source; no personal data in Git or distributed build |
| Alpha stabilization | A09–A11, A17–A19; shared taxonomy, explainable scoring, missing/unknown handling, duration warnings, accessibility/performance profiling | No known data-loss/constraint defect; all 11 profiles tested; supported browser/scope documented; musical benchmark baseline approved |
| Private beta | Small invited group using their own local imports; guided clean start, clear source/eligibility diagnostics, portable backups; named-set save as additive issue; synthetic-only bug-report template | Proposed 5–10 DJs complete import → generate → edit → lock → refresh → save → reopen with no silent loss; every severe report reproduced synthetically or explicitly unresolved; privacy controls and backup guidance verified |
| Beta expansion | Address observed musical failures; confidence/provenance; realistic overlap timing; validated optional export and path handling; broaden tempo/genre only through explicit issues | At least two release candidates complete the browser/offline matrix; no open P0/P1 reliability defect; musical rubric met per profile; accepted known limitations published |
| Version 1.0 | Versioned data format/migrations, reproducible tagged artifact and checksum, changelog/help, restore/recovery docs, supported-version matrix, license/distribution decision | Demonstrated stable save/update/recovery, playable export only if validated, musical and usability gates met; owner approves release from GitHub |

No calendar promise is credible before first extraction and synthetic benchmarks. Use these gates rather than a date-driven rebuild. If export is deferred from 1.0, state that it is a planning-only release; do not market unsupported device interoperability.

GitHub operating model: #1 is the foundation umbrella; create linked implementation issues from this approved backlog, each with repro, scope, non-goals and acceptance tests. Use small reviewed PRs, required checks, milestones for the stages above, tagged release artifacts and tracked architecture decisions. Keep personal XML/snapshots and listening materials outside the repo. The reviewed plan and subsequent approved issues are the source of truth; chat discussion should be reflected there when decisions change.

## 11. Review decisions

Approve or amend: preservation inventory; privacy-first order; collection identity/reconciliation policy; conflict handling when locks cannot fit; vanilla modular source plus offline bundle; browser support matrix and current tempo/genre scope; proposed musical/performance gates. This approval does not authorize a broad visual redesign or speculative new feature work.

## References

Repository evidence: [README](https://github.com/TShults89/dj-setlist-explorer/blob/7d7c4fb56ecb92c770ea9b9a817fd2ec090bb821/README.md), [privacy](https://github.com/TShults89/dj-setlist-explorer/blob/7d7c4fb56ecb92c770ea9b9a817fd2ec090bb821/docs/PRIVACY.md), [roadmap](https://github.com/TShults89/dj-setlist-explorer/blob/7d7c4fb56ecb92c770ea9b9a817fd2ec090bb821/docs/ALPHA_ROADMAP.md), [.gitignore](https://github.com/TShults89/dj-setlist-explorer/blob/7d7c4fb56ecb92c770ea9b9a817fd2ec090bb821/.gitignore), [Issue #1](https://github.com/TShults89/dj-setlist-explorer/issues/1). Alpha line anchors in this document refer only to the private attached input; it is deliberately not linked or uploaded to GitHub.

- [R1: Official Rekordbox XML specification](https://cdn.rekordbox.com/files/20200410160904/xml_format_list.pdf) and [developer entry point](https://rekordbox.com/en/support/developer/). Specification describes format fields; current version-specific export workflows still require hands-on testing.
- [E1: esbuild API: bundling, output formats and inline safety](https://esbuild.github.io/api/).
- [E2: Vitest guide](https://vitest.dev/guide/).
- [E3: Playwright browser coverage](https://playwright.dev/docs/browsers). Automated WebKit and branded Safari are distinct.
- [E4: Browser localStorage behavior](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage). `file:` behavior is undefined and may vary; browser storage is not a portable backup contract.
