# Four-screen migration · Stage 4 review

Home & My Music, Build a Set, Setlist Editor and Insights are the four primary screens. Home distinguishes continuing the open set, making a fresh Build draft, recovering a browser checkpoint and opening a saved HTML file. Import, verification, recovery and HTML backup/restore use focused dialogs. The dialogs relocate the existing controls and call their original handlers.

## Feature parity

| Production capability | Four-screen access and behavior |
| --- | --- |
| Import Rekordbox XML or replace the collection | Home → Import / update XML. With a library open, the dialog defaults to updating the active collection. Choose New collection explicitly to start with a different catalog. With an empty library the dialog defaults to New collection. |
| Same-collection reconciliation and failed import protection | Update verifies all referenced identities through the existing collection guard. Invalid XML, uncorroborated IDs and unresolved references leave the previous session intact. |
| Collection source, signature, count and Apple Music references | Home → Verify library. Import reports the source, counts, exclusions and missing metadata. |
| Undo last XML import | Home → Import / update XML → Undo last import. Restores the prior collection and session through the existing undo command. |
| Start a new set, continue working and edit existing direction | Home → Start a new set opens a fresh draft. Continue editing opens the current running order. Editor → Edit Set Direction loads the existing configuration and commits only on successful Apply & rebuild. |
| AutoSave status, manual checkpoint, recent verified checkpoints and explicit Resume | Header AutoSave status or Home → Browser recovery. The checkpoint chooser reports eligibility and storage failure. Successful Resume opens the editor after the existing transaction commits. |
| Save or restore a portable HTML session | Header Save session, backup actions inside Add/Swap, or Home → Save or restore HTML. Open a downloaded file directly for its embedded catalog. Restore from previous HTML applies compatible session data to the active collection using the existing versioned or legacy reader. |
| Full history backup, current-set-only backup and earlier browser saves | Home → Save or restore HTML. Large or deep editing history explains the current-set-only option. Browser recovery → Legacy browser save opens the older cache recovery command. |
| Duration presets/custom duration, sound/style including legacy values and all 11 profiles | Build a Set. |
| Peak energy, start/peak tempo, mix interval, discovery, rotation reset, streaming and sample exclusions | Build → Advanced Settings. |
| Preferred artists, typed references, influence including zero, direct-artist inclusion, manual styles and preference JSON | Build → Preferred artists. Insights artist guidance links directly to this picker within Edit Set Direction. |
| Must-Play multiselect, flexible regions, fixed opener/closer/exact slots and one batched rebuild | Build → Must-Play Tracks. Drafts, placement conflicts and Undo use the existing production planner and session frame. |
| Real collection search, genre/BPM/availability filters, sort/reverse, pagination and list/cards | Home → Browse music or Editor → Add tracks. Swap uses the same browse controls for manual replacement. |
| Intelligent or exact insertion | Editor → Add tracks → choose a song and a suggested or exact position. Locked slots remain enforced. |
| Suggested swap, manual replacement and recording-family protection | Select track → Swap. Suggested alternatives keep one eligible result per family. Manual browse retains individual library records and applies the original eligibility checks. |
| Keep Song, Lock Position, Must-Play and pins, including unpin/conversion | Running-order badges and Keep / Lock. Edit Must-Play in Build. |
| Exact and one-step movement, drag/touch, removal and energy rating | Track actions in Editor. Rate previous selection in More set actions covers a selected track that refresh removed. |
| Neighbor suggestions, anchored rebuild, automatic order and bulk protection actions | Track More → Anchor & neighbor tools, or More set actions for set-wide commands. |
| Refresh for new songs and Re-roll automatic selection | Editor toolbar and More set actions. |
| Undo edit, Undo swap, Restore before refresh and Restore before anchored rebuild | Undo edit in the toolbar. Distinct recovery commands under More set actions → Undo & restore. Import Undo stays with import. |
| CSV and Copy Setlist | Editor → More set actions. |
| Planned and track energy, BPM progression, adjacent key compatibility and transition warnings | Insights. Energy uses the existing rating/metadata estimate. Key warnings surface the ledger's existing Review key classification. Review track selects and reveals the exact row without a set edit. |
| Detailed genre, phase, timing, transitions and artist fit | Insights → Track details & artist fit and Detailed transition metadata. These are read-only views with editor links. |
| Offline navigation, focus, selection, list scroll and dialogs | Four primary screens. Ordinary navigation and opening a task never generate or commit a set. Track Review reveals its target. Keyboard users can close dialogs with Escape and move tracks through the position selector. |

## Compatibility and intentional behavior

The older layout is available through **Temporary Compatibility view** on Home or the explicit `#compat` address. This retains the immediate legacy Configure panel, inline lock controls, the combined discovery surface and old anchor navigation for comparison during owner review. The workflows in the table are available through the primary screens. The legacy browser cache command and the ability to rate a previous selection no longer require that layout.

The download uses the existing sealed v1 session and legacy readers. The window opens on Home with dialogs closed. Portable files preserve the committed data and existing editing histories. The current-set-only option explicitly omits those histories. Successful XML updates retain the exact running order under the existing update policy, which starts fresh edit histories for that imported revision. Undo last import restores the previous session and its histories. No recommendation weights, family matching, Must-Play semantics or warning thresholds changed.

## Validation and release readiness

The verified Stage 3 merge is `cbb7204e02ff97734bb881d079094ae0eb124fd8`. Its exact source tree passed 112 Node tests, 100 offline Chromium tests, Firefox and WebKit, both standalone builds, fixtures and privacy checks.

The Stage 4 suite exercises both synthetic catalog sizes (3,206 and 10,000) at 1440 × 900, 1050 × 800 and 390 × 844. It covers XML updates and rollback, exact portable reopen, browser recovery and unavailable storage, selection/scroll retention, musical warning navigation and rating from the editor. Existing suites continue to exercise older HTML restoration, Must-Play constraints, discovery, duplicate protection, all distinct histories, and the 11 frozen musical recommendation baselines. The platform job also covers the modern Home, Editor and Insights in Firefox and WebKit. Checks are `npm run check` and `npm run test:browser`, plus the platform CI job.

This candidate is for owner acceptance. Test the desired local browsers and existing backup files with the real collection before releasing. Browser checkpoint access depends on browser/profile and local-file storage support, and may change if the HTML is renamed, moved or opened in another browser. Saved HTML files must be selected or opened by the user. The app does not list files on disk. Full snapshots retain the existing 45 MB and history-depth limits. Music guidance is based on metadata and ratings, so audition transitions. Studio 2.0 RC1 remains the verified fallback.
