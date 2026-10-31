# DJ Setlist Explorer 2.0 — production redesign, Stage 1

## Scope and approved references

This is the first production implementation stage, based on main after merged PR #8 (`6209cee447cc8f049853bd684397dc5c84bfd482`). References: the owner's approved refined HTML prototype and `UX_Refinement_Summary.md` reviewed October 31, 2026. The Command Center + Minimal Pro + Club/Festival direction is retained. No prototype catalog, selector, simulated saving or toy undo model is used in application source.

Stage 1 is an integrated workspace over the working application. Existing source modules remain the sources of truth for XML, identity, generation, scoring, editing and serialization. All original tools remain accessible below the workspace, with navigation links, while their presentation migrates in later separately approved stages. Issue #1 remains open. Do not merge this PR without owner review.

## Functional now

- Professional dark workspace with local-library count, global **Save session**, a direction rail, compact target/estimated energy chart, compact running order and selected-track inspector.
- Direction controls change actual duration/profile/genre settings via existing commands. All eleven original profiles and the PR #8 terms **Refresh for new songs** and **Re-roll automatic selection** are preserved. Existing automatic-apply timing and manual-order behavior stay intact.
- The compact list renders the real `playlist`, with real BPM/key/energy/protection. Rows are keyed by active track identity; unchanged row contents stay intact. Selection, rating, locks, moves and redraws preserve viewport/page position and keyboard focus. Native drag routes to the existing move command and busy-operation guard; arrows offer a non-drag alternative. Existing protected-slot failures remain enforced.
- Desktop inspector, fixed laptop drawer at 950–1200px, and mobile bottom editor with Close/Escape and focus return. Mobile direction controls are reachable through Configure. The chart is collapsible and adjusts list space.
- Inspector rating, Keep Song/Lock Position/Replaceable, swap, removal and movement call the existing production functions. A real swap pin is explained and can be converted to Keep Song or unlocked using the existing lock command. Swaps still use the working production picker and its current wording/layout.
- Distinct **Undo edit**, **Undo swap**, and **Restore previous set** controls invoke the existing histories. There is no new generic undo stack, no invented success state and no changed refresh policy.
- Global Save session is the existing portable HTML downloader. New UI view state is excluded from the session codec. The new editor/configuration overlays reset when a saved HTML opens. Existing recorded data and histories still restore through the existing format and adapter.
- Failed imports restore the workspace selection and viewport as well as the original session/UI. New view-only transaction data is not included in portable session payloads.

## Accessible existing panels (not yet redesigned)

Navigation links reach the actual existing full tools, not placeholders:

| Area | Still provided through the original working panel |
| --- | --- |
| Library | XML import/update, source/count/signature verification, same/new collection decisions, Undo import, previous-HTML restore and explicit browser restore |
| All controls | Full eleven-profile radio interface; BPM/energy/interval ranges and duration presets; artist search/chips/influence/zero; absent-artist genre references; direct-artist toggle; preference JSON import/export; exclusions; discovery strength/history reset; reset controls |
| Discover | Full-catalog search, ineligible-entry reasons, Show 50 more, Add to Set with the actual both-neighbor placement picker |
| Insights | Original progression warnings, artist-fit and metadata explanations; original statistics and full profile explanation retained in Insights; full chart view available on demand |
| All editing | Full row controls, exact position selection, pointer/touch/native drag, unpin/clear pins/unlock all, named histories, manual-order return, neighboring suggestions, anchored reflow/restore, CSV and Copy setlist |

This deliberate overlap preserves all capabilities while the new shell is reviewed. The legacy refresh control remains in All controls as a temporary compatibility affordance; it uses the same handler and exact PR #8 label. No feature is silently retired. The new inspector's move-tools link appears only when an actual moved anchor exists.

## Architecture and behavior boundaries

`ui/workspace.js` owns only transient view state, DOM reconciliation and bindings. `styles/workspace.css` supplies responsive presentation. Existing DOM IDs and their listeners remain unique. The existing real Save/Refresh/Re-roll/Restore buttons are moved, not cloned. A single render hook paints the new view after the existing one; it does not call generation or editing.

