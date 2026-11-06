# Four-screen migration — Stage 1 foundation

Review branch only. RC1 and main are unchanged; Issue #1 remains open.
Based on main 2e2c7baa164f0e5b49a479d63491558195162442 and the owner-approved refined four-screen prototype. No fictional data, recommendation simulator or placeholder save behavior is copied into production.

## Functional in this stage

Four actual, mutually exclusive screen views replace scroll-to-section navigation. Home hosts the existing real XML/import verification, collection update, portable restore and browser recovery tools. Editor hosts the real running order and its original generation/refresh, protection, swapping, ordering, rating, advanced arrangement, Undo and export commands. Selecting a row opens the existing responsive production inspector. Insights hosts the real metadata charts, warning/review actions and transition ledger. All of these operate on the existing session and library.

The new screen shell only reparents existing DOM controls; it does not duplicate them or add listeners to musical commands. Navigation captures presentation state and restores selected identity and list scroll without calling configuration, generation, importer or persistence commands. Screen selection/offsets are in-memory presentation state, separate from cfg and the versioned payload. Reopened portable files start on Home; explicit restore/recovery policy is unchanged. Screen state persists across navigation in the open application, not across browser restarts.

The rail is bounded at 196px / 172px on laptops, with four labelled mobile bottom buttons. A fifth clearly labelled temporary Compatibility view action is an escape hatch, not another product screen. Focus moves to the active heading and hidden screens are absent from keyboard/accessibility traversal. No production engine, scoring, recording-family rules, planner, settings defaults or golden fixtures changed.

## Feature-parity ledger

| Area | State | Access |
| --- | --- | --- |
| XML/import/update/identity verification/import Undo | Implemented through existing controls | Home & My Music |
| AutoSave, checkpoint Resume, portable save/restore and history-limit backup | Implemented through existing controls | Header / Home |
| Production running order, track selection and scroll retention | Implemented | Setlist Editor |
| Swaps, Keep/Lock, pins, ratings, remove, move, advanced arrangements | Temporarily accessible in existing inspector/tools | Select a track / Editor tools |
| Refresh for new songs / Re-roll automatic selection | Implemented through original actions | Editor |
| Distinct Undo/edit/swap/rebuild/refresh restore histories; CSV / Copy | Temporarily accessible in original tools | Editor / Compatibility view |
| Actual energy/BPM/key/artist-fit, warnings, transition metadata | Implemented through existing views | Insights |
| All 11 profiles, duration, preferred artists, influence, genre, BPM, exclusions/discovery | Temporarily accessible | Build → Open existing set configuration |
| Must-Play flexible/fixed placements and batched Apply & rebuild | Temporarily accessible | Existing configuration in Compatibility view |
| Full library search/filter/sort/pages/cards, intelligent Add | Temporarily accessible | Compatibility view → Discover, or existing Add dialog |
| New-set draft, simplified Build form and focused scalable picker | Pending migration | No simulated controls offered |
| Prototype compact selected-track action bar | Pending migration | Existing real inspector retained |

Build explicitly explains its limited scope. Its configuration button opens the functioning existing controls, which retain their immediate current-configuration semantics. Merely entering/leaving Build commits nothing. This stage intentionally does not claim to implement the prototype’s separate new-set draft, saved-set shelf or simplified pre-generation workflow.

## Portable HTML safety

DOM snapshots are normalized back to deterministic source slots before constructing the shell on reopen. Shell markup precedes the executable script so existing initializers can find their controls during saved-file parsing. Only one copy of every production control is retained. There is no new session format or storage backend. Compatibility controls and the old presentation are retained as a complete rollback/access route.

## Validation

New offline Chromium checks exercise 1440×900 and 390×844 with 3,206 synthetic tracks and 1050×800 with 10,000 tracks: real import/rendering, navigation through all four screens, selected identity and exact scroll retention, byte-identical versioned session data across navigation, compatibility access, no horizontal page overflow and exact portable save/reopen without duplicated shell/control IDs. Existing production browser regression helpers explicitly enter Compatibility view; their assertions and frozen musical orders are retained. Node, fixture, clean/demo build and privacy results are recorded in the PR.

## Remaining stages (not begun)

1. Build draft/commit adapter plus simplified full configuration and batched Must-Play workflow; preserve production constraint transactions and active/draft data semantics.
2. Shared focused discovery picker and contextual editor actions; retire old controls only after real-command parity and keyboard/touch coverage.
3. Home/recovery and Insights presentation integration, final accessibility/cross-browser testing and release-readiness audit.

Known limitations: the compatibility view retains the older dense layout; Build and advanced editing have not received the full prototype treatment. Header and imported status messages still use original styling. Browser file-origin AutoSave and deep-history limits remain those documented for RC1. Physical Safari/touch/screen-reader acceptance remains pending. This branch is a foundation review candidate, not a replacement release candidate.
