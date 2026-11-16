# Owner acceptance verification and stabilization inventory

November 16, 2026. **Ready for owner testing**

The runtime source is the exact merged [main commit](https://github.com/TShults89/dj-setlist-explorer/commit/e1f70b4bdaae643a2c2bd264e600b1d30b3013f0) `e1f70b4bdaae643a2c2bd264e600b1d30b3013f0`, tree `3dc5474ab58926d8d2313c6fbfdd8a9f0e8b678e`. It matches the combined independently reviewed code tree. The packaging workflow ran on an isolated verification branch and checked out this exact main commit into a separate directory before testing and building. Issue #1 remains open for owner feedback.

## Review and merge evidence

| PR | Initial head | Independently approved revised head | Merge commit |
|---|---|---|---|
| [#45](https://github.com/TShults89/dj-setlist-explorer/pull/45) | `c22a625297d6b7c440b6851ebeebd7dcb5d10ac8` | `e4668d23d98ecbc35d2d9de5b464818141500d70` | `d13edcfb72802d376e7971f39b429b7bd9841d93` |
| [#46](https://github.com/TShults89/dj-setlist-explorer/pull/46) | `4128e7f0861102d3617c9aa7c50268d31bce4993` | `8e5e98192b634c463d37a110f9709c4f80acd764` | `e1f70b4bdaae643a2c2bd264e600b1d30b3013f0` |

- **STAB-03 · High.** Independent recovery review reproduced loss of working edits when a second tab pruned the protective checkpoint after the last read. The revised [checkpoint check](https://github.com/TShults89/dj-setlist-explorer/blob/e4668d23d98ecbc35d2d9de5b464818141500d70/src/persistence/recovery-store.js#L111-L130) and [session replacement](https://github.com/TShults89/dj-setlist-explorer/blob/e4668d23d98ecbc35d2d9de5b464818141500d70/src/persistence/autosave.js#L102-L118) run inside the same active IndexedDB read transaction, which prevents a later overlapping write from interleaving. The reviewer passed six cases in each of three browser engines, covering both prune windows, abort before and after applying, deferral and corruption. [Review record](https://chatgpt.com/library?file_id=libfile_aeb2045bb40881918c62b43415b8cab4&account_id=personal). [Revised-head CI](https://github.com/TShults89/dj-setlist-explorer/actions/runs/43928111241) passed 313 checks across Node and the three browsers.
- **STAB-09 · Medium.** Independent preference review reproduced four stale imports. These followed creating then discarding a draft, editing and reverting Build during a Compatibility import, saving and deleting an active named project, or updating XML within the same collection. The revised [shared guard](https://github.com/TShults89/dj-setlist-explorer/blob/8e5e98192b634c463d37a110f9709c4f80acd764/src/persistence/preferences.js#L21-L45) checks draft and project revisions, catalog identity and the latest file selection. The reviewer passed the full 18-case Build suite, including a valid import with zero influence during named AutoSave. [Review record](https://chatgpt.com/library?file_id=libfile_e570d9849c548191a8267bfac562a622&account_id=personal). [Revised-head CI](https://github.com/TShults89/dj-setlist-explorer/actions/runs/43928115115) passed 320 checks across Node and the three browsers.

The reviewer records capture separate review verdicts against the exact heads. GitHub Actions and the exact-head merges record their respective gates.

## Exact merged verification

| Environment or check | Exact-main result |
|---|---|
| Node 22 regression suite | 136 passed, 0 failed, 0 skipped |
| Chromium regression suite | 158 passed, 0 failed, 0 skipped |
| Firefox platform suite | 14 passed, 0 failed, 0 skipped |
| WebKit platform suite | 14 passed, 0 failed, 0 skipped |
| Full suite total | 322 passed, 0 failed, 0 skipped |
| Original failure reproductions | 3/3 passed |
| First follow-up reproductions | 3/3 passed |
| Additional independent-review reproductions | 5/5 passed |
| Named AutoSave and zero-influence positive check | Passed |
| Frozen musical baseline orders | All 11 matched, all 33 profile/duration combinations exercised |
| Synthetic fixtures, Clean and Demo builds | Passed |
| Repository and generated HTML privacy scan | Passed across 150 repository files and both generated HTML variants |
| Exact Clean file offline smoke | 3/3 engines passed, each verified empty initial state, 3,206-track XML, an exclusion, Refresh, exact portable restore and Resume |
| Outbound application HTTP(S) | 0 across the three smoke runs and both benchmarks |

[Exact-main CI](https://github.com/TShults89/dj-setlist-explorer/actions/runs/43968603570). [Private packaging workflow and targeted evidence](https://github.com/TShults89/dj-setlist-explorer/actions/runs/43969173968). Targeted regression repeats and offline smoke tests are reported separately from the full-suite total. The smoke browsers were Chromium 151.0.7922.34, Firefox 153.0 and WebKit 26.5 running on Linux. WebKit used a loopback proxy and strict HTTP(S) request interception.

The three original failures are one and four corrupted newer checkpoints and a later in-place Build artist edit. The next three are pruning before the final read, edit and revert in Build, and edit and revert in Compatibility. The five additional failures reproduced during independent review are the late-prune race and the four preference transitions above. Targeted cases repeat coverage from the full suite and are reported separately.

## Performance on the exact Clean file

The offline Chromium benchmark used eight Refresh operations, 15 Re-rolls, eight Undo edits, 41 named projects, 10 retained project versions and 17 verified checkpoint listings per catalog. It checked exact portable reopening, exact Resume over a working session and five retained same-workspace checkpoints. These timings are one Linux runner sample, with three saturated saves per size.

| Workload | 3,206 tracks | 10,000 tracks |
|---|---:|---:|
| Saturated checkpoint save median | 249 ms | 472 ms |
| List 17 checkpoints | 360 ms | 947 ms |
| Protected Resume | 237 ms | 377 ms |
| Portable HTML save and exact reopen | 1,135 ms | 1,705 ms |
| Incremental chooser heap after garbage collection | 73,752 B | 44,244 B |
| Exact recovery and five retained checkpoints | Passed | Passed |

Timings from this hosted runner and the earlier local benchmark were measured in different environments.

## All nine stabilization requirements

| Item | Exact-main verification or remaining owner check |
|---|---|
| STAB-01 · Recommendation exclusions | Test coverage includes Stop Suggesting, track and recording families, manual overrides, recovery and collection isolation. Use a narrow pool of familiar recordings during owner testing. |
| STAB-02 · Exact rollback | Injected paint and transaction failures, focus retention, locks, Must-Play placement, Undo and editing history are covered. |
| STAB-03 · Recovery integrity | Verified older checkpoints survive corrupt newer rows. Both concurrent prune windows, protective failure, exact offline Resume and retention are covered. Keep a portable backup in case browser storage is cleared. |
| STAB-04 · Large histories | Benchmarks cover 41 projects, 10 earlier versions and 17 listed checkpoints at both catalog sizes. Measure save and Resume on your Mac as a separate check. |
| STAB-05 · Duration | Estimated duration and missing metadata paths are covered. Actual cue timing, overlap and playing length require listening. |
| STAB-06 · Accessibility | Keyboard focus and Escape workflows are tested. Native Safari, high zoom and VoiceOver on macOS still need owner testing. |
| STAB-07 · Catalog freshness | XML import and update, same-collection catalog choice, project and historic catalog isolation, and rollback are covered. Try two successive exports from your own collection. |
| STAB-08 · Musical logic | Frozen orders, artist preferences and genre proxies, placement and protection, Refresh and Re-roll are covered. Check mixability and artist aliases with your metadata. |
| STAB-09 · Preference imports | Both edit/revert routes, draft lifecycle, screen changes, project round trips, catalog replacement, superseding files and persistence of zero influence are covered. |

[Stabilization inventory at the verified main commit](https://github.com/TShults89/dj-setlist-explorer/blob/e1f70b4bdaae643a2c2bd264e600b1d30b3013f0/docs/STABILIZATION_INVENTORY.md).

## Clean HTML and macOS checklist

[Download the private Clean ZIP](https://github.com/TShults89/dj-setlist-explorer/actions/runs/43969173968/artifacts/14278645200). It contains `DJ_Setlist_Explorer_Clean_Alpha_e1f70b4.html`, its SHA-256 file and the smoke-test and benchmark evidence. GitHub sign-in is required. Artifact expiry is December 16, 2026.

- Clean HTML SHA-256 `c7937f8d5b4d702cee5972bb6c3bda57bc032f670645716c9515158db3f5011d`
- Demo HTML SHA-256 `c09d70ecb9202c997b4932b0080128f64aab3d01ba417cc1db55a53bd1daba7f` (separately verified, outside the owner download)
- ZIP SHA-256 `2cb2d9c344ce19dbf0279b26405b459d3bc96391093aca01a011fe44e4b871eb`
- Clean payload verification found an empty library, empty set and null startup session on all three engines. The privacy scan also verified null embedded preference and control data.

1. Download and unzip the artifact. In Terminal, change to the extracted folder and run `shasum -a 256 -c DJ_Setlist_Explorer_Clean_Alpha_e1f70b4.sha256`. Open the HTML locally in Safari after it reads `OK`.
2. In **Home & My Music**, import your own Rekordbox XML export from disk. Check source and eligible counts, then search for a few known tracks and any Apple Music references you expect to be excluded.
3. Build a 60- or 90-minute set with preferred artists and a Must-Play closer. Lock the closer and try Refresh, Re-roll, Stop Suggesting and Undo. Listen to a few adjacent transitions to judge cue timing and energy.
4. Save a test copy and download a portable backup. Close and reopen the same HTML in the same browser, then use Resume. Compare order, locks, preferences and edit history. Try switching projects and applying a later XML export of the same collection.
5. Check preference import with zero influence. Try editing while a file is pending. In Safari, test keyboard focus, Escape and zoom, and confirm VoiceOver announces the dialogs and actions if you use it.

[Issue #1](https://github.com/TShults89/dj-setlist-explorer/issues/1) remains open. Owner acceptance is pending.
