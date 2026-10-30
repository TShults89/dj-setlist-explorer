# Milestone 2 — source separation with exact behavior preservation

PR #2 (audit) and PR #3 (sanitized baseline) were merged, in that order, without conflicts. This work starts from their combined main commit `d9717a2f424f41dbcac6efb77f0e23d22c5a87fd`. All 27 files in that tree were compared against GitHub blob hashes before editing. Issue #1 remains open. This milestone is a separate implementation PR and must not be merged automatically.

## Result and scope

The sanitized monolithic `src/alpha.html` is replaced by a static HTML template, five CSS files and 28 JavaScript responsibility files. No application statement, recommendation formula, profile curve, event handler, UI text, CSS rule, storage key or snapshot marker changed. The original private reference remains unchanged outside Git; it is never a build input. The sanitized baseline remains available in PR #3/main history, with its existing frozen SHA-256 manifest.

`scripts/assemble-source.mjs` joins the source files using the explicit order in `src/source-manifest.json`, then fills two template slots. Both clean and demo packaging use this assembled source. No new dependency, runtime module fetch, server, CDN, service worker, eval or installer is added. The generated HTML remains one offline file with one classic inline script and inline CSS.

**Extraction boundary:** these are responsibility-based source sections sharing the original classic-script lexical scope, not isolated ES modules. This preserves function hoisting, mutable bindings, event registration/startup order, globally accessible functions and the serializer's `script#appLogic` assumptions exactly. It avoids combining extraction with changes to the session/state model. The audit's longer-term ES-module/IIFE architecture remains a direction; dependency injection, explicit imports/exports, pure command contracts and isolated state ownership are not claimed as complete here. Existing DOM, rendering, storage and scoring coupling remains visible inside the files.

## Source map

The manifest is the authoritative order. Entries below group responsibilities for navigation, not a new execution order.

| Files under `src/` | Responsibility / current dependencies |
| --- | --- |
| `template.html` | Entire static interface with `{{STYLES}}` and `{{SCRIPT}}` slots; no duplicated application implementation |
| `styles/base.css`, `swap.css`, `editor.css`, `refresh.css`, `move-assist.css` | Original CSS sections, in original cascade order |
| `state/session.js` | Empty embedded payload, defaults, current set/pool, automatic snapshot state |
| `music/keys.js` | Key conversion, compatibility and descriptions; shared numeric clamp |
| `planning/profiles.js` | All eleven profile curves, descriptions, interpolation and BPM targets |
| `music/genres.js`, `energy.js`, `artists.js` | Existing genre taxonomy, energy estimation/rating, artist indexes and affinity; some legacy rendering/state effects remain |
| `planning/scoring.js`, `generator.js` | Original scoring, eligibility, duplicate handling, ordering and generation; shared config/catalog/constraint access preserved |
| `editor/constraints.js`, `swaps.js`, `order.js`, `reflow.js`, `placement.js`, `refresh.js` | Pins/locks, swaps, manual order/undo, moved-anchor rebuilding, insertion and refresh/restore; existing DOM/storage effects retained |
| `ui/artists.js`, `render.js` | Artist controls, charts, set and library rendering |
| `ui/generation-events.js`, `refresh-events.js`, `editor-events.js`, `library-events.js`, `startup.js` | Original event adapters and startup; startup still precedes catalog subsystem initialization as in the approved alpha |
| `state/catalog.js`, `replace-library.js` | Catalog identity/status and existing replacement behavior |
| `import/rekordbox.js` | Original XML extraction/validation with actual browser DOMParser |
| `persistence/preferences.js`, `browser.js`, `snapshot.js` | Artist preferences, IndexedDB helpers and existing HTML serializer |
| `export/csv.js` | Existing set CSV serialization |

Do not open `src/template.html` as the app: it contains build slots. Build and open `dist/dj-setlist-explorer.html` or `dist/dj-setlist-explorer-demo.html`. When adding a source file, add it once in the correct manifest position. Unlisted files, missing files, duplicates, wrong extensions, traversal and symlinks fail assembly. Each JS section must parse independently. No source renaming/reordering should be accepted without rerunning checks and inspecting the execution-order impact.

## Verification and acceptance evidence

```sh
npm ci --ignore-scripts
npm run check
npx playwright install --with-deps chromium
npm run test:browser
```

- Assembled clean HTML SHA-256 remains `8b65109fd7066eecff03501ca76e855160150adbf047b19b97703c85ca2c5916`, exactly the approved sanitized baseline. That covers complete HTML, CSS and JavaScript byte preservation, not only generated track IDs. The baseline manifest and eleven-profile goldens are unchanged. Do not regenerate their expected values to accommodate an extraction regression.
- Both builds are deterministic, with the clean catalog empty and the demo containing only the existing 180 independently fictional records. No owner catalog, preferences, XML, path, audio or saved state enters source or CI.
- **30 passing Node tests**, zero unexpected failures, **8 executable known-defect TODOs** still failing their desired-behavior assertions. The seven additional source tests cover exact assembly, independently complete JS boundaries, literal dollar tokens, template-slot errors, manifest input errors, unlisted files/symlinks and privacy validation after composed-source mutations.
- The VM regression harness now selects responsibility files directly instead of slicing code with brittle internal string boundaries. It still stubs rendering for command tests and is not represented as a browser replacement.
- **13 passing offline Chromium tests**, zero failures/skips. The original 10 remain, covering XML import/rejection/undo, eleven frozen profile orders, artist preferences, swaps, add/remove, manual order, reflow, locks, refresh/restore, ratings, CSV and HTML save/reopen with storage denial.
- Three additional browser tests cover actual mouse pointer reordering/cancellation and undo; native drag/drop event dispatch and state cleanup; all eleven profiles at 60/90/120 minutes followed by saving, reopening, saving again and reopening with exact order/settings. Drag/drop event dispatch is not a claim of physical touch or cross-platform native drag testing.
- Privacy scans now audit the **assembled executable source** even without dist, all Git-visible files and both generated outputs. The HTML exception is narrowed to the slotted template; arbitrary saved HTML remains rejected. Exact synthetic XML fixture checking and existing private-path/media/metadata protections remain.

Local environment remains Node 24.22.1, Playwright 1.62.1 and temporary external Chromium 153.0.8010.0 through the existing optional executable-path override. No browser binary, fallback dependency or environment-specific path is committed. CI targets Node 22 and Playwright's standard Chromium. The existing CI workflow runs expanded tests automatically without a workflow or dependency change.

## Outstanding issues and stop boundary

All eight baseline defect cases remain deferred: A02 serializer replacement-token reinsertion, A03 non-atomic import, A04 two sparse-pool protected-song cases, A08 Unicode duplicate collapse, A14 weak catalog revision, A16 zero-influence preference restore and A17 string-ID jitter. No unrelated fixes or recommendation retuning were made. Node labels these executable cases TODO; they are not counted as passes. Other audit findings remain open.

The exact hash gate is deliberately strict for this extraction-only milestone. A future authorized application change will need a separately reviewed evolution of this gate, while retaining meaningful behavioral goldens and privacy checks. It is not a permanent prohibition on development.

Not verified here: Safari/WebKit/Firefox/Windows, physical touch, keyboard/accessibility coverage, complete hostile-input matrix, listening/musical quality or Rekordbox device/export round-trips. The baseline still is not a reliable beta release. Do not distribute a tester build based only on this structural milestone.

Stop after opening this PR for owner review. Do not merge it or begin bug repair, state-model redesign, musical calibration or other later milestones.
