# Read-only LAYOUT block-record association observations

`analyzeDXFLayoutBlockAssociations(source, limits?)` is a separate opt-in API.
It builds the same eight exact AC1018 profiles as analyzeDXFLayoutLinks, with a
fresh identity map and an additional context-specific role. All previous public
APIs, including analyzeDXFLayoutLinks, retain their shapes and semantics.

Only an interpreted OBJECTS/LAYOUT330 in the current AcDbLayout subclass,
outside102 controls and XDATA and before irreversible opaque payload, has role
block-record-association. Its encoding is soft-pointer, not ownership. Root330
remains owner-backlink and direct root ACAD_REACTORS330 remains reactor.
AcDbPlotSettings330, nested controls, wrong subclasses and opaque tails cannot
supply this association. XDATA330 still refuses at the namespace boundary.
Unknown subclasses permanently end interpretation; a later known marker cannot
restore authority. A known wrong subclass can stop and a later AcDbLayout can
resume scoped meaning. Context marker strings are cached once per marker.

The existing BLOCK_RECORD340 layout-association role is retained in the new
index, but this API applies only base graph analysis and LAYOUT330 target typing.
It does not run the beta29 link-row, block-container, membership or TABLE passes.
TABLE, standalone PLOTSETTINGS and wrong-section records remain opaque. Neither
direction is compared with the other. No name, model/paper classification,
plotting value, viewport/UCS link, dictionary integrity or subclass completeness
is validated.

## Output contract

Output fields are exactly format, index, observations, associations,
graphValidation, graphAdmission, diagnostics, diagnosticCount and
diagnosticsTruncated. format is LinecraftDXFLayoutBlockAssociations/1; index
format is LinecraftDXFLayoutBlockReferenceIndex/1. Existing record, entry and
observation shapes are unchanged. graphValidation is
partial-layout-block-associations-only; graphAdmission is always blocked.

Return one associations row per recognized OBJECTS/LAYOUT in record order:
`{record,entry,status,targetRecord}`. Missing interpreted330 produces
unobserved-association with null entry/targetRecord and no required-field finding.
Count every interpreted field before lexical or target selection. More than one
produces multiple-associations with null entry/targetRecord, including identical
values or malformed fields. One field retains its entry and graph status:
invalid-lexeme, null-unverified, unobserved-target or ambiguous-target. For a
unique target, observed-block-record-target means declared TABLES/BLOCK_RECORD;
any other profile produces wrong-target-type. Retain the unique targetRecord.
Ambiguity precedes type; zero never establishes a nullable schema rule.

Missing, invalid or duplicate source identities retain graph findings without
erasing otherwise scoped association observations. A target needs a unique
valid identity. Full precision hex strings remain strings, never JS Numbers.
No repair, identity synthesis, required association, reciprocal rule or native
admission follows from these declared-profile observations.

## Diagnostics and bounds

Base graph findings come first. Append DXF_LAYOUT_BLOCK_MULTIPLE at record start
or DXF_LAYOUT_BLOCK_TARGET_TYPE at the sole330 field, in association-row order.
Do not duplicate base lexical/null/unobserved/ambiguous findings. Missing fields
add no finding. Diagnostics contain static codes and numeric pair/line/record
locations only; global incomplete-graph location is null. No arbitrary payload,
names or private text appears in diagnostics or refusal messages.

Retain the first128 combined diagnostics, full count and exact truncation flag;
retain all rows/observations within capture limits. Use linear passes and counted
first-entry maps, no repeated target lists or recursive graph traversal. Existing
decoded-original4MiB UTF8/65536pair/4096section and depth64 limits remain
tightening-only. Caller-owned captures or prior analyses are not authoritative.

## Independent evidence and remaining gates

AutoCAD2005 DXF Reference, February2004: printed8/PDF14 defines330-339 as soft
pointers; printed126-127/PDF132-133 separates common object control and owner
fields; printed140/PDF146 separates LAYOUT reactor/root330 and the two subclasses;
printed142/PDF148 places the associated paper-space block table record330 under
AcDbLayout; printed149-150/PDF155-156 places standalone PLOTSETTINGS root330 before
AcDbPlotSettings. These observations do not prove universal nullability, required
fields, model-space classification or reciprocity.

Native persistence, old-reader refusal, combined resource budgets, unsafe-operation
rollback and recoverable-original gates in DXF-SOURCE-CUSTODY.md remain required.
No raw-source export fallback, native custody, editing/remapping/export authority,
geometry/rendering migration or application/native/client/daily-use qualification
is added. This API is not integrated into ordinary import or export.
