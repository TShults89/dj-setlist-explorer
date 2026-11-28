# C05 proposed 48-finding ledger — blocked checkpoint

This is a proposed status update, not an accepted closure. The authoritative input is `DJ_Setlist_Explorer_Master_Audit_Ledger_Post_C04_Merge_2026-11-27.json` (48 findings). The accompanying JSON preserves every original field, record order, historical/top-level entry and the other47 records. A recursive comparison found exactly one changed path: `/records/32/status` (`WC-VERSION-01.status`). Historical top-level dates/baselines/release prose are intentionally not rewritten.

Accepted current main remains `4517854407bdb8058fafe06c09e8616978f364c2`. C05 is not accepted resolved; the scoped correction is proposed for independent review. See [checkpoint](C05_CHECKPOINT.md) for the introduced migration blocker, partial results and continuation. C05-OBS-CROSSVERSION-01 is a separate observation in C05 evidence; it does not replace, renumber or add a master finding.

| # | Finding | Severity | Proposed status |
|---|---|---|---|
| 1 | WA-PROT-01 — Mixed Keep Song and Must-Play neighbor fitting can reject a feasible rebuild | P1 | MERGED — C04 Keep Song + Must-Play correction independently approved and merged as PR #54, merge commit 4517854407bdb8058fafe06c09e8616978f364c2 (reviewed head c5457e56d732e22ebde3597d68fca2cc114804a5); exact source tree 7f2d9c9668d2551748a6410851b4ea0f92fa5f47 verified on main. Pre-merge CI 46047170695 succeeded: 180 Node + 236 Chromium + 82 selected Firefox + 82 selected WebKit = 580/580, zero failed/skipped/cancelled; fresh merged-main CI 46050669085 pending at handoff. Safeguards unchanged. No shared Alpha clearance. |
| 2 | INS-06 — Unknown keys count as unsuccessful harmonic steps | P1 | OPEN — unchanged baseline; not corrected or closed by audit |
| 3 | INS-07 — Positive discovery diagnostics inflate potential issue totals | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 4 | INS-TIMING — Mix interval label and Add confirmation conflate configuration with implied spacing | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 5 | UX-RESET — Legacy Reset changes DJ-led direction to blend | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 6 | INS-MODEL — Energy estimates and artist-fit percentages lack calibrated musical accuracy | P1 | OPEN — unchanged baseline; not corrected or closed by audit |
| 7 | WA-SEL-01 — Suggested Swap hides eligible non-house electronic alternatives | P1 | OPEN — unchanged baseline; not corrected or closed by audit |
| 8 | WA-INS-08 — Unknown BPM becomes fake tempo jumps and low energy | P1 | OPEN — unchanged baseline; not corrected or closed by audit |
| 9 | WA-INS-09 — A rating edit erases unresolved artist-selection explanations | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 10 | WA-COUNT-01 — Supported extreme interval values are silently clamped to 7–70 tracks | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 11 | WA-ENERGY-01 — Accepted peak energy below 2.8 inverts intended profile behavior | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 12 | WA-ID-01 — Credit-order variants evade recording-family grouping | P1 | OPEN — unchanged baseline; not corrected or closed by audit |
| 13 | WA-ART-01 — Compact collaboration credits are not recognized as individual preferred artists | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 14 | WA-GEN-01 — Unknown-genre fallback admits explicitly non-electronic metadata | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 15 | WA-VAR-01 — Large numeric-string IDs collapse variation inputs | P3 | OPEN — unchanged baseline; not corrected or closed by audit |
| 16 | WA-DIR-01 — Festival's first BPM target differs from the Starting BPM label | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 17 | WA-INS-10 — Eligible headline counts basic-filter entries before exclusions | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 18 | WA-ARCH-01 — Generation and Insights lack one versioned, explainable intelligence contract | P1 | OPEN ARCHITECTURE RISK / PREREQUISITE — not automatically a reproduced user defect |
| 19 | WA-ARCH-02 — Two genre taxonomies disagree about supported electronic styles | P2 | OPEN ARCHITECTURE RISK / PREREQUISITE — not automatically a reproduced user defect |
| 20 | WA-COV-01 — Golden orders and formula-copy Insights tests do not prove musical quality | P1 | OPEN VERIFICATION GAP — see inherited versus new coverage |
| 21 | WA-COV-02 — Fresh Firefox/WebKit and native macOS checks remain incomplete | P2 | OPEN VERIFICATION GAP — see inherited versus new coverage |
| 22 | MQ-REQ-01 — Music IQ exact-version evidence and role intelligence are future capabilities | N/A — future requirement | FUTURE REQUIREMENT — not a broken shipping feature; no implementation authorized |
| 23 | WB-HTML-ISOLATION — Portable HTML can retain another collection’s cached UI metadata | P1 | MERGED IN MAIN — C01/PR #51 at 17a2acdf78e2f1925f410d39e5c3825bbec08948 (reviewed head 6e850f49314556358fb65738edf450179dcfb457); exact merged tree verified. Post-merge CI status to be checked; original legacy HTML files remain unsanitized. |
| 24 | WB-LEGACY-RACE — An older legacy browser restore can overwrite a newer Build draft | P1 | MERGED IN MAIN — C02/PR #52 at fd611eca9058b08e0638e13fdac348b6960cf05b (reviewed head ba1ae122a6c3fdb9ea983d6e3d80f0224d642ecc); source tree verified unchanged. Fresh post-merge CI run 45743335938 in progress; shared Alpha still blocked. |
| 25 | WB-PROJECT-RETAIN-CORRUPT — Named-project retention evicts the only readable older version when newer bodies are corrupt | P1 | MERGED IN MAIN — C03/PR #53 at f4ffeffb00176487cf000848a90b2208f812f398 (reviewed head 06bc0c6be52ee49a001aa364d1a4daf4737d6db7); exact merged Git tree 097933e6a08fda873adb64c11e78d34de5c3866c verified. Fresh post-merge CI run 45753075689 queued at last verification; shared Alpha remains blocked. |
| 26 | TXN-SIDEEFFECT — Rejected rating leaves a wrong legacy annotation value in localStorage | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 27 | WB-PREF-UNDO — Undo restores preference in-session but leaves the undone preference as the startup default | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 28 | SAVE-03 / HIST-01 — New-set Undo history can cross the previous project boundary | P1 — owner policy decision | OPEN OWNER POLICY — confirmed behavior, not demonstrated source-project overwrite |
| 29 | WB-IMPORT-CHAIN — Single-step Import Undo retains an unbounded chain of older runtime catalogs | P2 | OPEN ARCHITECTURE RISK / PREREQUISITE — not automatically a reproduced user defect |
| 30 | DOC-ROADMAP — Current stabilization inventory still describes merged follow-ups as needing merge verification | P3 | OPEN — unchanged baseline; not corrected or closed by audit |
| 31 | WB-COV-ENGINES — Fresh Firefox/WebKit and native macOS storage behavior remain unverified here | P2 | OPEN VERIFICATION GAP — see inherited versus new coverage |
| 32 | WB-COV-CHAOS — No exhaustive crash, quota, long-run heap or scheduler proof | P2 | OPEN VERIFICATION GAP — see inherited versus new coverage |
| 33 | WC-VERSION-01 — Explicit XML remix/version evidence is discarded before family matching and update corroboration | P1 | PROPOSED C05 CORRECTION — Draft PR #56 preserves explicit Remixer/Mix evidence, version-aware families and atomic referenced-version conflict rejection. C05-OBS-CROSSVERSION-01 is corrected with format-separated recovery pruning, sticky validated schema2 project heads and isolated browser-cache writes; original failures and actual accepted-old/new app interaction probes pass locally. Full final verification and independent review remain pending; not merged, not accepted closed, and no shared Alpha clearance. |
| 34 | WC-STREAM-01 — Local-file entries can be falsely classified and removed as Apple Music references | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 35 | WC-SAMPLE-01 — Equivalent unreserved URI encoding bypasses the Sampler-folder flag | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 36 | WC-NUMERIC-01 — JavaScript hexadecimal coercion accepts invalid XML numeric notation | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 37 | LIB-01 — Build can enable Apple Music references that have already been removed from the indexed catalog | P2 — carried finding | OPEN — unchanged baseline; not corrected or closed by audit |
| 38 | WC-GRAMMAR-01 — Collection reader is intentionally/implicitly more permissive than a versioned interchange grammar | P2 | OPEN ARCHITECTURE RISK / PREREQUISITE — not automatically a reproduced user defect |
| 39 | WC-LIMIT-01 — Structural limits run after full DOM allocation | P2 | OPEN ARCHITECTURE RISK / PREREQUISITE — not automatically a reproduced user defect |
| 40 | WC-ORDER-MODEL — v1 working-order model cannot preserve arbitrary playlist occurrences or unresolved entries | P1 prerequisite — future feature | OPEN ARCHITECTURE RISK / PREREQUISITE — not automatically a reproduced user defect |
| 41 | WC-PLAYLIST-REQ — Select an existing Rekordbox playlist and edit a faithful copy | N/A — not implemented | FUTURE REQUIREMENT — not a broken shipping feature; no implementation authorized |
| 42 | WC-EXPORT-REQ — Non-destructive export back to Rekordbox needs source media bindings the app discards | N/A — not implemented | FUTURE REQUIREMENT — not a broken shipping feature; no implementation authorized |
| 43 | WC-COV-ENGINES — Fresh Firefox/WebKit parser and file-origin behaviors are unavailable | P2 | OPEN VERIFICATION GAP — see inherited versus new coverage |
| 44 | WC-COV-REKORDBOX — Native Rekordbox interchange behavior has not been tested | P1 compatibility gate — future export | OPEN VERIFICATION GAP — see inherited versus new coverage |
| 45 | WC-COV-RESOURCE — Resource boundary and legacy-file space is bounded rather than exhaustive | P2 | OPEN VERIFICATION GAP — see inherited versus new coverage |
| 46 | WD-XML-DECIMAL-01 — Documented decimal-comma XML BPM is rejected although decimal-dot succeeds | P2 | OPEN — newly reproduced W-D defect; no fix authorized |
| 47 | C04-OBS-UNDO-01 — First edit after restoration can reuse retained chronology and Undo deletes earlier working history | P1 | MERGED — PR #55 at cdf56b49eeaea5ede2222c7edf64c4a01585ae71; P1 chronology correction independently approved; PR CI 45957097351 passed; fresh merged-main CI 45960838036 running at handoff. No Alpha clearance. |
| 48 | C04U01-OBS-RESTORE-01 — Undo of a later Move does not reinstate an earlier anchored-rebuild specialist restore record | P2 | MERGED — PR #55 at cdf56b49eeaea5ede2222c7edf64c4a01585ae71; P2 anchored-rebuild specialist-history restoration independently approved; PR CI 45957097351 passed; fresh merged-main CI 45960838036 running at handoff. No Alpha clearance. |

The full evidence, acceptance criteria, source references, prior reviews, classifications and historical annotations remain in [the proposed JSON](C05_Proposed_Master_Audit_Ledger.json). Issue #1 stays open; no independent C05 approval or Alpha clearance is claimed.
