# C05 continuation status — November 27, 2026

The execution environment is available again. Resumed the exact draft PR56 head1770306 and accepted main4517854; did not restart completed identity work. The original checkpoint below is retained as historical evidence, not current instructions to implement an already completed correction.

Both migration blockers were reproduced locally before changes (2/2 failing). Format-separated recovery pruning, sticky schema2 project-head capability, and isolated legacy cache are implemented. The original2 probes pass; the complete C05 Chromium file currently passes18/18, including actual accepted-old/new HTML at the same URL, corruption and native quota/abort rollback. Full verification and independent review are pending at this source checkpoint. No merge, final acceptance or Alpha clearance.

See C05_RECORDING_VERSION_EVIDENCE.md for the precise compatibility contract, including the explicit limitation on unpublished pre-safety experimental rows. All previous master findings/tests remain. The proposed ledger changes only WC-VERSION-01.status; it proposes a correction subject to final verification/review, never an accepted closure.

---

## Historical interruption checkpoint

# C05 blocked execution checkpoint — November 27, 2026

**Do not merge PR #56 or distribute its review build. WC-VERSION-01 is not resolved/closed. Shared Alpha remains blocked; Issue #1 stays open. No C06 or new feature work.**

## Exact custody

- Verified accepted main: `4517854407bdb8058fafe06c09e8616978f364c2`, tree `7f2d9c9668d2551748a6410851b4ea0f92fa5f47`; main CI46050669085 passed before implementation.
- Initial C05 head: `fac2feb238f0c558a43f0aaf17e8198c95fb3ad6`; amended UI-consistency head: `2154a2ede3aafab6697996a800ab17269a4ebb95`, tree `a8f2135fe73f8d36a06e1442fefcb0de508bf8db`. This checkpoint commit appends failing regression coverage and documentation only.
- Draft PR56 is the only C05 PR. It remains open/unmerged; no independent approval is claimed.
- Execution environment became unavailable while final CI46075653229 was still running. Local files/evidence have not been durably delivered; do not claim the complete evidence ZIP, proposed ledger or HTML download is available.

## Completed work actually executed

The two original assertions fail on the accepted baseline: different explicit Cobalt/Violet credits share a family, and a protected same-ID remix change is accepted with the old revision/annotations. Full before/after payload diagnostics are in the local baseline-red-final.log; the identical original tests remain in this PR.

Scoped code retains bounded, typed Remixer/Mix evidence; v2 session/project envelopes protect strict v1 contracts; credited root/remixer/variant keys remain distinct while known same-remix extended/radio alternatives group; unknown metadata is labelled uncertain and identical unresolved copies retain conservative grouping. Version changes reject atomically, including history-only references. Exclusion data/key migration and its UI status share a resolver. Old v1 data remains readable without invented evidence.

All prior tests and 11 frozen golden files are unchanged. C01 trusted-shell behavior, C02 fences, C03 retention algorithms and C04/PR55 chronology/anchored restoration source were preserved. New codec format gates and the exact-metadata identity guard are documented explicitly; no scoring/default/artist/planner changes.

Local final-source Node/check: **196/196**, 0 fail/skip/cancel; 166,912.7767ms. Fixtures, Clean/Demo builds and privacy passed (174 repository files plus HTML). Exact final Clean C05 smoke: **12/12**, 0 fail/skip/cancel, 69,540.636746ms. Full Chromium local run began before the last UI amendment and is explicitly superseded/mixed-tree; never count it as authoritative final-tree verification. Fresh full CI46075653229 is the authoritative pending run for head2154a2e; its results must be retrieved, not assumed.

Supplemental final-head tests: 35 exact-order comparisons (11 profiles x 60/90/120 on180 tracks, plus original3206/10000 Progressive Build cases) show adding evidence to otherwise distinct tracks does not retune the ordered selection. Real v2 quota and IndexedDB-abort probes at both sizes preserve the exact previous durable project and current unsaved payload; retry succeeds. Actual accepted old HTML rejects a new v2 payload. Real distinct-remix Swap/pin/Undo probe passes. These probes are separate from CI totals.

Clean file was generated and exact-byte smoke-tested before the storage blocker was recognized: DJ_Setlist_Explorer_C05_Review_2154a2e.html,558987bytes, SHA256 `699857802a2d498518dfbb3499d89f37e65f8a9584884071f830b18fc9e29ef7`. Demo is606061bytes, SHA256 `3e963c8d419129a7d14e10360ebd2f2d735e16978d0dca2d9717d84c75f3c92b`; Demo smoke passed180fictional tracks and no leaked Demo bootstrap after unrelated import. Both are **withheld/not delivered**; final verification and data safety are not complete.

Bounded performance: same-host3-save samples, not p95/causal optimization proof. 3206 tracks: v1 payload1071809bytes, v2 payload1430881bytes; v1 save samples247.4/238.8/156.9ms, v2 91.9/120.9/90.2ms.10000:3341015->4461015bytes; v1 274.5/223.1/214.6ms, v2 182.2/299.0/239.2ms. Extra112bytes/track in this fixture; shared-load and cold-state timing differences prevent causal claims.

## Newly identified C05 migration blocker

**C05-OBS-CROSSVERSION-01 — P1, source-confirmed; fresh browser reproduction is now committed and must execute in CI.** This is an introduced format-migration safety gap under WC-VERSION-01, not a replacement for any of the48 master findings.

