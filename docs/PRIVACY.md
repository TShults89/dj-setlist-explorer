# Privacy and sensitive files

The production app must be local-first. User XML and track metadata stay on the user's machine unless they explicitly share them.

Never commit:
- Rekordbox XML, M3U/M3U8/PLS playlists or exported sets with private tracks
- Audio files (MP3, WAV, AIFF, FLAC, M4A, etc.)
- Saved HTML snapshots embedding real Rekordbox collections
- Private paths, filenames, or listening history

Use synthetic fixtures in tests. When migrating from the existing alpha HTML, strip and replace its entire embedded library before uploading code. Check staged changes before every push.

Do not distribute a tester build preloaded with the owner's catalog.


Synthetic XML under `tests/fixtures/synthetic/` is the sole reviewed fixture exception; it must match the independent generator exactly. Run `npm run privacy:check` before pushing. Generated HTML, user snapshots, reports and media remain ignored. See `docs/ALPHA_BASELINE.md` for verification limits.
