# Stage 4 — Final UX Integration & Release Readiness

This is a review candidate, not a production-release declaration. Issue #1 remains
open for owner acceptance. The approved Stage 3.5 PR #14 was checked and merged
first, at `b4d5a1a3b00c7951112a93fc378d1b1b70162312`. Its exact approved tree
`6a2f15eeba5af4e31a9ac78916dd65dfa16269c5` passed 106 Node tests, 78 offline
Chromium tests, both builds, fixtures/privacy and GitHub main CI. The independent
clean main download was supplied before Stage 4 changes:

`DJ_Setlist_Explorer_Studio_2_Must_Play.html`, 278,208 bytes, SHA-256
`26f23c4b32ae86b664a9a7edeb5fd12de7ebaad127280612dcdf8f3264b0e534`.

Earlier AutoSave and Stage 3 downloads remain fallbacks. They are not overwritten.

## One configuration batch, one production rebuild

Must-Play search now queues actual imported identities into a pending plan. Select
several songs, choose flexible regions or fixed endpoints/exact slots, then press
**Apply & rebuild** once. Until Apply, the running order and active requirements
remain unchanged. **Discard pending changes** returns to the active plan. The
status shows planned versus active counts, and the existing running-order badges
continue to describe active protections only.

The batch calls the existing `changeMustPlay()` production command once. It does
not introduce candidate ranking, a planner, new placement weights or a musical
scoring change. All existing feasibility, duplicate-family and exact-position
checks still run. Conflicting batches remain editable after a refused Apply; the
accepted set, settings, locks, pins and histories are retained. Applying creates
one Undo edit frame for the previously committed set, rather than one rebuild for
every field change. Undo returns to that committed set without resurrecting a
half-applied plan. Removal also requires Apply; removing a queued chip alone does
not make an actively required song replaceable.

`cfg.mustPlayDraft` is nullable data, separate from `cfg.mustPlay`. It is included
in AutoSave and portable frames and reference reconciliation, but excluded from
the generation fingerprint. Pending songs are not required to be in the current
set. They cannot refer to missing or reassigned library IDs. New collections clear
active and pending choices; import Undo restores the previous choices. Older
version-1 sessions default this optional field to null when applied, after the
original integrity-protected bytes are verified. The legacy HTML adapter remains.

## Feature-parity audit and retirement of duplicate controls

| Existing capability | Studio location / implementation after Stage 4 |
| --- | --- |
| Duration presets/sliders, all 11 energy profiles, peak energy | Configure / Set direction, unchanged real controls |
| Genre direction, legacy saved directions, artist references, manual styles, zero influence, direct-artist inclusion | Configure / artist guidance, unchanged preferences and scoring |
| BPM start/peak, average mix interval, discovery strength, recent-history reset, sample/stream exclusions | Configure disclosures, unchanged semantics |
| Must-Play identities, soft regions, exact locks and endpoints | Configure / pending plan → Apply; existing protection planner |
| Search/sort/filter, pagination and list/cards across full catalog | Discover, existing real library index and eligibility checks |
| Add to Set, ranked intelligent insertion, manual slot | Discover → Add dialog, existing production placement functions |
| Swap, unique suggested alternatives and manual full-library search | Selected-track inspector → Find replacement; PR #12 protections retained |
| Rating, Keep Song, Lock Position, pin conversion/unpin | Running order / single inspector; Must-Play plan access added for required songs |
| Pointer/touch and native drag, arrows, exact numbered position | Studio running order and inspector; original pointer workflow migrated to Studio |
| Manual additions/removal and automatic order | Inspector and Set tools; unchanged transaction/constraint commands |
| Neighbor suggestions, protected anchored rebuild, exact pre-rebuild restore | Inspector / Anchor & neighbor tools, existing real commands |
| Undo edit, Undo swap, Restore previous set, import Undo | Existing distinct histories, labelled and retained in Studio / Library |
| Refresh for new songs / Re-roll automatic selection | Original actions and terminology; pending plan does not apply itself |
| Energy/BPM plots, Camelot transitions, actual/target energy, artist-fit information | Insights and its read-only ledgers; original calculations/thresholds retained |
| Detailed genre, set phase, start time, key-description and artist-fit text | Insights → Detailed transition metadata → Edit in Studio |
| CSV and Copy setlist | Set tools, unchanged real ordered export |
| XML import, same-collection update, source verification/signature | Library & session safety, explicit import intent control |
| AutoSave status, recent verified checkpoints, explicit Resume | Same Library workspace and existing header/banner; original backend |
| Full portable Save Session, previous HTML restoration, old manual browser cache | Header / Library; legacy cache behind an explicit advanced disclosure |
| Keyboard alternatives, laptop drawer, mobile sheet, compact/collapsible chart | Existing workspace plus skip link, accessible file labels and modal focus containment |

After this audit, the duplicate interactive detailed-table controls and their
event listeners are removed. Pointer/touch reordering is migrated before removal;
native dragging and keyboard/arrows/position alternatives remain. Detailed
metadata is a read-only Insights disclosure with a real action into the same
inspector. Its old `legacyEditor` anchor remains for compatibility, while the
redundant navigation item is retired. No application capability depends on a
second editable playlist presentation.

## Library, recovery and portable-save feedback

Library now groups source verification, importing, portable backups and browser
recovery together. Import intent can be **Update this collection**, **New
collection**, or the compatible default that asks when matching IDs suggest an
update. Explicit Update refuses unrelated IDs; it never falls back to New.
Reference validation and rollback are unchanged. New explicitly clears track
annotations/requirements/history. Import Undo is the existing single-use operation:
it restores the preceding library/set/editing state and consumes the import-Undo
checkpoint; it is not an unlimited nested import-Undo chain.

