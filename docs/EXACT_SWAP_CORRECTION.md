# Exact replacement in an automatic set

Before this correction, swapping an automatic-set opener could regenerate another slot. The implementation pinned the replacement and invoked the automatic planner over every other position. Two synthetic catalog sizes reproduce the failure by comparing the full identity array.

Swap now copies the current identity array and replaces exactly the requested slot. An already manual set keeps that order. An automatic set adopts the existing exact automatic snapshot after its pin is updated, retaining automatic mode and its existing Unpin workflow. Duplicate-family and eligibility checks run before any changes. The original frame remains in the existing swap history for exact Undo.

Regression tests compare all positions, set length, recording identity, pin slot and prior mode, then verify exact Undo at 3,206 and 10,000 tracks. The browser platform suite exercises this invariant in Chromium, Firefox and WebKit. Generation, reflow, Refresh and musical scores are unchanged.
