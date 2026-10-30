# Milestone 3 — atomic imports and collection identity

Starts from main after approved PR #4, merge commit `efdd6c1c9feab83f3af2056a2ae3d0b4794ff099`. Issue #1 stays open. This implementation must be reviewed independently and must not be merged automatically.

## Intentional behavior changes

- XML parsing is inert and bounded: 45 MB, 100,000 tracks, one million elements, 64 nesting levels. DTD/entity declarations, unsupported media URI schemes, inconsistent entry counts, missing/duplicate/unsafe IDs, invalid text, negative/nonfinite/out-of-range numbers are rejected before mutation. Empty numeric metadata remains unknown (0); missing title is Untitled and missing key is blank. Import reports incomplete metadata. Local file availability is not established.
- A new collection gets a fresh identity. Track records carry collectionId and sourceId. TrackID remains the local ID inside the one active collection, preserving generator jitter and frozen profile orders. All persisted track annotations/order/locks use collection-scoped storage keys. Bare legacy localStorage track state is deliberately not adopted: it has no trustworthy provenance. Artist preferences remain independent of tracks.
- Where matching IDs also corroborate title, artist, duration and kind, the existing interface asks whether this is the **same collection update** or a **new collection**. Cancel in this confirmation chooses a new collection, as the dialog explicitly explains. New collections clear track-specific settings and editor histories; musical controls and artist preferences remain.
- Confirmed updates retain the namespace and exact selected set. Every referenced order/playlist/lock/pin/rating/history ID must exist with corroborated metadata. Missing, changed or reassigned IDs cancel the whole update with a visible conflict list. No title-only matching, automatic ID renumbering or ambiguous substitution. Users can resolve their export or deliberately import a new collection. There is no conflict-resolution redesign in this milestone.
- Successful import creates a complete session undo snapshot, including set/order, controls, annotations, automatic snapshot, editor/refresh histories and visible UI state. A failed parse, reconciliation or render rolls back memory and affected UI together. Imports reject during an active refresh/drag; asynchronous file imports are serialized. Browser caching is best effort and explicitly reported as such, separate from successful in-memory import.
- Saved HTML remains an inert source of settings, never a catalog replacement. Validate its catalog and control/preferences schema before mutation; corroborate referenced IDs using embedded metadata. Scoped cross-collection restore requires confirmation. Legacy snapshots with sufficient exact metadata remain supported; unresolved references cancel restore instead of silently filtering songs out. Uploaded code is never evaluated.
- XML imports record a versioned SHA-256 content revision (normalized metadata, excluding namespace fields). The short visible catalog fingerprint covers all fields but remains a noncryptographic UI checksum, not an identity or security assertion. Collection namespace and content revision are distinct.
- Snapshot replacement now uses literal callbacks, so dollar replacement tokens in valid imported metadata cannot reinsert the previous catalog (A02). This small serializer fix is necessary for safe imported-data round-trips; no serializer redesign is included.

## Structure and compatibility

New `state/identity.js`, `state/transaction.js` and `import/saved-state.js` handle validation, references, namespaces and session snapshots. Existing XML handlers stage validation and revision computation before applying changes. Storage writes capture the intended catalog before asynchronous database opening. Shared classic-script architecture, DOM control IDs, CSS, all eleven profile curves and recommendation formulas remain intact. Both clean and synthetic-demo builds stay standalone and offline.

The Milestone 2 exact HTML hash gate is intentionally retired now that behavior changes are approved. The original sanitized checksum remains frozen in the manifest; generation goldens are unchanged and continue to test all eleven profiles. No expected recommendation order was regenerated.

## Validation

- `npm run check`: 42 passing Node tests, zero unexpected failures; five executable known-defect TODO cases remain, not counted as passes. Includes synthetic fixture reproducibility, deterministic builds, syntax/manifest validation and repository/composed-source/output privacy checks.
- `npm run test:browser`: 17 offline Chromium tests. The original thirteen remain; additions test malformed/unsafe XML, overlapping IDs with exact undo and portable namespace/revision, confirmed updates and unresolved conflicts, real-render failure rollback and invalid/conflicting saved HTML.
- Unit scenarios include overlapping collections, retained namespace on updates, removed/changed/reassigned IDs, complete memory rollback with an existing undo snapshot, bad numeric/ID inputs, scoped storage isolation and saved-control schema rejection.
- Node 24 locally; Playwright 1.62.1 and temporary external Chromium executable through the existing override. CI uses Node 22 and standard Playwright Chromium. No browser binary or fallback package enters source.

## Remaining defects and boundaries

Five prior desired-behavior tests remain TODO: A04 sparse-pool late fixed/Keep Song loss (two cases), A08 Unicode/version duplicate collapsing, A16 zero-influence artist JSON restore and A17 nonnumeric source-ID jitter. A02, A03 and metadata-revision detection A14 now pass. Other audit findings remain open.

The namespace guard relies on the single-active-collection architecture; generator/editor arrays use source IDs locally, not globally unique IDs. Scope isolation and reconciliation guard every catalog replacement and settings migration. Source ID changes require explicit resolution rather than guessing. Same-recording corroboration is metadata evidence, not proof from audio; same-collection selection is explicitly confirmed. Conservative bounds can reject unusual exports and are documented above.

Unknown historical snapshot schemas may be rejected. No automatic migration of unscoped browser annotations, cross-browser/touch certification, full adversarial XML resource testing, audio analysis, musical calibration, new distribution or beta readiness is claimed. The private original is unchanged outside Git. No personal metadata, XML, paths, preferences or audio is committed.

Stop at the separate implementation PR. Do not merge or start Milestone 4.