AutoSave remains the verified, debounced IndexedDB system from PR #13. No automatic
recovery or library replacement is introduced. The header's All Changes Saved
means browser checkpoints. A separate portable status says whether a backup was
generated for the current working state or newer changes exist. Generating a
download does not prove the OS/browser ultimately retained the file; reopen it.
Changing only search/view state does not dirty the session. Pending Must-Play
configuration does, intentionally, because it is recoverable working data.

Save Session is safe with Add/Swap open, with a contextual backup button inside
each dialog. It saves committed data and pending Must-Play configuration, not the
uncommitted proposed addition/replacement. The cloned HTML closes both dialogs
and clears the body scroll lock. The live dialog and working data are untouched.
Recovery-choice metadata from other files/collections remains excluded from the
portable copy. Busy imports, refreshes and drags are still protected from saving.

## Deep-history safety without silent truncation

Full-session saves and AutoSave retain their existing validation, complexity and
45 MB limits. This stage does not silently prune histories or change the version-1
history format. When history exceeds those limits, the full operation fails visibly
and earlier verified checkpoints remain.

An explicit **Download current-set backup · no undo history** produces a separate
validated portable copy containing the entire current catalog, exact order,
settings/preferences, ratings, locks, pins and active/pending Must-Play choices.
Undo, refresh/rebuild restore, move-assist and import-Undo histories are omitted
from that copy only. The working histories and browser checkpoints are unchanged.
The portable status explicitly labels the omission. Reopen that copy to continue
with fresh histories if full AutoSave is blocked by excessive depth. A catalog
that itself exceeds the payload/complete-HTML size cap can still be too large;
there is no claim of unlimited persistence.

## Editing, Insights and accessibility

Selected identity and scroll continue through existing workspace view snapshots.
The inspector links required songs directly to the Must-Play configuration, making
membership versus additional position protection actionable. Routine reversible
actions retain immediate behavior and existing Undo. Bulk destructive actions keep
their meaningful confirmations. Action feedback no longer concatenates stale
import notices with every edit or displays the same edit notice twice. Successful
source verification has a concise Set notice and full details in Library; errors
remain explicit. Desktop rows are more compact while retaining native controls
and readable track labels, increasing visible running-order capacity.

Insights keeps the same warning calculations and thresholds. A presentation-only
filter isolates tempo, energy or selection guidance. Warnings include actual
neighboring song names and retain the real Review action. No warning filter
alters cfg, selected songs, scoring or protections. Text, targets and internal
scroll regions are refined without replacing the approved visual direction.

Keyboard users have a skip-to-running-order link, native controls, labelled file
actions with Enter/Space access, and a contained Tab cycle inside Add/Swap.
Escape uses the original close/focus-return paths. The laptop inspector and mobile
sheet remain within the viewport; internal wide ledgers retain horizontal scrolling.

## Validation

The PR records the final local and CI results, artifact checksum and browser matrix.
Added tests cover batch commit count, failed constraints, draft identity/persistence,
deep-history backup safety, exact Undo, source updates/new collections, independent
portable status, open-dialog saving, modal keyboard behavior, responsive/context
preservation and retirement of duplicate controls.

The existing 78 browser workflows are retained, updating only the retired
interaction selectors to use Studio and explicitly opening the legacy-cache
disclosure. The original pointer test now exercises the Studio pointer path at
a desktop viewport with enough visible drop targets. No frozen golden files are
updated. All 11 profiles and 60/90/120-minute sets remain covered, with synthetic
3,206- and 10,000-track catalogs. HTTP(S) app requests and uncaught browser errors
fail the tests.

GitHub CI adds Firefox and WebKit offline tests on a pinned Ubuntu 24.04 runner
in a separate job, alongside the
complete Chromium suite. Each engine exercises real imports, batched anchors,
refresh/restore, exact portable reopening, native file-origin recovery policy,
10,000-track discovery, mobile keyboard editing, older sealed data and all frozen
profile orders / 33 profile-duration combinations. A browser that denies native
file-origin storage must display Save Failed and still support portable saving;
the diagnostic distinguishes this from successful native IndexedDB recovery.
A minimal independent file-scheme probe distinguishes WebKit offline-emulation
failures before app code. If that probe only works without native offline
emulation, application HTTP(S) remains blocked and asserted absent; the diagnostic
reports the harness mode explicitly. A failure of both probe modes fails the job.

## Remaining limits / release decision

- Full histories remain finite. Use the explicit current-set backup/reopen path
  if depth or size blocks a complete save; old histories are not in that copy.
- File-origin browser storage varies by engine, browser/profile/private mode and
  OS. Clearing/evicting data or changing profiles can remove checkpoints. Keep
  downloaded backups and wait for All Changes Saved. The final in-flight change
  cannot be guaranteed across abrupt process/OS termination.
- Playwright WebKit is engine coverage, not certification of Safari on a physical
  Mac/iPhone. Real touch hardware, screen-reader/WCAG auditing, crash/power-loss
  behavior and the owner's musical acceptance remain hands-on checks.
- Must-Play placement remains the approved deterministic metadata heuristic; hard
  anchors can create musical warnings. Audition transitions. Older runtimes do not
  enforce new Must-Play fields; use this/newer build for those saved sessions.
- Import Undo and edit/swap/refresh/rebuild histories remain intentionally distinct,
  not a universal chronological history. No new musical, audio or export features.

No personal XML, preferences, saved sets, audio, screenshots or browser profiles
are committed. Both clean and synthetic-demo HTML builds remain standalone and
offline. Review this stage before merging or declaring any production release.
