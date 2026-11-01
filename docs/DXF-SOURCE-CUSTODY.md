# Ordered DXF source custody contract

Status: bounded capture contract; native custody, reference editing and export
acceptance remain separate, unimplemented capabilities. This contract extends
the incremental database decision in DXF-DATABASE-ARCHITECTURE.md.

## Immediate slice: decoded source capture

`captureDXFSource(source, limits?)` accepts the same ASCII section/version envelope
as `readDXF`, with additional capture-only resource limits. It returns:

- `format: 'LinecraftDXFSourceCapture/1'` and the exact original `source` string.
- `bomLength`: 1 for an initial U+FEFF, otherwise 0.
- Ordered `pairs`, each `{code,line,start,valueStart,valueEnd,end}`. `code` is
  the parsed group number; `line` is its one-based logical transport-row number.
  Offsets are zero-based UTF-16 indices into the original string, end-exclusive.
  `start` begins the code row; `valueStart` begins the value row; `valueEnd`
  excludes its line ending; `end` includes that ending when present. Raw code
  spelling and both transport delimiters remain available from source spans.
- Ordered `sections`, each `{name,startPair,namePair,endPair}`. These are
  zero-based pair indices for SECTION, its group2 name and ENDSEC respectively;
  endPair is inclusive. Repeated section names remain distinct occurrences.
  Comments between SECTION and its name belong within that occurrence's span.
- `eofPair`, the zero-based EOF pair index, and `trailingStart`, the original
  string offset where an admitted whitespace-only suffix starts. If no suffix
  exists, trailingStart equals source.length. Comments after EOF remain pairs.

The source string includes BOM, exact CR/LF/CRLF/CRCRLF spelling, padded numeric
codes, empty values, significant spaces, unknown tags/records, repeated HEADER
variables, unmarked section payload and trailing whitespace. No tag sorting,
numeric value conversion, handle repair or payload normalization is performed.
Existing group-number, section-envelope and strict $ACADVER admission still
apply; capture adds no payload-schema or reference-graph decoding. Source
text is explicitly decoded-string custody, not original encoding-byte custody.

Capture ceilings are 4 MiB of UTF-8-encoded input, 65,536 admitted pairs and
4,096 section occurrences. Optional maxBytes/maxPairs/maxSections may only tighten
these positive safe-integer limits. Unknown keys, accessors, symbol keys and
non-plain limit objects are rejected without invoking getters. A plain or
null-prototype object with enumerable own data properties is allowed. An omitted
field or undefined options argument uses defaults; an explicit undefined field
is invalid. Terminal whitespace
does not consume capture pairs. These limits bound this in-memory API; they do
not establish that every capture fits the native/history budgets below. The byte
ceiling bounds encoded input, not total memory. Existing ordinary-parser limits
remain in force, including its transport-row pair-count admission.

Admission errors use bounded DXFParseError diagnostics. Invalid capture options
use DXF_CAPTURE_LIMITS; byte/pair/section excess uses DXF_CAPTURE_BYTE_LIMIT,
DXF_CAPTURE_PAIR_LIMIT or DXF_CAPTURE_SECTION_LIMIT. Capture adds no raw source, spans or payload excerpts to errors or diagnostics.
Existing bounded identifier-shaped section/type names and hex-handle identities
remain allowed in shared section/version diagnostics.
No partial capture is returned after failure. The API reads no files, follows
no references, creates no editor and changes no existing document.

`readDXF` continues to return exactly `{records,header}`. Normal imports do not
allocate the capture index, attach raw source to their native output/report, or
change geometry/version/writer behavior. Returned capture objects are caller
owned; mutating them must not affect later calls or semantic parser results.

## Typed reference contract for later graph slices

Preserve raw handle spelling as text; never pass a handle through Number.
Comparison may use a separate canonical hex key. Identity is context-specific:
ordinary root5 and DIMSTYLE root105 differ from nested payload fields. Classify
reference encoding separately from semantic role and resolution state.

