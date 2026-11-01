# Redesign Stage 3 — advanced arrangement and musical Insights

## Verified release kept separate

Approved Stage 2 PR #10 was mergeable with a successful `baseline` check and merged into main at `cd16ed7c839117a13ea7568834a6bb7725309e97`. The merged tree is `78fa34891c401d096572dac9470befff77630941`, identical to the approved source. Main then passed 74 Node tests, 44 offline Chromium tests, fixture reproduction, both builds and privacy checks. Its GitHub main workflow also passed.

Before Stage 3 development began, the clean main build was delivered independently as `DJ_Setlist_Explorer_Studio_2_Stage_2.html` (223,577 bytes). SHA-256:

```text
83751d7f201cb86047c01b0acf66ae02e47b085d9c886b1192a5edc28127c8b2
```

That download remains unchanged and contains an empty catalog, null embedded preferences/controls and null session data. Stage 3 is a separate review branch; its generated builds do not replace the Stage 2 download. No real music library, preferences, saved set or audio was used in development or committed.

## Functional integration

The approved Command Center / Minimal Pro / Club-Festival workspace and `UX_Refinement_Summary.md` remain the design reference. This stage exposes existing production commands and musical information, rather than introducing a new recommendation model.

| Studio location | Real capabilities and command boundaries |
| --- | --- |
| Running-order history row | Original Undo edit, Undo swap and Restore previous set buttons; proxy duplicates removed. Histories remain distinct. |
| Selected-track inspector | Exact numbered position selector via `moveTrack`; arrows, removal, rating and protection retain their existing behavior. Fixed-slot movement is disabled in the selector; other impossible shifts still fail atomically through the existing constraint guard. |
| Inspector: Anchor & neighbor tools | Move-generated anchors and explicit preparation of the selected track; actual before/after suggestions using `neighborCandidates`, `swapMetric` and `swapReason`; full alternative browsing and actual `changePin`. |
| Anchored rebuild / restore | Existing `reflowAroundMoved` and `restorePreReflow` commands. Preparing an anchor changes no selected songs or locks. A rebuild fixes its anchor and retains other protected songs at their current slots; unprotected songs may be replaced/reordered. Pre-rebuild restore retains the exact recorded session and histories, including after saved-file reopening. |
| Pin control | Selected automatic replacements expose the original Unpin command. Changing Protection still converts/removes the pin using `setSongLock`. Unpin can resume automatic slot selection, while Replaceable retains the current selection until normal reselection/refresh. |
| Set tools · arrangement, history & export | Actual Return to automatic order, Clear pinned swaps, Unlock all songs, pin/lock counts and history availability; original CSV download and Copy setlist. Clipboard denial reports the existing CSV fallback. |
| Musical Insights | Original profile description/statistics/energy chart access, target/selected BPM plot, actual/target energy and ratings, Camelot/key transition guidance, artist-fit metadata and influence (including zero). |
| Insights review actions | Every original track-specific progression warning links to its exact identity in Studio. The ledger offers Review and the real replacement picker. Protected replacements stay disabled; the inspector explains how to change protection. Global selection diagnostics link to configuration. |

Studio's exact-position selector, buttons and native disclosures support keyboard and touch targets; dragging remains optional. Anchor tools stay within the existing independently scrolling desktop inspector / laptop drawer / mobile sheet, rather than at the bottom of the page. The running-order viewport accounts for its real footer height. Set-wide tools and exports use progressive disclosure to avoid permanently consuming playlist space.

The detailed transition editor remains accessible as an alternate live table, including its original per-row controls, pointer/native drag and transition explanations. It is not a separate playlist or obsolete data model. Library import/recovery/save-status presentation stays in its existing working panel for Stage 4. Nothing requires an external service or runtime resource.

## Musical and data preservation

