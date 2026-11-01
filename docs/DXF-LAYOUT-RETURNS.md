# Conditional DXF layout return observations

`analyzeDXFLayoutReturns(source, limits?)` is a separate explicit read-only API.
It builds one fresh eight-profile AC1018 index with both contextual association
roles defined in DXF-LAYOUT-LINKS.md and DXF-LAYOUT-BLOCK-ASSOCIATIONS.md. No new
profile or field role is introduced. The nested index retains format
LinecraftDXFLayoutBlockReferenceIndex/1. Existing public APIs keep their original
outputs, context rules and diagnostic order. Ordinary import/export is unchanged.

The new result fields are exactly format, index, observations, links,
associations, returns, graphValidation, graphAdmission, diagnostics,
diagnosticCount and diagnosticsTruncated. format is LinecraftDXFLayoutReturns/1;
graphValidation is partial-layout-returns-only; graphAdmission is always blocked.
Base graph observations use the single fresh identity map. No caller-owned
capture, index or prior analysis is accepted or reused.

## Directional observations

links contains one row per declared TABLES/BLOCK_RECORD; associations contains one
per declared OBJECTS/LAYOUT. Both retain `{record,entry,status,targetRecord}` and
their previously defined status rules, in record order. All interpreted fields
count before lexical/target selection; equal repeated fields stay multiple.
Ambiguity precedes target type. Missing association is unobserved-association;
zero remains null-unverified, never a proved nullable schema rule.

Only current interpreted AcDbBlockTableRecord340 and AcDbLayout330 fields supply
these two directions. Root owner330, reactor330, AcDbPlotSettings330, control
groups, XDATA and irreversible opaque tails retain their separate roles. TABLE
and wrong-section/unknown records remain opaque. Target typing is a declared
profile observation, not a complete subclass, payload or membership validation.

## Conditional return rows

Return one returns row per links row, in that same order:
`{record,link,association,status,targetRecord}`. record is the source BLOCK_RECORD
index; link is its zero-based links-row index. association is the zero-based
associations-row index for the link's observed-layout-target, otherwise null.
This association index remains available even if starting identity or the second
direction is ineligible. It does not itself establish a return comparison.

Default status is unverified-return with targetRecord null. Compare only when:

1. The source BLOCK_RECORD has an interpreted identity observation with status
   identity, meaning valid, nonzero and unique in this scoped map.
2. Its directional link status is observed-layout-target.
3. That LAYOUT's directional association status is observed-block-record-target.

These conditions require both directions to contain exactly one interpreted,
valid, nonzero field with one uniquely observed, correctly typed target.
If eligible, targetRecord is the second direction's observed target record.
Equal source and target record indices produce observed-return-to-source;
different indices produce observed-return-to-other. No handle passes through
Number, and no name-based or model/paper inference substitutes for identity.

Any missing/invalid/zero/duplicate source identity, or absent/multiple/invalid/
zero/unobserved/ambiguous/wrong-type directional association, leaves the return
unverified. Directional rows and their findings remain intact. No absent field,
target or source identity is repaired or synthesized. Comparison concerns only
two available links, not graph validity, ownership or universal reciprocity.

## Findings and resource bounds

Diagnostics retain base graph findings first, then all BLOCK_RECORD link-row
findings in links order, then all LAYOUT association-row findings in associations
order. Their existing codes and locations are unchanged. Missing associations
add no required-field finding. Return rows add no diagnostic, including a
different return record or an unverified return. This is not a required-pair rule.

Retain first128 combined diagnostics with full count and exact truncation flag;
retain every directional/return row and observation within capture limits.
Use bounded linear passes and record-index maps; no per-row full-array search,
repeated source parses, recursive traversal or expanded duplicate-target lists.
No caller-supplied counts allocate output. Diagnostics contain static codes and
numeric source locations only, never arbitrary source values or private payload.
Existing4MiB UTF8/65536pair/4096section and depth64 tightening-only limits apply.

## Evidence and gates

AutoCAD2005 DXF Reference, February2004, printed39-40/PDF45-46 defines the
BLOCK_RECORD340 association; printed140-142/PDF146-148 defines the LAYOUT
contexts and AcDbLayout330 association. Later Autodesk ObjectARX Layout Objects
guidance makes the reverse association conditional on the block representing a
layout. This bounds inference; it does not add later-version schema authority.
The conditional comparison is an explicit Linecraft observation policy, not a
claim that every AC1018 BLOCK_RECORD requires a LAYOUT or reciprocal pair.

Native persistence, old-reader refusal, combined resource budgets, unsafe-operation
rollback and recoverable originals in DXF-SOURCE-CUSTODY.md remain required.
No raw-source export fallback, native custody, editing/remapping/export authority,
names, model/paper classification, dictionary integrity, geometry/plotting changes
or application/native/client/daily-use qualification follows.
