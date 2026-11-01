# DXF provenance and unsaved-change protection

Beta21 adds non-null `dxfMetadata` to the renderer's canonical content fingerprint.
A version-only change now marks the document dirty. The existing save/discard
logic compares the captured save checkpoint against the current document, so a
provenance change made during a pending save prevents subsequent discard.

Missing and whole-null provenance retain the literal legacy fingerprint. An
explicit unknown input version (`{schemaVersion:1,inputVersion:null}`) remains
meaningful document content. Canonical object key order, ordered entity arrays,
and the exclusion of navigation-only camera/viewport/workspace state remain.

The independently specified 11-case suite extracts the actual renderer functions
and uses real core normalization and Undo/Redo. Literal versions AC1018, AC1027,
AC9999 and unknown are distinct. Tests cover clearing provenance, successful,
canceled and failed saves, pending-save edits and the actual discard guard.
No renderer fingerprint implementation is copied into the harness.

The original frozen baseline passed 4 and failed 7. Its first focused repair
passed all 11. Independent review found that the navigation negative control
used an unknown camera field; it was strengthened to actual camera3d, viewport
scale and workspace fields. The unchanged beta20 app was then tested against
that stronger suite: 4 passed and 7 failed. Original inputs and both baselines
remain in private evidence. This correction did not relax any expected value.

The runtime change is one fingerprint expression in app.mjs. Core/importer,
geometry, fixed AC1027 writer, native format and dependencies are unchanged.
This follow-up consumes the second and final LC-DXF-SOURCE-VERSION repair
approach. It does not reopen exhausted general save/import repair items.

These are synthetic headless source checks with stubbed desktop responses.
Native dialogs, rendering, installed behavior, client files and daily-use
acceptance remain untested. Installed beta18 and its consumed approvals are
unchanged. Opaque source custody and safe reference editing remain separate work.

An older development recovery checkpoint may contain provenance in the document
but omit it from its historical saved fingerprint. It now conservatively appears
dirty. No inferred saved baseline is manufactured from the recovered document.