- No files in `planning/`, `music/`, `editor/`, `import/` or `persistence/` change in this PR. Algorithms, scores, thresholds, duplicate/family rules, progression curves and constraints remain authoritative in their existing modules.
- The original progression-check calculations move from `ui/render.js` into read-only `ui/insights.js`. Thresholds, wording, ordering and the existing five-message overview are preserved exactly. The additional review list exposes all existing messages with identities. Key review remains the original transition guidance; no new musical warning threshold or automatic correction is introduced.
- `ui/arrangement.js` supplies UI bindings for existing commands. It does not implement an alternative arranger, refresh policy or undo stack. The new selected-anchor action prepares the existing `moveAssist` state, already supported by the session format.
- The BPM graph uses actual imported BPM and the existing `desiredBpm` values. Energy remains the existing metadata estimate or explicit user rating. Artist fit displays the original calculation and percentage convention; zero influence does not turn off the descriptive fit calculation or secretly increase scoring.
- Existing versioned serialization, legacy adapter, collection-scoped identity, exact imports/restores and browser-cache behavior are unchanged. Temporary inspector scroll and disclosure state join the existing rollback view snapshot, not the portable session schema.
- Both clean and synthetic demo standalone HTML builds remain supported. All tests use invented metadata exclusively. No new fonts, album artwork, analytics, requests, tracking or audio analysis are added.

## Intentional interaction changes

- Direct replacement of the selected track follows the successfully pinned replacement in the inspector. Undo swap follows the restored track at that slot if the selected replacement leaves the set. Neighbor browsing retains its independently selected anchor. These are presentation changes, not new track-selection decisions.
- Ordinary selection, exact moves, locks, undo and rerenders preserve the existing list/page context where physically possible. Explicit Review from Insights intentionally reveals the requested track and focuses its editor; it does not alter musical/session data. Resizing or expanding tools can clamp a viewport at its physical end.
- The original meaningful confirmations for returning to automatic order, bulk unlocking and rebuilding around other protected tracks remain. Routine rating, locking, swaps, exact moves and undo add no confirmation.
- Copy setlist retains its existing quoted CSV text format. This stage relocates it; it does not introduce a new export format.
- A build's transient overlays reset on reopening. A recorded move/rebuild anchor can reopen its existing tools when the session is rendered; the data is retained rather than dropped.

## Validation

Required commands remain:

```sh
npm run check
npx playwright install chromium
npm run test:browser
```

The Stage 3 PR records final results for 78 Node tests and 50 offline Chromium tests, both builds, reproducible fixtures and privacy checks. Four new Node cases verify exact old warning rules/messages, read-only insight data for all 11 profiles, unknown-key/Unicode handling and empty/global diagnostics. Six new browser cases cover real exact positioning and protected failures; neighboring suggestions and swap pins; exact saved rebuild restoration; separate histories and original bulk controls; 3,206-track Insights/actions and zero influence; actual ordered CSV/clipboard behavior; laptop/mobile drawers, keyboard focus and rollback of inspector state after a failed import.

All prior cases remain, including 3,206 / 2,758-eligible and 10,000-track synthetic catalogs, every frozen profile order and all 33 profile/duration combinations, sparse/impossible constraints, recording-family suppression, overlapping library IDs, atomic unsafe imports, legacy HTML/multiple saved generations, and browser storage denial. Frozen recommendation fixtures are not updated. Browser tests use offline contexts and reject HTTP(S) requests and uncaught errors.

## Known limitations and remaining stage

- Recommendations and warnings use metadata, not audio. Audition transitions, and use existing ratings/protection when the estimates do not reflect a song's real energy.
- Undo edit, Undo swap, refresh restore and rebuild restore remain distinct original histories, not a universal chronological Undo. Bulk unlocking and lock/rating changes do not gain a new Undo stack; the original confirmation/command behavior is retained.
- The alternate detailed editor still duplicates per-row editing presentation. It preserves access and touch/pointer behavior during migration. Its final retirement needs Stage 4's feature-access audit.
- Navigation uses in-document workspaces. Insights' ledger scrolls horizontally on narrow screens; the track editor and actions remain available through responsive drawers. Full Safari/Firefox, touch hardware and assistive-technology certification is pending.
- Existing deep-history serialization limits, saving with an original Add/Swap picker open, and broad dirty-state indicators remain known limitations. Close pickers before saving, keep prior saved HTML copies, and use portable Save session for a durable local copy. No unlimited-history or new autosave promise is made.
- The legacy import/recovery/save-status presentation remains for **Stage 4**, along with final platform/accessibility validation and any removal of redundant detailed presentation after parity review. Stage 4 has not begun.

Issue #1 stays open. Do not merge Stage 3 or begin Stage 4 without owner approval.
