# C07b Rekordbox media references and XML reimport

This change covers `WC-STREAM-01`, `WC-SAMPLE-01` and `LIB-01`. The importer continues to filter Apple Music references at import time according to the applied `allowStreams` setting. Reimport reads the original XML selected by the user. Source rows filtered during a prior import are absent from that indexed collection.

## Source and folder classification

| Source evidence | Import treatment |
|---|---|
| Leading `apple-music:` scheme, case-insensitive | Apple Music source reference. Apply the existing setting to index or exclude it. |
| Leading `file:` scheme, case-insensitive | File reference regardless of `Size`, `Kind` or embedded `apple-music:` text. |
| Missing Location or a path without an explicit scheme | Unclassified source reference. Keep it indexed under the existing non-Apple media rules. |
| Unsupported explicit scheme or ambiguous/malformed reference | Refuse the file before changing the active catalog or project. Import feedback explains the refusal. |

The classifier trims surrounding whitespace for scheme detection. It rejects incomplete explicit references, bare network-path references beginning `//`, a colon in the first scheme-less segment, embedded ASCII control characters and malformed percent escapes. The importer retains compatible paths with literal spaces and Unicode. `Size`, when present, and `Kind` express source metadata. Neither establishes vendor or audio availability. Existing saved formats use the same boolean flags, so old saved flags remain readable. To recalculate a prior classification, explicitly reimport the original XML.

The folder rule examines the path before any literal query or fragment, excluding an explicit authority. It compares the existing slash-delimited `/Sampler/` folder case-insensitively after decoding ASCII unreserved escapes once. `/Sampler/` and `/%53ampler/` therefore agree. Reserved delimiters such as `%2F`, `%5C`, `%3F` and `%23`, non-ASCII bytes, escaped percent signs and lookalike folder names remain distinct. This is a textual classifier. It performs no filesystem traversal, URI resolution or audio access. Tracks shorter than 90 seconds and `Loop Samples` continue to use their independent sample rules. [RFC 3986, URI syntax and unreserved characters](https://www.rfc-editor.org/rfc/rfc3986)

## Build and reimport

Advanced Settings displays the applied import setting alongside the pending checkbox. After enabling Apple Music references, finish Generate Set or Apply & rebuild. Open Home / My Music → Import / update XML and explicitly select the original XML. With an empty library, Generate Set is unavailable. The first all-Apple refusal points to the existing committed setting in Temporary Compatibility view and then to the same explicit reimport route. The import confirmation reports how many source Apple Music references were indexed or filtered. Browse and library verification use a neutral label for other indexed references. Automatic selection continues to use the existing settings and musical eligibility.

Same-collection reimport reconciles existing source identities, selections and histories through the existing transaction. New-collection and refusal conditions use the existing behavior. Tests cover the complete workflow and persisted Undo for 3,206 and 10,000 fictional tracks. Source TrackIDs, C05 remixer/version evidence, C06 artist roles and C07a numeric parsing stay in their existing formats. Native exporter variants, browser persistence on actual macOS Safari and real audio availability require owner-environment checks.

## Forced AutoSave and protected navigation

A forced flush waits for an in-flight write and re-observes the working revision after every successful write. It reports success only once the latest working revision is durable. An older successful write cannot authorize switching projects over newer edits. A write failure returns false, preserves the dirty working copy and follows the existing failure and leave-confirmation flow. Background AutoSave retains its single-write and queued follow-up behavior.

Open, restore, new-set and active duplicate actions keep using their existing forced-save guards. Named checkpoints keep their existing project action and save kind. Save As keeps its separate working-copy semantics. No durable record format or IndexedDB transaction changes are required.
