# C04-U01: Reopened Undo chronology

Scope: `C04-OBS-UNDO-01`, separately authorized from draft C04/PR #54.
Base: accepted post-C03 main `f4ffeffb00176487cf000848a90b2208f812f398`.
PR #54, its Keep/Must-Play patch, main and previous builds are untouched.

## Failure and correction

On a full-history portable reopen, the ephemeral `editSequence` starts at zero.
An editor command can append an unnumbered entry before `recordEditAction` runs.
The old allocator inspected only each stack's tail, overlooking earlier numbered
manual actions. Orders `[1,2,3]` became `[1,2,3,1]`; Undo then retired the earlier
actions as though they were later edits. The original 3,206-track failure is
reproduced on the exact accepted C03 and original C04 HTML files before editing.

`nextEditOrder` now scans all retained manual/swap entries and nested refresh and
rebuild histories, plus the command's before-snapshot. It preserves a process-local
high-water mark, rejects invalid explicit markers, and checks exhaustion before
assigning the counter. A visited set bounds shared/cyclic references. It does not
walk the catalog or configuration, renumber legacy entries, or store another
counter in version-1 sessions. All existing hydration routes derive chronology
lazily from their actual restored histories. Gaps after failed edits are harmless;
no session/history frames are consumed by allocation.

The portable/session/project codecs, legacy specialist Undo/Restore policy,
current-only omission policy, C01–C03 safety code, musical planner and duplicate
logic remain unchanged. `SAVE-03 / HIST-01` cross-project Undo policy is not fixed.

## Verification and separate blocker

New outcome tests cover full/current-only HTML, the next older Undo, .djset,
named projects and version restore, AutoSave Resume, mixed manual/swap/refresh/
re-roll/protection actions, nested histories, legacy specialist controls, invalid
orders, overflow and failed-command rollback. Original cases use 3,206 and 10,000
synthetic tracks. Existing tests and all 11 musical golden files stay intact.

**The draft remains blocked by an additional pre-existing finding:** after an
anchored rebuild, a later Move clears `lastReflow`; Undo of that Move does not
restore the earlier rebuild's specialist restore record. This reproduces on the
accepted baseline even without reopening and is not caused by chronology reuse.
The new exact-history test remains failing. No new session-history fields or
broader Undo policy change were introduced to hide it. Full results and the
separate observation `C04U01-OBS-RESTORE-01` are in the handoff/evidence package.

CI executes all Node/Chromium and selected Firefox/WebKit corrective suites even
after the known assertion fails. Neither failure is ignored or relabeled green.
Do not merge this draft or PR #54, alter unrelated audit statuses, begin C05,
share an Alpha, or replace verified fallbacks. Independent review and a separate
owner scope decision are required before further corrective work or merging.
