# C02 — Legacy browser restore operation fence

Scope: `WB-LEGACY-RACE` only. Base main `17a2acdf78e2f1925f410d39e5c3825bbec08948`, tree `50126ba11b69ae31fc81fe8e3ca9df02ecbf2d15`. Both exact merged-main CI jobs passed in run45738346626 before production editing. C01 trusted-shell export is preserved.

## Failure and correction

The legacy localStorage reader awaited payload integrity verification, then applied the older frame without checking intervening work. A user could close Recovery, create/edit a Build draft, and lose it when verification finished. Five baseline negative tests reproduce draft loss, including edit/revert and create/discard lifecycles.

The reader now captures session/catalog identities, collection scope, existing Build/project/preference revisions, a synchronous transaction revision, pending Must-Play batch identity and a complete AutoSave stamp. It rechecks them immediately before the existing synchronous transactional apply. There is no await between final validation and application. Any newer work cancels with a retry message; the Build screen also shows cancellation if the Recovery dialog was closed.

`sessionChangeRevision` is an ephemeral monotonic counter, incremented after successful synchronous transactions and the two legacy direct discovery/rotation-history mutations. Undo and portable restoration never rewind it. Existing `buildDraftRevision` detects Build creation, edits and discard, including ABA. These counters are not saved or introduced into the session schema. The value stamp supplements counters; it does not replace them.

Each legacy request owns its busy flag. A newer legacy request can supersede an older verification; obsolete completion/failure cannot apply, report success, or release the newer request's flag. Other imports/recovery/refresh remain guarded. Cleanup requests existing AutoSave observation only after releasing its own flag. Failures still use the original rollback boundary. Navigation alone is not working-state mutation.

## Compatibility and limits

No recommendation, scoring, recording-family, project/session format, global artist-default or New Set Undo policy changes. Ordinary same-collection legacy restoration keeps the active XML and existing Import Undo-clearing policy. The C01 exporter, both full/current variants and older-HTML restoration remain covered by existing regressions.

The application normally blocks project/collection replacement while importing. Tests verify that guard, then deliberately simulate late subsystem completions with direct identity replacements to exercise the final fence. They do not imply the normal UI permits a concurrent project switch. Supersession is tested through the production reader directly because the dialog normally remains busy.

Regression suite: `tests/browser/legacy-browser-restore.test.mjs`, synthetic 3,206/10,000-track normal/cancel paths, exact payload/history comparisons, durable AutoSave, ABA, project/catalog identity, supersession, corrupted/invalid data, paint rollback and unrelated-import ownership. Chromium runs with the complete browser suite; Firefox/WebKit run explicitly in CI. No owner data or external music service is used.

Status: proposed corrective implementation, pending independent review and merge. Issue #1 and all unrelated audit findings remain open. Not a shared-Alpha or owner-acceptance build. Roll back by declining this PR before merge; after an authorized merge use a reviewed revert of the C02 commit and retain private backups.
