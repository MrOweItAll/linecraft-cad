# DXF interoperability and editing roadmap

The supplied Autodesk **AutoCAD 2005 DXF Reference** (February 2004,
reference version u19.1.01) is the baseline dictionary for this work. Its role
is to connect AutoCAD drawing data with Linecraft's native representation and
to identify the editing capabilities needed to use that data. Format fidelity
and native editing are separate acceptance targets for every feature.

This is a versioned engineering reference, not evidence of complete AutoCAD
compatibility. The supplied edition describes an older database generation;
Linecraft currently writes ASCII R2013 / `AC1027`. Use later official Autodesk
DXF definitions for additions and differences, and record the dialect in each
fixture. Do not infer the DXF database version from the installed product year.
The PDF remains a private reference; its contents are not redistributed here.

## Source-reviewed capability map

Initial capability review: beta16, source `4bf43387a62e254916f4ecdb816753a93ff01eb1`.
The viewport-only layout row has since been source-verified in beta17, as detailed
below. Other rows remain source routes and known limits, not new executed
interoperability results. Primary code is `dwg-import.mjs` and `core.mjs`; existing tests include
`tests/core.test.mjs` and `tests/viewport-import-fixtures.mjs`.

| Area | Current implemented subset | Fidelity and editing targets |
| --- | --- | --- |
| Geometry | Lines; circles/arcs with supported OCS transforms; straight polylines; complete XY ellipses; open nonrational cubic splines; polygonal and bounded model-space circular solid hatches; polyface meshes and face primitives | Preserve supported analytic definitions. Bulges become separate segments; nonuniform circles/arcs and non-XY ellipses can become sampled paths. Elliptical arcs, rational splines and several mesh forms lack import routes. Keep approximation explicit. |
| Units and coordinates | Unitless, inch, foot, mm, cm and metre model units; unchanged raw model coordinates; paper geometry normalized to mm; entity OCS handling | Extend only with independent unit/OCS oracles. Unsupported unit codes fall back to unitless; display formats, widths, thickness and UCS restoration have limits. Never silently flatten or round stored geometry to make a test pass. |
| Blocks and attributes | Ordinary INSERTs expand through base points, nesting, OCS, arrays, rotation, mirroring and nonuniform scaling; native flat blocks export as BLOCK/INSERT | Import loses block identity/grouping and attributes; xrefs are skipped. Native block contents are restricted. Editable block and attribute preservation needs its own representation and round-trip tests. |
| Layouts and viewports | Multiple layouts, persisted ownership, inactive paper BLOCKS, paper/media/margins, rectangular viewport frames, centers, scale, lock and frozen layers; polygon-clipped viewport export | Viewport-only layout retention is source-verified in beta17. Polygon clipping, perspective and full presentation are not restored on import; some unsupported paper 3D content rejects the import. Sheet sets and mixed viewport border plotting do not fully round-trip. |
| Annotation and resources | Editable TEXT/MTEXT, five dimension kinds, limited text LEADER, selected font families and linked IMAGE placement; styles, dimension picture blocks and image sidecars on export | Preserve meaning, placement and resource provenance. Imported dimensions are nonassociative; unsupported dimensions may retain only picture geometry. Non-XY text, SHX/font metrics and advanced annotation remain gaps. Resolve external images explicitly. |
| Surfaces and solids | Native planar surfaces and bounded extrusion; polyface/3DFACE import; native MESH exports as separate 3DFACEs | Native mesh grouping is lost on reimport. Modern DXF MESH has a distinct representation; legacy grid meshes and proprietary modeler solids have no general importer. A face collection is not an editable solid kernel. |
| Database metadata | ASCII group-pair parsing; generated handles and ownership on export; warnings for many skipped entities/approximations | No arbitrary OBJECTS, XDATA, extension-dictionary or unknown-record retention; entity IDs are regenerated and some metadata lacks individual loss diagnostics. Define bounded custody, reference remapping and explicit loss reporting before claiming preservation. |

The existing beta16 candidate passed 80 local stages, and the exact published
checkpoint passed its existing remote fast/application jobs. Those bounded
receipts do not validate this entire matrix. DWG remains import-only; the DXF
reference supplies neither a DWG writer nor a proprietary solid-modeling kernel.

## Ordered work

