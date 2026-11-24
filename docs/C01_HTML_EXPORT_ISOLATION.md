# C01: Portable HTML export isolation

Audit reference: **WB-HTML-ISOLATION (P1)**. Base main: `b167aaaed59c8c8c34f190ef13b5e3cc879f18ec`. Status: **correction proposed; pending independent review and post-merge verification**. Issue #1 and all 46 audit ledger entries remain open. This PR does not clear shared Alpha.

## Defect and boundary

Previously, saving cloned the live document and removed a selection of runtime nodes. Cached Build/Must-Play, artist, Swap and discovery content from Collection A could remain outside the validated session payload after opening unrelated Project B. Both full and current-only HTML exposed A text, even when B's active data, `.djset` and CSV contained none.

The source assembler now embeds a constant shell from the trusted template and inline CSS, with empty executable and session-data slots. At initial script execution, the app captures its original executable text once. Saving parses only that immutable shell and fills its two intentional slots with the unchanged executable and the selected, validated/sealed v1 session. No live DOM attributes, nodes, results, search state, modified executable-node text or runtime project/recovery view is copied.

The shell is JSON-escaped inside executable source, including `<` escaping. It contains no catalog, preferences or executable source, so saved generations do not recursively embed themselves. The Demo catalog remains exclusively in its existing inert bootstrap payload. Save still checks the complete 45 MB HTML limit and reports errors without replacing working data.

The trusted shell duplicates template/CSS text within the offline application. Clean HTML grows by about 104 kB; this is a fixed application overhead, not a per-track or per-generation growth. The original verified main and owner HTML remain fallbacks.

## Preserved contracts

- Full HTML preserves the existing exact session and histories, including deliberately selected one-step Import Undo.
- Current-only HTML preserves the current frame/draft/annotations/protections and intentionally omits Undo/restore/import histories.
- Saved files open on Home with Add/Swap and native dialogs closed; the four-screen controls are initialized normally.
- Existing v1 codec, older HTML reader, project/version/AutoSave semantics, `.djset`, CSV, generation, scoring and family matching are unchanged.
- Existing older HTML files retain their embedded application version. To produce an isolated backup with this correction, restore compatible data into this reviewed application and export again. This is not a remote update of older files.

## Regression coverage and review gates

`tests/browser/portable-isolation.test.mjs` tests actual downloads at 3,206 and 10,000 tracks after populating A's Build/Must-Play, artist, Swap, Browse and Insights surfaces. It exercises A→B→A→B, scans all full/current HTML bytes, checks B-only `.djset`/CSV, exact reopened editing/Swap/Undo, keyboard dialog close, and re-exported generations. Separate cases cover arbitrary live DOM/attribute/executable-node contamination and intentional Import Undo (allowed only in the declared payload).

All fixtures are synthetic; metadata includes Unicode, dollar replacement syntax and inert script/image-like text. Every browser context blocks HTTP(S) and asserts no application request, execution marker or page error. Firefox/WebKit jobs run these same privacy regressions in addition to the existing platform suite. Linux WebKit may require native offline emulation disabled for file navigation; HTTP(S) remains blocked/asserted. WebKit is not native Safari certification.

Source assembly tests require the shell slot exactly once and verify that its data and executable slots are empty. Full Node/browser suites, all 11 frozen musical orders, builds, fixtures, privacy scans and exact review-artifact smoke results belong in the PR's verification record. Do not infer merge approval from green CI.

## Scope and rollback

No C02–C14 fixes, schema migration, musical retuning, playlist support or Music IQ is included. Other confirmed audit defects remain open. Review and merge this correction independently. Main is not changed by the PR; rollback before merge means retaining the current verified build/closing the proposal. After an authorized merge, revert this isolated PR if necessary, retaining private data-only project backups. Never distribute old HTML backups as privacy-cleared merely because an adjacent operation passes.
