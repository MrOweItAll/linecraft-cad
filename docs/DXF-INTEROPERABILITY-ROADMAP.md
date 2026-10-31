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

Snapshot: beta16, source `4bf43387a62e254916f4ecdb816753a93ff01eb1`.
These are source routes and known limits, not new executed interoperability
results. Primary code is `dwg-import.mjs` and `core.mjs`; existing tests include
`tests/core.test.mjs` and `tests/viewport-import-fixtures.mjs`.

| Area | Current implemented subset | Fidelity and editing targets |
| --- | --- | --- |
| Geometry | Lines; circles/arcs with supported OCS transforms; straight polylines; complete XY ellipses; open nonrational cubic splines; polygonal solid hatches; polyface meshes and face primitives | Preserve supported analytic definitions. Bulges become separate segments; nonuniform circles/arcs and non-XY ellipses can become sampled paths. Elliptical arcs, rational splines and several mesh forms lack import routes. Keep approximation explicit. |
| Units and coordinates | Unitless, inch, foot, mm, cm and metre model units; unchanged raw model coordinates; paper geometry normalized to mm; entity OCS handling | Extend only with independent unit/OCS oracles. Unsupported unit codes fall back to unitless; display formats, widths, thickness and UCS restoration have limits. Never silently flatten or round stored geometry to make a test pass. |
| Blocks and attributes | Ordinary INSERTs expand through base points, nesting, OCS, arrays, rotation, mirroring and nonuniform scaling; native flat blocks export as BLOCK/INSERT | Import loses block identity/grouping and attributes; xrefs are skipped. Native block contents are restricted. Editable block and attribute preservation needs its own representation and round-trip tests. |
| Layouts and viewports | Multiple layouts, persisted ownership, inactive paper BLOCKS, paper/media/margins, rectangular viewport frames, centers, scale, lock and frozen layers; polygon-clipped viewport export | First investigate viewport-only layout omission. Polygon clipping, perspective and full presentation are not restored on import; some unsupported paper 3D content rejects the import. Sheet sets and mixed viewport border plotting do not fully round-trip. |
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

**Ready for a source-only regression; no failure has yet been executed.**
The importer currently skips a layout when all its owned paper records are
VIEWPORTs (`dwg-import.mjs`, layout loop). Existing viewport import fixtures add
a paper LINE, so they do not establish behavior without that sentinel. This
source inspection predicts omission, rather than proving a runtime failure.

Prepare a small hand-authored ASCII DXF containing one model ruler, one paper
layout and one floating viewport, plus a paired control differing only by a
paper LINE. Freeze literal expected paper dimensions, viewport frame, model
center, scale, ownership and original model coordinates. Include an inactive
paper BLOCKS layout and two distinct layouts to check attribution. Distinguish
the overall paper navigation viewport from the floating model viewport. Exercise
valid block-record ownership and layout naming; do not loosen ownership or
accept malformed layouts just to make the case pass.

Run only the focused headless regression first and preserve its exact output.
If it fails as predicted, independently review the oracle and identify the
smallest correction before spending a repair approach. Product repairs used: 0
of at most 2 for this new issue. Application/native/PDF/installer/converter
execution and publication are not authorized by this reference intake. A later
separate candidate is the writer/importer HATCH asymmetry; do not combine it
with layout preservation.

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
