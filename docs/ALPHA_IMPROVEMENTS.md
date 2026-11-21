# Alpha workflow corrections

Baseline `e1f70b4bdaae643a2c2bd264e600b1d30b3013f0` remains available for rollback.

## Save As and independent variations

Save Set writes to the active named project. Save As creates a new project ID from the current complete session and continues editing that copy. Both Home and the editor header open the existing name dialog. The suggested name appends “copy” for a named set.

Save As no longer calls a forced save on the original project. Its naming dialog pauses future AutoSave writes until the copy is durable or the dialog is cancelled. A write that was already in progress when the dialog opened is allowed to finish. Earlier source AutoSave versions remain in Version history. Save As does not reverse those writes. Cancelling returns to normal AutoSave on the current project.

The new project is published by the existing atomic catalog/revision/head transaction. Only successful publication changes the active project ID. A failure keeps the working set and dialog available for retry. Further edits made during a programmatic asynchronous save are marked dirty on the new project. Independent tabs may continue saving the original with the existing optimistic revision protection.

The source project’s schema, version history and stored settings are preserved. Save As includes exact committed order, settings, pending drafts, Must-Play requirements, protections, ratings and applicable editing histories through the existing codec.

Offline Chromium regressions cover unnamed and named copies, pending edits while the dialog is open, exact portable session equality, repeated copies, refresh in the new copy, a stale second window, quota failure and retry. Existing tests continue to cover normal Save, Duplicate, Rename, Delete, saved-project switching, Version history and portable files.
