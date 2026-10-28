# Alpha roadmap and acceptance criteria

## Phase 0 — Secure baseline
- [x] Private GitHub repository
- [x] Alpha scope and privacy guidance
- [ ] Commit sanitized application code, never the embedded personal catalog
- [ ] Preserve a private copy of the current working HTML
- [ ] Add synthetic XML fixtures for local, streaming, invalid and sample tracks

## Phase 1 — Reliability
- [ ] Test XML replacement and malformed XML errors, without silent old-library fallback
- [ ] Test HTML save/reopen and preferences migration
- [ ] Test Keep Song movable versus Lock Position fixed slot
- [ ] Test refresh, restore, undo, reorder, swaps, add/remove
- [ ] Test multiple library sizes and browsers

## Phase 2 — Musical intelligence
- [ ] Audit DJ preference matching, BPM, key and transition scores
- [ ] Benchmark all 11 energy profiles against hand-curated sets
- [ ] Separate manual energy from metadata guesses
- [ ] Explain track choice and actionable progression warnings
- [ ] Improve estimated set durations with overlapping transitions

## Phase 3 — Private tester edition
- [ ] Start without a private catalog; include guided XML import
- [ ] Display active XML identity and eligible counts
- [ ] Save multiple named sets in a portable file
- [ ] Validate Rekordbox-friendly export and track-path handling
- [ ] Publish known limitations and collect feedback

## Release rule
A feature is only complete when documented, regression-tested and verified on a sanitized build. XML alone cannot measure audio energy or vocal overlap.
