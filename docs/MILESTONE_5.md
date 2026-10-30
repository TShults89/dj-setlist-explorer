# Milestone 5 — generation, editing and constraint reliability

Starts from approved PR #6, merged as `9b5c299ea7f13b34200ed1b2858dac46ec45ce35`. Issue #1 remains open. This implementation is a separate PR; do not merge it or start later work.

## Constraint policy and intentional fixes

- The planner measures distinct eligible-track capacity before selecting tracks, including protected catalog records. A feasible sparse pool yields a shorter set with a visible warning, preserving every protected identity. One-track generation uses a finite opening position. No fabricated tracks or empty-slot padding.
- Keep Song protects identity. During refresh its initial placement reserves actual capacity, then neighboring-track placement swaps it into an available position without overwriting another kept song. Position locks and legacy pinned replacements protect exact zero-based slots. Smoothing never moves protected placements. Reflow retains the existing protected placements while rebuilding around the explicit moved anchor.
- Missing protected IDs, duplicate/conflicting locks, protected exact-metadata copies, occupied fixed slots, too many protected songs, fixed slots beyond requested duration/capacity, and insufficient distinct capacity fail explicitly. No nearest-slot fallback, slot clamping, disappearing songs or lock removal. Failed commands keep the previous settings, selections, histories and views. Protected tracks outside filters remain included with a warning rather than being silently discarded.
- Removing/replacing a protected song, moving a fixed song, or inserting/removing before a fixed song requires unlocking first. Explicit Keep Song moves remain allowed. Successful manual edits update relative metadata while retaining fixed absolute slots. New pinned swaps persist an explicit slot; older relative pins resolve to their current saved slot where available. Null legacy slots no longer coerce to zero.
- Manual editing rejects missing IDs, duplicate exact IDs/metadata and more than 120 tracks rather than silently deduplicating/truncating. The existing two-track minimum for direct Remove and automatic 7–70 requested-track range are retained. Sparse automatic results can be shorter than seven. Returning to automatic mode or changing duration must still satisfy every lock.
- Exact-copy comparison uses full NFC-normalized, case/whitespace-normalized Unicode title and artist plus duration. It does not strip punctuation, version/remix descriptors, non-Latin characters or long-title suffixes. Distinct source IDs with identical metadata are suppressed as copies; differing versions/durations remain distinct. This is metadata evidence, not audio fingerprinting.
- Nonnumeric TrackIDs use a deterministic full-string seed instead of the shared numeric fallback. Existing numeric-ID jitter, musical weights, profile curves, energy estimation, artist guidance, genre/BPM/key rules and transition scoring remain unchanged. Rotation capacity accounts for distinct eligible candidates and relaxes novelty exclusion before sacrificing constraints. Healthy numeric-ID ordered-set goldens for all eleven profiles were not regenerated.

## Boundaries and consistency

`planGeneratedSet()` returns tracks, pool, protected slots and diagnostics without touching the playlist or rendering. It still reads the shared classic-script configuration/catalog and rebuilds derived artist profiles; this is not claimed as an isolated pure ES module. The compatibility `generate()` adapter updates derived pool/slot caches for existing command callers.

`planning/selection.js` owns automatic/manual/saved selection and validation. `render()` paints the current selection and never calls the planner; presentation helpers still maintain derived view indexes and event handlers. `updateAndRender()` is the explicit controller boundary. UI settings commands, song-lock/rating changes, swaps, manual edits and rebuild use a shared rollback guard. Transaction snapshots deep-copy mutable histories, avoiding failed-command undo entries leaking into the prior session. Persistence follows successful edits. Add and swap pickers retain their existing interaction flow, with rejected edits reported visibly.

Refresh and versioned restore retain Milestone 4's exact frames; fixed-lock metadata is not rewritten by refresh. Clearing pinned replacements invalidates an automatic saved snapshot before recomputation, and undo restores the exact prior swapped set. Legacy snapshot, collection identity, atomic XML import, corrupted-data handling and browser-cache protections remain.

## Validation

Run `npm run check` and `npm run test:browser`. Local testing uses the existing optional Chromium executable override; CI uses Node 22 and standard Playwright Chromium.

- **61 passing Node tests**, zero failures/skips/TODOs. The historical A04 sparse-pool, A08 Unicode/version identity and A17 nonnumeric-ID cases are ordinary passing tests. There are no executable TODO cases remaining.
- Constraint tests cover every energy profile against 1/2/3/7/25-track pools, late kept identities, exact feasible fixed slots, collisions/missing IDs/excessive protections, duplicate protected records, outside-filter protection, movable-song swaps, protected manual operations, render failure rollback, Unicode/remixes/long titles, repeatable string-ID variation, and 10,000 fictional tracks with 70 output slots and a fixed final slot.
- **31 passing offline Chromium tests**, zero failures/skips. Browser coverage retains the prior 25 workflows and adds a painter/planner boundary check; sparse XML/refresh/save; impossible duration rollback; protected move/remove/swap/unlock; Unicode/remix/string IDs through refresh and save; and clear-pin/undo behavior after reopening.
- Frozen numeric-ID goldens, synthetic fixture reproducibility, deterministic clean/demo builds, versioned multiple-generation snapshots, exact session/undo histories, import identity and privacy scans remain enforced. No private catalogs, preferences, XML, paths, audio, snapshots or generated builds are committed.

Final test counts and GitHub CI evidence are recorded in the PR description. No UI/CSS redesign, new dependencies, speculative scoring, audio analysis or feature expansion is included.

## Remaining limitations / review gate

Zero TODO cases is not a claim that every audit finding or possible defect is closed. Constraints are strict: an impossible fixed position cancels the operation, requiring pool expansion, a longer requested set, or explicit unlocking. Different versions may still be musically repetitive; no version-warning UI or audio-level duplicate detector is introduced. Artist-name normalization and metadata-only energy/groove limitations remain. String-seed hashing is deterministic, not cryptographic, and variation does not guarantee a different set in tiny or fully protected pools.

The planner and commands still use shared classic-script state. Large synthetic generation is synchronous and can block the UI; the 10,000-track regression is not certification for every 100,000-track export. Versioned payload size/depth limits, best-effort explicit browser cache, conservative legacy restore, and unsupported-schema rejection remain as documented in Milestone 4. No cross-browser/touch certification, exhaustive adversarial testing, listening validation or beta readiness is claimed.

Issue #1 is intentionally left open: owner verification against the private original and the full acceptance checklist still need an explicit closeout decision. No private reference data was used as a fixture or added to GitHub. Stop after the Milestone 5 PR for owner review.
