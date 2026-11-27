# C04-U01: Reopened chronology and reversible specialist history

Proposed amendments to draft PR #55; no merge or owner acceptance.
Base main: `f4ffeffb00176487cf000848a90b2208f812f398` (accepted post-C03).
The allocator-only proposal at `c984144ac1bf0a81594031a045d976e66b0e848b`
was independently supported for its P1 defect, but its full CI was red on P2.
This addendum requires fresh independent review of the new exact head.
PR #54 and its Keep/Must-Play patch remain unchanged and unmerged.

## A. P1 chronology — C04-OBS-UNDO-01

A new unnumbered manual tail used to hide retained numbered actions from the
allocator after reopening. Orders `[1,2,3]` became `[1,2,3,1]`; Undo discarded
older history. The existing U01 fix still derives the next safe order from every
retained action, nested specialist history and the command's before-snapshot.
It does not renumber legacy entries or persist a second counter. Invalid markers
and overflow are refused before counter assignment. All original tests remain.
The scan now also visits the optional specialist snapshot described below.

## B. P2 specialist record — C04U01-OBS-RESTORE-01

Move -> anchored rebuild -> Move -> Undo restored the running order but lost
`lastReflow`. Fresh live-browser probes reproduce it on accepted C03 with 180
and 3,206 synthetic tracks. The next primary Undo still reached the prior set;
the defect was specialist-record availability and exact-history loss, not proof
of losing all tracks, manual history or durable backups.

The later Move continues to clear the active specialist record. Keeping a stale
Restore button live would be unsafe. Instead, when a recorded edit removes an
existing `lastReflow`, it transfers the transaction's detached prior snapshot to
that edit's optional `editLastReflow` metadata. It predates the new entry, so it
cannot refer back to that entry. Ordinary subsequent Moves do not copy it again.
Undo restores a clone of the owned snapshot inside its existing transaction;
failed restores keep the complete current state and metadata for retry. Manual
and Swap readers support the metadata consistently.

## Version-1 compatibility and validation

`SESSION_VERSION` and `PROJECT_VERSION` remain 1. This is an explicitly documented
optional edit-metadata extension, not a new project format or persisted session
system. Older sessions without the field follow their existing behavior;
legacy unmarked histories retain specialist controls and are not assigned a
fictional chronology. Current-only HTML intentionally omits all editing history,
including the optional snapshot. Full HTML, .djset, named versions and recovery
retain it through the existing data-only serialization and integrity paths.

The codec validates the optional object using the existing specialist structure,
validates any chronology marker, and traverses all referenced frames, tracks and
nested histories. Malformed objects, unsafe properties, missing tracks, cycles
and excessive complexity are rejected before application. The field name also
remains a legitimate TrackID/manual-rating key; unrelated metadata maps are not
mistaken for edit records. Older readers can retain valid optional data but do
not acquire the new Undo behavior merely by reading it; use the updated app.

Snapshot-bearing commands validate the resulting payload against the existing
32-level, data-complexity and 45MB session limits before committing. The allocator's
local receipt identifies retained optional snapshots without scanning the music
catalog just to decide whether validation is necessary. Unrelated sessions do
not pay a new full-session encoding cost. Refresh already validates its result.
Limits refuse the whole command with prior state intact; no snapshot is silently
truncated to fit. Repeated rebuild chains can reach existing nesting limits;
portable current-only backups remain an explicit history-omitting choice.
Normal existing 60-edit/40-swap/8-refresh bounds remain unchanged.

## Verification and governance

The new tests retain the original P1/P2 full-payload assertions and add actual
specialist button/function use, live 180/3,206 cases, Must-Play/Keep/pinned/Refresh
interactions, full/current-only HTML, .djset, named/version and AutoSave Resume,
failed-restore retry, malformed metadata, old payloads, real 45MB and nesting
boundaries, repeated Move/Undo growth and nonnumeric TrackID compatibility.
Final exact head/tree, complete Node/Chromium and selected Firefox/WebKit results,
11 unchanged musical baselines, Clean/Demo smokes and privacy evidence belong in
the delivered addendum report and integrity archive. Earlier red logs are retained.

No musical score, recommendation, family, planner, XML, C01–C03 storage/fence or
cross-project Undo-boundary policy change. No C04 incorporation/rebase, C05,
Music IQ, features, merge, shared Alpha or replacement of previous verified files.
Keep Issue #1 open. Stop for independent review of the amended draft.
