# Read-only DXF graph admission observations

Status: explicit experimental analysis only. No complete graph is admitted by
this version. Native custody, editing, remapping and export remain gated by
DXF-SOURCE-CUSTODY.md; the ordinary importer and fixed writer are unchanged.

`analyzeDXFGraph(source, limits?)` builds a fresh `indexDXFReferences` from source,
never accepts a caller-mutated index, and returns:

- `format: 'LinecraftDXFGraphAnalysis/1'`, `index` (the unchanged index contract),
  `graphValidation: 'partial-observations-only'`, `graphAdmission: 'blocked'`.
- `observations`, one per index entry in identical order, each containing `entry`
  (zero-based entry index), `canonical` (string or null), `status`, `targetRecord`
  (zero-based observed record index or null), and `targetCount` (integer).
- `diagnostics`, at most 128 items, each `{code,source}`. Source is null for the
  global incomplete-coverage diagnostic, otherwise `{pair,line,record}`; pair
  and transport line are one-based, record is zero-based. No raw text, handles,
  record names, APPIDs or paths are copied into graph diagnostics.
- `diagnosticCount` counts all findings even after the first 128; boolean
  `diagnosticsTruncated` signals omitted diagnostics. Observations are complete
  within the existing capture budget, not truncated with diagnostics.

## Lexical and identity rules

Only contextual roles established by the exact AC1018 LINE, DIMSTYLE and
XRECORD profiles are checked. A checked lexeme must match 1 through 16 ASCII
hexadecimal digits, without whitespace, signs, prefixes or separators. This is
an intentionally strict analysis policy, not a claim about every AutoCAD reader's
whitespace tolerance. Canonical keys uppercase letters and remove leading zeroes
while retaining one zero. Raw index spelling and source spans remain unchanged.
No Number conversion is allowed; adjacent 64-bit values must remain distinct.

Known-profile identities have status `identity`, `duplicate-identity`,
`invalid-lexeme` or `zero-forbidden`. Zero is conservatively forbidden as an
identity by this admission policy. Canonically equal identities in different
known records are all marked duplicate, including repeated sections. A missing
identity in a known-profile record is diagnosed, but no identity is synthesized.
Unknown-profile records are diagnosed separately and never acquire identity
semantics from group numbers. Duplicate detection covers observed identities,
not opaque/unprofiled data. Identity observations always have targetCount 0 and
targetRecord null.

## Field-specific reference observations

| Context | Nonzero, lexical handle | Zero |
|---|---|---|
| Known owner-backlink, reactor, extension-dictionary | observed target lookup only | `null-unverified` |
| Known XDATA1005 under APPID | observed target lookup only | `null` |
| Unresolved role, including arbitrary ranges, unknown102 and XRECORD payload | `unresolved-role`, canonical null | same unresolved result |

A checked malformed reference has `invalid-lexeme`. A checked nonzero reference
has `observed-match` for exactly one valid observed identity, `ambiguous-target`
for more than one, or `unobserved-target` for none. targetCount is that observed
count; targetRecord is populated only for exactly one. Forward targets work
because all observed identities are collected before reference lookup.
These statuses do not assert target class compatibility, globally unique identity,
existence outside the known subset, or a dangling-reference error. In particular,
a LINE owner-backlink matching another LINE is merely a spelling match, never a
valid owner relation. XDATA null recognition does not validate its APPID/application
semantics or authorize repair. No missing target is replaced with zero.

Diagnostics are deterministic: global `DXF_GRAPH_INCOMPLETE`, then records in
order (`DXF_GRAPH_PROFILE_UNRESOLVED` or `DXF_GRAPH_IDENTITY_MISSING`), then
non-clean observations in entry order. Observation codes are `DXF_GRAPH_LEXEME`,
`DXF_GRAPH_IDENTITY_ZERO`, `DXF_GRAPH_IDENTITY_DUPLICATE`,
`DXF_GRAPH_ROLE_UNRESOLVED`, `DXF_GRAPH_NULL_UNVERIFIED`,
`DXF_GRAPH_TARGET_AMBIGUOUS`, and `DXF_GRAPH_TARGET_UNOBSERVED` respectively.
Identity, observed-match and XDATA null observations add no finding.

## Boundaries and evidence

Capture's tightening-only limits (4 MiB UTF-8, 65,536 pairs, 4,096 sections)
and reference-index nesting/context refusals apply unchanged and atomically.
Graph work makes bounded linear passes with a map storing one count and first
record per canonical identity; it never expands duplicate target lists per edge,
traverses dependency chains or recurses. Counts and indices are numeric; handles
are strings. Failed capture/index calls return no partial analysis.

Coverage is always incomplete, even for an empty or apparently clean subset:
required owner fields, target classes, ownership cardinality/cycles, opaque
payload dependencies, unknown records/versions and out-of-record data are not
fully validated. No boolean valid/accepted flag or editable graph is returned.
This API has no UI, native serialization, history, export, file I/O or external
reference execution. It grants none of those capabilities.

Primary evidence is the supplied AutoCAD 2005 DXF reference (February 2004),
printed pp6 and10 (5 and1005 hexadecimal text of up to16 digits), p38 (DIMSTYLE105),
pp62-63 (entity preamble/control roles), p160 (XRECORD payload), pp184-186
(database identity and reference distinctions), pp188-190 (APPID, literal
1005 zero example and AUDIT zero replacement). PDF pages are printed+6.
The zero example supports recognizing XDATA null only; other field nullability
remains unverified. Strict lexemes, zero identity refusal and diagnostic ceilings
are explicit conservative Linecraft policies rather than inferred file-wide rules.
The official [Autodesk Handle structure reference](https://help.autodesk.com/cloudhelp/2019/ENU/OARX-ManagedRefGuide/files/OREFNET-Autodesk_AutoCAD_DatabaseServices_Handle.html)
confirms 64-bit identity scoped to one database. Uppercase and leading-zero
canonical equality follow hexadecimal integer representation, preserving raw text.

Independent reduced literal fixtures qualify only this bounded source API.
AutoCAD/native/client/daily-use compatibility remains unqualified.
