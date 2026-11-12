# Four-screen migration · Stage 3

The Setlist Editor puts the running order first. It has its own scroll area and keeps the selected track by ID when switching screens. Choosing a song opens a compact action bar. A move follows the song when its new position is offscreen. Discovery and routine edits reuse the existing production commands.

| Workflow | Where to find it |
| --- | --- |
| See the order, title, artist, tempo and Camelot key | Setlist Editor. Rows identify Must-Play, Keep Song, Lock Position and pinned replacements. |
| Swap a song | Select the row → Swap. Suggested alternatives use the existing ranking and show at most one eligible result per recording family. Search entire library retains distinct library entries and explains ineligible replacements. A successful replacement pins that slot. |
| Add tracks | Add tracks in the editor or Browse music on Home. Search title, artist, genre, key, BPM or TrackID. Filters and sorting cover genre, BPM bounds, eligibility, sort order and reverse direction. List pages contain 50 records and cards contain 18. Choose a suggested placement or an exact position. The focused picker excludes positions blocked by existing protections from its suggestions. |
| Move a song | Select the row → Move for an exact position or one-step movement. Drag the handle with a pointer or touch. Existing lock checks still govern both paths. |
| Manage protection | Keep / Lock. Keep Song retains the exact song while allowing it to move. Lock Position retains the slot. A manual replacement starts pinned. Convert or remove the pin in the same dialog. Must-Play membership and its own fixed placement are edited through Edit Set Direction. |
| Rate, remove or use an anchor | Select the row → More for energy rating and Anchor & neighbor tools. Remove is on the bar at desktop widths and under More at narrow widths. |
| Refresh, Undo and restore | Refresh for new songs and Undo edit are always in the editor toolbar. More set actions has Re-roll automatic selection, Undo swap, Restore before refresh and Restore before anchored rebuild. The actions retain their separate histories. |
| Export or reset protections and order | More set actions has CSV download, Copy setlist, Return to automatic order, Clear pinned swaps and Unlock all songs. |
| Save, recover and resume | Save session stays in the header. Home & My Music retains library import/update, portable restore and recovery checkpoints. Navigation and filters leave committed data alone. |
| Review musical transitions | Insights is a separate screen. A track review opens the relevant running-order row and focuses its contextual actions. |
| Configure or rebuild a set | Build a Set and Edit Set Direction retain the Stage 2 configuration and draft workflow. |

The Compatibility view remains available from the navigation for the earlier Studio layout, including its inline row protection controls, rating a previously selected track after refresh drops it from the set, the combined discovery table, and legacy scroll-based workflows. The editor commands remain available there for comparison and fallback. The next migration can audit the Home and Insights workflows and retire the legacy route after full parity and owner acceptance.

## Scope and limitations

- This stage changes presentation and the list of selectable insertion positions. It uses the existing placement score for feasible positions, with the final edit still validated by the production command.
- Dragging is intended for adjacent visible rows. Move to exact position works across the entire set.
- Transition guidance uses Rekordbox metadata. The standalone app continues to operate offline and browser recovery remains subject to local-file storage support. Portable Save session backups remain available.
- All test libraries are synthetic. The reviewed Studio 2.0 RC1 remains available for fallback.

## Verification

Run `npm run check` for Node, frozen musical fixtures, clean/demo offline builds and privacy validation, and `npm run test:browser` for offline Chromium. The editor scenarios use synthetic 3,206- and 10,000-track collections at 1440 × 900, 1050 × 800 and 390 × 844. They cover discovery paging and filtering, production placements, family-deduplicated swaps, fixed slots, touch movement, navigation, Undo and distinct restores, portable reopen and AutoSave recovery. The platform CI job also exercises the new editor and picker in Firefox and WebKit, with all HTTP(S) blocked.
