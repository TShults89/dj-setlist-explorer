# Replacement suggestion duplicate hotfix

## Root cause and reproduction

Based on verified Stage 3 main at `8c6754c161fc74aca0e2ce706f5fd51a55b5fc6a` (source tree `101091a5c01f1dd8b688424912e56397c77579f7`). No real library, screenshot, preference, audio or saved set is included in this PR.

The existing Suggested Alternatives path ranked individual `filterPool()` entries and sliced the first 12 without recording-family deduplication. Multiple TrackIDs for one recording could consume all recommendation slots, even though set generation already uses recording families. The same rank-then-cap issue existed in the three-item neighboring-song lists.

Separately, `swapEligibility()` excluded the current slot's exact ID, but only checked equivalent families in *other* slots. A different TrackID for the selected song's recording could therefore be offered and committed as a replacement for itself.

A deliberately invented duplicate-heavy catalog reproduced both defects before source changes: 12 displayed suggestions represented **one** family, the current song's extended edition was eligible, and neighbor IDs `22, 7, 8` were three copies of one family. After the fix, the same fixture produces **12 distinct eligible families**, rejects the current family, and returns distinct neighbor families (`22, 23, 25`). No user's example songs were copied into fixtures.

## Focused changes

- Add `rankedReplacementCandidates()` alongside the existing swap functions. It applies the existing eligibility and caller-specific filters, computes the unchanged `swapMetric`, sorts with the unchanged stable score ordering, retains the highest-scoring eligible representative per `recordingKey()` and TrackID, then applies the display limit. Duplicate copies no longer crowd out lower-ranked distinct eligible recordings. Equal-score ties retain original pool order.
- Use that helper for the existing 12-item Suggested Alternatives list and each existing three-item neighboring list. The picker retains its original genre restriction; neighbors retain their original preferred-direct-artist rule. No musical scores, weights or generation selection rules change.
- Add the current recording-family check to shared `swapEligibility()` with the explicit reason **Equivalent recording already at this position**. `changePin()` rechecks it before changing pins, tracks or histories, so stale/manual attempts cannot bypass the protection. Existing exact-ID, other-slot, sample/stream and lock checks remain.
- Audit manual replacement search and Discover: these are *catalog views*, not curated suggestion lists. All individual records/TrackIDs remain searchable, including duplicate copies. Their real replacement controls inherit the common eligibility correction; Add already checks families across the full set. Once a copy is selected, other equivalent copies are unavailable. Protected slots still require unlocking before **any** replacement, including a genuinely distinct remix.
- Neighbor lists are independent alternatives for different target slots. The same unused family may be offered on both sides; using one updates eligibility and removes equivalent copies from the other side. Globally suppressing those optional choices would unnecessarily hide valid alternatives for one target.

## Preservation contract

`recordingKey()` and its normalization/descriptor rules are unchanged. Common original/extended/radio editions and extended/radio renderings of the same credited remix use their existing family. Different credited remixes, named edits, live/dub/instrumental/unknown versions, different performers and legitimate Unicode titles retain existing distinctions. Missing title/artist evidence continues to use the conservative identity fallback.

There is no deletion, merging, relabeling or renumbering of library entries. Track identity, collection namespaces, XML validation, saved-session format/legacy adapters, existing selected sets, generation, reflow selection, refresh, scoring, pins, locks, Undo and offline operation retain their existing behavior. Older saved sets containing equivalents still reopen exactly under the existing compatibility policy. Frozen recommendation fixtures are unchanged.

The only intentional recommendation change is the curated *replacement suggestion presentation*: one best eligible representative per family, exclusion of the target family, and filling the available slots with distinct eligible alternatives. Sparse catalogs return fewer choices, never fabricated/padded copies.

## Validation

The PR records final command/CI results for:

```sh
npm run check
npx playwright install chromium
npm run test:browser
```

- 85 Node cases: seven new replacement cases cover representative quality, stable ties, ineligible best copies, command-time self-family rejection, untouched remix/version/Unicode/uncertain distinctions, per-target neighbors, protected/sparse targets, and deterministic 10,000-entry duplicate-heavy/repeated pools.
- 54 offline Chromium cases: four new cases cover the real 3,206-track XML/picker, current-family reasons in manual search, complete catalog copy visibility, chosen-ID pin/Undo, neighbor eligibility after a choice, Discover list/cards/Add/Replace behavior, and atomic rejection of identical or conflicting duplicate TrackIDs in XML.
- Both standalone builds, reproducible synthetic fixtures and privacy checks; all prior import, session, lock, refresh, editor and profile tests remain. All 11 frozen musical baselines and all 33 profile/duration combinations are retained.

Fixtures are invented independently and use only synthetic titles, artists and paths. Offline browser tests reject HTTP(S) requests and unhandled errors.

## Review HTML and remaining limitations

A clean standalone build from this hotfix branch is supplied separately for review. It starts with an empty catalog and null embedded preferences, controls and session payload. The verified Stage 3 file remains unchanged (SHA-256 `11cb453117ede5597a30a9c2888d2e6791d9b62ce8746ec00d723a3ee9d6874e`). The review file is not a new merged release.

Matching is metadata evidence, not an audio fingerprint. Inconsistent/missing song or artist credits can still prevent a match; ambiguous edition labeling retains the existing conservative behavior. No broadened fuzzy matching is introduced. Manual search and Discover intentionally continue to show catalog copies. Existing deep-history/save-with-picker limitations remain; close Add/Swap pickers before saving.

Do not merge this focused PR, start Stage 4 or close Issue #1 without owner approval.
