# Alpha stabilization: recording duplicates and discovery

## Investigation before changes

The owner's 3,206-track / approximately 2,758-eligible report motivated this work. No personal catalog or saved set was inspected or committed. Synthetic reproduction establishes failure mechanisms, not the identity of the owner's particular recordings.

- Collection-scoped TrackID identifies a catalog entry, not an audio recording. XML import rejects repeated TrackIDs and the planner independently prevents selecting an ID twice. No identical-ID generation failure was reproduced.
- Milestone 5's duplicate key was `[NFC lowercase title, artist, exact duration]`. Four invented entries named `Synthetic Signal`, `Synthetic Signal (Original Mix)`, `Synthetic Signal (Extended Mix)`, and `Synthetic Signal`, with durations 360–363 seconds, all entered one set. File format, duration rounding and edition labels can therefore make apparent exact copies survive.
- Named remixes and different versions were deliberately distinct in Milestone 5. There was no recording-family policy separating common length/clean edits from materially different remixes.
- Refresh records the preceding set, retaining eight ID lists and consulting 2/4/7 sets for Balanced/More variety/Deep discovery. Its hard exclusion required `requested tracks + 12` fresh IDs, counted differently from metadata exclusion. Below that threshold it relaxed exclusion for the entire set and used soft penalties; older high-scoring songs could immediately beat still-unused alternatives.
- Reproduction: generate twice from 75 invented eligible tracks, then make the remaining 25 less musically attractive but still eligible (109 BPM, unknown genre/key mismatch, 101 seconds). The third set reused **all 25 songs from the first set**, while **25 never-recommended eligible alternatives** remained. This is legitimate repeated identity across sets, not an intra-set duplicate.
- Generate another variation only increments deterministic scoring jitter; on the unchanged 180-track synthetic catalog it retained 16/25 songs. It does not record a refresh history entry and preserves manual orders. Its old label suggested a stronger discovery guarantee than its behavior provided.

## Intended behavior

Track identity and import reconciliation remain collection-scoped and unchanged. A separate, conservative metadata recording key governs selection, refresh history, add/swap and rebuild. Common original/extended/radio/clean/dirty/DJ intro/outro edits and remasters of the same title/performer share a recording family. Named remixes, named edits, dub/instrumental/acapella/live versions, unfamiliar descriptors, Unicode words, and meaningful title suffixes remain distinct. Missing title/artist evidence falls back to entry identity rather than collapsing unknown tracks. There is no audio fingerprinting or fuzzy artist/title typo matching.

Within a set, at most one entry from each recording family is allowed. Protected equivalents during generation are an explicit conflict: cancel atomically and ask the DJ to unlock one; never silently replace a kept identity or move a fixed/pinned slot. Sparse pools produce an explicitly reported shorter set, or cancel if an exact locked slot cannot fit.

Refresh fills unprotected slots from families outside the configured recent window first. If exhausted, use the oldest last recommendation first, keeping existing musical scoring within each recency tier. This is a bounded history, not an all-time exclusion. Protected choices bypass recency. The usual BPM/sample/stream/genre filters and all musical scoring weights remain intact. Newness can take precedence over a higher-scoring recent song, so auditioning transitions remains necessary.

Re-roll automatic selection changes the scoring seed and may repeat songs; manual order remains unchanged. Refresh for new songs replaces unlocked selections, prioritizes less recent families, and permits Keep Song to move while fixed/pinned slots remain exact. Both actions retain existing protection rules. No interface layout changes.

## Compatibility and validation

The version-1 session format, collection identity and data-only legacy restore adapter are unchanged. Existing saved sets that contain newly recognized equivalent edits reopen with **exact IDs/order/history** and a visible warning. They are not silently cleaned up. Removing/swapping an extra version resolves the warning; undo may intentionally restore that older choice. Ordinary edits may retain existing equivalent entries but cannot increase their count. Refresh/re-roll/rebuild must produce unique recording families; if two equivalents are protected, generation fails atomically until one is unlocked. Previously invalid duplicate-ID/exact-metadata saves remain invalid.