1. v2 payloads currently share the v1 recovery DB and group. An accepted v1 reader rejects v2, so validation skips it while counting five newer v1 checkpoints. The unchanged destructive cursor then deletes every verified row below its cutoff, including the valid unsupported v2 checkpoint. This is relevant to old/new windows using the same standalone path and collection. Different paths have different groups; do not generalize across all renamed files.
2. Project heads still declare schema1 for v2 payloads. A v1 metadata-only writer can rename/manage that head despite being unable to decode the body. The old retention code treats an unsupported v2 revision as ProjectRevisionDataError, so later pruning can discard it. Stale-token protection alone does not establish safe explicit older-version restoration or metadata management. Browser coverage now tests old-writer refusal before and after a real v1 restoration that retains displaced v2 history.

The new tests simulate the accepted reader's explicit version/schema gate while exercising the actual real IndexedDB retention and metadata-write functions (unchanged at the accepted baseline and this C05 implementation). They are not a claim of running the full older app in native Safari. The outcome assertions must remain failing until a safe correction is tested. Neither test is skipped, relabelled or ignored.

## Required next correction, not yet implemented

Re-establish an execution environment first. Reproduce the new tests on the exact current PR56 head; inspect CI logs. A narrow compatible approach to investigate:

- Partition recovery groups by payload capability/version while retaining the exact legacy v1 group mapping and listing both formats. Validate the group against the payload version. An older writer must never see a v2 group as its pruning domain. Preserve all retention/read-back/concurrency safeguards.
- Protect any project containing current or retained v2 data with a newer head capability/schema that older v1 metadata writers reject. Current readers must accept both head versions; the protection must remain after restoring a v1 payload while v2 history is retained. Derive capability from verified decoded data, not an unchecked caller flag. Preserve existing CAS, shared catalogs, quotas and C03 retention transaction boundaries.
- Do not solve this by stripping evidence, marking unsupported data corrupt, deleting newer history, hiding failed saves or casually splitting/migrating entire databases.
- Audit legacy browser-cache handling and old-writer GC/restore/delete paths too. Explicitly document which old applications can read/write which data.
- Validate actual older-app/current-app shared-storage behavior as well as the simulated reader-gate probes. Keep original 16 C05 Node and all earlier tests intact.

## Precise continuation

1. Verify live main/PR56 heads and whether remote CI completed. Do not merge.
2. Recover /workspace/scratch/befbc92d78cf/c05-source and c05-work if still present; otherwise clone PR56 and reconstruct evidence from this checkpoint, original attachments, GitHub CI logs and reproducible tests. The relevant canonical JSON is DJ_Setlist_Explorer_Master_Audit_Ledger_Post_C04_Merge_2026-11-27.json (48 IDs), not an older proposed ledger.
3. Read this checkpoint and docs/C05_RECORDING_VERSION_EVIDENCE.md. Reproduce both new blockers before any format-storage correction.
4. Implement only the scoped compatibility protection, add/retain regression tests and amend this same draft PR.
5. Run full Node/Chromium and selected Firefox/WebKit, including C01/C02/C03/C04/U01/C05, all11 unchanged goldens, fixtures/builds/privacy, exact final HTML smokes, legacy readers, quota/abort/concurrency and both catalog sizes. Record exact final head/tree, command totals and failures.
6. Finish the proposed48-entry ledger: change only WC-VERSION-01.status to the truthful proposed/pending or blocked state; preserve other47 full records/order/top-level history. Do not mark C05 resolved before verification/independent review. Track this sub-observation separately in C05 evidence; no other master record is overwritten.
7. Produce the complete manifest evidence ZIP, detailed independent-review handoff, proposed Markdown/JSON ledger and fresh Clean HTML/checksum; persist them before claiming delivery. Keep previous verified fallbacks and Issue1 unchanged; no C06 or Alpha clearance.

## Local evidence locations (availability unconfirmed after environment failure)

c05-work/evidence: baseline-red-final.log, focused and superseded policy/harness logs, exact-artifact.log, local-check.log, source-integrity.json, artifact-integrity.json, supplemental.json/log, version-swap-probe.json/log, demo-smoke.json/log, legacy-rule-ui-red-fac2.log, legacy-rule-ui.log; earlier/ includes the first-head bytes and superseded measurements. Source has all16 new Node and12 positive C05 browser cases; this checkpoint adds2 blocking browser cases. The canonical inputs and historical W-C/W-D evidence are under c05-work/inputs and evidence/historical. No private owner XML/audio/catalog was used.


## Remote verification update after environment loss

The proposed48-entry ledger is now durably recorded alongside this checkpoint: [JSON](C05_Proposed_Master_Audit_Ledger.json) and [Markdown status view](C05_Proposed_Master_Audit_Ledger.md). Its recursive comparison against the canonical post-C04 JSON changes exactly `/records/32/status`; all other47 records and every other field are preserved. It explicitly leaves WC-VERSION-01 blocked. No successful closure is proposed.

CI46075653229 for head2154a2e: Firefox/WebKit completed successfully (94 tests per engine;188 total), including12 positive C05 cases per engine. Node, fixture, Clean/Demo build and privacy steps passed; full Chromium was still in progress at this checkpoint update. The later source-identical head2c6ca43 adds2 blocker tests; CI46076781196 was running. Results must be fetched rather than inferred. New documentation commits are not a substitute for final-head execution.

The C05 storage compatibility correction is not implemented. The two original issues and positive regressions do not compensate for this introduced data-integrity gap. No final evidence ZIP or safe downloadable Clean artifact has been delivered; those must be produced after correction and complete verification. The environment reports no usable execution environment. Main and Issue1 were rechecked remotely: exact4517854407bdb8058fafe06c09e8616978f364c2 and open, respectively.
