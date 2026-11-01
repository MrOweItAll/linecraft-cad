# Read-only DXF block-member observations

`analyzeDXFBlockMembers(source, limits?)` builds a fresh seven-profile index:
the six block-container profiles plus exact AC1018/BLOCKS/LINE. LINE uses the
existing preamble5 identity/root330 owner and AcDbEntity/AcDbLine context rules,
including controls, reactors, extension dictionaries, XDATA and irreversible
unknown-subclass opacity. Geometry, names, subclass completeness and other body
entity profiles remain uninterpreted. Earlier APIs retain their profiles/output.

The result has exactly format, index, observations, blocks, owners, members,
graphValidation, graphAdmission, diagnostics, diagnosticCount and
diagnosticsTruncated. format is LinecraftDXFBlockMembers/1, index format is
LinecraftDXFBlockMemberReferenceIndex/1, graphValidation is
partial-block-members-only and graphAdmission is always blocked. Block spans and
boundary owners retain the shapes in DXF-BLOCK-CONTAINERS.md. They are recomputed
against the enlarged identity map, never copied from an older public analysis.
A newly recognized LINE identity collision must invalidate apparently unique
boundary matches in this new API; older APIs continue observing their smaller set.
Capture/index refusal precedes existing block structural refusal. No caller-owned
capture/index/analysis object is authoritative input.

## Member observations

Return one members row per interpreted BLOCKS/LINE in record order:
`{record,block,entry,ownerStatus,targetRecord,agreement}`. record and block are
zero-based index-record and blocks-row indices; block is null outside a span.
Physical membership is based on the containing section-local BLOCK/ENDBLK span,
not names or owner values. Only this LINE profile is promoted. INSERT and other
unknown bodies remain ordered opaque records. Repeated/consecutive spans reset
membership; absent/unknown versions and other sections do not activate this slice.

Recognized preamble owner-backlink fields alone determine owner cardinality.
Missing/multiple fields produce missing-owner/multiple-owners and null entry/target;
multiple equal fields remain multiple. A single field retains its observation entry
and invalid-lexeme, null-unverified, unobserved-target or ambiguous-target status.
Only a unique observed BLOCK_RECORD profile gives observed-block-record-target;
other observed profiles give wrong-target-type and retain their targetRecord.
Ambiguity precedes target type, including identities newly observed in this API.
No zero substitution, name resolution, identity repair or target guessing occurs.

agreement is outside-block for uncontained LINEs, independently of their owner
status. Inside a span it is unverified-owners unless both the member owner is
observed-block-record-target and the recomputed block row has
observed-same-block-record-owner. If both qualify, equal targetRecord indices give
observed-boundary-owner-agreement; different indices give
different-block-record-owner. Never select one of disagreeing boundary owners.
The member targetRecord remains its own observed target even outside a span or
on mismatch. Missing/invalid/duplicate member or endpoint identities retain graph
findings but do not erase an otherwise independently scoped owner observation.
Missing target identity cannot produce a positive target; all graph admission stays
blocked. TABLE membership, full body ownership, cycles and payload remain unvalidated.

## Diagnostic order and bounds

First retain complete inherited block-analysis findings (base graph, boundary
owners, then span mismatch). Append member findings in record order: first
DXF_BLOCK_MEMBER_OUTSIDE at record start when outside; then
DXF_BLOCK_MEMBER_OWNER_MISSING or DXF_BLOCK_MEMBER_OWNER_MULTIPLE at record start,
or DXF_BLOCK_MEMBER_OWNER_TARGET_TYPE at the single owner field. Finally append
DXF_BLOCK_MEMBER_OWNER_MISMATCH at the owner field only for an eligible differing
member target. Lexical/null/unobserved/ambiguous states and unverified agreement
add no duplicate findings. A disagreeing boundary span produces its existing
single span mismatch, not one new mismatch for every body record.

Use static codes and numeric source pair/line/record only. Diagnostics must never
include raw handles, names, geometry or private text. Retain first128 combined
findings with full count and exact truncation flag; retain all member/boundary/span
rows and observations within existing capture limits. Capture4MiB UTF8/65536pairs/
4096sections and index depth64 limits remain tightening-only. Use linear passes,
count/first-entry maps and an ordered span cursor; no per-member full span scan,
recursive traversal, expanded per-edge target lists or allocation from group70.

## Evidence and limits

Supplied AutoCAD2005 DXF Reference February2004: printed58/PDF64 says BLOCKS entity
formats correspond to ENTITIES; printed62-63/PDF68-69 defines entity identity5,
root330 ownership by BLOCK_RECORD and control contexts; printed91/PDF97 defines
LINE AcDbLine and incorporates common entity fields. Preceding LEADER fields on
that page are not LINE fields. Boundary/member owner agreement is a limited
consistency inference, not complete database certification. The existing ordinary
LINE geometry reader is unchanged; this API observes references only.

Native persistence, old-reader refusal, combined budgets, operation rollback and
recoverable originals remain required by DXF-SOURCE-CUSTODY.md. No raw-source
export fallback, remapping, native custody, editing/import/export integration,
AutoCAD/application/client/installed/daily-use qualification follows.
