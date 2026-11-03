# Stage 3.5 — Must-Play Tracks & Intelligent Placement

## Scope and delivered workflow

Must-Play is integrated into the production Studio and its existing generator,
protection planner, recording-family matcher, editor commands and persistence.
There is no separate planner or fictional production catalog. PR #13 AutoSave
and PR #12 replacement/neighbor duplicate protections are in its main base.

Open **Configure → Must-Play Tracks**, next to artist guidance. Search the active
imported collection by title, artist or TrackID. **Require & build** includes that
exact library identity and immediately rebuilds the unprotected selections using
the configured duration and average mix interval. Each additional song or changed
placement also rebuilds. This matches Studio's existing live configuration model;
the button and helper text explicitly describe the rebuild before it happens.

Results show up to 20 actual library records with artist, BPM and TrackID. Refine
the query to reach any other record; the catalog is never filtered destructively.
An already-required identity or equivalent edition is disabled, with its reason.
Different credited remixes, live recordings and other distinct versions follow
the unchanged `recordingKey()` rules. Usable BPM is required; excluded stream and
short/sample records must be explicitly enabled before requiring them. A required
song can otherwise fall outside the automatic genre/BPM pool, like existing Keep
Song protections; the generator reports those protected exceptions.

Each required song has:

| Control | Meaning |
| --- | --- |
| Automatic | Choose a musically suitable position; identity is mandatory. |
| Opening / Early Set / Middle / Peak-Time / Late Set / Closing | Soft preference, free to move for musical compatibility. |
| Lock Position with Opening / Closing | Exact first / last endpoint, including a shorter sparse-library set. |
| Lock Position with another placement | Exact one-based slot, initially the song's current slot and editable. |
| Remove requirement | Remove mandatory membership while retaining the current exact selections. Separate existing Keep Song, position locks and pins remain. |

The running order marks Must-Play songs as fixed or movable. The track editor's
protection selector controls **additional** Keep Song / position locks separately;
clearing it does not remove Must-Play membership or a configured Must-Play lock.
Remove the requirement in Configure before replacing/removing that identity.
**Undo edit** reverses requirement additions, removals and preference changes,
including the exact previous order/configuration. Refresh uses its existing
**Restore previous set** history. **Refresh for new songs** and **Re-roll automatic
selection** retain all requirements. Existing manual order continues to make
re-roll non-destructive; refresh or Require & build explicitly rebuilds it.

## Production algorithm and constraints

1. Validate the list, maximum 70 distinct identities. Resolve references only in
   the current collection; no metadata guess or substitute ID is accepted.
2. Merge required identities with existing Keep Song, exact locks and pins in
   `protectedRequests()`. The same identity consumes one slot, not multiple slots.
   A conflicting additional fixed position is rejected rather than overridden.
3. Use existing recording-family uniqueness and generation-capacity checks.
   Reject duplicate required recordings, missing identities, excess requirements,
   colliding fixed slots and fixed positions outside the available/requested set.
   Sparse libraries generate a shorter unique set when feasible, retaining every
   mandatory song. Closing endpoints follow the actual final slot; numeric slots
   never silently move.
4. Reserve fixed anchors, then provisional positions for movable requirements.
   Preferred relative homes are 0 / .2 / .5 / .8 / 1 for opening / early / middle /
   late / closing. Peak-Time uses the earliest maximum of the active existing
   energy profile, sampled at 1% increments. Automatic starts at the middle.
5. Fill remaining slots with the **unchanged real generator**: same eligibility,
   recency tiers, BPM/key/energy/genre/artist/quality rules, scoring weights and
   variation hash. Its existing following-anchor lookahead still operates.
6. Fit movable requirements using the existing two-sided BPM/key/energy
   `movableSongSlotScore()`, subtracting at most 18 points for distance from the
   requested relative home. Automatic adds no placement penalty. This bounded
   preference can yield to musical fit. Fixed slots are excluded; exchanging
   positions preserves every identity. Unplaced flexible Must-Play anchors may exchange
   with one another, so a fully required set can still improve its arrangement.
   Previously fitted anchors remain fixed during that deterministic pass. Existing local smoothing then operates
   around the final protected placements. No change to candidate scoring weights.
