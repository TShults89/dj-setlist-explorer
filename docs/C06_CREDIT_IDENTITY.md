# C06 — conservative credited-artist identity (review proposal)

Scope: WA-ID-01 and WA-ART-01 only. Accepted parent is `da4a40fb9c738e9d04915a0ae1a491d8ab6a0bf9`, tree `77e538bc113d254dd369c6612884b90221f65224`. Post-merge CI `46095814498` passed both jobs before implementation. C06 is not independently accepted, merged, or a Shared Alpha clearance. Issue #1 remains open.

## Owner-approved uncertainty contract

Bare `&`, `/`, commas, `and`, `x`, and reordered whole names do not establish collaborator membership, aliases, or equivalence. Solo names elsewhere in a collection and selecting preferred names do not corroborate a recording's roles. Raw artist strings/TrackIDs remain unchanged. NFC, case and separator whitespace are normalized; punctuation and accents are retained for credited-name identity. `artistNorm` remains a fuzzy search/manual-style lookup, not an identity key.

The bounded source grammar recognizes an explicit `feat.`, `ft.`, or `featuring` role, including a title feature credit. A semicolon is the existing application's explicit source-list convention, now restricted to at most 32 nonempty entries. It declares co-principal or featured lists, not an alias/group registry. Only these explicit lists are order-independent. An ampersand/slash within a declared list entry remains a whole name. Thus `A; B` declares co-principals; `A feat. B` declares a principal and guest; they are different roles/families. Above & Beyond and AC/DC remain whole credited entities with no manufactured members. Remixer/Mix evidence is never parsed as principal/guest membership.

This grammar is metadata-role evidence, **not verified audio identity**. Semicolon-as-list and explicit role syntax are important independent-review checkpoints: an incorrectly tagged source can still declare an incorrect credit. No new alias registry, user mapping UI, enrichment or new persistence field is introduced. This does not support a group name whose literal spelling contains a semicolon: the inherited source-list convention cannot disambiguate it. That limitation requires source clarification or a separately designed, versioned confirmed-mapping model; C06 does not invent such mappings.

## Selection behavior and transaction boundary

`creditFamilyBase` uses the unchanged legacy title/packaging projection, replacing only the principal/featured identity portion. C05 version signatures/wrappers and unknown-title source-ID fallback remain. Explicit lists with matching roles and version evidence can deduplicate; reversed opaque credits retain different keys.

A separate derived risk signature compares title/packaging, candidate name tokens, credited roles and C05 version evidence. It is **not** an equivalence key. If a proposed selection introduces both unresolved possible editions, a typed `CreditAmbiguityError` cancels the operation. Feedback names the two IDs/credits and suggests checking source roles or excluding one exact track. It never silently chooses which source is correct, drops a protected track or merges TrackIDs. Distinct named remixers/versions and unrelated titles are not rejected just because ambiguous strings occur elsewhere.

Checks run after generation's existing protection/family postconditions, inside the common editor rollback boundary, and in reflow/Add/Swap eligibility. Existing ambiguous pairs restored from old sessions may remain during rating, movement, saving and other nonselecting edits. Removing a possible copy is allowed; reintroducing it is not. Re-generation/Refresh of a new pair cancels with the previous session/settings/history intact.

New-collection XML import previously auto-generated an incidental starter. A typed credit-uncertainty failure now defers only that starter: all catalog records import, the running order is empty, Import Undo remains exact, and feedback explicitly says no starter was created. All other planning/import errors and every confirmed-update error retain the original rollback behavior. No current valid session is overwritten by a failed Build or Refresh.

`sameRecording` stays strict. Referenced artist/role changes (including history-only references) are typed conflicts and cancel XML update rather than silently clearing history or rebinding annotations. A metadata-only BPM change still works. An explicit new-collection import remains available.

## Preferred artists

Indexes, direct inclusion and sound-profile membership share the role model. A whole band remains selectable; confirmed source-list/feature participants are individually selectable. A typed component of an opaque credit is reported as **unresolved**, distinct from actually absent, filtered, or similar-spelling names. Feedback recommends the complete credited name or source clarification. Search remains fuzzy; fuzzy results are not alias evidence. No inclusion policy, scoring coefficient, BPM/key/energy formula, rotation weight or Must-Play planning semantics were retuned.

## Persistence/exclusions and migration limits

No new session/project schema or recovery/project database domain is introduced. Role identity is derived from raw retained fields. Keys remain opaque strings inside the existing family tuple and C05 version wrappers. Actual accepted C05 validators are exercised against C06 v1/v2 payloads. C05 codec, capability publication, stale-writer rejection, pruning domains, AutoSave and history implementations remain unchanged.

Existing recording exclusions are translated only when their saved legacy base projection matches the retained raw title/artist; C05 version tuple/signature is retained verbatim. Stored rules/timestamps are not rewritten. Arbitrary unmatched keys remain unmatched; no fuzzy rebinding. Old application code can retain a new opaque key but cannot acquire new matching semantics: use this or a newer build when editing C06 family rules. This is a semantic limitation, not a claim of full backward behavioral equivalence. Exact source IDs and raw tracks remain portable.

## Original negative oracle and intentional test changes

The accepted-main source and real Build probes each fail both original assertions (2/2 failures each; 0 skipped). Those scripts/assertions/logs are retained in the evidence package unchanged. The seven-track fixture's author-declared audio equivalence is not observable evidence in the XML. Under the approved policy the corrected result is an explained **safe cancellation**, not a heuristic successful short set. A separate explicit-source-list fixture demonstrates successful family suppression. The compact preferred-name fixture now remains unrecognized as a direct member but explains unresolved credits, not absence.

Two existing fixture strings change to explicit declared lists: the Unicode credit `夜 / 音` becomes `夜; 音`, and the compound-credit input `Fictional Aster / Fictional Béacon (UK)` becomes `Fictional Aster; Fictional Beacon`. Their inclusion assertions remain. New regressions preserve original slash/ampersand inputs as whole-credit negatives and preserve Unicode/accent distinctions. The Build browser assertion now uses the exact accented identity key (fuzzy search still finds it), and selects the whole original `夜 / 音` credit rather than inventing its individual members. Its exact-name ranking and selected-name assertions remain. The 11 frozen musical orders and fixture generator files are not changed. No general assertion, safeguard, timeout or test is weakened/skipped.

## Review focus and limitations

Review the source grammar and risk signature independently. Cancellation is deliberately conservative and may require resolving metadata or excluding an exact track before generation. It cannot identify untagged identical audio, infer group membership, or recognize aliases from punctuation/word order. Metadata group syntax is not calibrated audio identity. Missing/unrelated history references retain existing behavior; only artist/version conflicts get the stricter refusal. Existing unresolved Insights issues in the master ledger are not fixed or closed by C06. Real-library musical/audio truth and native macOS/Safari still require owner verification.

Reproduction and verification details, exact head, CI evidence and artifact hashes accompany the review handoff. Run `npm test`, `npm run test:browser`, `npm run fixtures:check`, both builds, `npm run privacy:check`, and the C06 browser file with `DJ_C06_ENGINE=firefox` / `webkit`. `DJ_C06_HTML` targets exact review bytes. Existing C01–C05/platform suites remain in CI; no failure is ignored.
