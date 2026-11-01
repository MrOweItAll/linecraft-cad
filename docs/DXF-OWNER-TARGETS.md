# Scoped DXF owner-target observations

Status: explicit read-only AC1018 slice. Full graph admission always remains
blocked. This extends the evidence in DXF-GRAPH-ADMISSION.md without changing
indexDXFReferences or analyzeDXFGraph, including their opaque BLOCK_RECORD behavior.

`analyzeDXFOwnerTargets(source, limits?)` builds a fresh contextual index with one
additional exact profile: AC1018/TABLES/BLOCK_RECORD. It reuses the existing graph
observation rules and adds one owner observation for each AC1018/ENTITIES/LINE.
The existing three profiles retain their contextual meanings. No caller-owned
index/analysis is accepted. Ordinary read/capture/import and writer behavior stays
unchanged. Limits and atomic capture/index refusals remain unchanged.

The returned fields are exactly `format`, `index`, `observations`, `owners`,
`graphValidation`, `graphAdmission`, `diagnostics`, `diagnosticCount`, and
`diagnosticsTruncated`. format is `LinecraftDXFOwnerTargets/1`; graphValidation is
`partial-owner-types-only`; graphAdmission is always `blocked`.

The nested index has format `LinecraftDXFOwnerReferenceIndex/1`. Its other fields
and record/entry shapes follow DXF-REFERENCE-INDEX.md, with BLOCK_RECORD added to
the profile set. This distinct format avoids claiming that the old three-profile
index contract includes the new profile. BLOCK_RECORD preamble5 is identity and
preamble330 is a generic owner-backlink. Its recognized subclasses are
AcDbSymbolTableRecord and AcDbBlockTableRecord. Its subclass340 LAYOUT pointer
remains an unresolved role/encoding observation; no layout linkage is validated.
Unknown subclasses enter the same irreversible opaque-tail behavior as existing
profiles. Nested/private fields never supply identity or a LINE owner field.

`observations` follows the graph-analysis observation shape and status rules,
but uses all four known profiles in this fresh augmented index. Duplicate
identities are counted across types, sections and occurrences before any owner
type check. Unknown-profile identities never supply targets. Raw source/handles
remain exact; canonical strings retain full64-bit precision without Number.

## LINE owner rows

Each row is `{record,entry,status,targetRecord}`. Record and entry are zero-based
indices in the returned index/observations. Row order follows record order.
Only owner-backlink entries in AC1018/ENTITIES/LINE count; reactor330,
subclass/opaque330, XDATA1005 and fields from other sections/types do not.

- No recognized owner: `missing-owner`, entry and targetRecord null.
- More than one recognized owner, even identical values: `multiple-owners`,
  entry and targetRecord null. Never select the first or last as authoritative.
- Exactly one: entry points to its observation. `invalid-lexeme`,
  `null-unverified`, `unobserved-target` or `ambiguous-target` carries through,
  with null targetRecord. Zero is not silently accepted or replaced.
- Exactly one observed target of profile AC1018/TABLES/BLOCK_RECORD:
  `observed-block-record-target`, with its targetRecord.
- Exactly one observed target of another known profile: `wrong-target-type`,
  with its targetRecord. Ambiguity takes precedence over type even when one
  candidate is a BLOCK_RECORD and another is a LINE with the same canonical key.

A type observation concerns the declared known record profile and preamble
identity only. It does not validate complete subclass chains, TABLE membership,
required payload, block names, reciprocal ownership, layout/space consistency,
cycles or source LINE validity. An opaque target tail remains opaque even when
its preamble identity can be observed. Full graph admission stays blocked and
unknown dependencies still prevent future unsafe operations. Missing means no
recognized owner field in this scoped index, not proof about hidden payload.
BLOCK_RECORD's own330 has no newly asserted target type; neither reactors nor
extension dictionaries nor XDATA are subjected to the LINE owner-type rule.

## Diagnostics and bounds

The existing graph diagnostics are retained first, in their original order.
Then append one finding per missing/multiple/wrong-type owner row, in row order:
DXF_OWNER_MISSING, DXF_OWNER_MULTIPLE or DXF_OWNER_TARGET_TYPE. Other owner states
already have their corresponding graph diagnostic and are not duplicated.
Each finding has the existing `{code,source}` shape with static code and numeric
locations only. Missing/multiple uses the record-start pair; wrong-type uses the
owner-field pair. Pair/line are one-based and record is zero-based. No names,
handles, source snippets, paths or application payload enter diagnostics.
The combined cap remains128; diagnosticCount counts all graph and owner findings,
and diagnosticsTruncated is true exactly when the count exceeds retained length.
Observations and owner rows remain complete within the capture bounds.

Collection and owner checking use bounded linear passes and per-record count/
first-entry summaries. No repeated target arrays, chain traversal or recursion.
The new BLOCK_RECORD grammar can refuse this explicit API where both old APIs
continue to retain an opaque record. Original source remains recoverable through
captureDXFSource. No import rejection policy is changed.

## Evidence and remaining gates

The supplied AutoCAD2005 DXF reference, February2004, printed38/PDF44 defines
symbol-table-entry5 identity,330 generic owner and AcDbSymbolTableRecord.
Printed39/PDF45 defines BLOCK_RECORD's AcDbBlockTableRecord marker; printed40/
PDF46 continues with block name2 and associated LAYOUT340. Printed62-63/PDF68-69
distinguishes entity control groups from its main330 owner BLOCK_RECORD field,
which is marked not omitted. These pages do not establish a specific target type
for BLOCK_RECORD's own330 or blanket zero/null validity. Cardinality refusal is
an explicit conservative Linecraft admission policy grounded in that singular
owner field, not complete DXF schema validation. Unknown versions remain unknown.

Independent literal reduced fixtures establish this source API only. Native
persistence, old-reader refusal, combined resource budgets, unsafe-operation
rollback and recoverable-original gates remain required by DXF-SOURCE-CUSTODY.md.
No remapping, editing, export fallback, application/native/client or daily-use
qualification follows from owner type observations.
