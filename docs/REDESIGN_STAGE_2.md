# Redesign Stage 2 — full configuration and scalable discovery

## Baseline and scope

PR #9 was verified clean/mergeable with passing checks and merged into main at `419e76479bf5ed65128c4aa0592bc244ed736a5a`. The merged source tree matches `d83ac460c58a630f0d3f80d8da74e6554fb91119`; post-merge verification passed 70 Node tests, 39 offline browser tests, both builds and privacy checks before Stage 2 work began.

This stage implements the next approved portion of the refined Studio prototype and `UX_Refinement_Summary.md`. It uses actual imported library records and the production commands, not the prototype's fictional selector or simulated saving. No musical weights, profile curves, recording-family rules, eligibility policies, XML parser, identity model or saved-session format were changed. Issue #1 remains open; Stage 2 is a separate unmerged PR.

## Full configuration in Studio

The direction rail now contains the actual original controls and handlers, with progressive disclosure:

| Location | Working capabilities |
| --- | --- |
| Main direction controls | Original duration range and 60/90/120 presets; a single selector for all 11 original profiles and live descriptions; peak energy; the original three musical-direction choices |
| Artist guidance & preferences | Actual imported-artist search and suggestions; multi-artist chips; direct-track toggle; influence including zero; absent-artist manual genre references; preference JSON import/export and Clear artists |
| Tempo & mixing | Original start/peak BPM controls and coupling behavior; original average mix interval |
| Discovery & library exclusions | Original 2/4/7-set discovery strength, history readout/reset, short/sample flag, Apple Music import option and reimport explanation, library coverage and legacy all-genres flag |
| Rail footer / running order | The original Re-roll automatic selection and Reset controls; one real Refresh for new songs command in the running-order workspace |

The former full configuration panel, Stage 1 quick duration/style copies, duplicate refresh button and redundant profile radio controls are removed. Original control IDs and listeners are reused wherever possible. The profile dropdown drives the same profile values; browser assertions now target that control rather than retired radio inputs. No frozen expected recommendation order was updated.

Artist chip removal and absent-artist genre edits preserve keyboard focus after their existing render/command completes. Restored legacy genre directions remain unchanged and are explicitly identified rather than silently coerced into one of the current three choices. The old hard-coded fictional artist-example buttons are removed from the production control surface; search and manual references remain fully available. The separate synthetic demo build remains supported.

## Discover with the real collection

- Search title, artist, genre, raw/Camelot key, BPM or TrackID across the entire active library. Metadata is escaped; there are no online lookups or album-art requests.
- Sort by original library order, title, artist, BPM, key, genre or TrackID, ascending/descending. Numeric BPM ordering and deterministic TrackID tie-breaks operate on a filtered copy, never the library array used by generation.
- Filter browsing by actual genre tags, BPM bounds (including decimals), generation-pool membership or the existing Add eligibility rule. Browse filters are explicitly separate from generation settings.
- Render at most **50 list rows** or **18 cards** per page. Previous/next and a page-number field reach the complete result set. Page bounds clamp after filtering; invalid BPM bounds, empty results, duplicate-family membership and other unavailable actions have real explanations.
- Keep search/filter/sort/view/page state while switching presentation and editing the set. Source verification is a native disclosure containing the original live catalog/signature banner; it is not fabricated.
- Add to Set calls the existing `openAddPicker` / `getPlacementChoices` / `confirmAddPicker` path, with actual both-neighbor metrics and manual insertion choice.
- Replace & pin uses the currently selected set-track identity, rechecks actual `swapEligibility`, and commits through the existing `changePin` command. It is blocked for protected or invalid targets. Transition-fit details use the unchanged `swapMetric` and `swapReason` helpers. Only one command is dispatched for an action.
- Successful discovery add/swap returns to the real running order with the chosen track selected. Existing undo/pin/lock semantics and set order data are retained. The original Add-to-legacy-row page jump is replaced only at the presentation boundary.

