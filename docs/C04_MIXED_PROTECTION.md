# C04 — Preserve every Keep reservation through Must-Play fitting

Scope: WA-PROT-01 only. Base main `f4ffeffb00176487cf000848a90b2208f812f398`, tree `097933e6a08fda873adb64c11e78d34de5c3866c`. The separate C03 independent review approved head06bc0c6; fresh merged-main CI45753075689 passed both jobs before production edits. Issue #1 stays open.

## Root cause and narrow correction

`resolvedPinSlots()` reserves all protected identities. With `optimizeSoftPositions=false`, ordinary Keep entries intentionally do not enter `softLocks`; flexible Must-Plays do. `placeMovableSongs()` then deleted every Keep reservation and reconstructed only `softLocks`. Neighbor fitting could overwrite the unreserved ordinary Keep. The final `assertProtectedSet()` correctly refused the result and the command rolled back; that safety check is not the defect.

The correction snapshots all existing `mode==='keep'` reservations before movement and reindexes each by actual selected identity afterward. Missing/colliding reservations throw. It leaves the optimizer worklist, scoring, preferred-region selection and swaps unchanged. Ordinary Keeps can still move, including when an anchor swaps with them; they are not converted to position locks. Exact locks remain in their original slots. Fitting, artist inclusion and smoothing now receive the complete reservation map. Refresh's optimization flag, final assertions and rollback remain unchanged.

No changes to musical formulas/weights, recording families, genre rules, XML, session/project schemas, C01 export, C02 fence, C03 storage, global preferences or broader Undo policy. The only production change is in `src/editor/constraints.js`.

## Evidence and a separate blocking discovery

Original real Build cases on3,206/10,000 synthetic tracks: manual order with Keep4 near30%, fixed opening1, fixed closing2, flexible Middle3,60-minute Progressive Build. Both fail before the patch with `Protected song 4 would disappear` and exact rollback. Traces show4 reserved before movement, missing from the reservation map afterward and replaced during fitting. An independent17-slot witness establishes structural feasibility, not optimal musical quality. Fixed code passes those cases through Refresh, Undo and Re-roll.

The expanded portable-history regression found **C04-OBS-UNDO-01**, outside this fix: reopening a full HTML with manual edit orders1/2/3, making the first new Move, then Undo loses earlier history. The new entry gets order1 because `editSequence` restarts at0 and `nextEditOrder()` sees the newly pushed unnumbered tail rather than earlier manual entries. Existing order/protections return, but prior manual/lock history is discarded. A separate probe reproduces this on the unchanged accepted C03 HTML, without any C04 Must-Plays. It is not evidence of a C04 regression, but it blocks claiming the complete requested verification has passed.

The failing exact-history assertion remains in the browser suite. CI runs both C04 Firefox/WebKit steps without suppressing either failure. Do not weaken the assertion, silently switch to a different editor action or fix Undo in this scoped PR. The owner/independent reviewer must decide a separately authorized correction. This PR remains a blocked draft, not merge-ready or Alpha-cleared.

## Review, limits and rollback

New outcome tests cover real Build/Refresh/Re-roll, fixed/soft protections, crowded-region feedback, multiple Keeps, true conflicts, injected loss/rollback, AutoSave and named/project/portable restoration. All11 profiles at60/90/120 are checked on a bounded180-track mixed fixture; original large cases run through actual browsers. An unnecessarily costly66-case large-catalog VM attempt was interrupted and is not a pass. No musical goldens are changed. Redo is not an existing action; Undo and distinct restores remain the actual contract.

Preserve all46 ledger records. Only WA-PROT-01.status may become proposed/pending; C04-OBS-UNDO-01 is recorded separately, not silently merged into or substituted for an existing finding. No C05, Music IQ, Insights2.0 or playlist feature work. Before merge decline this PR to roll back; after any separately authorized merge, use reviewed reversion and exact merged-main verification. Keep previous/private backups. No owner acceptance or external Alpha distribution.
