# Four-screen migration Stage 2 — Build a Set

The Build screen now plans sets with the production Rekordbox library and planner. The default new draft uses 90 minutes, House + Tech House and Two peaks + breather. It starts with empty artist and Must-Play selections. The working set stays available until Generate Set succeeds.

Edit Set Direction loads the working configuration and retains explicit song locks and pins during rebuild. It includes any Must-Play choices queued through Compatibility. If those choices or the active direction change while the draft is open, Apply asks the user to reopen Edit Set Direction with current settings. A successful Generate or Apply creates an Undo edit frame for the preceding set. Starting a fresh set clears its previous set-specific protections and rotation history on success. Library-scoped track ratings remain available.

## Feature parity

| Function | Access in Stage 2 |
| --- | --- |
| Set name, duration presets and custom value, sound/style and all 11 energy profiles | Build a Set |
| Peak energy, start/peak BPM, average mix interval, discovery mode, exclusions and rotation reset | Advanced Settings |
| Library artist search, typed reference, influence, direct inclusion, genre proxy and preference JSON import/export | Preferred artists dialog |
| Bounded track search, multi-selection, recording-family checks, flexible regions and fixed endpoints/exact positions | Must-Play Tracks picker and placements |
| Fresh-set draft, Edit Set Direction, Generate Set, Apply & rebuild, conflict feedback and Undo | Build and Setlist Editor |
| Rekordbox import/update, identity verification, saved HTML, AutoSave and recovery | Home & My Music and the session header |
| Running order, refresh, protection, swap, arrangement, distinct Undo operations and musical Insights | Existing production views in Editor and Insights |
| Full collection browser, previous configuration layout and specialist controls | Compatibility view |
| Focused discovery picker, compact contextual editing and final Home/Insights presentation | Later migration stages |

## Session behavior

The optional set name and one pending Build draft use the existing v1 session data and transaction boundary. Navigation reads the draft. Form edits queue configuration and mark it for AutoSave. Only the submit action applies settings and runs the production planner. Infeasible positions, equivalent protected recordings, unavailable required tracks and empty eligible pools produce an error and retain the working set.

Portable saves and recovery checkpoints retain pending Build choices, including unapplied artist settings and Must-Play positions. Older v1 sessions without Build fields still restore through the existing path. Same-collection XML updates validate the pending track references alongside committed references. An unrelated collection clears the pending draft and set name as part of the existing import transaction. A portable draft scoped to another collection can be opened directly in its saved HTML.

## Validation and next stages

The Build browser checks use independently generated 3,206- and 10,000-track XML at desktop, laptop and mobile widths. They cover 33 profile/duration combinations per catalog, artist search and JSON, exact Must-Play placement, equivalent recordings, rejected rebuilds, navigation, Undo and v1 save/recovery. The complete existing suite continues to exercise frozen selection orders and Compatibility.

The next stage can move discovery into the focused picker and streamline contextual editing. After that, the remaining Home/Insights presentation and keyboard/cross-browser review can determine when Compatibility controls are ready for retirement. Stage 2 is a review build. Studio 2.0 RC1 remains the fallback.
