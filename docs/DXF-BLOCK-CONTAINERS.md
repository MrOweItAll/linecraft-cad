# Read-only DXF block-container observations

`analyzeDXFBlockContainers(source, limits?)` builds a fresh opt-in index atop the
four owner-index profiles, adding exact AC1018/BLOCKS/BLOCK and AC1018/BLOCKS/ENDBLK.
Both boundary records have preamble5 identity and preamble330 owner-backlink;
recognized subclasses are AcDbEntity plus AcDbBlockBegin or AcDbBlockEnd,
respectively. Shared control/reactor/extension/XDATA context grammar and roles
apply. Unknown subclass tails remain irreversibly opaque. This API adds no TABLE
profile and does not interpret block names, flags, space/layout or body geometry.
Previous APIs retain their outputs and admission behavior.

Output fields are exactly format, index, observations, blocks, owners,
graphValidation, graphAdmission, diagnostics, diagnosticCount and
diagnosticsTruncated. format is LinecraftDXFBlockContainers/1; nested index format
is LinecraftDXFBlockReferenceIndex/1 with existing record/entry shapes.
graphValidation is partial-block-containers-only; graphAdmission is always blocked.
No caller-created capture, index or graph object is authoritative input.

## Boundaries and endpoint owners

Only exact AC1018 BLOCKS sections activate flat, section-local BLOCK/ENDBLK
interpretation. Each blocks row is `{section,blockRecord,endRecord,ownerStatus,
targetRecord}`. Section/record indices are zero-based. Record spans retain ordered
body records, even unknown/opaque bodies; an INSERT inside a definition is not a
nested BLOCK. Repeated sections and consecutive/empty definitions remain distinct.
Unknown versions and other sections are captured without new interpretation.
Group70 is never used as a count, terminator or allocation authority. Body records
outside a definition remain unresolved; this API does not certify all membership.

After capture/index admission, nested BLOCK, stray ENDBLK and an open BLOCK at
its own section ENDSEC throw DXFBlockContainerError with DXF_BLOCK_STRUCTURE.
The one diagnostic has static message, severity error, affectedCapability
block-containers and numeric one-based source pair/line. Failure returns no partial
analysis. Existing index grammar errors take precedence; ordinary read/capture
and earlier analyzers retain their previous admission behavior.

ENDBLK is an identity-bearing entity, not an identity-free structural terminator.
All its missing/invalid/zero/duplicate identity findings remain in base graph
analysis. Neither endpoint identity grants owner authority or validates payload.

One owners row per interpreted boundary in record order is `{record,entry,status,
targetRecord}`. Only recognized preamble owner-backlink fields count. Missing or
multiple owners give missing-owner/multiple-owners with null entry/targetRecord.
Multiple equal fields still mean multiple owners. A single owner retains its
observation entry. invalid-lexeme, null-unverified, unobserved-target and
ambiguous-target carry through, without guessed targets or zero repair.
A unique observed target with BLOCK_RECORD profile gives
observed-block-record-target; other profiles give wrong-target-type. Identity
ambiguity across all six profiles precedes type, including boundary identities.
Declared BLOCK_RECORD type does not validate its TABLE membership or payload.

A blocks row has observed-same-block-record-owner and that targetRecord only when
both owners independently have observed-block-record-target and the targetRecord
indices agree. If both qualify but differ, ownerStatus is
different-block-record-owners and targetRecord is null. Otherwise ownerStatus is
unverified-owners and targetRecord is null. Same raw or canonical spelling alone
cannot bypass ambiguity or missing target identity. These are read-only observations,
not complete graph validation, reciprocal ownership or editing authority.

## Diagnostics and bounds

Base graph findings come first, unchanged. Append endpoint findings in record
order only for missing/multiple/wrong-target-type: DXF_BLOCK_OWNER_MISSING,
DXF_BLOCK_OWNER_MULTIPLE, DXF_BLOCK_OWNER_TARGET_TYPE. Missing/multiple use record
start; wrong type uses the owner field. Lexical/null/unobserved/ambiguous states
already have graph findings and do not get duplicate endpoint findings.
Finally append DXF_BLOCK_OWNER_MISMATCH for each different-block-record-owners
span, in span order, at its ENDBLK owner field. Unverified pairs add no duplicate
finding. Success diagnostics are `{code,source}` with static code and numeric
`{pair,line,record}`; global incomplete-graph source remains null. No diagnostic
contains handles, names, xref paths or arbitrary source text.

Retain first128 combined diagnostics with full diagnosticCount and exact
truncation flag. Owners, blocks, observations and capture remain complete within
4MiB UTF8/65536pair/4096section capture and depth64 index limits. Limits remain
tightening-only. Use bounded linear passes and count/first-entry maps, no graph
traversal, recursive block nesting, per-edge expanded target lists, or count-based
allocation. There is no native/edit/import/export integration or raw-source
fallback. Native custody, old-reader refusal, combined budgets, operation rollback
and recoverable-original requirements in DXF-SOURCE-CUSTODY.md remain mandatory.

## Primary evidence

Supplied AutoCAD2005 DXF Reference, February2004: printed58/PDF64 defines nonnested
BLOCK/ENDBLK envelopes, allows contained INSERT, and lists BLOCK identity5 and
owner330; printed59/PDF65 defines AcDbEntity/AcDbBlockBegin; printed60/PDF66 lists
ENDBLK identity5/owner330 and AcDbEntity/AcDbBlockEnd. Common entity fields at
printed62-63/PDF68-69 identify root330 as owner BLOCK_RECORD and distinguish
reactor/extension contexts. Printed170/PDF176 illustrates the envelope but omits
some boundary fields; explicit field tables govern the profile. Printed185/PDF191
describes ownership of block constituents. Same boundary-owner target comparison
is a limited consistency inference, not complete block validity. Names and xref
paths remain captured text and are neither resolved nor read as external files.
No later-version, application, native, AutoCAD, client or daily-use qualification.
