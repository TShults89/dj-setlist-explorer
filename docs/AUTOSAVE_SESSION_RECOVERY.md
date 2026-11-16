# AutoSave and session recovery

## Scope and verified baseline

PR #12 was verified mergeable with a successful GitHub baseline check and merged into main at `7ab0bec76562d482d0233ce56e12d95517eba5bd`. Its merged tree (`bf6072d28ca4914e7f14a4069056a508082021a0`) matches the reviewed hotfix. Merged main passed 85 Node tests, 54 offline Chromium tests, both standalone builds, fixture reproduction and privacy checks before this feature branch began.

This is a focused AutoSave feature, not Stage 4 or Must-Play Tracks. Recommendation algorithms, musical weights, recording-family matching, import identity rules and the portable version-1 session format stay intact. Issue #1 remains open. The original verified Stage 3 HTML is retained independently, with SHA-256 `11cb453117ede5597a30a9c2888d2e6791d9b62ce8746ec00d723a3ee9d6874e`.

## What users see

- **Saving…** appears after a stable successful session change is observed.
- **All Changes Saved**, with local time, means the full checkpoint passed validation, both transaction phases and final read-back verification. It refers to this browser's recovery storage, not an overwritten HTML file or a cloud backup.
- **Save Failed** stays visible when storage is unavailable, denied, full, blocked, times out, returns inconsistent data, or the session fails validation. The recovery panel recommends downloading Save session HTML. Existing verified checkpoints are not replaced by the failed attempt.
- Reopening shows **Resume Last Session · view checkpoints** when compatible recovery is available. A timestamped selector identifies the library, track count, source HTML filename and automatic/before-recovery reason. Resuming always requires a click.
- An explicitly opened saved HTML remains its exact embedded session until an edit or explicit Resume. Opening it alone never writes an older embedded baseline over a newer browser recovery record.
- **Save checkpoint now** retries/forces a checkpoint; **Check recovery checkpoints** refreshes the choices. New sessions and changed preferences can also be checkpointed before the first XML, without inventing a library. Recent nonempty sessions are preferred over empty configuration snapshots within the same file's choices.
- Portable **Save session**, **Restore from previous HTML**, and the existing manual browser cache remain accessible. The latter is labelled **Restore legacy browser save** to distinguish it from automatic recovery.

## Persistence design

### Complete data, unchanged codec

The primary AutoSave store is IndexedDB `dj_setlist_recovery_v1`, not localStorage. Each record contains an existing complete version-1 portable payload: active library and collection information, exact playlist IDs/order, configuration, artist preferences and influence, ratings, pins/locks, manual/swap histories, refresh/rebuild restore histories, anchor state and import Undo where available. The existing strict decoder and SHA-256 integrity check are reused. No executable application code is stored in a checkpoint or loaded from the database.

The recovery envelope is separately versioned (`schema: 1`) and records source workspace, collection scope, commit ID, timestamp, reason, payload and verification state. IDB's increasing IDs define staged snapshot order, avoiding clock changes reordering recovery; timestamps are displayed in the user's browser locale. Full payloads are intentional for this first reviewable implementation: a checkpoint can recover a clean app without needing an unavailable separate catalog fragment. IndexedDB handles multi-megabyte records, including the tested >5 MB 10,000-track snapshots.

### Change observation and debounce

Successful production render/command paths schedule observation after the current task completes. Import/refresh/drag states defer capture until idle, so intermediate transactions or failed operations are not checkpointed. Rollback schedules a comparison against restored state; it produces no checkpoint when the logical session is unchanged. Direct discovery-history changes and anchor tooling are covered. View-only selection/search/scroll state is excluded from the fingerprint and portable format.

A **650 ms debounce** coalesces rapid edits. A data fingerprint covers settings, selected IDs, complete editing histories, library information and import-Undo reference changes. The full snapshot is captured and validated only for a real change. Writes are serialized. Changes arriving during an older save retain Saving and schedule another save; completion of an old revision cannot mark newer work saved.