Generation-pool membership and manual Add/Swap eligibility are intentionally different existing concepts. A track outside the current automatic pool may still be manually selectable under the original rules. The UI reports pool membership separately and enables an action only according to its actual existing eligibility function. It does not invent stricter filtering or relax duplicate/lock rules.

## State, privacy and compatibility

The new module `ui/discovery.js` owns browse-only view state, cached search text and bounded DOM rendering. `styles/discovery.css` supplies presentation. XML changes create new track objects, so WeakMap search entries follow the active records without retaining old collections indefinitely.

The Stage 1 view snapshot now includes transient discovery state so failed operations restore query, page, filters and viewport together with selected-track context. This data is excluded from portable session payloads. Browser queries/filters are not new musical settings or a new promised portable-session feature. Existing versioned/legacy restores retain their actual recorded settings, preferences, IDs/order, ratings and histories. Configuration remains automatically applied with the same manual-order exceptions as before.

No actual personal catalog, preferences, saved HTML or audio is committed. The clean build starts with an empty catalog and null embedded preferences/controls/session payload. All automated data is independently invented. Offline HTML assembly and the original save/cache/legacy-adapter functions remain intact; no external service, font, tracking, audio analysis or network runtime was added.

## Validation

- **74 Node tests**: the 70 previous cases plus four browse-filter/sort/eligibility/purity cases, including 3,206 and 10,000 synthetic records.
- **44 offline Chromium tests**: all 39 retained workflows plus five Stage 2 cases. Tests cover default disclosure/keyboard access, real preferences and influence zero, manual genre focus, Reset parity, unique IDs/no duplicate configuration, exact saved-state reopen, all 3,206 IDs reachable through pagination, the actual 2,758-entry pool, sort/filter/empty/error/card behavior, real intelligent placement and protected swap/pin/undo, 10,000-track paging, responsive 1024/390px views, and failed-import browse-state rollback.
- Existing coverage retains all 11 frozen profile orders and all 33 profile/duration combinations, recording-family suppression, sparse pools, locks/undo, atomic/unsafe/overlapping-ID imports, older HTML adapters, multiple saved generations and browser-storage failures.
- Both standalone builds, fixture reproduction and privacy checks remain required. Final command results and GitHub CI status are recorded in the PR.

```sh
npm run check
npx playwright install chromium
npm run test:browser
```

## Remaining gaps and limits

- Navigation still uses accessible in-document workspaces/anchors rather than a new router. The running-order viewport and selected identity survive browsing; explicit Add/Swap return to Set is an intentional navigation action. Viewport clamping after resizing or a shorter list is normal.
- Full library sorting/filtering is synchronous metadata work; DOM rendering is bounded. The tested 10,000-entry catalog is not certification for the importer's maximum possible catalog, every device or malicious worst-case resource usage.
- Genre options reflect nonempty imported tags. Unlabeled and otherwise ineligible entries remain searchable in All library entries. Key/genre text sorting uses browser locale; musical selection does not.
- The specialized existing swap picker, advanced editor/reflow/history tools, Insights detail presentation, and library/recovery panels remain available. Their remaining visual migration belongs to later stages; no capability was dropped.
- The original broad dirty-state listener can mark browse-only clicks as unsaved. This changes no saved musical data; save-status presentation is deferred to the recovery/save stage.
- Existing deep restore-history save limits and original Swap/Add-picker transient state remain known limitations; close pickers before saving. Safari/Firefox, touch hardware and exhaustive accessibility certification remain pending.

## Remaining stages — not begun

1. **Stage 3:** migrate advanced arrangement, neighboring suggestions/anchored reflow, named histories and musical Insights presentation, preserving all existing commands and exports.
2. **Stage 4:** refine library verification/import/recovery/save UX, complete accessibility/platform validation, and retire any remaining legacy presentation only after a complete parity audit.

Stop after Stage 2 for owner review. Do not merge this PR, start Stage 3 or close Issue #1 without explicit approval.
