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


## Beta56 acquisition intent resolution

Bounded pre-await acquisition identity and exact prepared/adopted/released phase resolution; no chooser/adoption replay, actual existing-editor history commit before finish, complete original metadata and late-edit protection. Fifty new tests and 460 affected checks pass. See docs/DXF-ACQUISITION-INTENT.md and tests/dxf-acquisition-intent.test.mjs. Unknown absent/terminal outcomes and changed original editors remain quarantined. Retained-authority reload, production attachment/output integration and native/client/daily-use qualification remain unfinished.


## Beta57 retained authority across development reload

Development reload witness retains a validated complete current/saved checkpoint pair and exact main owner/association/queue epoch; one guarded rebind and read-only lost-confirmation acknowledgment preserve dirty state without replaying acquisition or file effects. Forty-seven new and 444 affected checks pass; see docs/DXF-RETAINED-AUTHORITY.md and tests/dxf-retained-authority.test.mjs. CPv2 keeps its explicit history-reset contract. Pending acquisition/unknown output, unexpected reload and packaged rebind remain refused. Production output/bridge integration and native/client/daily-use qualification remain unfinished.


## Beta58 bound Plot and Publish

Bound current Plot uses captured main accepted native text/title; saved Publish uses main chooser-selected stable native reads. Internal guards cover validation, build, isolated rendering, destination dispatch and rename retries. Exact renderer leases preserve full local metadata and quarantine unknown publication even alongside late edits. Fifty focused checks pass; 231 affected checks passed before the last two added acceptance cases. See docs/DXF-BOUND-PDF.md and tests/dxf-bound-pdf.test.mjs. Production bridge attachment and actual desktop/PDF/client/daily-use qualification remain unfinished.


## Beta59 bound geometry clipboard

Bound geometry clipboard derives selected geometry and resources from exact accepted main native authority. Exact renderer intent and action leases protect copy/cut/paste, native publication certainty, original-editor history and late edits or metadata. Fifty-three focused checks pass. See docs/DXF-BOUND-CLIPBOARD.md and tests/dxf-bound-clipboard.test.mjs. Clipboard transport is synthetic; production attachment and native/client/daily-use qualification remain unfinished.


## Beta60 bound image resource resolution

Bound image resolution derives resource identity from accepted main native authority, reads a bounded stable handle, and applies a verified result through the original renderer editor with exact leases, metadata/transient guards, Undo and normal binding synchronization. Fifty-seven focused checks and180affected checks pass. See docs/DXF-BOUND-IMAGE.md and tests/dxf-bound-image.test.mjs. Native chooser/visual appearance, production attachment and installed/client/daily-use qualification remain unfinished.


## Beta61 partial focused-text clipboard

Partial focused-text prerequisite: bound plain-text Copy/Cut/Paste on supported editable text inputs and textareas, with accepted authority, bounded verified clipboard transport, original-field guards and native editing history retention. Bound Undo/Redo and unsupported controls remain refused and unfinished. Seventy-eight focused checks and nine isolated hidden Electron actual-dispatch checks pass; synthetic authority/clipboard, no full application or OS clipboard acceptance. See docs/DXF-BOUND-TEXT.md. Production attachment and native/client/daily-use qualification remain unfinished.


## Beta62 bound structural request loading

Bound structural request loading from accepted main authority, with stable bounded JSON reads, existing protocol1/2/3 validation and preservation of later structural drafts, original native editor and baseline. Seventy-two focused and42adjacent source checks pass. See docs/DXF-BOUND-STRUCTURAL-LOAD.md. Controlled transport/chooser and simplified DOM; production attachment and native/client/daily-use qualification remain unfinished. Focused text stays partial; structural export/result import remain separate prerequisites.


## Beta63 bound structural request export

Bound structural request export from accepted main authority and explicit validated options, guarded create-only JSON publication, exact request acknowledgment and preservation of later drafts/native history/baseline. Seventy-four focused and114adjacent source checks pass. See docs/DXF-BOUND-STRUCTURAL-EXPORT.md. Controlled transport/chooser and simplified DOM; production attachment and native/client/daily-use qualification remain unfinished. Focused text stays partial; structural result import remains a separate prerequisite.


## Beta64 bound structural result import

