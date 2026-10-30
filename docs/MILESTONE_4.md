# Milestone 4 — versioned sessions and exact portable restore

Starts from approved PR #5, merged as `b4fd19bd9aa20051873bee1c93dd19d42508c6e1`. Issue #1 remains open. This implementation is a separate PR; do not merge it or start Milestone 5.

## Saved-data contract

Snapshots now store a version-1 `dj-setlist-explorer` envelope in `script#sessionData[type="application/json"]`. The executable `appLogic` is unchanged when saving. No executable-source replacement, eval or runtime loader is used. Clean HTML contains null JSON; the fictional demo uses an explicitly marked bootstrap envelope with no saved session. Only the dedicated legacy adapter reads historical script markers.

The envelope holds the catalog and collection identity/source metadata, exact selected TrackIDs, the full configuration (including zero influence, artist/genre preferences, energy ratings, locks and refresh history), manual/swap/lock undo histories, refresh/rebuild restore frames, moved-track context, and one prior import session for explicit import Undo. Derived artist indexes, render caches, DOM nodes, focus/drag/modal state and transient notices are rebuilt rather than serialized. Import Undo is offered on full-file reopening; importing settings over a newer active XML does not offer an old-catalog replacement.

Before download, the codec validates and decodes the serialized data. Payloads carry SHA-256 integrity for all saved data; the check detects accidental modification, not authenticity against an attacker who can recompute it. Versions, settings, references, history structures, collection metadata and limits are validated independently. JSON escapes `<` and line separators, preserving literal dollar tokens and preventing metadata from closing the data script. Complete HTML and input files are bounded to 45 MB; deeply nested/oversized histories fail clearly instead of silently truncating.

Startup validates the data before selecting tracks and never substitutes an IndexedDB or browser catalog. Corrupt or unsupported payloads open an empty active session with a visible error. Bootstrap demo data is explicitly distinguished from a saved session. Source code remains offline and self-contained; both builds are deterministic. The fixture catalog and all eleven recommendation order goldens are unchanged.

## Exact undo and restore

Manual and swap undo now retain a full settings/selected-order frame, including automatic snapshots. Refresh and moved-anchor rebuild restore retain complete prior editing history and settings. Refresh failure rolls back the in-memory and visible session. A delayed refresh is cancelled if settings, constraints or selected order change before generation, keeping the newer edit. No recommendation formula, score, profile curve, eligibility or feasibility policy is changed.

Uploaded modern snapshots are parsed inertly, integrity-checked and applied through the Milestone 3 transaction boundary. All references, including history, must corroborate against the active catalog before application. The active library is never replaced by a settings restore; cross-collection restore still requires confirmation. Removed/reassigned IDs produce a conflict and leave the current session intact.

`import/legacy-html.js` is a dedicated adapter for the existing JSON marker format and the early known library-info object literal. It never executes uploaded code. Legacy controls/preferences are validated and normalized to a complete current frame. Exact saved manual or automatic order must exist; missing order is rejected rather than regenerated. Histories never recorded by old versions cannot be recovered and are explicitly reported as unavailable. Unscoped legacy browser annotations remain untrusted. Older or unusual schemas that cannot establish safe exact references are rejected.

## Browser persistence and interface

Successful **Save updated HTML** also attempts one atomic, versioned localStorage session write keyed by the captured collection namespace. A small **Restore browser session** control explicitly restores that cache over the same active XML, with the same validation/reconciliation protections. There is no silent startup cache replacement and no continuous autosave. Changes are marked unsaved; quota/access failures report that the downloaded HTML is the portable copy. Failed cache writes leave the previous atomic value intact. Existing artist-only preferences remain compatible and independently validated, including an influence of zero through JSON import, local reload and HTML reopening.

The existing interface and workflows remain, with the small explicit cache-restore control and persistence status added beside the portable-save area. Refresh/restore messages now describe exact-session behavior. No layout/CSS redesign, network access or dependencies were added. Browser storage is convenience; saving to disk still requires retaining the browser download.

## Validation

Run `npm run check` and `npm run test:browser` (standard Playwright Chromium; local testing uses the existing executable-path override).

- **50 passing Node tests**, zero unexpected failures; four executable known-defect TODO cases are not counted as passes. Node coverage includes exact payload round-trips, JSON script/dollar-token safety (A02), integrity/version/reference rejection, automatic-order manual undo, complete refresh restore, failure rollback, pending-edit cancellation and the zero-influence preference regression (A16). The saved-control whitelist also now accepts the existing House + Tech House (`blend`) direction, which the older validator incorrectly rejected.
- **25 passing offline Chromium tests**, zero failures/skips. Browser coverage retains the prior 17 cases and adds three save generations with identical executable code and exact settings/history; portable import undo; refresh/rebuild history after reopening; storage-denied save/restore; explicit cache restoration and corrupt-cache rejection; inert legacy adaptation; corrupt/future-version startup; zero-influence JSON/local persistence.
- Synthetic fixtures, deterministic clean/demo builds, syntax/assembly checks, composed-code/data privacy checks and all eleven frozen profile orders remain enforced. Privacy checks require empty executable catalog/preferences and exactly the reviewed JSON bootstrap data in demo output. No saved user data, downloaded snapshots or private source/reference are committed.

Local validation uses Node 24, Playwright 1.62.1 and the external Chromium override. CI uses Node 22 and standard Playwright Chromium. Final counts and CI evidence are recorded in the PR description.

## Remaining boundaries

Four executable TODO defect cases remain: sparse-pool late fixed/Keep Song loss (two A04 cases), Unicode/version duplicate collapsing (A08), and nonnumeric source-ID jitter (A17). Musical feasibility and generator/editor decoupling belong to later milestones. A02/A03/A14 remain passing; A16 now passes. A07/A15 are covered by the new exact-history and explicit atomic-cache workflows.

Conservative history depth/size limits can reject very long editing chains; no history is silently dropped. SHA-256 integrity is not encryption or a signature. Large-catalog serialization/rendering remains synchronous apart from hashing and can block the browser. No multi-tab cache conflict resolution, browser-storage durability guarantee, exhaustive hostile-input/resource verification, Safari/Firefox/Windows/touch certification, listening evaluation or beta readiness is claimed. The original private alpha is unchanged outside Git.

Stop for owner review after opening this PR.