1. **Drawing integrity:** preserve supported geometry, units, transforms,
   ownership and layouts; detect unsupported or lossy translation. Start with
   the concrete viewport-only layout case below.
2. **Sheet fidelity:** viewport placement/scales/clipping, text and font metrics,
   dimensions, attributes, images, hatch/curve asymmetries, templates and plotted
   output. Keep independent measurements and actual font/resource identities.
3. **Editable feature growth:** pair each exchange family with native creation,
   selection, editing, undo and save/reopen behavior. Extend blocks, annotations
   and surfaces incrementally. Mesh grouping, analytical surfaces and modeler
   solids are distinct milestones; no blanket engine migration is implied.
4. **Database preservation:** assess unknown records, handles, dictionaries,
   XDATA and proxies with explicit resource bounds and loss policy. Unsupported
   records must not be described as preserved merely because parsing succeeds.

Every milestone needs independently authored input and expected values, a
failing regression before a product correction, and a defined supported subset.
Check import, native edit/save, export and independent reading separately. A
round-trip through the same importer and exporter cannot be the sole oracle.
Actual AutoCAD/native/client checks require their existing coordinated scope;
a synthetic source test does not qualify those environments. Use the standing
single-writer, review, attempt-budget and private-evidence rules.

## First bounded milestone: LC-FMT-DXF-VIEWPORT-ONLY

**Reproduced and source-verified in beta17; broader acceptance remains separate.**
The old layout-content guard omitted sheets containing only VIEWPORTs. A paired
hand-authored AC1018 fixture passed when one paper LINE was present and failed
without it. Independent arithmetic fixes the A sheet's frame at (50,60,200,100)
mm, model center at (125,185,0) mm and physical scale at 1:4; a distinct inactive
B sheet uses (30,50,120,60), (-210,80,0) and 1:10. The original model ruler remains
(-20,15) to (80,15). No importer/exporter self-comparison supplies those answers.

The correction admits layouts with any owned record. It leaves record attribution,
viewport conversion and final validation unchanged. Eighteen focused tests cover
active and inactive sheets, owner/name attribution, unrelated records, no-model
imports, overall-navigation-only sheets, malformed viewport diagnostics, frame
rejection and source-native persistence. Group 69 ID 1 remains the overall paper
navigation viewport, never a floating view. Empty layouts with no owned records
retain their previous omission behavior. Name-only records are explicitly labeled
compatibility controls; the reduced synthetic fixtures are not AutoCAD-qualified.

The reviewed pre-fix suite passed 6/18; the corrected suite passes 18/18. An earlier
16-case run and two independently justified fixture metadata corrections remain
preserved. The beta17 source gate passes 65/65 stages with 1,686 portable checks;
one product repair approach was used of at most two. No numerical assertion or
tolerance was weakened. That source-only checkpoint was followed by the user's
approved full beta17 candidate and local installation. The candidate passed
81/81 stages once: 65 portable stages, seven source and seven unpacked
application/PDF workflows, unpacked packaging and NSIS creation. One per-user
installation completed with exit 0; all 87 payload files, archive/runtime identity,
version and shortcuts match. The backed-up observed profile views and file
associations remained unchanged. These existing application workflows do not
constitute dedicated viewport-only visual, native-input, AutoCAD or daily-use
acceptance. No normal-profile launch, converter retry or publication occurred.

The next separately scoped HATCH asymmetry is now reproduced below. It was not
combined with the layout-preservation change. Remaining priorities above are
unchanged.

## Circular solid HATCH: LC-FMT-DXF-HATCH-CIRCLE

Beta18 preserves a bounded analytic circular solid fill in model space. The
native model and writer already represented it, but the importer previously
rejected every non-polyline boundary. Independent reduced AC1018 input fixes
center (12.5,-7.25), radius 5, bounds [7.5,17.5] by [-12.25,-2.25] and analytical
area 25*pi square millimeters. The unrelated LINE remains (-20,15) to (80,15).
Expectations do not come from production tessellation or exporter reimport.
Separate native persistence, literal writer records and polygon controls remain.