Bound structural result import from accepted native authority and exact captured source request, stable bounded JSON reading, independent result/verification validation and preservation of later drafts/results/native history/baseline. Ninety focused and66adjacent source checks pass. See docs/DXF-BOUND-STRUCTURAL-IMPORT.md. Controlled transport/chooser and simplified DOM; production attachment and native/client/daily-use qualification remain unfinished. Focused text stays partial; its history/unsupported-control prerequisites remain outstanding.

## Reference search history candidate

Beta68 advances only command-reference search isolation. Other focused controls and unrestricted rapid-input behavior remain unfinished. Qualify actual remaining routes before production attachment, preserved native Save/reopen and separate create-only original recovery.


## Page-setup layout-name candidate

Beta69 integrates only the actual layout-name input and guarded exact-target Apply. See `docs/DXF-LAYOUT-NAME-HISTORY.md`. Source31/31 after retained30/31, affected248/248; native20/21, targeted0/1 then1/1 remain separate with unchanged product source. Font-refresh admission and quiet-input limits remain explicit. Final source gate and all remaining focused-control/production/native/client prerequisites are still required; this does not establish daily-use readiness.


## Custom viewport-scale candidate

Beta70 integrates only the actual custom-scale input and guarded exact-target Apply. See `docs/DXF-VIEWPORT-SCALE-HISTORY.md`. Source41/41 and affected279/279 passed first run. Native1/25 with invalid fixture selection is retained separately from corrected25/25 with identical product source. Numerical48-inch at1:48 ->25.4mm projection does not establish physical print/PDF acceptance. Quiet-input and other native limits remain explicit. Final source gate and remaining focused-control/production/native/client prerequisites are still required; daily-use readiness remains false.


## New text-style name candidate

Beta71 integrates the actual Settings text-style name with original native history, exact shared draft ownership, guarded Create/Apply and retained draft on child-load failure. See `docs/DXF-TEXT-STYLE-NAME-HISTORY.md`. Source59/59 after retained52/56 harness failures; affected320/320. Separate native baseline1/1, integrated28/29 and corrected targeted1/1 preserve failures and limits. Other focused controls, production attachment and native/client/daily-use qualification remain unfinished.

Beta71 final host correction preserves the original legacy input flex width. Separate targeted legacy1/1 and corrected bound2/2 passed; first129-stage gate is retained and final source gate must bind the corrected HTML.


## Dimension-style name candidate

Beta72 gives the actual dimension-style name independent native history alongside text-style names, with stable shared Settings ownership and guarded Create/Apply. See `docs/DXF-DIM-STYLE-NAME-HISTORY.md`. Source46/46, paired text59/59 and affected320/320 passed. Separate hidden bound native32/32 and original-preload legacy2/2 passed. Remaining focused controls, production attachment and native/client/daily-use qualification are unfinished.


## Dimension label prefix candidate

Beta73 isolates the actual dimension prefix under exact selected staged-style ownership and guards shared Settings operations across three original fields. See `docs/DXF-DIM-PREFIX-HISTORY.md`. Prefix46/46, paired105/105, affected lifecycle106/106; separate hidden bound25/25 and original-preload legacy7/7 passed. Remaining controls, production attachment and broader qualification are unfinished.


## Dimension label suffix candidate

Beta74 gives the actual suffix independent history under exact selected staged-style ownership, with paired property retirement and four-field guards. See `docs/DXF-DIM-SUFFIX-HISTORY.md`. Combined source319/319; separate hidden bound30/30 and original-preload legacy7/7 passed. Remaining focused quantity inputs, production attachment and full architecture/native/client qualification remain unfinished.


## Optional dimension tick-width candidate

Beta75 gives the actual optional quantity independent history with exact staged-style ownership, frozen numeric display metadata and monotonic metadata guards. See `docs/DXF-DIM-TICK-WIDTH-HISTORY.md`. Current focused/lifecycle evidence373 passing cases; separate hidden bound35/35 and original-preload legacy11/11. Remaining quantity controls, production attachment and full architecture/native/client qualification remain unfinished.


## Explicit dimension arrow/tick-size candidate

