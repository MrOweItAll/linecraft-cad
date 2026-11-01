# Contextual DXF reference observations

This is a bounded read-only index contract atop DXF-SOURCE-CUSTODY.md. It does not
validate a drawing graph, resolve targets, authorize edits or enable native/export
custody. The ordinary reader, importer and writer retain their existing behavior.

## API and profiles

`indexDXFReferences(source, limits?)` obtains a fresh capture internally. The second
argument uses exactly captureDXFSource's tightening-only byte/pair/section limits.
Caller-created or mutated capture objects are not accepted as authoritative input.
The result has exactly these fields:

- `format: 'LinecraftDXFReferenceIndex/1'`, `capture`, and `inputVersion` (the exact
  declared version, or null when absent).
- `records`: `{section,type,startPair,endPair,profile}`. `section` is the capture
  section index; pair endpoints are inclusive. A record begins at a group0 within
  a non-HEADER section and ends before the next record or ENDSEC. Section-level
  fields without a record remain in capture but are not record observations.
- `entries`: `{pair,record,code,raw,encoding,role,contextPair,appidPair}`. Pair and
  record indices are zero-based. `raw` is the exact original value string. There
  is no numeric handle conversion, normalized lookup key or assigned target.
- `graphValidation: 'not-performed'`.

Only the exact declared AC1018 version enables these profiles:
`AC1018/ENTITIES/LINE`, `AC1018/TABLES/DIMSTYLE`, and `AC1018/OBJECTS/XRECORD`.
Missing or other versions, wrong sections and unknown record types have null
profile and unresolved roles. A familiar subclass marker cannot promote them.
Repeated sections and records remain separate observations.

Entries identify numeric encodings separately from field roles: 5/105 are handle
encodings; 320–329 arbitrary handles; 330–339 soft pointers; 340–349 hard pointers;
350–359 soft owners; 360–369 hard owners; 390–399 hard pointers; 1005 soft-pointer
encoding. The modern 480–481 range is only `unverified-range` here. Other codes,
including handle-looking1000 text, produce no entry. Known-profile DIMSTYLE5 is
obsolete DIMBLK name data and produces no entry, even when hexadecimal-looking.
An encoding hint outside verified context always has role `unresolved`.

## Context rules

Preamble means before the first root100 subclass marker, outside102 controls and
XDATA. In a recognized profile, preamble5 is identity except DIMSTYLE, which uses
105. Preamble330 has owner-backlink role. These labels identify field context;
they do not establish that a value is a valid or unique handle.

Only direct standard102 blocks in the recognized preamble assign special roles:
330 under `{ACAD_REACTORS` is reactor; 360 under `{ACAD_XDICTIONARY` is extension
dictionary. A recognized block nested inside an unknown block remains unresolved.
Nested custom102 controls are retained and balanced. Code1001 inside102 cannot
open XDATA, and1002 cannot close a102 control.

For LINE, recognized subclasses are AcDbEntity and AcDbLine; for DIMSTYLE they are
AcDbSymbolTableRecord and AcDbDimStyleTableRecord. Subclass fields have unresolved
roles except recognized XDATA. An unknown root100 enters an irreversible opaque
tail for that record. XRECORD enters an opaque tail at its first root100, including
AcDbXrecord; later100/102/1001 values cannot reopen trusted interpretation. Opaque
records/tails emit encoding hints without parsing their private control grammar.

In a recognized nonopaque record outside102, group1001 starts an APPID namespace.
It must be nonempty and not repeat an exactly equal trimmed APPID in that record.
Its1002 braces must balance before another APPID or the record end. Group1005 in
that namespace has xdata-handle role; group1000 remains ordinary text. Once XDATA
starts, non-XDATA fields or crossing102/100 boundaries are refused by this index.
Comments999 remain allowed. This is conservative index admission, not a new DXF
import rejection policy or a claim of complete XDATA validation.

`contextPair` points to the nearest interpreted enclosing102 opener, otherwise the
current interpreted100 subclass marker, otherwise null. Unknown profiles have null
pointers. Opaque tails retain their activating100 pointer; later private100/102
fields do not replace it. XDATA1002 braces do not change it. `appidPair`
points to a recognized active1001; otherwise it is null. Context pointers avoid
duplicating arbitrarily deep paths in every entry. No reference resolution occurs.

## Refusal and boundedness

Malformed recognized controls, empty/duplicate APPID names, unbalanced1002 or
crossed namespaces produce DXFReferenceIndexError with DXF_INDEX_CONTEXT. Multiple
preamble identity fields in one recognized record use DXF_INDEX_IDENTITY. Nesting
above64 in either102 or1002 uses DXF_INDEX_DEPTH. Refusal is atomic: no partial
index is returned. Diagnostics contain static messages and numeric source line/
one-based pair locations, never raw source, names, handles or path excerpts.
Capture's existing parsing/limit errors remain unchanged.

Unknown profiles and opaque tails do not impose this new context grammar. Their
unbalanced-looking private payload remains capturable and indexable as unresolved
encoding hints. Original input remains recoverable with captureDXFSource even
when the contextual index refuses it. Ordinary read/import behavior is unchanged.

Every pair emits at most one entry; record and entry counts cannot exceed admitted
capture pairs. Depth is bounded separately at64. Input limits are not total-memory
or latency guarantees. There is no source I/O, file-following, editor mutation,
native persistence or export hookup.

Raw handle spelling, including leading zeros, case, zero and malformed tokens,
is retained. Handle syntax, canonical equality, duplicate identities across
records, forward/dangling targets, ownership cycles and version-wide graph validity
remain unvalidated. Do not call a target dangling merely because this small index
cannot identify its record. Graph admission and remapping need their own frozen
fixtures before any editing or faithful-export claim.

## Independent reference and acceptance

The supplied 2005 reference defines common symbol identities on printed38/PDF44,
DIMSTYLE's obsolete code5 on printed41/PDF47, and entity preamble/control fields on
printed62–63/PDF68–69. XRECORD's application-defined payload is printed160/PDF166;
handles, subclasses and XDATA are printed184–190/PDF190–196. The 480–481 range is
not promoted to a verified AC1018 role. No later-version coverage is inferred.

Acceptance uses literal independent LINE/DIMSTYLE/XRECORD tag sequences, exact
pair/context/APPID indices, hexadecimal-looking names and text negative controls,
unknown profiles/subclasses, opaque payloads, malformed-context refusal, depth
boundaries and unchanged ordinary geometry. Internal source results establish
none of AutoCAD, native application, client-drawing or daily-use qualification.