7. Assert all required identities, fixed positions and recording uniqueness before
   committing the command. The existing transaction rolls back data, order,
   histories and viewport on failure. Must-Play widgets also reset to the accepted
   values, so a refused checkbox/slot edit cannot falsely appear applied.

With an empty Must-Play list the original generator path and scores are unchanged.
No frozen musical golden fixtures are modified. These are metadata heuristics,
not global optimization, audio analysis or a promise of harmonic perfection.
Hard constraints take priority; existing actionable Insights expose poor musical
transitions for review and audition.

Manual moves remain allowed for flexible requirements, provided other fixed slots
are not shifted. Swaps, neighbor suggestions, manual-search replacement, Discover
and removal share existing protection checks. The separate anchored-rebuild tool
retains required songs along with its existing protected tracks at their current
positions for that explicit rebuild; its exact restore history remains available.

## Persistence, compatibility and privacy

`cfg.mustPlay` stores only `{id, placement, locked, slot}`. It participates in the
automatic-selection fingerprint, full edit frames, refresh/rebuild/import Undo,
portable Save Session JSON and AutoSave checkpoints. Validation checks references,
required membership and fixed positions in saved current and historical frames.
Same-collection XML reconciliation includes these references; a missing/reassigned
ID cancels the update. New collections clear requirements and import Undo restores
the previous session. AutoSave recovery retains the newer active XML and refuses
unrelated collection identities using the existing recovery policy.

The version-1 data schema gains an optional validated field. Earlier version-1
frames default to an empty list **when applied**, without mutating the stored
bytes before integrity verification. The dedicated inert legacy HTML adapter
continues to support older saved HTML. Existing unknown/unsupported formats and
corrupt data fail safely. Use this or a newer build to restore Must-Play metadata:
older application runtimes do not enforce this new optional field. Reopening a
new portable HTML uses the new engine bundled within that file.

Both clean and synthetic demo builds remain single-file offline HTML. No external
service, tracking, network asset, personal XML/preferences/set or audio is added.
The verified AutoSave main HTML and previous verified Stage 3 fallback are separate
deliverables and are not replaced by this review build. AutoSave retains its
documented browser/profile, quota, eviction, private-mode and `file://` limits;
keep downloaded HTML backups and wait for All Changes Saved before closing.

## Validation and known limits

Final local validation: **106 Node tests and 78 offline Chromium tests passed**,
with no skipped/TODO cases. `npm run check` passed synthetic fixture verification,
both clean/demo builds and privacy checks across 108 repository files. All frozen
musical goldens are unchanged. Thirteen new Node and eight new real-browser cases
exercise synthetic 3,206- and 10,000-track libraries, all 11 profiles across
60/90/120-minute sets, multiple anchors and fixed endpoints, soft placement yielding
to musical fit, locks/pins on the same ID, conflicts/capacity/duplicates, sparse
libraries, refresh/re-roll, manual editing and exact Undo, corrupted/old frames,
XML updates/unrelated collections, portable reopening and AutoSave recovery.
Real Chromium runs are offline and fail on HTTP(S) requests or uncaught errors.
Desktop and mobile synthetic-data screenshots were inspected locally; the laptop
inspector and viewport bounds are also exercised automatically. GitHub CI results
and the clean review HTML SHA-256 are recorded in the pull request.

Remaining limits:

- Rebuilding uses configured duration / average interval (7–70 generated slots),
  not the count of a manually expanded set. Existing protected slots that no longer
  fit cause a visible failure with the old session retained.
- Soft placement is a preference rather than a guaranteed section. Multiple
  flexible anchors are fitted deterministically in selection order; there is no
  exhaustive search over all permutations. Change a preference or explicitly lock
  a slot when an artistic decision matters more than estimated compatibility.
- Recording-family matching remains metadata-based. Ambiguous duplicate metadata
  may require choosing the intended ID/edition or correcting the source XML.
- Hard BPM/key compatibility is not a new constraint: intentionally fixed songs
  can produce warnings that should be auditioned. No pitch shifting or audio is
  performed.
- At most 20 search records are painted; refine the query to reach later matches.
  Search indexes the full active catalog, including 10,000-track test collections.
- This stage does not address unrelated pre-existing editor behavior or Stage 4.
  Safari/Firefox and real-library musical acceptance remain hands-on checks.

Issue #1 stays open. Stage 3.5 is review-only and must not be merged without approval.