Beta76 gives the actual positive quantity independent history alongside five originals, with exact staged-style ownership, combined quantity metadata guards and terminating neighbor navigation. See `docs/DXF-DIM-ARROW-SIZE-HISTORY.md`. Current focused/lifecycle evidence431 passing cases; separate hidden bound41/41, paired-neighbor2/2 and original-preload legacy11/11. Remaining controls, production attachment and full architecture/native/client qualification remain unfinished.


## Dimension text-gap candidate

Beta77 gives the actual nonnegative quantity independent history alongside six originals, preserving valid zero, exact staged-style ownership, three quantity metadata guards and terminating neighbor navigation. See `docs/DXF-DIM-GAP-HISTORY.md`. Focused/lifecycle493/493; separate hidden bound45/45, all-quantity-neighbor2/2 and original-preload legacy11/11. Remaining controls, production attachment and full architecture/native/client qualification remain unfinished.


## Dimension extension-offset candidate

Beta78 gives the actual nonnegative quantity independent history alongside seven originals, preserving valid zero, exact staged-style ownership, four quantity metadata guards and terminating neighbor navigation. See `docs/DXF-DIM-EXTENSION-OFFSET-HISTORY.md`. Focused/lifecycle558/558; separate hidden bound49/49, all-quantity-neighbor2/2 and original-preload legacy11/11. Remaining controls, production attachment and full architecture/native/client qualification remain unfinished.


## Dimension extension-overshoot candidate

Beta79 gives the actual nonnegative quantity independent history alongside eight originals, preserving valid zero, exact staged-style ownership, five quantity metadata guards and terminating neighbor navigation. See `docs/DXF-DIM-EXTENSION-OVERSHOOT-HISTORY.md`. Focused/lifecycle626/626; separate hidden bound53/53, all-quantity-neighbor2/2 and original-preload legacy11/11. Remaining controls, production attachment and full architecture/native/client qualification remain unfinished.


## Dimension style scale candidate

Beta80 isolates the actual native number input for guarded Undo/Redo, preserving positive dimensionless factor semantics, ten Settings originals, five quantity metadata stamps and separate numeric edit/constraint guards. Numeric clipboard remains refused without an observable range. See `docs/DXF-DIM-SCALE-HISTORY.md`. Focused767/767; separate private-native evidence remains distinct from production, installed/client and daily-use qualification.


## Dimension precision candidate

Beta81 isolates the actual native integer number input for guarded Undo/Redo, preserving bounds0..8, eleven Settings originals, five quantity metadata stamps and two independent numeric edit/constraint guards. Numeric clipboard remains refused without an observable range. See `docs/DXF-DIM-PRECISION-HISTORY.md`. Focused839/839; separate private-native evidence remains distinct from production, installed/client and daily-use qualification.


## Dimension text-height candidate

Beta82 isolates the actual formatted length text input for guarded text actions and Undo/Redo, preserving positive finite dimensions, twelve Settings originals, six quantity metadata stamps and both independent numeric guards. Numeric clipboard remains refused without an observable range. See `docs/DXF-DIM-TEXT-HEIGHT-HISTORY.md`. Focused915/915; separate private-native evidence remains distinct from production, installed/client and daily-use qualification.


## Text-style default-height candidate

Beta83 isolates actual TEXT-style default height for guarded text actions and Undo/Redo, preserving exact selected TEXT ownership, thirteen Settings originals, seven length metadata stamps, both numeric guards and font-refresh/default-rotation keyboard boundaries. Numeric clipboard remains refused without an observable range. See `docs/DXF-TEXT-STYLE-HEIGHT-HISTORY.md`. Final distinct focused coverage952/952 after recorded test corrections; private-native evidence remains separate from production, installed/client and daily-use qualification.


## Text-style default-rotation candidate

Beta84 isolates actual TEXT-style default rotation for guarded text actions and Undo/Redo with exact TEXT ownership, fourteen Settings originals, seven length stamps plus one angle stamp, both numeric guards and finite height/rotation keyboard traversal. Current angular units, exact rounded displays and signed remainder semantics are preserved. See `docs/DXF-TEXT-STYLE-ROTATION-HISTORY.md`. Affected source suites235/235 after recorded test corrections; separate private-native evidence does not establish production, installed/client or daily-use readiness.


## Text-style width-factor candidate

