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
| Geometry | Lines; circles/arcs with supported OCS transforms; straight polylines; complete XY ellipses; open nonrational cubic splines; polygonal solid hatches; polyface meshes and face primitives | Preserve supported analytic definitions. Bulges become separate segments; nonuniform circles/arcs and non-XY ellipses can become sampled paths. Elliptical arcs, rational splines and several mesh forms lack import routes. Keep approximation explicit. |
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

## Pending circular solid HATCH reference: LC-FMT-DXF-HATCH-CIRCLE

The native model and DXF writer support a solid fill with an analytic CIRCLE
boundary, while the importer currently accepts only straight polyline boundaries.
An independently authored reduced AC1018 fixture reproduces that discrepancy.
Its circle has center (12.5,-7.25), radius 5, bounds [7.5,17.5] by [-12.25,-2.25]
and analytical area 25*pi square millimeters. Its unrelated model LINE remains
(-20,15) to (80,15). Expectations do not come from production tessellation or
reimporting exporter output. A separate writer-record control confirms the
existing output shape; native persistence and a straight-filled rectangle are
positive controls.

Run `node --test tests/hatch-circle-reference.test.mjs` explicitly. This pending
reference is outside the selected passing candidate gate. It currently records
21 tests, 17 passing and four failing because the analytic fill is omitted:
the literal circle, a distinct center/radius with seed coordinates, and uniform
and reflected block transforms. Block centers are independently fixed at
(125,35.5) and (75,35.5), each radius 10. Unsupported-input controls cover partial
arcs, clockwise direction, inconsistent edge/path counts, actual two-loop holes,
valid two-edge circles, elliptical boundaries,
nonpositive radii, patterned fills, non-XY planes, elevation and nonuniform scale.
The original 19-case run (15 pass, four fail) is preserved. Independent review
made seed points distinct from edge centers and added valid multi-loop/multi-edge
controls. Gradient and associative-hatch controls remain unexecuted prerequisites
for a repair that must reject those forms. Reduced block fixtures omit modern
BLOCK_RECORD/330 ownership linkage and establish parser transforms only.
These rejection controls currently pass through the existing blanket edge-loop
rejection; they do not prove a new edge parser validates those cases.

The proposed first repair scope is one nonassociative solid, one external loop,
one complete counterclockwise circular edge at zero elevation in the XY plane,
retaining an analytic native circle under supported circle-preserving block
transforms. Header, edge and seed coordinates must be parsed in their own spans.
Keep other edge forms, holes, gradients, spatial projections and patterned fills
outside that scope. Review these boundaries before any product change; preserve
existing resource budgets, polygon handling and final document validation.
No repair approach has been spent. Runtime, beta17 manifest, passing gate and
installed application are unchanged; no application, converter, build or install
was run by this reference milestone. This is not AutoCAD acceptance.

The source encoding follows the supplied reference's HATCH and boundary tables,
printed pp.81 and 83-85, and degree-angle rule on p.7; see also Autodesk's
[Boundary Path Data](https://help.autodesk.com/cloudhelp/2017/ENU/AutoCAD-DXF/files/GUID-DC5215D6-E73F-4DFF-8BE9-01CA9610FAEE.htm).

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
