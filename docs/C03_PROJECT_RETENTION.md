# C03 — Integrity-aware named-project history retention

Targets only `WB-PROJECT-RETAIN-CORRUPT`. Base main `fd611eca9058b08e0638e13fdac348b6960cf05b`, tree `96a6846e71594bdd143a6ee700282a419cec810f`. C02's separate independent review approved its exact head; merged-main CI45743335938 passed both jobs before this correction. GitHub review submissions are empty; that approval is recorded in the owner-supplied independent review, not invented as a GitHub review.

## Failure and protocol

Baseline retention counts summaries without reading their bodies/catalogs. Twelve corrupt recent saved revisions can evict the sole readable older fallback while a new current revision remains valid. This is deliberately injected corruption, not a measured spontaneous storage failure rate.

Every proposed current revision is decoded and verified before publication. If moving the previous current into history would overflow either existing retention class, a read-only snapshot captures the exact head, revision records and referenced catalog cells. Hashing and full session validation run after that transaction closes. Only verified historical versions count toward the existing five automatic / twelve explicit limits. Proven invalid versions and valid excess versions are removed atomically with the new current publication. With no overflow, there is no destructive cleanup; the existing summaries remain intact.

The final readwrite transaction compares the expected token AND complete captured head, and every observed revision/catalog cell, including those selected for deletion. Any intervening modification cancels the entire save before pruning. This also protects a revision repaired by another tab after validation. No asynchronous hashing runs inside the write transaction. Exact new revision, catalog repair and head publication plus deletions/garbage collection either all commit or all abort.

Missing/damaged catalogs do not count as verified recovery data. If the new prepared payload supplies verified content for the same content-addressed key, the validator can use that exact replacement because it will be repaired atomically in the same publication. Historical-only missing catalogs remain invalid. Undeclared catalogs are never borrowed from a different history entry. Garbage collection still scans all project heads; a damaged head prevents unsafe catalog collection.

`ProjectRevisionDataError` marks established invalid data; ordinary hashing/provider/storage errors are not classified as corruption and cancel the save with retry/Save As guidance. Reopening retains its existing error messages and validation semantics. The new internal error subtype is not a stored schema field.

## Bounded behavior and limitations

The stored head still has at most17 prior versions, with5 automatic and12 explicit. No quarantine store or schema migration is introduced. Proven invalid revisions may be removed at overflow once their exact cells have been rechecked and a valid current replacement is ready. Corruption remains visible through read failures until cleanup; no claim is made that unreadable versions are recoverable.

If exact validation cannot be completed or the final snapshot is stale, the save is cancelled, not reported durable. Previous durable records remain; retry after resolving the competing change, reopen a newer head or Save As/export a portable backup. Cleanup never grows the stored head past its existing bounds. A verification snapshot over90 million stored text characters fails visibly rather than allocating unbounded historical data; this is an operation working-set limit, not a change to the45 MB portable/session format. The large-budget branch is source-reviewed; normal3,206/10,000 catalogs are executed. Save As can preserve current work without pruning the old project's history.

The protocol protects the atomic decision/commit boundary. It cannot prevent arbitrary later external corruption or guarantee native macOS file-origin storage durability. Old downloaded HTML retains its old executable; project files/audio are never uploaded.

## Scope, verification and review

No musical scoring, recording-family matching, Must-Play, C01 exporter, C02 fence, project/session schema, global preference or Undo-policy changes. Tests use synthetic disposable IndexedDB, direct fault injection and real save/restore commands. Existing full regressions cover AutoSave, Save As, older HTML, independent projects and editing. New tests cover corrupt versions at both large sizes, automatic/mixed retention, missing/repairable catalogs, hash failures, competing tabs, aborted/quota-denied transactions, invalid heads and restore/GC.

CI runs the same targeted suite in Firefox/WebKit. Job timeouts increase from15 to25 minutes to accommodate the new integrity matrix; C02's baseline CI already took14m21s. Assertions and storage transaction timeouts are unchanged.

Proposed only: independent review, owner merge approval and exact merged-main verification remain pending. Issue #1 and all other ledger findings stay open; no C04/Music IQ/shared Alpha. Before merge decline the PR to roll back; after any authorized merge use a reviewed revert while retaining private backups.