Beta85 adds the native width-factor number original with exact TEXT ownership, fifteen independent Settings editors, three numeric guards and unchanged quantity metadata. Browser constraints remain min0/stepany/no-max; core acceptance remains0.01â€“100. See `docs/DXF-TEXT-STYLE-WIDTH-HISTORY.md` for source and private native evidence, retained fixture failures and qualification limits. Production, installed/client and daily-use readiness remain unfinished.


## Fixed grid-spacing history candidate

Beta86 adds a shared-Settings-owned native grid number with adaptive enable/disable parity, sixteen originals and four numeric guards. Toggle preserves the same input/history; Apply retains positive finite validation while style/preset paths preserve their existing invalid-grid behavior. See `docs/DXF-GRID-SPACING-HISTORY.md` for measured source/native evidence and explicit qualification limits. Production, installed/client and daily-use readiness remain unfinished.


## Linear decimal precision history candidate

Beta87 adds a shared-Settings-owned native integer0â€“8 control with architectural disabled parity, explicit preset writes, seventeen originals and five numeric guards. Invalid precision refuses style mutation before capture; exact native history dispatch defers only its known preset/preview effect. See `docs/DXF-LINEAR-PRECISION-HISTORY.md` for measured evidence, retained failures and qualification limits. Production, installed/client and daily-use readiness remain unfinished.


## Angular precision history candidate

Beta88 adds shared-Settings-owned native angular integer0â€“8, eighteen originals and six numeric guards. Both precision owners are preflighted before explicit preset writes. Invalid precision cannot mutate TEXT/DIM style drafts before validation; original-preload behavior is checked separately. See `docs/DXF-ANGULAR-PRECISION-HISTORY.md` for measured evidence, retained failures and qualification limits. Production, installed/client and daily-use readiness remain unfinished.


## Structural comparison label history candidate

Beta89 adds the actual optional member label with exact structural session/editor/accepted-source ownership, declared request/reset replacement lifetimes, structural snapshot and busy adapters, and guarded native history. See `docs/DXF-STRUCTURAL-LABEL-HISTORY.md` for measured evidence, retained failures and limits. Production attachment, full focused-text, architecture, installed/client and daily-use qualification remain unfinished.


## Parent edit dispatch candidate

Beta90 captures parent editing defaults before modal/busy returns and shares composition eligibility with menu actions. See `docs/DXF-PARENT-EDIT-DISPATCH.md` for separate main/menu/DOM counters, retained failures and raw-native limits. Production/full focused-text/installed/client qualification remains unfinished.


## Development bound desktop adapter

Beta91 adds explicit development-only activation for the complete guarded bridge and separately named original recovery action. Source26/26; only native startup and Open cancellation qualified. Malformed fixture input prevented the disk workflow; see `docs/DXF-DESKTOP-BOUND-ADAPTER.md`. Production/installed/client readiness remains unfinished.


## Structural comparison-area history

Beta92 adds the actual isolated number original with structural source/session/selection guards and snapshot-aware fresh request/reload lifetimes. Bound native9 distinct cases and ordinary-preload1 separate case; retained setup/timing failures and scope are in `docs/DXF-STRUCTURAL-AREA-HISTORY.md`. Full production/architecture/client qualification remains unfinished.


## Assignment projected-area history

Beta93 adds isolated numeric originals for explicit assignment areas with exact row/source/owner/face/mode lifetimes and connected-card history preservation. Focused308/308 and native11 bound distinct cases plus1 separate ordinary-preload case; retained failures and limits are documented in `docs/DXF-ASSIGNMENT-AREA-HISTORY.md`. Full production/architecture/client qualification remains unfinished.


## Assignment member/check name history

Beta94 adds isolated memberLabel text originals with exact row/source/owner lifetimes and connected name/area history preservation. Focused333/333 and native12bound distinct cases plus1separate ordinary-preload case; private clipboard provider, retained source-guard failure and limits are documented in `docs/DXF-ASSIGNMENT-LABEL-HISTORY.md`. Full production/architecture/client qualification remains unfinished.


## Declared dead-load item label history

Beta95 adds isolated nested item labels with exact row/item membership and connected line/name/area history preservation. Focused370/370 and native13bound distinct cases plus1separate ordinary-preload case; private clipboard scope and remaining limits are documented in `docs/DXF-DEAD-LOAD-LABEL-HISTORY.md`. Full production/architecture/client qualification remains unfinished.