The frozen 180-track golden file has **not changed**: all eleven first-generation track orders still match. The historical protected-copy test changes only its expected error wording, from exact metadata to recording family. New tests assert family membership, recency tiers, protected identity/slot, exact session frames/history and compatibility scoring rather than freezing a new arbitrary recommendation order.

Validation commands (Node 22+):

```sh
npm ci --ignore-scripts
npm run check
npx playwright install chromium
npm run test:browser
```

`check` includes reproducible synthetic fixtures, unit tests, both standalone builds, and privacy scanning of source/distribution. Browser tests run offline, fail on network requests and unhandled errors, and include storage denial, failed imports/restores, overlapping library IDs, three saved-file generations and legacy restoration. New coverage includes 3,206 invented XML entries with exactly 2,758 eligible, equivalent edits, feature metadata moved between title/artist, repeated refreshes, sparse pools, protected conflicts, add/swap/undo, older equivalent snapshots, all eleven profiles × 60/90/120 minutes, and a 10,000-entry family-heavy catalog selecting 70 distinct families.

**70 passing Node tests** and **34 passing offline Chromium tests**; zero failures, skips or TODOs. Both clean/demo standalone builds and privacy checks pass. The large browser matrix covers all 33 profile/duration combinations with a refresh at each combination; a separate 3,206-track test covers five consecutive Deep discovery refreshes, protection, saving/reopening and exact prior-set/history restoration. These are synthetic checks, not owner-library or audio listening results.

## Limits and owner verification

- Metadata cannot prove audio identity. Misspelled/missing artists or titles, translations and nonstandard version labels may still evade grouping. Differently named remixes/edits are intentionally retained; a credited “edit” might sound nearly identical in practice. No guessed remixer classification or audio analysis was added.
- Punctuation and whitespace variations, exact Unicode case normalization, duration/format changes and known length/clean/remaster descriptors are ignored. Musical alterations marked dub, instrumental, acapella, live, named edit/remix or unfamiliar version stay distinct. Two genuinely different songs with the same normalized title/performer and no distinguishing version metadata can be grouped; correct that metadata in Rekordbox before export. Diacritics and non-Latin letters are preserved, with no ASCII transliteration or title truncation.
- Rotation covers the latest 2/4/7 refresh sets depending on discovery strength, stored as up to eight collection-scoped ID lists. Resetting history or switching collections deliberately resets discovery. Re-rolls, browsing suggestions and separate fresh sessions are not an all-time recommendation log.
- Freshness now takes precedence over musical score across recency tiers. The existing musical scorer still chooses and orders within those tiers; a narrow pool may yield less compatible fresh transitions. Existing progression warnings remain available and auditioning is essential. No BPM/key/genre/artist weights, energy curves, filtering bounds or variation hash were changed.
- Protected equivalents are not silently dropped; impossible slots cancel with the previous session intact. Counts refer to recording families, so some small libraries now produce shorter sets. The displayed eligible-entry count still counts catalog entries, not distinct families.
- The pre-existing conservative serialization depth limit still rejects very long editing/refresh restore chains explicitly, without dropping history. A synthetic 16-refresh probe reports “Saved session is too complex.” This limit was not changed; long-session persistence beyond the tested five-refresh sequence remains a limitation.
- The known save-with-picker-open transient-dialog defect from the readiness assessment is outside this recommendation stabilization. Close Swap/Add dialogs before saving. Saved personal HTML includes private catalog/preferences/history and must stay local; distribute only the clean build. Broader accessibility/cross-browser certification remains pending.

For local acceptance, import the owner's XML privately and repeat each duration/profile combination. Compare any apparent duplicates using TrackID, normalized title, performer, version label and duration; note which rule should apply without sharing the XML. Run at least five consecutive refreshes at fixed settings, first unprotected, then with one Keep Song, one Lock Position and one pinned replacement. Expect no repeated families in the active history window when enough alternatives exist; otherwise expect all fresher families first, then oldest repeats. Verify exact protected IDs/slots, restore the previous set, save/reopen, remove/swap a duplicate from an older saved set and undo it. Audition representative fresh/fallback transitions. Report only invented reproductions or manually sanitized metadata pairs, never personal XML, preferences, saved HTML or audio.

Issue #1 remains open for the owner's final acceptance testing. This PR does not start a UI redesign or subsequent milestone.

