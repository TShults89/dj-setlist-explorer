# DJ Setlist Explorer

**Status:** Private alpha — under active development. Not yet suitable for public release.

A local-first DJ set-planning tool that builds and edits setlists from a DJ's Rekordbox XML library. The goal is **musically convincing, playable sets**, not merely harmonic or BPM-compatible playlists.

## Alpha capabilities (from the current standalone prototype)

- Import Rekordbox XML and inspect the active catalog
- Automatically exclude Apple Music streaming references from the default playable library
- Build sets using selected DJs, genre direction, BPM targets, and duration
- Select from 11 energy-progression profiles
- Review an energy chart and set-progression warnings
- Swap, insert, reorder, and remove tracks
- **Keep Song (can move)** and **Lock Position** constraints
- Refresh unlocked tracks and restore previous generations
- Save a self-contained HTML snapshot to continue offline

The development source is separated into `src/template.html`, `src/styles/`, and JavaScript responsibility files listed in `src/source-manifest.json`. It starts with an empty catalog and no saved personal preferences. The original working alpha remains unchanged outside Git because it embeds a private catalog. See [docs/MILESTONE_2.md](docs/MILESTONE_2.md) for the source map, build contract, verification, remaining coupling and deferred defects. [docs/ALPHA_BASELINE.md](docs/ALPHA_BASELINE.md) records the preceding baseline milestone.

```sh
npm ci --ignore-scripts
npm run check
npx playwright install --with-deps chromium
npm run test:browser
```

`npm run build` generates `dist/dj-setlist-explorer.html`; `npm run build:demo` generates a separate, clearly labeled fictional demo. Open either HTML directly offline. Generated output and user snapshots are never committed. This baseline retains known alpha defects and is not a tester-ready release.

The dependency-free assembler preserves the classic script scope, execution order, snapshot markers and CSS cascade. Milestone 3 adds atomic imports and collection-scoped persistence. Milestone 4 adds versioned JSON session payloads, exact portable editing history and explicit browser-session restore; see [docs/MILESTONE_4.md](docs/MILESTONE_4.md) for the data contract and compatibility limits. Frozen numeric-ID recommendation goldens remain enforced. Milestone 5 adds strict protected-song feasibility and transactional editing; see [docs/MILESTONE_5.md](docs/MILESTONE_5.md) for intentional behavior changes and remaining limits. Source files are edited directly; there is no generated HTML checked into source. Node is needed only to build/test, never to open the distribution.

## Alpha priorities

1. Separate UI, generator, importer, scoring, set editor, and persistence
2. Fix and regression-test imports, saving/restoring, and both lock modes
3. Improve energy and transition ranking without over-relying on BPM, key, or genre
4. Model realistic set timing and track overlap
5. Add safe XML/M3U export workflows and named set saving
6. Build a tester-ready, private alpha with clear onboarding and bug reporting

See [docs/ALPHA_ROADMAP.md](docs/ALPHA_ROADMAP.md).

## Privacy and data safety

Do **not** commit any personal Rekordbox XML exports, private library snapshots, audio files, playlist exports, or user data. In particular, do not commit the existing large HTML snapshot; it contains a private music catalog even though it has no audio files. Commit only sanitized application code and synthetic fixtures. See [docs/PRIVACY.md](docs/PRIVACY.md).

## Development approach

- Keep the **standalone HTML export** as a supported deliverable for offline DJs.
- Develop and test the source as a maintainable application, not by repeatedly patching a massive generated HTML file.
- Use changes reviewed in pull requests and automated regression tests.
- Preserve the last working alpha version outside this repository until a sanitized, equivalent build is validated.
- Do not assume XML metadata can accurately measure sonic energy, vocals, breakdowns, or mix-in/mix-out points.

## License

No open-source license has been granted. This repository is currently private.
