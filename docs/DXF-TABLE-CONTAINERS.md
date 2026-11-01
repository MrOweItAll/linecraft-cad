# Read-only DXF table-container observations

Status: bounded explicit AC1018 inspection; complete graph admission stays
blocked. All previous APIs retain their outputs and admission behavior.

`analyzeDXFTableContainers(source, limits?)` builds a fresh opt-in common TABLE
header index atop the four owner-index profiles. The new header profile is
AC1018/TABLES/TABLE, with preamble5 identity, generic preamble330 owner, and
AcDbSymbolTable subclass. It does not validate the content schema of unknown
table kinds. DIMSTYLE entry identity remains105; a TABLE header is a distinct
record from a DIMSTYLE entry. Raw text and canonical handle policy are unchanged.
The new TABLE header profile grants only identity, owner-backlink and
extension-dictionary roles. Reactor and XDATA handle encodings in TABLE headers
remain unresolved; shared context grammar/pointers alone do not grant them target
semantics. Existing non-TABLE profiles retain their previously defined roles.

Output fields are exactly format, index, observations, tables, memberships,
graphValidation, graphAdmission, diagnostics, diagnosticCount and
diagnosticsTruncated. format is LinecraftDXFTableContainers/1; the nested index
format is LinecraftDXFTableReferenceIndex/1. The nested index otherwise retains
the existing record/entry shapes. graphValidation is partial-table-containers-only;
graphAdmission is always blocked. observations use the existing graph rules over
all five known profiles. No caller-created index is authoritative input.

## Structural containers and names

Only exact AC1018 TABLES sections activate container interpretation. TABLE starts
and ENDTAB ends one nonnested, section-local occurrence. Other versions/sections
remain captured without container interpretation. Group70 is never used to size,
terminate, count or allocate containers/members. Repeated sections and table
names remain separate occurrences; no table-name uniqueness is inferred.

Each tables row is `{section,tableRecord,endRecord,namePair,nameCount,kind}`.
Indices are zero-based capture section, index record, or capture pair indices.
Only interpreted preamble2 outside102/XDATA and before root100 counts as a name.
namePair retains the first occurrence (null if absent); nameCount records every
qualifying occurrence, so duplicate names are never first/last-wins authority.
Raw name spelling remains recoverable from capture. Exactly one trimmed,
case-sensitive uppercase BLOCK_RECORD name gives kind block-record. The eight
other standard names APPID, DIMSTYLE, LAYER, LTYPE, STYLE, UCS, VIEW and VPORT give
other-standard. Missing/empty/duplicate/unfamiliar names give unresolved.
Nested/private, subclass and opaque-tail2 cannot name a container.

Nested TABLE, stray ENDTAB and an open TABLE at its section's ENDSEC atomically
throw DXFTableContainerError with DXF_TABLE_STRUCTURE. Its one bounded diagnostic
uses a static message and numeric one-based source pair/line only. No partial
analysis is returned. This is explicit-API-only conservative structural admission;
ordinary read/capture and older analyzers retain their prior behavior. Existing
capture/index grammar errors and tightening-only limits also remain in force.

A recognized closing ENDTAB is a structural marker, not a database identity.
Only this API excludes those marker records from graph missing-identity/unknown-
record findings. Any handle-encoded marker payload still remains unresolved and
is diagnosed; it cannot supply targets. Unknown other records remain unresolved.

## BLOCK_RECORD membership and owner observations

One memberships row per AC1018/TABLES/BLOCK_RECORD is returned in record order:
`{record,table,membership,entry,ownerStatus,targetRecord}`. table is the containing
tables-row index or null. membership is observed-member under block-record,
wrong-table-kind under other-standard, unresolved-table-kind under unresolved,
or outside-table. Membership is a structural observation, not full schema validity.

Only recognized BLOCK_RECORD preamble owner-backlink330 fields count. Missing
owner gives missing-owner, multiple fields give multiple-owners (including equal
values); entry and targetRecord are null in both cases. Exactly one field sets
entry to its graph observation index. invalid-lexeme, null-unverified,
unobserved-target and ambiguous-target carry through with null targetRecord.
No repair, zero substitution or guessed target is performed.

For exactly one observed target, retain targetRecord and then classify:
- Target profile other than the common TABLE header: wrong-target-type.
- TABLE target while structurally outside a container: uncontained-table-target.
- TABLE target different from the physical container header: different-container-owner.
- Same TABLE header but non-block-record container kind: unverified-table-kind.
- Same TABLE header and observed-member: observed-container-owner-match.

Ambiguity across all observed identities precedes these checks, including mixed
TABLE/LINE/BLOCK_RECORD collisions. Missing, zero or malformed TABLE identity
cannot produce a positive owner result. TABLE's own owner, body payload,
subclass completeness, layout, names, reciprocal links and cycles remain unvalidated.
Unknown table content is not promoted by the common header profile. This API
does not add the separate LINE owner-type rows from analyzeDXFOwnerTargets.

## Diagnostic order and resource bounds

Keep graph findings first. Append DXF_TABLE_KIND_UNRESOLVED once per unresolved
container in table order. Then, for each membership row, append its structural
finding if needed: DXF_TABLE_MEMBER_OUTSIDE, DXF_TABLE_MEMBER_KIND or
DXF_TABLE_MEMBER_UNRESOLVED. Append owner findings only for missing/multiple/
wrong-target-type/different-container-owner: DXF_TABLE_OWNER_MISSING,
DXF_TABLE_OWNER_MULTIPLE, DXF_TABLE_OWNER_TARGET_TYPE or DXF_TABLE_OWNER_MISMATCH.
Other owner states already have graph or membership findings and are not duplicated.

All successful-result diagnostics use `{code,source}` with static code and numeric
`{pair,line,record}`. Header/structural/missing/multiple findings use record start;
wrong-target-type and different-container-owner use the owner field. The global
incomplete-graph source remains null. The combined cap is128, full count includes
omitted findings, and diagnosticsTruncated reflects count greater than retained
length. Tables, memberships and observations remain complete within capture limits.

Work uses bounded linear passes, flat container state, counted identities/owner
fields and one name count/first-pair per header. No traversal, recursive nesting,
per-edge target-list expansion, or allocation from group70. Existing4MiB/65536pair/
4096section capture limits and depth64 index limits remain tightening-only.

## Primary evidence and limits

Supplied AutoCAD2005 DXF reference, February2004: printed36/PDF42 lists standard
table names, the TABLE/ENDTAB envelope and warns against reading by group70;
printed37/PDF43 defines the common TABLE header; printed38/PDF44 defines table
entry identity/owner fields; printed39-40/PDF45-46 defines BLOCK_RECORD;
printed167/PDF173 gives an explicit ENDTAB example. Printed185/PDF191 describes
symbol tables as owners of their elements. Combining that ownership description
with the generic BLOCK_RECORD owner field and physical container supports the
limited container-owner consistency inference; it is not a direct complete
BLOCK_RECORD-to-TABLE schema certification.
The official [Autodesk symbol-table guidance](https://help.autodesk.com/cloudhelp/2017/ENU/AutoCAD-DXF/files/GUID-5AB9300F-F0AC-4ADE-89EA-A9D1D152D8B8.htm)
corroborates ENDTAB and the group70 limitation. No later-version profile is enabled.

Native custody, old-reader refusal, combined resource budgets, unsafe-operation
rollback and recoverable originals remain gated by DXF-SOURCE-CUSTODY.md. There
is no native/edit/export integration, remapping, raw-source fallback, or new
AutoCAD/application/client/daily-use qualification.
