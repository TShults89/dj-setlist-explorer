# Saved Sets and editable projects

## Persistence audit

The standalone app already separates a validated v1 session (catalog, committed settings and running order, pending drafts, editor history, and the previous import) from its HTML shell. Its session transaction protects the live working state when generation, restoration or import fails. Rekordbox updates corroborate track identities and reject missing or reassigned references. The existing AutoSave scheduler waits for editor operations and uses sealed recovery checkpoints. That original store groups untitled recovery by local HTML and collection. The older HTML parser and legacy browser cache serve explicit restore actions.

## Using My Saved Sets

- **Save Set** saves the active named set and retains the preceding revision. The first save opens **Save As**. **Save As** always creates a separate project, even if the name matches an existing one. The project name is independent of the musical set title.
- In **Home & My Music → My Saved Sets**, find projects by name or sort by last modified. Each row shows duration, track count, modified date and whether it is active. **Manage** opens Rename, Duplicate, Delete and Version history. Duplicate copies the saved state into a separate project. Deleting an active set requires confirmation and leaves an untitled working copy open.
- Opening another set saves pending changes to the active set first. If the save fails, cancel to keep working and use Export or Save As, or explicitly leave the unsaved changes. Leaving untitled work also requires confirmation. **Start a new set** protects the active named set and then opens an independent draft with the same working library. A different XML collection starts from an untitled set.
- **Save checkpoint** writes an explicit version. History previews the timestamp, duration and track count. It retains up to five automatic and twelve explicit prior versions per project. Restore saves the selected version as the new current state and retains the displaced version. Editor Undo remains a separate operation inside each saved revision.
- **Export .djset** downloads an editable data file. **Open Project** selects a file and creates a separate saved set after validation. If the browser cannot save it, an explicit confirmation opens an unsaved working copy for re-export. The legacy HTML backup and restore actions remain available on Home. HTML backups carry the current session and omit the Saved Sets list and version records.

## Storage and migration

One AutoSave scheduler writes named work to its current project and untitled work to the existing recovery store. Named projects have their own IndexedDB database to preserve compatibility with earlier HTML versions. Every write checks a revision token to reject a stale window and atomically commits the head, revision, catalog references and evictions. A failed or interrupted transaction leaves the previous head and versions available. The UI reports Saved after the transaction completes. Browsers with a strict transaction durability option use it.

Revisions share immutable catalog records by SHA-256, including the optional previous catalog for Import Undo. The store verifies the revision digest and every referenced catalog before reopening. Unused revisions and catalog data are pruned when older versions expire or a project is deleted. The musical engine and v1 session schema are preserved. Opening a project uses its stored catalog unless there is already a newer verified version of the same collection in the active window or you choose a newer verified catalog offered from a saved set. Choosing Cancel in that offer opens the project with its original catalog. If the newer catalog cannot reconcile all required references, the open is refused and the working set remains available. Opening a historical version or a portable project uses its own verified catalog. Missing or reassigned tracks in an imported project are rejected.

The version-1 portable envelope is JSON with `format: "dj-set-project"`, `version: 1`, `name`, `payload` and `integrity`. Payload is the existing v1 session including its editor histories and optional Import Undo. Its full catalog contains metadata for offline editing and no audio. Integrity covers the JSON serialization of the other fields with SHA-256. It detects accidental changes and is not a signature. The importer enforces the 45 MB limit, format, safe keys, known project fields, catalog identities, frame and history references and the checksum. It reads data only. Project-wide version history stays in the browser. An export contains the current editable session and its editor histories.

Existing portable HTML opens with its original embedded app and session. In this build, **Save or restore HTML** can load compatible legacy data, then **Save As** creates a project. Restore into an active named set requires confirmation and creates a new revision through the project scheduler. Legacy browser checkpoints remain under Browser recovery for untitled work. The project list starts without automatically opening a named project.

## Limitations

Browser storage is scoped to the browser, profile and local-file policy. Some browsers restrict IndexedDB for local HTML. Moving, renaming or replacing an HTML file may expose a different storage area. The Saved Sets section reports unavailability and editable exports remain usable. Use explicit downloads and file selection for local folders or cloud drives. A future desktop app can evaluate permissioned file handles, atomic disk replacement and cloud-folder sync. There is no direct folder write or synchronization in this build.

Full project files include collection metadata and can grow with editing history. A 10,000-track synthetic round trip is tested within 8 MB. A file that exceeds 45 MB is refused. History restore retains the browser's bounded versions. Current-set-only legacy HTML remains available as a compact fallback when full-session history exceeds the limit.

## Verification

Run `npm run check`, `npm run test:browser` and the Firefox/WebKit platform job. The Saved Sets checks cover independent named projects, Save As, Duplicate, Rename, Delete cancellation and confirmation, exact restoration after close/reopen, retained versions, stale windows, aborted/quota-failed writes, storage denial, corrupt portable files, legacy HTML, and catalog sharing. Tests use synthetic 3,206- and 10,000-track catalogs. The existing musical recommendation fixtures and all 11 frozen baselines remain part of the regression suite.
