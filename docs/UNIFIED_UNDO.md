# Primary Undo chronology

The editor’s primary Undo names and reverses the latest completed action. It uses order and label metadata on the existing manual, swap, refresh and anchored-rebuild histories. No additional nested session-history stack is stored.

Successful changes that already push an Undo frame are annotated once. Other successful committed edits, including protection and configuration, receive one prior frame through the existing transaction wrapper. Draft-only edits wait until Apply. Failed and unchanged operations add no action. The 60-entry manual and 40-entry swap limits remain unchanged.

Refresh and anchored rebuild retain their existing exact history snapshots. Primary Undo routes to those restore commands when they are newest. Rebuild’s manual entry and restore snapshot share an order so they count as one action. A successful specialist restore of an earlier edit retires later entries from other histories. This prevents offering discarded future state as an Undo. Existing restore actions remain under More set actions.

Order metadata is validated as a positive safe integer with a known bounded label. It is optional in version-1 HTML and project sessions, so older files open through the same codec. Where older independent histories have no chronological information, the primary control opens the clearly labelled specialist choices instead of guessing their order. These files cannot supply chronology they never recorded.

Tests cover Move → Swap → Refresh and exact reverse Undo, named-project reload, ratings, locks, capped histories, failures, no-op rebuild, unmarked older histories, sparse legacy lock snapshots and invalid metadata.

Existing browser assertions intentionally changed in the rating/lock/move workflows, including after Import Undo and at desktop/laptop/mobile widths. Each committed edit is reversed individually and now compares the complete prior state rather than merely checking order. Also, editing and reverting artist preferences leaves undoable edit history, so the stale-import regression still verifies the same committed frame and exact newer AutoSave payload after cancellation. All eleven frozen musical baseline files remain unchanged.