The initial reference recorded 19 tests with 15 passing and four missing-fill
failures; independent seed/hole controls expanded that to 21/17/4. Before the
repair, the expanded 46-case contract passed 38 and failed eight supported
circle cases. A paper-container assertion was corrected against the existing
native layout representation; its earlier failure is retained. Subsequent
admission challenges and their failures are preserved. Final focused coverage
passes 59/59 and is selected in the beta18 source gate, which passes 66/66 stages
with 1,745 portable checks and 254 bound inputs. One coherent repair approach
was used; no geometry tolerance or numerical expectation was relaxed.

The supported subset is model space, nonassociative solid fill, one external
loop, one complete counterclockwise circular edge with angles 0 and 360, zero
elevation and positive-Z OCS. The parser separates common entity metadata,
HATCH header, boundary edge and contiguous seed coordinates. It rejects missing,
duplicate or inconsistent fields, multiple/partial/elliptical edges, holes,
source associations, gradients, patterned fills and unsupported spatial input.
Complete optional solid metadata remains ignored when its flag is zero; the
otherwise identical gradient flag is rejected. Limits include 16,384 HATCH
fields and 4,096 seed points; existing import budgets and final document
validation remain in force.

Analytic radius uses separately admitted scale metadata rather than differences
between transformed points. Every enclosing INSERT must have exact equal
absolute XY scales, standard positive-Z OCS and zero insertion/base elevation;
otherwise eligibility is lost. This supports rotations, reflections and nested
uniform transforms without admitting near-anisotropic scales through a tolerance.
Large-coordinate controls retain radius 0.1 at center 2^40 and radius 0.5 after
scale 2 and translation 2^52. These are stored-geometry tests, not visual accuracy
at that range. Reduced block fixtures omit modern BLOCK_RECORD/330 linkage and
qualify parser transforms only.

Circular paper-space fills remain outside this first scope and are rejected
without relocation. Existing paper polygon handling and ordinary curve logic
remain unchanged. Exact imported native serialization/reopening passes. Runtime
changes are confined to the importer, including normalization of its previously
mixed line endings to LF. No dependency, saved format or renderer change occurred.
The beta17 manifest remains preserved. After the source-only checkpoint, the
user-authorized beta18 full candidate passed 82/82 stages once, including 66
portable stages with 1,745 checks, seven source and seven unpacked application/PDF
workflows, packaging and NSIS creation. One per-user installation completed with
exit 0; all 87 payload files, 59 runtime files and 12 resources match. Observed
profile views and file associations are unchanged. Both execution authorizations
are consumed. These existing application workflows do not constitute dedicated
circular-HATCH visual, native-input, AutoCAD/client or daily-use acceptance. No
normal-profile launch, converter retry or publication occurred.