## Declared dead-load PSF history

Beta96 adds isolated numeric PSF with paired connected label/PSF history and exact item membership. Final49 PSF and370 affected cases pass in distinct focused runs; native13bound distinct cases plus1separate ordinary-preload case. Failures, repairs and qualification limits are documented in `docs/DXF-DEAD-LOAD-PSF-HISTORY.md`. Full production/architecture/client qualification remains unfinished.


## Boundary World X history

Beta97 adds isolated World X with exact boundary-draft ownership and explicit nested-modal dispatch confinement. Final50new and322affected focused cases; native10distinct bound+1separate legacy. Two failed native invocations and deferred lost/held-Y native qualification are documented in `docs/DXF-BOUNDARY-X-HISTORY.md`. Full production/architecture/client qualification remains unfinished.


## Paired boundary World Y history

Beta98 adds independent World Y with symmetric X/Y exact ownership, readiness and peer context. Focused431distinct cases (114paired X/Y); native14distinct bound+1separate legacy. Failed setup cases and unperformed Y stale-reply native qualification are documented in `docs/DXF-BOUNDARY-Y-HISTORY.md`. Full production/architecture/client qualification remains unfinished.


## Exact boundary commit ownership

Beta99 binds local boundary commit to the exact opening transaction and overwritten-field baseline, preserving late edits without ID rebinding. Focused472/472, including49new commit cases; native9bound+1separate legacy. One failed native expectation and the precise manual-area retirement correction are retained in `docs/DXF-BOUNDARY-COMMIT.md`. Full production/architecture/client qualification remains unfinished.


## Architecture wall-thickness draft

Beta100 adds the independent thickness original and guarded Add/Convert/Apply lifetime. See `docs/DXF-ARCH-WALL-THICKNESS-HISTORY.md` for scoped evidence and retained limits. Full readiness remains unfinished.


## Architecture wall base elevation draft

Beta101 adds independent base elevation with symmetric thickness peer guards and both-ready geometry consumers. See `docs/DXF-ARCH-WALL-BASE-HISTORY.md` for exact scoped qualification and remaining limits. Full readiness remains unfinished.


## Architecture bearing / wall-top draft

Beta102 adds independent wall top with symmetric three-original peer history and all-three-ready common geometry inputs. See `docs/DXF-ARCH-WALL-BEARING-HISTORY.md` for scoped evidence and limits. Full readiness remains unfinished.


## Architecture Start X draft

Beta103 adds an independent Add-only Start X original with reciprocal property-peer history guards and selected-wall-independent draft lifetime. Convert/Apply remain usable without Start X. See `docs/DXF-ARCH-WALL-START-X-HISTORY.md` for scoped evidence and remaining qualification.


## Architecture Start Y draft

Beta104 adds an independent Add-only Start Y original with reciprocal X1/property history guards. Both coordinate drafts survive property selection/load; Convert/Apply remain independent. See `docs/DXF-ARCH-WALL-START-Y-HISTORY.md` for scoped evidence and remaining qualification.


## Architecture End X draft

Beta105 adds an independent Add-only End X original with reciprocal X1/Y1/property history guards. All three coordinate drafts survive property selection/load; Convert/Apply remain independent. See `docs/DXF-ARCH-WALL-END-X-HISTORY.md` for scoped evidence and remaining qualification.


## Architecture End Y draft

Beta106 adds an independent Add-only End Y original with reciprocal X1/Y1/X2/property history guards. All four coordinate drafts survive property selection/load; Convert/Apply remain independent. See `docs/DXF-ARCH-WALL-END-Y-HISTORY.md` for scoped evidence and remaining qualification.


## Shared junction X history

Beta107 binds the X original to one exact selected junction, preserves same-target X/Y drafts and four Add histories, and guards seven peer histories. Move remains independent of Add/Convert/Apply. See `docs/DXF-ARCH-NODE-X-HISTORY.md` for evidence, retained failures and limitations.


## Shared junction Y history

Beta108 completes isolated X/Y originals for one selected junction, with independent retained drafts, eight reciprocal history guards and exact Move ownership. Four Add-coordinate histories remain independent. See `docs/DXF-ARCH-NODE-Y-HISTORY.md` for scoped evidence, retained failures and remaining qualification.
