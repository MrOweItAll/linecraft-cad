# Read-only DXF layout-link observations

`analyzeDXFLayoutLinks(source, limits?)` builds a fresh eight-profile index: the
seven block-member profiles plus exact AC1018/OBJECTS/LAYOUT. LAYOUT recognizes
AcDbPlotSettings and AcDbLayout subclasses and existing identity5, generic root
owner330, reactor/extension/XDATA contexts. No TABLE header profile is added.
All previous APIs retain their outputs, profiles and admission behavior.

Only in this API, an interpreted BLOCK_RECORD340 has role layout-association when
its current subclass is exactly AcDbBlockTableRecord, outside102 controls/XDATA
and before irreversible opaque payload. Encoding remains hard-pointer; role comes
from the field context, not encoding alone. Root340, AcDbSymbolTableRecord340,
control-group340 and opaque-tail340 stay unresolved. A later recognized but wrong
subclass stops association interpretation; a later known subclass cannot undo an
unknown-subclass opaque tail.340 in XDATA is still an index namespace refusal.

LAYOUT preamble330 keeps generic owner-backlink meaning. Its reactor330 remains
reactor.330 under AcDbPlotSettings or AcDbLayout stays unresolved, including zero;
it gains no owner or association meaning in this slice. Standalone PLOTSETTINGS,
wrong-section LAYOUT and other unknown records remain opaque. No plotting values,
names, layout ordering, model/paper classification or dictionary integrity is checked.

## Output and observations

Output fields are exactly format, index, observations, links, graphValidation,
graphAdmission, diagnostics, diagnosticCount and diagnosticsTruncated. format is
LinecraftDXFLayoutLinks/1; nested index format is LinecraftDXFLayoutReferenceIndex/1.
Nested record/entry shapes are unchanged. graphValidation is partial-layout-links-only;
graphAdmission is always blocked. All targets derive from a fresh enlarged map,
including new LAYOUT identity collisions; no caller-owned prior result is input.

Return one links row per recognized AC1018/TABLES/BLOCK_RECORD in record order:
`{record,entry,status,targetRecord}`. Missing interpreted340 gives
unobserved-association with null entry/targetRecord and no required-field finding.
Multiple interpreted340 fields give multiple-associations with null entry/target,
even when values match. One field retains its observation entry and graph status:
invalid-lexeme, null-unverified, unobserved-target or ambiguous-target. For a unique
observed target, observed-layout-target means declared OBJECTS/LAYOUT profile;
other profiles give wrong-target-type. Retain that unique targetRecord in either
case. Ambiguity precedes type; zero is never accepted as a proved nullable link.
No target identity, null/default or missing association is repaired or guessed.

These are declared-profile observations: missing/invalid/duplicate source identity
retains graph findings but does not erase otherwise scoped association data.
Target identity must exist uniquely. LAYOUT subclass completeness and reciprocal
references remain unvalidated. Opaque handle observations remain unresolved and
diagnosed; other payload remains captured. Admission is always blocked.

This API uses base graph analysis only. It does not run block/table structural,
boundary-owner or membership analyses. Index-admitted nested/stray/unclosed BLOCK
markers remain observable without block-container errors. All version/context/capture
admission and tightening-only limits remain; unknown versions add no link semantics.

## Diagnostics and bounds

Keep base graph findings first. Append DXF_LAYOUT_LINK_MULTIPLE at record start
for multiple associations, or DXF_LAYOUT_LINK_TARGET_TYPE at the single340 field
for wrong target type, in links-row order. Missing association adds no finding.
Existing lexical/null/unobserved/ambiguous graph findings are not duplicated.
Success diagnostics use static code and numeric `{pair,line,record}` source only;
the global incomplete-graph source is null. Never expose arbitrary raw values,
names or private source text in diagnostics or refusal messages.

Retain first128 combined diagnostics with full count and exact truncation flag;
keep links/observations complete within capture limits. Use counted first-entry
maps and linear passes; no recursive traversal, expanded per-edge target lists,
name lookup or allocation from file counts. Existing4MiB UTF8/65536pair/4096section
capture and depth64 context limits remain tightening-only.

## Reference and limitations

Supplied AutoCAD2005 DXF Reference February2004: printed39-40/PDF45-46 defines
AcDbBlockTableRecord340 as a hard pointer to associated LAYOUT; printed126-127/
PDF132-133 defines common object identity/owner/control fields; printed140/PDF146
separates LAYOUT reactor/root owners and AcDbPlotSettings/AcDbLayout; printed142/
PDF148 identifies AcDbLayout330 as the associated paper-space block table record.
The latter is not a root-owner backlink and remains unresolved here. These fields
do not establish a null/default rule or require340 on every BLOCK_RECORD.
Later Autodesk Layout Objects guidance describes conditional reciprocal association,
including model space; it does not extend this AC1018 slice to universal reciprocity.

Full graph validity, native persistence, old-reader refusal, combined budgets,
unsafe-operation rollback and recoverable originals remain gated by
DXF-SOURCE-CUSTODY.md. No raw-source export fallback, native custody, editing,
remapping, plotting/geometry changes, import/export integration or new application,
AutoCAD/client/installed/daily-use qualification follows.