Primary field definitions are the supplied reference's HATCH/boundary tables,
printed pp.81 and 83-85, degree-angle rule on p.7, and Autodesk's
[HATCH definition](https://help.autodesk.com/cloudhelp/2020/ENU/AutoCAD-DXF/files/GUID-C6C71CED-CE0F-4184-82A5-07AD6241F15B.htm) and
[Boundary Path Data](https://help.autodesk.com/cloudhelp/2017/ENU/AutoCAD-DXF/files/GUID-DC5215D6-E73F-4DFF-8BE9-01CA9610FAEE.htm).
The complete authored color suffix also follows published Autodesk Community
[entity-construction examples](https://forums.autodesk.com/t5/visual-lisp-autolisp-and-general/create-a-block-circle-hatched-with-solid-pattern/td-p/12494803).
These fixture references do not establish native AutoCAD validation.

## Reference anchors

Printed pages in the supplied edition (PDF body page number is printed + 6):
DXF structure pp. 1-3; HEADER pp. 14 onward; symbol tables pp. 36 onward;
BLOCKS pp. 58-59; common entity codes pp. 62-63; 3DFACE pp. 64-65;
3DSOLID p. 65; INSERT pp. 88-89; LWPOLYLINE p. 92; POLYLINE pp. 100-102;
VIEWPORT pp. 117-120; LAYOUT pp. 140-141; PLOTSETTINGS pp. 149 onward;
handles pp. 184 onward; XDATA pp. 188-190; OCS/arbitrary axis pp. 190-193.
OCS/WCS classification is entity-specific. Optional/default codes and ordering
must follow each record definition rather than a global group-order assumption.

Later primary definitions used to delimit this roadmap:

- [Autodesk HEADER variables and ACADVER database versions](https://help.autodesk.com/cloudhelp/2024/ENU/AutoCAD-DXF/files/GUID-A85E8E67-27CD-4C59-BE61-4DC9FADBE74A.htm).
- [Autodesk MESH group codes](https://help.autodesk.com/cloudhelp/2021/ENU/AutoCAD-DXF/files/GUID-4B9ADA67-87C8-4673-A579-6E4C76FF7025.htm).
- [Autodesk SURFACE group codes](https://help.autodesk.com/cloudhelp/2020/ENU/AutoCAD-DXF/files/GUID-BB62483A-89C3-47C4-80E5-EA3F08979863.htm).

These sources guide bounded tests and feature requirements. The DXF dictionary
is not a complete specification of AutoCAD commands, UI, APIs or solid editing.

## Drawing-database mandate: first parser packet

The incremental decision is recorded in DXF-DATABASE-ARCHITECTURE.md. The
source index and operation-specific inventory are qa/dxf-source-index.json and
qa/dxf-capabilities.json. The inventory covers the baseline contents' nine
symbol-table, two block, 36 entity and 26 object families; unmapped evidence
is explicitly unverified, even where a bounded feature already works.

LC-DXF-SECTION-INTEGRITY is integrated in the beta19 source candidate. It rejects nested/unclosed sections, unmatched terminators,
missing names/EOF, incomplete pairs, and noncomment content outside sections
or after EOF. Source-located, bounded diagnostics identify the current record
using bounded identifier-shaped names; paths, long and invalid names are redacted. Existing ordered groups and transport
handling remain; complete comments in structural gaps/trailers are admitted
by explicit Linecraft policy. TABLE counts, section-level payload semantics,
compound sequences, opaque preservation and graph validation remain outside
this packet. No AutoCAD, independent-reader, application, PDF, build or installed
qualification follows from its focused parser/adapter checks.

At this historical beta19 checkpoint, the next packet was declared input-version persistence; beta20 completed that bounded source work. Current integration work is described in the beta42 entry below.
Bounded source custody and safe opaque-reference editing require a separate
contract after that metadata/persistence slice. Existing printing and context
interaction requirements remain active.
The envelope oracle uses printed pp.164-166 (PDF170-172) for section boundaries
and pp.174-175 (PDF180-181) for terminal EOF. Unknown record groups retain
order; section-level payload without a record marker is not preserved.

## Declared input-version persistence

LC-DXF-SOURCE-VERSION is implemented in beta20. The exact group1 declaration
is carried through native persistence/history and staged script revisions;
missing DXF declarations remain explicit unknown values. The fixed export
profile stays AC1027, and version coverage remains unverified. The source gate
passes68/68 with1,796portable checks and262bound inputs after preserving the
failed historical digest stage and reviewing metadata-only projections.
See DXF-SOURCE-VERSION.md for strict declaration/native admission and older-reader
limits. Arbitrary source custody, typed graph editing and cross-version fidelity
remain unfinished. Installed beta18 and consumed approvals remain unchanged.


Beta21 closes the declared-version dirty-state gap in the renderer: metadata-only
changes, including changes during Save, now participate in save/discard guards.
Its source gate passed69/69, 1,807checks and265inputs. This consumes the second
and final source-version repair approach. See DXF-SOURCE-VERSION-DIRTY.md. The
next custody contract must include section-level payload and ordered source,
contextual typed references, pre-mutation refusal and old-reader-safe persistence;
raw-source fallback export remains prohibited.


Beta22 adds explicit ordered decoded-source capture with original-string pair
spans and repeated section identity, including formerly dropped section data.
The independent26-case suite passes in70/70source stages,1,833checks and268inputs.
Read/import semantics and the fixed writer remain unchanged. The frozen contract
in DXF-SOURCE-CUSTODY.md keeps native custody, typed graph editing and opaque
export behind separate persistence/refusal/reference gates. Next: contextual
identity/reference-index fixtures and one bounded read-only indexing slice.


Beta23 implements the bounded explicit contextual index in DXF-REFERENCE-INDEX.md.
The strengthened 26-case independent suite passes; exact AC1018 LINE/DIMSTYLE/
XRECORD profiles distinguish raw encoding hints from field roles. Target resolution,
graph validation, native custody and safe editing remain unimplemented. Next: freeze
a versioned identity/graph-admission contract with independent collision, null,
forward-reference and unresolved-context cases before its smallest read-only slice.


Beta24 implements the bounded read-only identity/target observations in
DXF-GRAPH-ADMISSION.md. Independent29-case fixtures pass after preserved failing
baselines. Full graph admission stays blocked: observed matches cannot establish
owner target classes, cycles, opaque dependencies or editing authority. Next:
independently pin the smallest AC1018 owner-target profile contract and literal
failing cases before adding any target-type validation. Native custody, operation
rollback and faithful export remain separate mandatory gates.


Beta25 adds the explicit owner-target slice in DXF-OWNER-TARGETS.md. Its33focused
cases cover owner cardinality, declared target type, cross-type ambiguity and
combined diagnostic limits. Old three-profile APIs remain unchanged. Graph
admission stays blocked; TABLE membership and owner-table linkage remain a
concrete gap before any complete database or editing claim. Next: independently
scope AC1018 TABLE/ENDTAB containers and BLOCK_RECORD table-owner membership,
freeze literal failing cases, then implement a bounded read-only slice.


Beta26 adds the bounded table-container observations in DXF-TABLE-CONTAINERS.md.
Its43focused cases cover common headers, balanced section-local boundaries,
contextual names, BLOCK_RECORD membership, ambiguous/forward owner targets and
combined diagnostic bounds. Prior APIs remain unchanged; complete graph admission
is still blocked. Native custody and safe editing/export require the separate
mandatory gates. Next: independently scope the smallest AC1018 BLOCK/ENDBLK
container and declared BLOCK_RECORD ownership contract, freeze literal failing
cases, then implement a bounded read-only slice without expanding geometry.


Beta27 adds the bounded block-container observations in DXF-BLOCK-CONTAINERS.md.
Its46focused cases pin section-local boundaries, identity-bearing ENDBLK, endpoint
owner cardinality/type, target ambiguity and same/different owner observations.
Opaque contents and earlier APIs remain unchanged; complete graph admission is
blocked. Next: independently scope AC1018 BLOCKS/LINE body membership and declared
owner agreement with observed block-boundary targets, freeze literal failing cases,
then implement a bounded read-only slice. Names and geometry remain separate.


Beta28 adds the bounded block-member observations in DXF-BLOCK-MEMBERS.md.
Its41focused cases pin BLOCKS/LINE physical membership, recomputed identity
collisions, independent member/boundary owner targets and conservative agreement.
Earlier public APIs retain their smaller profiles. Full graph admission is blocked.
Next: independently scope AC1018 BLOCK_RECORD/LAYOUT reference roles and literal
failing fixtures before a bounded read-only link slice. Plot settings, names,
geometry, native custody and editing remain separately gated.


Beta29 adds the bounded layout-link observations in DXF-LAYOUT-LINKS.md.
Its38focused cases pin exact BLOCK_RECORD subclass340 context, declared LAYOUT
target identity, fresh-map ambiguity and cardinality-first diagnostics. TABLE
headers stay opaque; missing340 and zero gain no required/null schema claim.
LAYOUT subclass330 remains unresolved and reciprocal consistency unverified.
Earlier APIs retain their profiles; full graph admission stays blocked. Next:
independently scope the LAYOUT-side association evidence and literal contract
before extending any link observations. Names, model/paper classification, plotting,
native custody and safe editing/export remain separately gated.

Beta30 adds the bounded LAYOUT-side association observations in
DXF-LAYOUT-BLOCK-ASSOCIATIONS.md. Current AcDbLayout330 is a scoped soft-pointer
association, distinct from root owner/reactor/plot-settings contexts. Cardinality
precedes selection and fresh-map ambiguity precedes declared BLOCK_RECORD type.
The previous beta29 API remains unchanged. Full graph admission stays blocked.
Reciprocity, names, model/paper classification, native custody and safe editing/
export remain separately gated; next independent evidence must precede any
further relationship or canonical database implementation.

Beta31 adds the conditional two-link observations in DXF-LAYOUT-RETURNS.md.
Both directional fields are retained separately; comparison needs two single
uniquely typed targets and a valid unique starting BLOCK_RECORD identity.
Different return records add no universal reciprocity or required-pair rule.
All prior APIs remain unchanged and full graph admission stays blocked. The next
dependency is a concrete native source-custody integration contract covering
normalization/snapshots/reopen, old-reader refusal, combined budget preflight,
unsafe-operation/export refusal and recoverable originals before attachment.


Beta37 adds the explicit [source-preparation boundary](DXF-SOURCE-PREPARATION.md):
exact decoded capture and ordinary projection from one source, combined native
limits and detached output. This is a prerequisite composition API only. Full
database/custody attachment, editor /3 admission, typed graph admission and native
qualification remain blocked or unverified as documented above.


Beta38 adds [release-only custody candidate preflight](DXF-RELEASE-PREFLIGHT.md)
on genuine ordinary editors with complete native and actual retained-history
limits. It grants no staged candidate, current-editor /3 admission, attachment,
editing/export or graph authority. Ordinary reservation/commit behavior remains.


Beta39 adds bounded [existing-editor custody import and history](DXF-EXISTING-EDITOR-CUSTODY.md).
The core preserves validated complete native custody through import/Undo/Redo,
with private authority and early operation guards. Constructor/reserve admission,
new readers, source attachment/adoption, native recovery and full integration remain separate.


## Beta40 core custody readers

[Custody status and decoded-original readers](DXF-CUSTODY-READERS.md) now expose private saved authority through two neutral core methods. Constructor, reservation, persistence, adoption and desktop output remain subsequent dependencies.


## Beta41 native custody construction

[Constructor/reopen support](DXF-CUSTODY-CONSTRUCTOR.md) now preserves complete saved authority without fictional history. Beta42 completes reservation/commit; complete persistence and renderer/main adoption remain next dependencies.


## Beta42 custody reservation

[Custody reservation and commit](DXF-CUSTODY-RESERVATION.md) complete the core staged lifecycle, with selected frozen48/48 and focused public282/282 evidence. Desktop import/save/reopen and separately named original-source recovery remain the active integration target. Source attachment and integrated readiness remain disabled.


## Beta43 desktop native identity

[Complete custody identity and paired recovery](DXF-DESKTOP-IDENTITY.md) retain every saved native field and validate both checkpoint members before publication. Focused118/118 checks pass; four immutable historical fingerprint expectations remain explicitly superseded by the reviewed complete-native contract. Acquisition/adoption, early output guards and original-source recovery UI remain next. Attachment is disabled and integrated readiness false.


## Beta44 ordinary DXF export guards

[Export refusal](DXF-EXPORT-GUARDS.md) now precedes renderer cleanup and main queue/assets/chooser, with rechecks after asynchronous boundaries. Selected frozen3/3 and focused57/57 source checks pass. Main declared-state refusal is defensive, not accepted binding authority. Transactional adoption, broader outputs and original-source recovery remain next; attachment disabled and integrated readiness false.

## Beta45 main document authority

Dormant main adoption and immutable accepted text/binding/owner are implemented with exact bound metadata, CAS/owner rechecks and fail-closed legacy effects. Public32 and export-guard15 focused checks pass; private frozen main18 passes. Renderer/preload attachment, recovery and desktop qualification remain pending. See [DXF-MAIN-AUTHORITY.md](DXF-MAIN-AUTHORITY.md).


## Beta46: renderer acknowledged adoption

Dormant renderer synchronization coalesces complete native snapshots using an acknowledged transport cursor. Existing-editor custody admission uses real reserve/main-validation/synchronous-commit, with quiescence checks, stale/lost-reply quarantine and real clipboard/script pending tracking. Output binding does not bypass the main legacy-output refusal. Production preload/acquisition/native Save/reopen/original recovery remain incomplete; attachment, integrated readiness and daily-use readiness stay false. See DXF-RENDERER-ADOPTION.md and the exact selected-source gate receipt.

## Beta47: dormant transactional desktop acquisition

Native/DXF acquisition stages a bounded stable source, reserves the real existing editor, adopts exact main authority, commits synchronously, and then acknowledges file association. Forty-nine new cases and135 affected focused checks pass, including full native custody, source preservation and stale/lost-reply quarantine. Production preload/Open/launch, dirty-discard, bound Save/reopen, original-source recovery and desktop qualification remain unfinished; attachment and integrated readiness stay false. See [DXF-DESKTOP-ACQUISITION.md](DXF-DESKTOP-ACQUISITION.md) and the selected-source gate receipt. Prior completed suites remain historical evidence.

## Beta48: bound native Save and dirty-discard

Dormant accepted-document Save writes immutable main text through guarded atomic rename; exact confirmation, captured full-native baseline and owned dispatcher leases preserve late edits and quarantine stale/lost replies. New55 cases and281 affected focused checks pass, including real owned-file faults and DXF acquisition -> native Save -> core reopen with original source preserved. Production preload/attachment, separately named original recovery, remaining output guards and desktop qualification remain unfinished. See [DXF-BOUND-SAVE-DISCARD.md](DXF-BOUND-SAVE-DISCARD.md). No installed/client/daily-use readiness is claimed.

## Beta49: separately named decoded-original recovery

Accepted main custody supplies the actual neutral core reader for a separately named DXF recovery action. Guarded create-only publication refuses existing/concurrently created destinations and preserves native identity, dirty state and saved baseline. New30 actual-file cases pass with an approved test-only override; managed-sandbox hard-link EPERM evidence is retained. Production attachment and desktop qualification remain unfinished. See [DXF-ORIGINAL-RECOVERY.md](DXF-ORIGINAL-RECOVERY.md).

## Beta50: bound New and Close lifecycle

Bound New reuses staged replacement with complete custody Undo/Redo, cleared native association and exact saved-baseline acknowledgment. Close captures its original renderer identity before dirty confirmation and dispatches only under current main authority, without resetting association or deleting recovery. New37 focused cases and227 affected checks pass; both independently identified Close races were reproduced and corrected. Production attachment and actual desktop close/restart remain unqualified. See [DXF-BOUND-LIFECYCLE.md](DXF-BOUND-LIFECYCLE.md).


## Beta51: bound Open command

Ordinary Open uses staged acquisition under the actual dispatcher lease, with clean-or-authorized-discard checks through main validation and initial renderer identity checks across dirty confirmation. Native and DXF custody, saved-baseline/history, cancellation and lost replies have17new cases; affected244/244 pass. Production preload, queued launch/Open and actual desktop qualification remain unfinished. See [DXF-BOUND-OPEN.md](DXF-BOUND-OPEN.md).


## Beta52: bound queued native Open

Main-only queue claims retain the exact head through existing-editor commit and consume it synchronously with guarded finish publication. The bound pump owns an exact operation/action lease, distinguishes explicit cancellation from failed Save, and stops on uncertain delivery.40new cases and284affected checks pass. Production attachment still requires explicit queue retry/reconciliation, initial/reload authority and actual desktop qualification. See [DXF-BOUND-QUEUED-OPEN.md](DXF-BOUND-QUEUED-OPEN.md).


## Beta53: explicit queued Open retry

Retry Open is available under the bound bridge only for usable current authority or a known same-editor local conflict. It preserves the exact queued head, reconciles explicitly, and schedules the normal dirty-protected pump after acknowledgment. Unknown delivery and unresolved acquisition remain blocked.20new cases and304affected checks pass; production preload/bootstrap/reload and native qualification remain unfinished. See [DXF-QUEUED-OPEN-RETRY.md](DXF-QUEUED-OPEN-RETRY.md).


## Beta54 acquisition finish receipt

Bounded main completion receipt and explicit same-renderer lost-finish resolution retaining current editor/history/baseline, guarded late-edit reconciliation and at-most-once queued publication. Forty-three new cases and347 affected checks pass. See docs/DXF-ACQUISITION-RECEIPT.md and tests/dxf-acquisition-receipt.test.mjs. Unknown prepare/adopt/output and reload remain quarantined; production preload, native/client/installed/daily-use qualification remain unfinished.


## Beta55 initial adoption barrier

Owned initial-adoption barrier after validated checkpoint and known recovery confirmation; unknown/lost confirmation blocks adoption and file/output/clipboard service entry without clearing retained authority. Twenty-four new tests and423 affected checks pass, including unchanged paired-recovery ten. See docs/DXF-INITIAL-ADOPTION.md and tests/dxf-initial-adoption.test.mjs. Production bridge, retained-authority resume, output integration and native/client/daily-use qualification remain unfinished.