### Two-phase verified append

1. Capture and validate a stable full session, seal it, encode it, and verify the encoded data before any database mutation.
2. Append a new **unverified** record in a transaction without deleting prior records. Await transaction completion, then read it back, decode it, verify integrity and compare the exact text written.
3. In a second transaction, recheck that the staged text and group match, then mark the record verified. Read back and validate the committed record before starting cleanup.
4. Cleanup validates the newer checkpoints in the same file/collection group before counting them toward the five-version limit. The deletion transaction compares the five retained records against their validated contents before deleting older rows. If any retained record changed, cleanup defers and the successful save can report cleanup pending. Corrupt records above the retention boundary remain visible as ignored rows and occupy no verified slots. Fresh unverified stages are preserved. Abandoned stages older than one minute can be removed after a successful save.
5. Read the newly saved record again after cleanup or deferral and compare its exact previously validated contents. If another tab retired or changed the checkpoint, the app reports a save failure and offers retry. Resume replaces the working session synchronously in the confirmation transaction while other tabs' checkpoint writes wait. Later successful saves continue to follow the usual retention limit.

Read/write transactions request standard `durability: 'strict'`, with a default-transaction fallback only where that option is unsupported. Database opens and transactions have five-second failure bounds. The older optional library-cache path also has bounded opens/writes, so an unresponsive cache cannot leave a successful XML import busy forever and prevent AutoSave.

Checkpoints are append-only; a pending or corrupted new record does not overwrite the previous good record. A promotion abort leaves prior records intact. Staged/interrupted and corrupted/incompatible records are ignored and counted in the recovery notice. They never execute code or silently substitute data.

Retention is **five per source file and collection**, not five total across unrelated libraries. New imports or empty configuration checkpoints do not erase another collection's only backup. Many files/collections and large histories can still consume browser quota; a failed write reports failure and retains the committed copies. No automatic deletion of an unrelated collection or hidden history truncation is performed.

### Explicit recovery and identity

With no library open, an explicitly chosen checkpoint restores its own validated library and exact session. With an active library, collection scope must match and *all* selected and historical references must reconcile against current metadata. Missing or reassigned IDs and unrelated collections are refused without changing the current session. TrackID overlap alone is never evidence of a match. Legacy catalogs without a collection UUID require identical full catalog data; their recovery groups use a SHA-256 catalog digest rather than trusting the old lightweight signature.

When the current XML is newer but compatible, its catalog and identity are retained while the chosen order/settings/editor histories are restored. Import Undo is retained for an identical catalog or full clean-file recovery; it is not imported over a changed active catalog. This preserves the existing safety boundary around catalog replacement.

Before replacing existing or dirty working data through Resume, a complete before-recovery checkpoint must succeed. If that safety save fails, recovery does not proceed; the current session remains intact. Actual application of the checkpoint uses the existing transaction/rollback boundary. A resumed session is checkpointed again, and a failed apply cannot partially change its library or set.

### Closing or reloading

Visibility/page-hide hooks attempt to flush pending work. A real browser before-unload warning protects dirty/in-flight work where the browser permits it. No asynchronous operation can be guaranteed to complete after a page/process is killed; AutoSave does not depend on unload alone. Wait for All Changes Saved before intentionally closing. Abrupt termination can still lose the last in-flight/debounced change, while the earlier verified checkpoints remain available.

## Offline recovery behavior and limits

