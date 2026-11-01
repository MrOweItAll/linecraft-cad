# Acyclic stored-capture validation

This source-only child extracts the unchanged pure parseDXF implementation into
dxf-source.mjs, used by the existing importer. It adds an explicit
validateDXFSourceCapture(capture,limits?) returning a fresh `{capture,inputVersion}`.
The result proves structural consistency with the decoded original only. It does
not prove projection equivalence, graph admission, native persistence, edit safety,
export, or AutoCAD compatibility. Linecraft/3 and custody attachment stay disabled.

Accept only exact own enumerable data fields, ordinary/null-prototype records,
dense ordinary arrays, bounded source/pair/section sizes and the existing tightening-
only capture limits. Reject getters, symbols, inherited/extra/nonenumerable fields,
toJSON, foreign prototypes and mismatched types/spans without repairing them.
Reparse source with the shared strict parser, compare every supplied value to the
fresh capture, and derive inputVersion from that parse. Do not invoke input getters.
Proxy traps are outside the existing execution-free native-data guarantee.
Failures are DXFCaptureValidationError/DXF_CAPTURE_INVALID with the static message
'DXF source capture is invalid.' No source/path/custom field is echoed.

The parser body, default50MiB ordinary read limit, capture4MiB/65536pairs/4096sections,
section/version diagnostics, mixed endings, BOM, ordering and repeated sections
remain unchanged. The new module has no imports and cannot depend on the editor.

Adding this runtime module requires explicit reviewed candidate additions while
preserving immutable PUBLIC-SOURCE.json and historical manifests. Optional
reviewedRuntimeAdditions defaults only when absent. Each row is exactly
file/afterSHA256/issue/reason; additions are narrowly limited to top-level lowercase
kebab/numeric .mjs module names, excluding Windows device names. Retain all baseline
runtime and resource names in their original category; do not add resources or
permit duplicates, aliases, removals, undeclared additions or mismatched hashes.
Validate actual source paths remain inside the real source root and reject links.
Future packaged checks compare the exact archive leaf-name set to runtime files
plus controlled package.json; no application/package execution occurs here.

The existing development static-graph guard tracks the extracted parser so a changed
cached dependency requires a restart while preserving the drawing checkpoint.
Inert actual-function fixtures cover timestamp/size changes and packaged no-op.
Two existing importer instrumentation fixtures bind the new module by an absolute
module URL, retaining all their prior assertions. No app was started.
