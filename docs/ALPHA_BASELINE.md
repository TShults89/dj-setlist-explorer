# Sanitized alpha baseline — first implementation milestone

This milestone implements only the baseline step approved after [audit PR #2](https://github.com/TShults89/dj-setlist-explorer/pull/2). It relates to [Issue #1](https://github.com/TShults89/dj-setlist-explorer/issues/1); it does not complete or close that umbrella issue.

## Scope and exact application changes

- Preserved the original uploaded alpha unchanged outside Git. Its SHA-256 is recorded in `tests/fixtures/synthetic/baseline-manifest.json`; no original HTML or catalog is committed.
- Added `src/alpha.html` as the intentionally monolithic, sanitized source baseline. Its embedded catalog is `[]`; embedded preferences and controls are `null`. No XML, real track records, owner preferences, ratings, locks, orders or history are bundled.
- Replaced owner-specific source filenames, dates, counts and library status messages with generic empty-library text. Initial HTML counts now start at zero.
- Replaced the artist suggestion buttons, search example and six fallback example keys with independently invented fictional producers. The fallback values remain `tech`; existing manually chosen artist proxies still work. This is removal of inherited example/reference data, not a change to scoring weights, formulas or taxonomy.
- Preserved CSS, DOM IDs, controls, the eleven profile definitions and all existing application function logic, apart from the listed library-status string substitutions. No layout redesign, recommendation retuning, bug fix, module extraction or state-model migration is included.

Locally compared the private reference script with the sanitized source after normalizing only the two data blocks, fallback example mapping and documented status strings: the remaining script text matched exactly. CSS and control IDs also match. The source checksum and synthetic eleven-profile ordered-ID goldens freeze this baseline for later reviewed changes.

## Project contents

| Path | Purpose |
| --- | --- |
| `src/alpha.html` | Sanitized alpha source; deliberately kept intact until extraction is authorized |
| `scripts/build-offline.mjs` | Deterministic packaging foundation: copies the clean source and optionally embeds fictional demo records |
| `tests/helpers/synthetic.mjs` | Independent deterministic fictional catalog/XML generator; no real metadata input |
| `tests/fixtures/synthetic/` | Reproducible local/mixed/empty/malformed/count-mismatch XML; frozen synthetic generation output and checksum manifest |
| `tests/helpers/alpha-vm.mjs` | Executes existing function sections in a Node VM, without startup event wiring; explicitly stubs rendering for command tests |
| `tests/unit/` | Core characterization, packaging/privacy rejection tests, executable TODOs for known defects |
| `tests/browser/offline.test.mjs` | Real `file://` integration, actual DOMParser, controls, downloads and reopening; fresh browser contexts and networking disabled |
| `scripts/privacy-check.mjs` | Checks Git-visible files and both build outputs; rejects unexpected catalogs/preferences, private paths, media/export files and unapproved HTML/XML |
| `.github/workflows/alpha-baseline.yml` | Locked dependency install, checks, builds and mandatory Chromium integration on PRs; read-only GitHub token |

No separate sanitized copy of the private reference is stored in the repository beyond this source. There is no build-time access to the original or user XML. Development fixtures are generated from fictional constants. Node is only needed for developers; DJs open the generated HTML directly.

## Run and review

Use Node 22 (`.nvmrc`) and npm:

```sh
npm ci --ignore-scripts
npm run check
npx playwright install --with-deps chromium
npm run test:browser
```

`npm run check` verifies fixture reproducibility, runs Node tests, builds both outputs and scans for privacy hazards. Browser tests are a separate mandatory CI step: `npm test` alone is not full verification. Missing browser binaries fail that step; they are not silently skipped.

Build outputs (ignored by Git):

- `npm run build` → `dist/dj-setlist-explorer.html`, an empty catalog with the current UI and XML importer.
- `npm run build:demo` → `dist/dj-setlist-explorer-demo.html`, explicitly labeled with 180 fictional records.

Both are standalone offline HTML with inline CSS/JS and no runtime dependencies. This is a simple packaging foundation, not the later ES-module/bundler architecture. The clean output is byte-identical to sanitized source; the demo differs only in embedded fictional library/info and its notice. Build replacements use callback functions; the application's existing runtime snapshot serializer is deliberately unchanged.

Fixtures can be regenerated with `node scripts/fixtures.mjs`; `npm run fixtures:check` rejects drift. Before every push run `npm run privacy:check` and inspect staged changes. Git ignore rules are only one layer; no scanner proves every arbitrary text value is non-private.

## Verification obtained

Local environment: Node 24.22.1; Playwright 1.62.1; headless Chromium 153.0.8010.0 on Linux. Node 22 is the configured CI target; local Node 24 testing is not represented as a Node 22 run.

The normal Playwright browser download failed in this workspace. A temporary Chromium executable from an external npm browser package was used locally through `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`. The binary, its package and environment-specific paths are outside the repository and are not dependencies of the project. CI uses Playwright's regular browser installation. An executable-path override is optional for local environments only.

- **23 passing Node tests**, zero unexpected failures; **8 executable TODO cases** documenting existing defects. TODO cases are desired-behavior assertions that currently fail and do not count as passing tests.
- **10 passing real-browser integration tests**, zero failures/skips, using actual offline files and synthetic data.
- All eleven profile controls matched frozen ordered synthetic track IDs, and the energy chart rendered.
- Catalog generation covered 0, 3, 25, 180, 3,200 and 10,000 independently generated records. This is correctness characterization, not a performance acceptance claim.
- Actual XML import/replacement, stream exclusion/retention, Unicode/entities, import undo, malformed/empty/count-mismatched rejection were exercised in Chromium.
- Artist preference JSON save/load, suggested swap/pin/undo, library search, add/remove/edit undo, selector/arrows, moved-anchor rebuild/restore, Keep Song/fixed-position refresh, all-protected no-op, automatic/manual snapshot reopening, prior-HTML migration without catalog replacement and CSV download passed.
- Portable save/reopen also passed with localStorage and IndexedDB access deliberately denied.
- Networking was disabled and test contexts recorded no attempted HTTP(S) application requests or unhandled page errors.
- Synthetic UI screenshot inspected locally; no screenshots, XML imports, user snapshots or traces are uploaded by CI.
- Privacy checks cover repository-visible content, exact generated XML fixtures, clean/demo embedded records, null preferences and output resource checks. An additional local comparison against long real title/artist/label values was performed without committing that private comparison input.

## Existing defects retained explicitly

| Audit ID | Executable TODO / remaining behavior |
| --- | --- |
| A02 | Runtime Save updated HTML uses replacement strings; `$&` metadata can reinsert the old catalog. Do not distribute this baseline as a reliable tester release. |
| A03 | A rendering failure after applying an import can leave the active library changed. |
| A04 | Both fixed and movable protected songs can be lost when a small pool exhausts before a later protected slot. Two TODO cases. |
| A08 | Distinct non-Latin titles/artists can collapse under duplicate normalization. |
| A14 | Catalog signature does not change for BPM/key/artist-only changes. |
| A16 | Preference JSON with zero influence normalizes to 75. |
| A17 | Different nonnumeric IDs share variation jitter. |

Other audit findings remain open even without a TODO here, including collection-scoped identity, complete transactional restore/undo, metadata validation, realistic timing, genre consistency, snapshot field completeness, accessibility and musical listening benchmarks. A passing baseline suite does not mean these are resolved. No tests establish sonic energy, groove or transition quality from XML.

Not covered by this milestone: Firefox/WebKit/Safari/Windows, touch/pointer drag interactions, keyboard accessibility audit, hostile imported HTML/XML matrix, actual audio listening, Rekordbox device/export round-trip, cloud/server deployment, or beta distribution. Existing pointer/drag code is retained unchanged; selector/arrows have browser coverage. These gaps remain visible for later authorized milestones.

## Review boundary

Review this implementation PR independently of audit PR #2. Nothing is merged into `main`. Issue #1 remains open. Next steps—module extraction, atomic imports/identity, snapshot fixes, protected-song feasibility and musical calibration—require a subsequent assignment after this baseline is reviewed.
