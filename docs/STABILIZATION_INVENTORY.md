# Stabilization inventory

Baseline `d596c075dad766bd9efd9819222bba6f2d045d36`, verified tree `08a5bc830782962b71cddcf48c780b784f65424c`. The merged review passed 129 Node, 131 Chromium, 13 Firefox, 13 WebKit and 3 standalone smoke cases. [Issue #1](https://github.com/TShults89/dj-setlist-explorer/issues/1) stays open pending independent review and owner acceptance. The historical audit maps the Clean Alpha, Studio 2 RC1, four-screen migration, and #21 search hotfix.

## Current accepted checkpoint

The tables below preserve the dispositions recorded during the earlier stabilization audit. Acceptance subsequently advanced through C10 at main commit `dc9ffa931cf0cae10a90bc1ab150a7d205c1a9f0`, tree `2ded4d26f105e726503a2df46ed04e4b8db36ef0`. [Post-merge CI 47033636645](https://github.com/TShults89/dj-setlist-explorer/actions/runs/47033636645) reported 797/797. The reconciled post-C10 ledger tracks 48 records, including 18 merged and 30 outstanding. Its SHA-256 is `be54544681b50bd41ccf6a5624fc27b159454a0bcb605a40fc067e012467851d` in JSON and `908959d91abedfb06eed30f4ba30d30646a3ef81df9ebf34b4b3b98a3c0d4595` in Markdown.

[C11 draft PR #63](https://github.com/TShults89/dj-setlist-explorer/pull/63) is preserved at `3d05c23354c97c3a0d052a696cc644a59b60f3a2`. Its [CI 47413665398](https://github.com/TShults89/dj-setlist-explorer/actions/runs/47413665398) reported 822/822 for the combined candidate. C11A technical verification and C11B musical evidence remain separate. The frozen C11B evaluation failed feasibility and development annotation availability is blocked. All four C11 findings remain open. GiantSteps remains FAILED and DEAM remains INSUFFICIENT.

The following cross-reference ties every historical AUD and STAB row to the reconciled ledger. A merged linked record establishes the scoped correction only. The independent native Safari, real Rekordbox, private-library applicability, listener, resource and release requirements remain applicable. Issue #1 stays open.

| Historical record | Scoped merged ledger evidence | Open ledger dependencies |
| --- | --- | --- |
| AUD-01 | `WB-LEGACY-RACE` ([#52](https://github.com/TShults89/dj-setlist-explorer/pull/52)), `WC-VERSION-01` ([#56](https://github.com/TShults89/dj-setlist-explorer/pull/56)) | Applicable verification and release gates remain |
| AUD-02 | Earlier evidence in its original row | `WB-COV-CHAOS` |
| AUD-03 | `WA-ART-01` ([#57](https://github.com/TShults89/dj-setlist-explorer/pull/57)) | `INS-MODEL` |
| AUD-04 | `WA-PROT-01` ([#54](https://github.com/TShults89/dj-setlist-explorer/pull/54)) | Applicable verification and release gates remain |
| AUD-05 | `TXN-SIDEEFFECT` ([#61](https://github.com/TShults89/dj-setlist-explorer/pull/61)) | `WA-INS-09` |
| AUD-06 | Earlier evidence in its original row | `INS-06` |
| AUD-07 | `WA-ART-01` ([#57](https://github.com/TShults89/dj-setlist-explorer/pull/57)), `WA-ID-01` ([#57](https://github.com/TShults89/dj-setlist-explorer/pull/57)) | Applicable verification and release gates remain |
| AUD-08 | `LIB-01` ([#59](https://github.com/TShults89/dj-setlist-explorer/pull/59)) | Applicable verification and release gates remain |
| AUD-09 | Earlier evidence in its original row | `INS-MODEL` |
| AUD-10 | Earlier evidence in its original row | `WA-COUNT-01`, `WA-ENERGY-01`, `WA-DIR-01` |
| AUD-11 | `WC-VERSION-01` ([#56](https://github.com/TShults89/dj-setlist-explorer/pull/56)), `WB-IMPORT-CHAIN` ([#62](https://github.com/TShults89/dj-setlist-explorer/pull/62)) | Applicable verification and release gates remain |
| AUD-12 | `LIB-01` ([#59](https://github.com/TShults89/dj-setlist-explorer/pull/59)) | `DOC-ROADMAP` |
| AUD-13 | Earlier evidence in its original row | `INS-06`, `INS-07`, `WA-INS-09`, `WA-INS-08` |
| AUD-14 | Earlier evidence in its original row | `WA-SEL-01`, `WA-INS-10` |
| AUD-15 | `WA-PROT-01` ([#54](https://github.com/TShults89/dj-setlist-explorer/pull/54)) | Applicable verification and release gates remain |
| AUD-16 | `WB-HTML-ISOLATION` ([#51](https://github.com/TShults89/dj-setlist-explorer/pull/51)) | Applicable verification and release gates remain |
| AUD-17 | `TXN-SIDEEFFECT` ([#61](https://github.com/TShults89/dj-setlist-explorer/pull/61)), `WB-LEGACY-RACE` ([#52](https://github.com/TShults89/dj-setlist-explorer/pull/52)) | Applicable verification and release gates remain |
| AUD-18 | `WB-PROJECT-RETAIN-CORRUPT` ([#53](https://github.com/TShults89/dj-setlist-explorer/pull/53)), `WB-IMPORT-CHAIN` ([#62](https://github.com/TShults89/dj-setlist-explorer/pull/62)) | `WB-COV-CHAOS` |
| AUD-19 | Earlier evidence in its original row | `WA-COV-01` |
| AUD-20 | Earlier evidence in its original row | `WA-INS-10` |
| AUD-21 | Earlier evidence in its original row | `WA-COV-01` |
| AUD-22 | `WC-STREAM-01` ([#59](https://github.com/TShults89/dj-setlist-explorer/pull/59)), `LIB-01` ([#59](https://github.com/TShults89/dj-setlist-explorer/pull/59)) | Applicable verification and release gates remain |
| STAB-01 | `WA-ID-01` ([#57](https://github.com/TShults89/dj-setlist-explorer/pull/57)), `WC-VERSION-01` ([#56](https://github.com/TShults89/dj-setlist-explorer/pull/56)) | Applicable verification and release gates remain |
| STAB-02 | `TXN-SIDEEFFECT` ([#61](https://github.com/TShults89/dj-setlist-explorer/pull/61)), `WB-LEGACY-RACE` ([#52](https://github.com/TShults89/dj-setlist-explorer/pull/52)) | Applicable verification and release gates remain |
| STAB-03 | `WB-PROJECT-RETAIN-CORRUPT` ([#53](https://github.com/TShults89/dj-setlist-explorer/pull/53)) | Applicable verification and release gates remain |
| STAB-04 | `WB-IMPORT-CHAIN` ([#62](https://github.com/TShults89/dj-setlist-explorer/pull/62)) | `WB-COV-CHAOS` |
| STAB-05 | Earlier evidence in its original row | `INS-TIMING`, `INS-MODEL` |
| STAB-06 | Earlier evidence in its original row | `WA-COV-02`, `WB-COV-ENGINES` |
| STAB-07 | `WC-VERSION-01` ([#56](https://github.com/TShults89/dj-setlist-explorer/pull/56)) | Applicable verification and release gates remain |
| STAB-08 | `WA-ART-01` ([#57](https://github.com/TShults89/dj-setlist-explorer/pull/57)) | `WA-GEN-01`, `WA-ARCH-02`, `INS-MODEL` |
| STAB-09 | `WB-LEGACY-RACE` ([#52](https://github.com/TShults89/dj-setlist-explorer/pull/52)), `WB-PREF-UNDO` ([#61](https://github.com/TShults89/dj-setlist-explorer/pull/61)) | Applicable verification and release gates remain |

## Regression audit

Each disposition applies to the verified baseline unless a later change is explicitly linked. Severity describes the original finding.

| ID | Severity | Evidence and disposition | Resolution or remaining verification |
|---|---|---|---|
| AUD-01 | High | Older project could replace a newer verified active XML. Fixed by #22 for same-collection active XML. | Saved-project tests at both catalog sizes prove exact reconciliation and rollback on changed IDs. Cross-file catalog freshness is tracked under STAB-07. |
| AUD-02 | High | Fifteen Refresh operations overflowed codec depth. #23 now validates before success and retains eight prior refresh states. | Cross-browser sixteen-refresh portable save/reopen and exact restore tests. |
| AUD-03 | High | Preferred artists remained absent at 77% and 100%. #24 targets one eligible credited song per artist. #35 bounds recency cost and explains unavailable placements. | Cross-browser 77% and 100% and independent Node affinity tests. Coverage and musical compatibility both need review on the owner's library. |
| AUD-04 | High | Anchored rebuild threw on an automatic set. Fixed by #25. | Browser anchored rebuild before a manual move and exact restore. |
| AUD-05 | High | Energy rating regenerated the running order and bypassed Undo. Fixed by #25. | Browser rating keeps order and Undo restores both values and selection. |
| AUD-06 | Medium | F-sharp converted to the wrong Camelot key. Fixed by #26. | Named and Unicode key checks, all frozen musical orders. |
| AUD-07 | Medium | Unicode and compound credits were omitted. #27 normalizes recognized credits, #24 uses them for inclusion. | Unicode, accents and compound credits in artist lookup and generation. Unrecognized aliases remain STAB-08. |
| AUD-08 | Medium | The Build checkbox implied automatic genre coverage it did not change. #30 removed the ineffective Build control and explained Sound / Style. | Browser checks visible control set and saved legacy controls. Manual eligibility is tracked below. |
| AUD-09 | Medium | 0% turns off similarity score while Follow Preferred DJs still applies an independent genre direction. #24/#30 explain the two controls. | Test 0/50/77/100 and Follow Preferred DJs separately. Review genre proxy mismatch under STAB-08. |
| AUD-10 | Medium | Build accepted tempo targets outside supported interval. #30 validates 110–150 BPM while allowing old snapshots to reopen. | Boundary and failed rebuild tests. |
| AUD-11 | Medium | Same-collection update dropped every Undo frame. #28 retains corroborated histories and explains rejected histories. | XML update, protected references and exact Import Undo. |
| AUD-12 | Medium | Legacy catalog-cache write falsely implied saved work. #31 removed it and reports durable checkpoint status separately. | Import text and storage denied browser case. |
| AUD-13 | Medium | Insights headline omitted key warnings and misrepresented direct credits. #29 counts warning cards and #24/#27 reports actual credit. | Compare visible warnings and test unmet inclusion. |
| AUD-14 | Medium | Browse falsely described some tracks as automatically eligible. #34 fixed the label. Manual Add and Swap intentionally allow wider choices, but exclusions must stay manual-eligible. | Verify both eligibility contracts and visible feedback through STAB-01. |
| AUD-15 | Medium | Rejected editor operations reported success or dismissed Add. #33 restored accurate error feedback and slot availability. | Browser blocked placement, no-op and focused picker checks. |
| AUD-16 | Medium | CSV metadata could be interpreted as a formula. #32 neutralizes it in download and Copy. | Existing spreadsheet-text export tests. |
| AUD-17 | High | Rollback resets inner HTML, replacing event-bound descendants and dropping actual focus. | STAB-02 covers failed partial paints and asynchronous workflow boundaries. |
| AUD-18 | Medium | #31 removed obsolete cache. Bounded recovery enumeration and shared history indexes addressed the measured large-history costs. The final verification of `d2ab9f3` still found a retention fault. | STAB-03 corrects the corrupt-checkpoint retention fault. STAB-04 covers the large-history benchmark. |
| AUD-19 | High | Generate and Re-roll could repeat the same families. #35 shares bounded session rotation. | Both catalog sizes, protected slots, exact Undo and clear history. |
| AUD-20 | Medium | Reopening a suggestion list gives the same candidates. Stable ranking is useful, but there is no rejection control. | STAB-01 implements temporary, track and family exclusion. |
| AUD-21 | High | Earlier strict rotation introduced an 11 BPM jump with only 70 eligible tracks. #35 reduced it to 1 BPM in the reproduction. | Both sizes and all browser engines. Exclusions require a fresh regression for constrained pools. |
| AUD-22 | High | Dotted acronyms returned broad false positives. #21 fixed shared ranking and #36 tests catalog switching. | Exact dotted search and case/spacing variants, XML update isolation. |

## Stabilization findings under review

| ID | Severity | Evidence | Correction and verification |
|---|---|---|---|
| STAB-01 | High | Owner requires persistent track/family rejection and a single-cycle rejection. The planner, automatic alternatives and neighbor picks have no shared rejection contract. | Collection-scoped storage and portable isolation, explicit protection and manual overrides, management UI. Test alternate editions, distinct remixes, reused IDs, XML update, restart, Undo, sparse pool and all automatic paths. |
| STAB-02 | High | `captureSession` holds markup by ID and `restoreSession` rewrites descendants. Async project import/restore can stage an in-memory change before durable write; conflict and paint failures need isolated tests. | Reproduce real focus/node/listener loss and failed persistence. Restore exact state, view, focus and actionable error. Test mid-render and post-render import, restore, editor, refresh, re-roll and rebuild failures under AutoSave. |
| STAB-03 | High | Checkpoint enumeration keeps decoded catalogs for every group. Promotion prunes by verification flag even if a previously verified row has since been corrupted. | Stream bounded reads, distinguish staged/corrupt rows, reverify on resume, preserve the last known-good checkpoint on failed or corrupted writes. Stress many workspaces and reloads. |
| STAB-04 | Medium | Deep histories trigger repeated collection-index creation and session serialization, and capture walks live DOM even for a pure portable payload. | Benchmark 3,206/10,000 tracks, versions, repeated refresh/edit/switch, .djset and HTML reopen with latency and heap measurements. Reuse validation indexes and remove unnecessary UI capture without changing limits. |
| STAB-05 | Medium | Planned timestamps are arithmetic. XML lacks usable cue spans/audio and actual run time can be shorter than the requested target. | Label planning times and surface insufficient duration when metadata proves it. Audio/cue analysis belongs to a separate product scope. Test short tracks and all export surfaces. |
| STAB-06 | Medium | Four-screen dialogs include native and legacy custom surfaces. Focus trapping, zoom and assistive labeling were not fully covered. | Test focus and Escape in all active dialogs, keyboard reorder, status announcements and high zoom. Native Safari/macOS release smoke requires the owner's environment. |
| STAB-07 | Medium | #22 protects newer active XML. A clean instance has no durable canonical latest-catalog pointer across saved projects. | Verify project isolation and determine safe same-collection freshness inference. Never use ambiguous TrackID overlap or silently replace a portable catalog. |
| STAB-08 | Medium | Artist genre proxy and taxonomy mismatch was identified in original A10. Compound matching remains metadata-based. | Test absent artist genre proxy, especially Groovy, and both automatic and manual contract. Preserve original named-key, frozen orders and explicit sound influence semantics. |
| STAB-09 | High | Durable before-recovery protection must also handle in-flight work and older rows. Storage unavailable, quota, corrupt imports and stale cached state require per-operation evidence. | Audit with async failure injection and explicit recovery checkpoints. Hard process termination and browser storage eviction can occur before durable commit; retain verified prior revisions and keep portable export available. |

| ID | Proposed disposition | Review evidence |
|---|---|---|
| STAB-01 | Collection-scoped permanent TrackID and recording rules, disposable recommendation-cycle rules, explicit manual overrides, and reversible Home management. When local rule writes fail, newer checkpoint rules remain available without resurrecting cleared rules. | [#38](https://github.com/TShults89/dj-setlist-explorer/pull/38) adds planner tests for editions, remixes, protections and capacity. Later stacked tests exercise keyboard workflow, named project switching, `.djset`, and recovery with local rule quota failure. Details in [Recommendation exclusions](RECOMMENDATION_EXCLUSIONS.md). |
| STAB-02 | Failed editor, refresh and session paints reverse DOM and model changes in place. | [#37](https://github.com/TShults89/dj-setlist-explorer/pull/37) includes a real control retaining its original node, listener, focus and durable checkpoint during injected render failure. Existing sparse Refresh and failed XML/restore checks exercise the same transaction boundary. |
| STAB-03 | PR #43 merged in `d4ee10d` and fixed both original `d2ab9f3` corruption failures. Independent review of the initial #45 head found a remaining high-severity race between the final checkpoint read and the in-memory Resume. | The updated #45 checks the protective record after cleanup and applies Resume in the same IndexedDB read transaction. The two-tab regressions exercise pruning on both sides of this boundary. Exact merged-main verification is required before owner delivery. |
| STAB-04 | Catalog reference validation shares an index, portable payloads avoid unnecessary view capture, and recovery scanning is bounded. | [Benchmark results](STABILIZATION_BENCHMARK.md) include 3,206 and 10,000 tracks, 41 named projects, 10 versions, 17 recovery checkpoints, deep histories, `.djset`, and portable HTML. The retained-heap figures describe the recovery chooser after garbage collection. |
| STAB-05 | Insights reports when known track durations cannot reach the set target and identifies incomplete duration metadata. | Unit coverage checks short and incomplete sets. Planned times remain mix-interval estimates. Actual playing time still depends on overlap, cues, tempo, and the DJ’s choices. |
| STAB-06 | Keyboard users can reach exclusion controls through the existing dialogs. The custom picker trap recognizes disclosure summaries and editable text areas. | The three-engine mobile test opens the editor and a disclosure using keyboard focus, wraps in Swap, closes with Escape, and refreshes. Existing platform tests cover selection, movement, and focus restoration. A screen reader and native Safari review remain owner-environment checks. |
| STAB-07 | A fresh window can offer an explicitly chosen, newer verified catalog from another project with the same collection identity. | Browser tests exercise original catalog, accepted newer XML, exact order, and incompatible-track rollback. Version History still restores the version’s own catalog. |
| STAB-08 | Missing-artist manual genre proxies now use the actual catalog taxonomy, including Deep, Afro and Funky under Groovy. | Tests exercise proxy families as well as the existing independent sound and actual song controls. Recognizing aliases that share no credit metadata requires a user-supplied mapping or richer source data. |
| STAB-09 | PR #44 merged in `d4ee10d` and fixed the original preference races. Independent review of the initial #46 head identified four remaining stale-import paths involving draft lifecycle, cross-screen edits, a project round trip and a same-collection XML update. | The updated #46 checks shared draft and project transitions and active catalog identity along with preference revisions and the latest-file sequence. Synthetic browser cases cover each rejection and confirm that a normal named AutoSave revision still allows a pending import with zero influence. Exact merged-main verification is required before owner delivery. |

The historical fixes and the retrospective findings are recorded together here. PRs #43 and #44 merged before this audit. GitHub records no submitted independent reviews for either. The follow-up corrections require independent review before merge and final verification on the exact merged main. Audible transition quality and owner-specific library metadata still require owner acceptance. Custody of downloaded backups remains with the user.

## Original technical audit and roadmap reconciliation

| Item | Evidence-based disposition |
|---|---|
| A01, A02 | Sanitized app, two deterministic offline builds and inert versioned JSON with legacy adapter. Privacy scanner and multi-generation standalone reopen tests verify. |
| A03, A06, A07 | Atomic model-state rollback, exact Undo, corrupted payload and schema checks exist. DOM focus and interrupted operations remain STAB-02/STAB-09. |
| A04, A05, A08 | Capacity checks, collection UUID, reference reconciliation and Unicode recording families are implemented. Sparse, changed-ID and distinct remix cases exercise them. |
| A09, A11 | Manual ratings override estimates, 11 profiles are tested, Insights shows estimated vs target. Audible shape, vocal overlap and cue spans cannot be inferred from current metadata. Duration labeling remains STAB-05. Owner listening is acceptance evidence still to collect. |
| A10 | #24, #27 and #30 clarified inclusion/similarity/style; unverified proxy and measurement are STAB-08. |
| A12, A13, A14 | Validated XML, isolated source paths, escaped metadata/JSON, CSV neutralization, collection revision SHA-256 and reopened artifact validation are implemented. Source files and external Rekordbox state cannot be independently checked from XML alone. |
| A15, A16 | Verified IndexedDB and v1 portable session with explicit restore, saved zero influence and transient DOM sanitation. Remaining interruption and recovery paths are tracked. |
| A17, A18 | Non-numeric hash, feasible pool and bounded novelty implemented. 11 baselines and large synthetic catalogs covered. Performance remains STAB-03/04 and expanded genre coverage is a separate feature. |
| A19 | Keyboard/editor/browser coverage exists. Remaining focus and zoom cases are STAB-06. |
| A20 | Multiple named sets, .djset and local exports implemented. Rekordbox XML/M3U export, playable file links, actual audio playback and automatic waveform/cue analysis are separate products or enhancements. The roadmap item to validate Rekordbox-friendly export remains release/feature scope and does not assert a shipping export is broken. |
| Roadmap foundation/reliability | Sanitized code, archived private build under owner control, synthetic variants, XML validation, saved migration, exact locks, set editing and browser matrices exist. Issue #1 remains open for owner acceptance. |
| Roadmap intelligence | Findings have unit and synthetic measures. Hand-curated and real-catalog listening comparison depends on owner acceptance. STAB-05, STAB-08 and the exact browser fixture comparisons are current work. |
| Roadmap tester edition | Guided local import, source/eligible counts, portable named sets and local review build exist. Distribution remains paused and the current automatic suite does not substitute for owner acceptance. |

## Reproduction and review

Run `npm run check`, `npm run test:browser`, and `DJ_TEST_ENGINES=firefox,webkit node --test --test-concurrency=1 tests/browser/platform.test.mjs`. Use only synthetic catalogs. Keep all original golden fixtures. Review data integrity fixes first, then exclusions, then measured performance and each remaining finding. Never count an open item as resolved until its evidence and tests are recorded.