Changes outside presentation are deliberately narrow: the manual-move UI replaces unconditional page scrolling with selected-track context, and the transaction snapshot gains optional ephemeral workspace view state for rollback. No changes are made to planning/scoring/recording-family rules, XML parsing/reconciliation, collection identity, preference semantics, session codec, integrity checks, browser cache or legacy adapter.

Existing ratings can reselect automatic sets because they affect the original selection fingerprint. Stage 1 preserves that behavior. If a rated song leaves the current set, the inspector keeps its library identity and rating visible, explains the selection change and disables set-only actions. Keep Song before rating protects membership. It does not silently lock a song or change musical selection to manufacture a visual guarantee.

## Validation

**70 Node tests and 39 offline Chromium browser tests pass**, with zero failures/skips/TODOs. Both clean/demo builds, reproducible fixtures and privacy checks pass. All eleven frozen profile goldens remain unchanged. The PR records the final validation and CI status. Required local commands:

```sh
npm run check
npx playwright install chromium
npm run test:browser
```

Retain all pre-existing tests, fixtures and frozen eleven-profile generation goldens. New browser coverage exercises a 3,206-entry / 2,758-eligible synthetic XML, real data in both list presentations, scroll/focus across selection/rating/lock/move/undo, read-only rendering, responsive drawers and focus return at 950/1024/1200/390px, real swap/pin conversion, refresh/restore, versioned save/reopen and overlay reset, failed-import view rollback, every quick-profile golden, and honest context after automatic re-selection. Existing tests retain atomic imports, overlapping IDs, unsafe metadata, sparse libraries, all 33 profile/duration combinations, storage denial, older HTML adapters and multiple saved generations. Both standalone builds and privacy scanning remain mandatory. All data is synthetic.

## Gaps, limitations and risks

- This is Stage 1, not the completed redesign. The quick rail intentionally exposes a subset of controls. Discovery sorting/pagination/cards and the remaining artist/configuration presentation are not migrated yet; original workflows remain available.
- There are two presentations of the same playlist, not two session models. Maintaining both costs some rendering/DOM work during migration. The existing full editor can be lengthy; anchor navigation and browser scrolling still apply there.
- Viewport offsets are preserved where physically possible; resizing, chart collapse or a shorter list can clamp scroll at the end. Selected identity persists within the active library; it is deliberately not a new saved-session field. The inspector explains when the selected record is outside the current running order.
- Existing unprotected automatic ratings can change membership/order. Existing controls may regenerate automatic selections immediately. These semantics are retained rather than replaced with the prototype's simulated apply/build behavior.
- The laptop/mobile editor is nonmodal; Close/Escape returns focus. Full assistive-technology, touch hardware, Safari/Firefox and WCAG certification remain pending. Mobile retains navigation to full legacy panels, which may require internal horizontal table scrolling.
- Existing deep restore-history serialization limits and save-with-original-Swap/Add-picker transient state are not fixed by this stage; close those pickers before saving. No claim of unlimited persistence or new autosave is made.
- Saved/dirty/browser-cache status remains in the Library panel during this stage. The existing broad dirty-state listener may mark view clicks as unsaved; status-presentation polish is deferred.
- The new header calls the original real download. Save errors and browser-storage failures retain their original messages; the workspace mirrors actual notices rather than assuming success.

## Independently reviewable subsequent stages — not started

1. **Stage 1 (this PR):** workspace shell, real quick configuration, running order, responsive inspector, scrolling/focus, real command integration and regression coverage.
2. **Stage 2:** migrate full direction/artist controls and scalable discovery (search/sort/paging/list/cards), reuse actual eligibility and placement functions; retire duplicated controls only after parity review.
3. **Stage 3:** migrate advanced arrangement, neighboring suggestions/reflow, named history and musical Insights; preserve all existing warning/stat/artist-fit and export capabilities, with complete keyboard/touch paths.
4. **Stage 4:** refine library verification/import/recovery and save/restore presentation; complete accessibility/platform validation and remove temporary legacy presentation after a feature-access audit. Keep the data formats/import/persistence logic unchanged unless a separately reviewed fix is necessary.

Each stage gets its own tests, build/privacy results and separate reviewable PR. Stop after Stage 1. Do not start Stage 2, merge any PR or close Issue #1 without explicit approval.
