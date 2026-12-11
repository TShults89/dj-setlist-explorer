# Stabilization performance and integrity checks

The offline Chromium measurement compared verified main `d596c075` to the rollback, exclusion and recovery stack. The same deterministic synthetic inputs were used on both. Each run imported a synthetic catalog, completed eight consecutive Refresh operations, fifteen Re-roll operations and eight Undo edits, encoded and decoded a portable project, created 41 named projects and 10 prior versions, reopened eight projects and read three earlier versions, scanned 17 verified recovery checkpoints, and downloaded and reopened an HTML backup. Ordered track identities were verified across the project reads and portable reopen.

Single-run wall-clock results in milliseconds, rounded. Heap numbers are incremental retained JS heap after forced garbage collection while the chooser's enumeration results are held. They exclude IndexedDB backing storage, browser native allocations, and transient peaks during the scan.

| Workload | 3,206 before | 3,206 after | 10,000 before | 10,000 after |
|---|---:|---:|---:|---:|
| Eight Refresh operations | 2,138 | 2,056 | 5,466 | 5,316 |
| Fifteen Re-roll operations | 2,881 | 2,704 | 8,654 | 8,765 |
| Eight Undo edits | 244 | 184 | 223 | 253 |
| Validate and encode the deep session | 34 | 12 | 119 | 42 |
| Project export and decode | 94 | 45 | 220 | 140 |
| Create project collection and versions | 322 | 258 | 577 | 509 |
| Project reads, switching and version reads | 760 | 607 | 1,789 | 1,239 |
| Verify and list 17 checkpoints | 497 | 383 | 1,688 | 1,190 |
| Incremental retained chooser heap | 31,672,292 B | 52,764 B | 96,775,116 B | 49,724 B |
| Portable HTML save and reopen | 1,268 | 413 | 1,010 | 771 |

Project export size stayed the same for both snapshots, about 1.10 MB and 3.37 MB. The case used no exclusion rules. Profile selection and all persisted history limits were unchanged. The small mixed changes in Re-roll and Undo times should not be treated as repeatable speedups or regressions without repeated independent runs.

The chooser now verifies up to four full records per read and retains compact metadata. The on-disk schema and every previously reachable checkpoint remain supported. Resume rereads and validates the selected payload before applying it. Post-promotion read-back happens before pruning older entries. An injected failed final read kept all five previous verified checkpoints. Quota, blocked storage, native transaction abort, interrupted promotion, stale tabs, compatibility, HTML and project restoration are covered by separate offline regressions.

History validation passes one collection index through nested frames rather than scanning the catalog repeatedly. Undo and save metadata take a logical snapshot without capturing HTML. Rejection of invalid references, corrupt history, excessive size and excessive depth remains in force. A browser crash before durable commit or external eviction can still lose the latest unsaved work. Verified prior versions and explicit downloaded backups are the recovery boundary.

## R01 resource boundary probe

Run `node scripts/verify-resource-boundaries.mjs` from the repository. Set `DJ_RESOURCE_ENGINE=firefox` or `DJ_RESOURCE_ENGINE=webkit` for the other Playwright engines. Supply `DJ_RESOURCE_HTML` and `DJ_RESOURCE_HTML_SHA256` to bind the run to an already built standalone artifact. Use an isolated Linux runner and a process deadline appropriate to the recorded hardware. Run repeated samples under the same conditions before comparing timings.

Each synthetic parser case gets a fresh browser. The probe exercises accepted and rejected sides of the 100,000 track, 1,000,000 element and depth-64 limits, plus malformed XML and DTD rejection. The real file-input checks use multibyte bytes above 45 MB and verify byte-identical session payloads after both XML and saved-HTML rejection. Outbound HTTP(S) is blocked and counted.

Browser parser timings reflect the observed parse and validation path. C10's structural checks run after DOM allocation. These measurements do not establish a preallocation bound, cancellation inside DOMParser, native Safari performance, or behavior under memory exhaustion. Exact durable recovery under specific failures is covered by the separate AutoSave and named-project tests. Keep process crash, peak/retained browser memory and native performance outcomes distinct.