| Encoding/context | Required distinction |
|---|---|
| 320–329 | Arbitrary handle; no automatic remapping |
| 330–339 / 340–349 | Soft / hard pointer encoding |
| 350–359 / 360–369 | Soft / hard ownership encoding |
| 390–399 | Plot-style pointer context |
| 480–481 | Modern hard-pointer range; separately pinned version evidence |
| Entity root330 | Owner backlink, distinct from a reactor inside102 |
| ACAD_REACTORS / ACAD_XDICTIONARY | Reactor and extension-dictionary roles |
| XDATA1005 under1001 APPID | Contextual handle reference, distinct from1000 text |
| Unknown102 or XRECORD payload | Retain encoding hint; semantics unresolved |

Preserve subclass100 boundaries, nested102 groups and APPID1001/nested1002
namespaces independently. Do not rewrite every handle-looking string. Zero/null
handles, required links, duplicate identities and owner constraints are governed
by the specific schema/version. Forward references, duplicate/dangling handles,
ownership cycles and graph traversal/work budgets need explicit admission rules. An unresolved or malformed reference is retained
and diagnosed; never silently replace it with zero or invent a target.

Before enabling clone/merge/delete or identity allocation, freeze independent
literal maps for each affected role, expected unchanged opaque fields, collision
rules, owner changes and Undo/Redo restoration. Unknown dependencies block the
affected operation. Encoding-range classification alone grants no edit authority.

Reference anchors: supplied 2005 edition printed pp8–9 (group ranges), p38
(DIMSTYLE), pp62–63 (entity control groups), p160 (XRECORD), pp164–175 (ASCII
sections), and pp184–190 (handles, references, subclasses and XDATA). PDF pages
are printed+6. Modern480–481 and 64-bit handle rules require separately recorded
official supplemental references; they are not inferred from the 2005 table.

## Native persistence, version and operation gates

These are required acceptance conditions for later implementation, not current
capabilities of captureDXFSource:

1. Original source and its ordered index must survive native serialize/reopen,
   normalization, snapshots, transactions and Undo/Redo without losing section
   data or dependencies. Validate the complete envelope before adoption. Older
   readers that discard additive fields must explicitly refuse the new essential
   custody format; silently dropping it is not backward compatibility.
2. Account for JSON escaping, raw source, indexes, semantic graph and history
   together against the existing 25 MiB native and 64 MiB history ceilings.
   Reject an oversized candidate before replacing the drawing. Never truncate
   original data, silently detach custody, or weaken ordinary import limits.
3. Record input and requested output profiles separately. Unknown profiles do
   not gain coverage from syntactic ACxxxx recognition. Unchanged same-version
   preservation, semantic editing and cross-version conversion require separate
   evidence. The existing fixed AC1027 writer is not an opaque custody writer.
4. Shared UI/script mutation boundaries must preflight affected references before
   mutation. Refusal or failure must preserve native text, geometry, identity,
   source custody, selection, revision, active operation and actual Undo/Redo state.
   Dirty fingerprints, checkpoints and recovery must include essential custody. Test
   after native reopen as well as immediately after import. A post-mutation
   record() callback alone is insufficient.
5. Inspection/navigation and explicitly authorized recovery extraction may be
   allowed independently of semantic edits. Original extraction must be labeled
   as the unmodified original, not an export of the edited current drawing.
   Keep recoverable originals intact even when semantic editing is refused.
6. Ordinary export must refuse before chooser/sidecar/file writes if consistency
   cannot be established. No raw-source fallback may conceal semantic changes.
   A lossy copy requires a separate explicit choice with concrete losses; the
   ordinary Save dialog is not that choice. No such workflow is enabled here.

First capture acceptance uses independently authored literal text/spans, repeated
sections and data that the semantic projection currently drops. Later custody
acceptance must add fixed native reopen/old-reader refusal, typed-reference,
unsafe-edit rollback and recoverable-original fixtures before enabling each
operation. Internal source checks do not establish AutoCAD, native application,
client-drawing or daily-use qualification.


The beta32 source child adds explicit `validateDXFSourceCapture` in the acyclic
`dxf-source.mjs` module. It verifies exact stored capture fields against a fresh
shared parse and returns detached capture data plus declared input version.
It does not attach source custody to native documents or enable Linecraft/3.
See `DXF-CAPTURE-VALIDATOR.md` for its limits.
