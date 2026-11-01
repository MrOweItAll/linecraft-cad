# Declared DXF input version

Beta20 adds optional native `dxfMetadata` containing exactly `schemaVersion: 1`
and `inputVersion`, which is null or the original `AC` plus four digits. This
identifies the imported DXF declaration, including intermediate converted DXF;
it is not proof of the original DWG version or complete version compatibility.
The writer continues to declare AC1027. No version-based geometry conversion
is introduced. Unknown well-formed versions remain explicitly unverified.

Autodesk's [HEADER definition](https://help.autodesk.com/cloudhelp/2024/ENU/AutoCAD-DXF/files/GUID-A85E8E67-27CD-4C59-BE61-4DC9FADBE74A.htm)
assigns group1 to `$ACADVER`. The following strict admission is Linecraft policy:
one declaration across HEADER sections, exactly one noncomment group1 value,
case and whitespace preserved. Missing values, malformed tokens, wrong/additional
fields and duplicate declarations fail with bounded located diagnostics before
candidate-editor creation. Group999 comments keep their parsed order. Other
HEADER variables and unknown record groups retain their existing treatment.

Missing DXF declarations produce `{schemaVersion:1,inputVersion:null}`. Native
documents without provenance normalize to whole-field null, omitted on save to
retain legacy output shape. Snapshots always retain the internal null key so
load/undo/redo cannot leave stale provenance. Native admission rejects accessors,
inherited/nonenumerable fields, foreign prototypes, extra keys, undefined values
and unsupported metadata schemas without evaluating getters.

This is an additive Linecraft/1 field, also retained in Linecraft/2 snapshots.
Older readers do not preserve the new provenance. Keep the new native document
when that metadata matters. Arbitrary ordered source custody, typed-reference
graphs and safe opaque editing/export remain unfinished.

The independent literal suite covers exact LINE coordinates, version syntax and
ambiguity, null clearing, native reopen, metadata-only edits, grouped undo/redo,
script staging/dryrun/rollback and stale revision tokens. Existing non-Top
viewport and model-face inputs, beta1 and beta3 reference hashes remain immutable: the checks assert
the exact new metadata fields separately and hash the remaining original native
and report projections. This isolates metadata additions without regenerating
the historical geometry references. Neither suite establishes native UI, AutoCAD,
client, independent-reader, PDF or application qualification.
