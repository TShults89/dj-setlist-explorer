# C05 — XML recording/version evidence

Scope: WC-VERSION-01 only, on reviewed post-C04 main4517854407bdb8058fafe06c09e8616978f364c2 (tree7f2d9c9). Main CI46050669085 passed before implementation. This is a draft correction for independent review, not merge/Alpha clearance. Issue1 remains open.

## Source evidence and conservative identity

The XML reader previously discarded Remixer/Mix. Different credited versions could share a family and a changed remixer at a selected ID could pass update corroboration with the same revision. Both original synthetic cases are retained as red-on-base tests with full before/after data. The correction retains only these two source fields; it does not import paths/audio, playlists, numeric-format fixes or new enrichment.

When either attribute is present the track has:

```json
{"versionEvidence":{"version":1,"source":"rekordbox-xml","remixer":"Fictional Cobalt","mix":"Extended Remix"}}
```

Each nullable text field is required; null means absent, empty string means explicitly empty. At least one attribute must be present. Exact four keys, source and version are validated, with1024 UTF-16 code units per attribute, no prohibited controls, no truncation or code execution. Raw source spelling is preserved. Status/labels are derived, not assertions that audio was analyzed.

| Evidence | Family and corroboration policy |
|---|---|
| Explicit Remixer, compatible title/Mix | Credited version; common extended/radio packaging of the same credited remix shares its family |
| Conventional named title or Mix remix | Can corroborate matching dedicated credits; conventional title descriptors use the same structured identity |
| Different remixer or collaborator credit | Different credited-version identity; do not silently substitute |
| Title/Remixer or Original Mix/remixer contradiction | Conflict; do not merge with a differently credited version or corroborate referenced updates; identical conflicting metadata copies remain grouped |
| Generic Remix without a remixer, placeholder or unclear credits | Unknown; identical evidence copies retain conservative duplicate grouping, while distinct unresolved evidence remains distinguished. Generic extended/radio remix labels without a remixer retain legacy grouping. This is a recommendation heuristic, not verified audio identity. Identical unchanged weak evidence can preserve a source ID |
| Missing/blank or packaging-only fields | No credited version established; legacy title/artist/time/kind contract retained |
| Strong evidence added/removed without corroborating title evidence | Uncertain; refuse referenced update/restore rather than transfer annotations |

NFC/case/punctuation normalization follows the existing family text convention. Credits are not reordered, split into inferred artist identities or resolved against external services. Ambiguous aliases, unrecognized descriptive formats and XML/audio inaccuracies remain risks. Title, Artist, duration and media-kind mismatches keep the prior conservative refusal; BPM/key/genre/label/play-count and path-only changes do not create arbitrary version conflicts. No musical weights, energy/key/tempo rules, artist preferences or Must-Play placement semantics change.

The final exact-metadata guard now includes the family identity only for evidence-bearing tracks; identical legacy projections with different explicit remixer credits are not duplicates. The original v1 exact guard, duplicate TrackID check, same-version family guard and every lock/Keep/Must-Play postcondition remain enforced. This is necessary identity input correction, not removal of a safeguard. C04 reservation source and U01 chronology/restore source are unchanged.

## Atomic updates and history

Catalog revision/fingerprint already hash catalog fields, so retained evidence participates automatically. Raw packaging spelling may change revision while remaining the same credited version. Referenced version uncertainty/change rejects before catalog replacement with a Remixer/Mix explanation, no annotation transfer and exact previous payload. This covers current order, ratings, Must-Plays/drafts, locks/pins, rotation and all traversed histories, including transferred anchored snapshots. A typed version conflict in history aborts instead of using the existing missing-history reset path. That pre-existing policy for unrelated missing history is not expanded or removed.

An unreferenced source version can update without inherited annotations. Import Undo remains the existing explicit one-step operation, carrying its own old catalog; it does not promise recursive Import Undo. Older files that discarded evidence cannot regain it. Opening an old file's own catalog remains supported; restoring it onto a newer, differently credited library can be refused until an explicit safe collection choice. A future rebinding UI is not implemented here.

## Explicit format boundary

- No-evidence session payloads continue to write v1. Existing strict v1 project track fields are unchanged.
- Evidence-bearing catalogs, evidence-bearing exclusions or a v2 Import Undo require session v2. A v1 payload cannot conceal these fields. Existing nested-Import-Undo, typed-reference, inspection, complexity, depth and45MB limits remain.
- `.djset` envelope version matches its payload:1 for old-compatible data,2 when evidence is required. Only v2 permits the new typed track field. All unrelated track/config/info fields retain existing allowlists. Unsupported/inconsistent versions reject before application.
- Current-only HTML chooses the minimum supported format for its intentional data and omits histories by the existing explicit policy. Full HTML, recovery, named projects and saved revisions retain the evidence and editing histories. The IndexedDB databases and catalog representation remain shared, with explicit capability boundaries described below; catalogs continue to be content-addressed rather than copied per project revision.
- Existing v1 data is read without inventing source fields or rewriting its version. Old applications refuse v2 instead of silently stripping evidence. Directly opening old HTML still executes that older application's code; use the new application to obtain new behavior.
- Track exclusions carrying evidence and recording exclusions carrying new structured family keys use exclusion-data v2. A separate `dj_setlist_exclusions_v2:` browser namespace prevents older application writers from overwriting data they cannot interpret; valid legacy v1 rules are read when no new copy exists, never rewritten in place. Newer-build rule edits are not synchronized back into old builds. The latest compatible portable/collection list still follows the existing timestamp policy. Old family rules are translated only for matching, when their stored key exactly matches the historical title/artist projection; their data is not rewritten. The exclusion manager and recommendation filter share this resolution, avoiding a false unmatched label for an effective old rule. New family tuples keep root, credited remixer and variant roles separate, preventing ambiguous string concatenation. No-evidence rules without new keys remain data version1. Exact-track fallback corroborates version as well as old metadata, and never masks a changed remix through the old metadata-only fallback.

