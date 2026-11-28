# C06 proposed master audit ledger — 48 findings

Only WA-ID-01.status and WA-ART-01.status differ from the supplied accepted post-C05 JSON. Every other field, ID, order, prior finding and historical reference is retained. Historical top-level metadata is intentionally not rewritten. Proposed does not mean independently reviewed, merged or owner accepted. See C06_CREDIT_IDENTITY.md and the independent-review evidence package.

| # | ID | Severity | Disposition |
|---|---|---|---|
| 1 | WA-PROT-01 | P1 | MERGED — C04 Keep Song + Must-Play correction independently approved and merged as PR #54, merge commit 4517854407bdb8058fafe06c09e8616978f364c2 (reviewed head c5457e56d732e22ebde3597d68fca2cc114804a5); exact source tree 7f2d9c9668d2551748a6410851b4ea0f92fa5f47 verified on main. Pre-merge CI 46047170695 succeeded: 180 Node + 236 Chromium + 82 selected Firefox + 82 selected WebKit = 580/580, zero failed/skipped/cancelled; fresh merged-main CI 46050669085 pending at handoff. Safeguards unchanged. No shared Alpha clearance. |
| 2 | INS-06 | P1 | OPEN — unchanged baseline; not corrected or closed by audit |
| 3 | INS-07 | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 4 | INS-TIMING | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 5 | UX-RESET | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 6 | INS-MODEL | P1 | OPEN — unchanged baseline; not corrected or closed by audit |
| 7 | WA-SEL-01 | P1 | OPEN — unchanged baseline; not corrected or closed by audit |
| 8 | WA-INS-08 | P1 | OPEN — unchanged baseline; not corrected or closed by audit |
| 9 | WA-INS-09 | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 10 | WA-COUNT-01 | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 11 | WA-ENERGY-01 | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 12 | WA-ID-01 | P1 | PROPOSED C06 — owner-approved conservative credit policy implemented on post-C05 baseline: explicit role/list evidence supports family identity; uncorroborated reordered possible editions cancel new selections with exact rollback. Original red evidence retained; independent review and merge pending. No audio equivalence inferred. |
| 13 | WA-ART-01 | P2 | PROPOSED C06 — shared conservative role parsing preserves whole group credits and explains unresolved individual credits separately from absence; explicit declared roles/lists support direct artist recognition. Original red evidence retained; independent review and merge pending. |
| 14 | WA-GEN-01 | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 15 | WA-VAR-01 | P3 | OPEN — unchanged baseline; not corrected or closed by audit |
| 16 | WA-DIR-01 | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 17 | WA-INS-10 | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 18 | WA-ARCH-01 | P1 | OPEN ARCHITECTURE RISK / PREREQUISITE — not automatically a reproduced user defect |
| 19 | WA-ARCH-02 | P2 | OPEN ARCHITECTURE RISK / PREREQUISITE — not automatically a reproduced user defect |
| 20 | WA-COV-01 | P1 | OPEN VERIFICATION GAP — see inherited versus new coverage |
| 21 | WA-COV-02 | P2 | OPEN VERIFICATION GAP — see inherited versus new coverage |
| 22 | MQ-REQ-01 | N/A — future requirement | FUTURE REQUIREMENT — not a broken shipping feature; no implementation authorized |
| 23 | WB-HTML-ISOLATION | P1 | MERGED IN MAIN — C01/PR #51 at 17a2acdf78e2f1925f410d39e5c3825bbec08948 (reviewed head 6e850f49314556358fb65738edf450179dcfb457); exact merged tree verified. Post-merge CI status to be checked; original legacy HTML files remain unsanitized. |
| 24 | WB-LEGACY-RACE | P1 | MERGED IN MAIN — C02/PR #52 at fd611eca9058b08e0638e13fdac348b6960cf05b (reviewed head ba1ae122a6c3fdb9ea983d6e3d80f0224d642ecc); source tree verified unchanged. Fresh post-merge CI run 45743335938 in progress; shared Alpha still blocked. |
| 25 | WB-PROJECT-RETAIN-CORRUPT | P1 | MERGED IN MAIN — C03/PR #53 at f4ffeffb00176487cf000848a90b2208f812f398 (reviewed head 06bc0c6be52ee49a001aa364d1a4daf4737d6db7); exact merged Git tree 097933e6a08fda873adb64c11e78d34de5c3866c verified. Fresh post-merge CI run 45753075689 queued at last verification; shared Alpha remains blocked. |
| 26 | TXN-SIDEEFFECT | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 27 | WB-PREF-UNDO | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 28 | SAVE-03 / HIST-01 | P1 — owner policy decision | OPEN OWNER POLICY — confirmed behavior, not demonstrated source-project overwrite |
| 29 | WB-IMPORT-CHAIN | P2 | OPEN ARCHITECTURE RISK / PREREQUISITE — not automatically a reproduced user defect |
| 30 | DOC-ROADMAP | P3 | OPEN — unchanged baseline; not corrected or closed by audit |
| 31 | WB-COV-ENGINES | P2 | OPEN VERIFICATION GAP — see inherited versus new coverage |
| 32 | WB-COV-CHAOS | P2 | OPEN VERIFICATION GAP — see inherited versus new coverage |
| 33 | WC-VERSION-01 | P1 | MERGED — C05 Rekordbox recording/version evidence correction and cross-version storage safeguards independently reviewed and merged as PR #56 at da4a40fb9c738e9d04915a0ae1a491d8ab6a0bf9 (approved head dbd4d1795581f2fb9fa47bba4297171394008377; verified identical tree 77e538bc113d254dd369c6612884b90221f65224). Original red-on-base remixer/version, update, and migration-safety cases corrected. PR CI 46091990140 succeeded: 198 Node, 254 Chromium, 100 selected Firefox, 100 selected WebKit = 652/652, 0 failed/skipped/cancelled; 18 additional exact-Clean Chromium cases passed. Fresh merged-main CI run 46095814498 in progress at this handoff. Native macOS/Safari and real Rekordbox/audio checks remain; no Shared Alpha clearance. |
| 34 | WC-STREAM-01 | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 35 | WC-SAMPLE-01 | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 36 | WC-NUMERIC-01 | P2 | OPEN — unchanged baseline; not corrected or closed by audit |
| 37 | LIB-01 | P2 — carried finding | OPEN — unchanged baseline; not corrected or closed by audit |
| 38 | WC-GRAMMAR-01 | P2 | OPEN ARCHITECTURE RISK / PREREQUISITE — not automatically a reproduced user defect |
| 39 | WC-LIMIT-01 | P2 | OPEN ARCHITECTURE RISK / PREREQUISITE — not automatically a reproduced user defect |
| 40 | WC-ORDER-MODEL | P1 prerequisite — future feature | OPEN ARCHITECTURE RISK / PREREQUISITE — not automatically a reproduced user defect |
| 41 | WC-PLAYLIST-REQ | N/A — not implemented | FUTURE REQUIREMENT — not a broken shipping feature; no implementation authorized |
| 42 | WC-EXPORT-REQ | N/A — not implemented | FUTURE REQUIREMENT — not a broken shipping feature; no implementation authorized |
| 43 | WC-COV-ENGINES | P2 | OPEN VERIFICATION GAP — see inherited versus new coverage |
| 44 | WC-COV-REKORDBOX | P1 compatibility gate — future export | OPEN VERIFICATION GAP — see inherited versus new coverage |
| 45 | WC-COV-RESOURCE | P2 | OPEN VERIFICATION GAP — see inherited versus new coverage |
| 46 | WD-XML-DECIMAL-01 | P2 | OPEN — newly reproduced W-D defect; no fix authorized |
| 47 | C04-OBS-UNDO-01 | P1 | MERGED — PR #55 at cdf56b49eeaea5ede2222c7edf64c4a01585ae71; P1 chronology correction independently approved; PR CI 45957097351 passed; fresh merged-main CI 45960838036 running at handoff. No Alpha clearance. |
| 48 | C04U01-OBS-RESTORE-01 | P2 | MERGED — PR #55 at cdf56b49eeaea5ede2222c7edf64c4a01585ae71; P2 anchored-rebuild specialist-history restoration independently approved; PR CI 45957097351 passed; fresh merged-main CI 45960838036 running at handoff. No Alpha clearance. |