| Scenario | Implemented / observed behavior |
| --- | --- |
| Reload same HTML, normal browser profile | Detects checkpoints and offers Resume; no silent restore. Exact 3,206-track recovery tested. |
| Close/reopen tab | Explicit recovery tested in the same browser context. |
| Browser restart | Exact recovery tested using a closed/restarted persistent Chromium profile on the same profile directory. |
| Rename/move/copy or newer build filename | Tested Chromium exposes this app's IndexedDB across the tested `file:` paths, including a renamed copied build. Other visible files appear as explicit labelled choices; same-file candidates come first. This is an observation, not a cross-browser guarantee. |
| Open an older saved HTML | Embedded data wins initially. A newer compatible checkpoint may be chosen explicitly; opening alone creates no replacement checkpoint. |
| Updated same collection | Current XML retained; all current/historical IDs must reconcile before restore. Additions are tested. |
| Different collection, including overlapping IDs | Recovery choice is disabled and rechecked at action time. Current library/set remain unchanged. A clean file can explicitly resume that collection separately. |
| IndexedDB denied, quota exceeded, blocked, unresponsive or unreliable | Save Failed and download guidance; old verified copies retained. Application/import/portable saving remain usable where the original portable APIs are available. |
| localStorage denied, IndexedDB working | AutoSave succeeds, including a >5 MB 10,000-track snapshot. Legacy preference/cache copies may still report their own failure. |
| Private/incognito session | Browser storage can disappear when that session ends. Do not treat it as a durable backup. |
| Different browser/profile/device, browser-data clearing, eviction, lost/replaced profile | No promise of access or recovery; use a portable HTML backup. |

Browser storage is origin/profile scoped and generally best-effort. File-URL storage behavior is browser-dependent; moving between origins/profiles cannot be bridged by offline code. References: [IndexedDB same-origin behavior](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB), [transaction durability](https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/transaction), [storage eviction/private mode](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria), and [undefined file-URL Web Storage behavior](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage). The file-path behavior above comes from actual Chromium tests, not a claim that localStorage rules guarantee IndexedDB access everywhere.

Full Safari/Firefox, private-mode lifecycle and real device/OS crash/power-loss certification remain pending. Session-codec limits (45 MB, complexity/depth and existing history bounds) remain; failures are explicit instead of silently truncating data. Recovery cannot reconstruct work that an earlier build never saved. Preserve old HTML files and maintain a downloadable backup for critical work.

## Privacy and compatibility

No external requests, tracking, services or audio processing are introduced. Source file location is used only as a local recovery workspace key; the chooser displays its filename. Database data stays in this browser. Portable HTML removes recovery-choice metadata so other files/collections discovered in the browser are not embedded in the download. The clean review build has an empty catalog and null embedded preferences/controls/session payload.

All development/test data is independently synthetic. No personal XML, preferences, saved set, audio, screenshot or profile database is committed. The existing saved-session version, legacy adapter, importer/collection identity, musical scores, profiles and duplicate protections remain unchanged. The only selection-file edit is a post-render observation hook, not a musical algorithm change. Frozen recommendation fixtures are not updated.

## Validation and review boundary

The PR records final results for **93 Node tests**, **70 offline Chromium tests**, fixture reproduction, both clean/demo builds, privacy checks and GitHub CI. Eight new unit cases cover record/version/integrity validation, grouping, collection compatibility including history references, updated catalogs and observation scope. Sixteen new browser cases exercise real debounce, exact 3,206/10,000-track history recovery, reload/reopen/restart/renamed files, checkpoints/retention, explicit saved-HTML precedence, newer/unrelated catalogs, import Undo, localStorage denial, unavailable/quota/read-back/native-abort/interrupted/corrupt/timed-out storage, failed operations, pending-save ordering, pre-XML settings, before-unload protection and simultaneous tab verification.

All 54 earlier browser cases remain, including old saved HTML generations, storage failures, atomic imports, editor actions, hotfix duplicate suggestions and all 33 profile/duration combinations. All 11 frozen musical baselines remain unchanged. Browser contexts are offline and assert no HTTP(S) requests or uncaught errors. Local commands:

```sh
npm run check
npx playwright install chromium
npm run test:browser
```

The clean AutoSave review HTML is a separate branch build, with its checksum in the PR/delivery. The verified Stage 3 fallback is unchanged. Do not merge this PR, start Must-Play Tracks or Stage 4, or close Issue #1 without owner approval.