The format policy is explicit and requires independent review. Saving new evidence in a supposedly unchanged strict v1 project would silently lose it or break saving; neither is acceptable. There is no automatic evidence stripping/downgrade option.

## Verification and limitations

New tests cover raw/null/empty/bounds, same-remix packaging, distinct remixes/collaborators, uncertainty/conflicts, caches, all reference families, history-only atomic rejection, metadata corrections, strict v1/v2 codecs, mixed Import Undo, durable exclusions and old-writer isolation,100k record validation and actual45MB limits. Real browser cases cover original failures,3,206/10,000 generation/anchors/ratings/refresh/Undo, nested specialist histories, full/current HTML, editable projects, named versions, AutoSave Resume, legacy data, malformed input and inert script-like metadata. All earlier tests and11 golden outputs remain unchanged. Raw failures and corrections are retained rather than suppressed; full results and exact review head live in the external evidence/handoff and CI.

The additional fields increase catalog size and identity-cache memory; raw attributes are bounded and shared project catalogs remain deduplicated. Existing import ancestry/history growth risks are not silently fixed or closed. A100k validated catalog does not guarantee a100k XML/project fits45MB. Native macOS/Safari, real Rekordbox exports/audio, crash/profile eviction and exhaustive adversarial resource schedules remain owner/release gates. This does not claim audible identity or musical quality certification. No C06, Music IQ, Insights2.0 or playlist editing; stop for independent review.


## C05-OBS-CROSSVERSION-01 — storage compatibility correction

The initial C05 draft correctly rejected v2 in old codecs but left destructive storage operations in the old format domain. The two committed blocker tests fail on head1770306: five accepted-v1 saves delete the older v2 checkpoint, and an accepted-v1 metadata writer renames a v2 project. The continuation corrects both paths without changing the existing retention/transaction algorithms.

- **Recovery:** v1 retains its exact two-element workspace/collection group. A verified v2 payload uses a distinct three-element group with `session-v2`. Validation requires the payload's format to match its group. Both groups remain visible in the new recovery chooser; each retains up to five currently verified checkpoints. Staging, integrity checking, stale-row confirmation, strict transactions, post-cleanup read-back and Resume's protected synchronous apply remain unchanged. Older group-index cursors never see v2 rows. There may be up to ten valid records across the two format domains, plus existing interrupted/corrupt rows pending safe cleanup.
- **Projects:** publish head schema2 whenever the already decoded/validated payload is v2 or the existing head is schema2. This capability is intentionally sticky, including after restoring v1 and even after later retention removes the last v2 history. Current readers accept schema1/2; accepted older readers reject schema2 before rename/delete/save/restore-history pruning. Old global catalog GC already stops if a head is unreadable, so deleting an unrelated v1 project cannot erase a v2 catalog. All compare-and-swap, snapshot validation, atomic publish and quota/abort rollback safeguards remain. Save As of an explicitly v1 current session can create a separate schema1 project; it never downgrades the original project's history.
- **Legacy browser cache:** v2 uses its own localStorage key; new readers prefer that key and do not fall back on damaged v2 data. After a deliberate v1 restore, new cache saves keep that isolated key current. Old writes to the v1 key cannot overwrite it. No cross-version cache synchronization is promised. C02's mutation/identity fences and failure rollback are unchanged.

The compatibility promise starts with accepted main4517854's v1 data, not the unpublished pre-safety C05 experiments. No earlier C05 HTML was delivered. If a reviewer has independently used those interim builds, export their data from the originating build first; do not treat old schema1/v2 rows or old-group/v2 checkpoints as already protected. This change does not attempt an unreviewed in-place migration of experimental rows. Browser profile eviction, clearing site data, malicious same-origin code or arbitrary database tampering are not prevented by a format capability.

Browser coverage builds the **entire accepted older application** from pinned git source4517854, loads old/new HTML at the same file URL, and exercises real concurrent connections: interleaved checkpoint saves, old rename/delete/save rejection, unrelated-project deletion/catalog GC, isolated browser cache and v1 restoration retaining displaced v2 history. No mocked old reader is substituted in that test. The two earlier focused reader-gate tests remain unchanged. Additional v2 tests cover corrupt newer checkpoints, forged group rejection, exact cached session restore, quota errors and transaction aborts on the first schema2 publication. CI fetches git history explicitly; missing historical source is a test failure rather than a skip.

These are data-format compatibility changes within C05, not a new project system or altered persistence semantics. The final handoff/CI evidence determines verification status. Independent review remains required; no closure/merge/Alpha authorization is implied.
