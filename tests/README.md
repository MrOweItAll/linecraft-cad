# Public generated test profile

The default public gate runs generated fixtures and independent numerical checks.
It does not require private client drawings or the author's desktop recordings.
Older already-public tests and samples are retained for provenance and further
development; they are historical material, not additional qualified default stages.
Do not run every test by glob and interpret that as the supported public gate.

The explicit [descriptor privacy reference](../docs/SCRIPT-DESCRIPTOR-PRIVACY.md)
is a pending security contract, not a selected passing gate. Run
`node --test --test-reporter=tap tests/script-descriptor-reference.test.cjs` to
retain the current four expected contract failures and eight lifecycle controls.
It uses fake HTTP/files only; actual Windows ACL/cross-account qualification is
not run. Runtime enforcement remains open.

The standalone directory observer has 23 portable tests in
`script-directory-observation.test.cjs`, selected by the candidate fast profile.
Its `supportedReferencePattern` result always leaves privacy unproven. The explicit
Windows command `pwsh -NoProfile -NonInteractive -File tests/script-directory-observer.test.ps1`
checks 19 synthetic descriptor-normalization references without applying ACLs.
PowerShell 7 is verified; Windows PowerShell 5.1 is blocked by host execution policy.
See the [observer scope](../docs/SCRIPT-DESCRIPTOR-PRIVACY.md#standalone-windows-metadata-observer).

Candidate fast selection also restores the three original synthetic structural
bridge/assignment/boundary suites and adds three independent literal references:
`structural-contract-reference.test.mjs`. The 72 restored plus three new cases
exercise source-bound V1/V2/V3 contracts, geometry and declared arithmetic. They do
not run the external calculator or fixture-generator CLI. See
[the reference calculations and limits](../docs/STRUCTURAL-CONTRACT-COVERAGE.md).

## Prerequisites

Use Node.js 24 LTS and `npm ci`. The lockfile pins Electron 44.9.3,
electron-builder 26.15.3 and Playwright 1.62.1. Dependencies must be installed in
this checkout; patched fast-uri and both undici major versions have exact compatible
overrides in package.json. No personal module path, global runtime or node_modules junction
is used. Ordinary application users do not need these development dependencies.

`npm test` is portable and needs no Python. Desktop tests/builds require Windows
x64. Their independent PDF reader also needs Python and PyMuPDF 1.28.0:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r tests/requirements-dev.txt
```

The runner uses that project venv. `CAD_PYTHON` can instead identify an explicitly
owned Python environment with the pinned requirement. Electron44's npm package
downloads its binary lazily; desktop commands explicitly bootstrap its pinned
local `install.js` when needed, validating the installed version. This initial
download requires network access (or Electron's verified download cache).
No separate browser download is needed: Playwright controls that runtime.

## Commands and exact scope

```powershell
npm test
npm run test:desktop
npm run unpacked
npm run release
```

- `npm test`: regenerate the independently authored numerical advanced sample;
  run **306 generated core cases** and explicitly exclude **12 private recording
  cases**, listed by full name in `public-core-exclusions.json`. Node24 omits
  excluded selections from TAP totals:306 executed +12 declared exclusions
  accounts for all318 original test declarations. References are never counted
  as passing. Then eleven named generated suites run without skips: ordinary
  grip coordinate policy, Perpendicular, command completion, TRIM, units,
  advanced geometry, layouts, viewport objects, viewport scales, equal-eave
  roofs and fixed-roof clearance.
- `test:desktop`: **32 actual hidden Electron application checks** and **9
  independent checks of the PDF actually saved by that application**. Fixtures
  are generated, not taken from client projects. The flow includes real pointer
  events, latched grip previews, confirmed edits, grouped Undo/Redo, snap and
  paper-scale preservation, native Save/reopen and PDF generation.
- `unpacked`: rerun the generated profile and source desktop flow, build a new
  Windows x64 application, verify the original **59 runtime files and 12 bundled
  resources**, then repeat the 32/PDF9 flow against that actual unpacked build.
- `release`: the same checks, then compile NSIS from that tested unpacked build.
  This creates `Windows-Release/Linecraft-CAD-1.36.0-Setup.exe`; it does not
  install it or modify file associations.

The gate fingerprints its explicit input closure and checks that it stays
unchanged. Source identity is verified before and after every gate; packaged
identity is verified before and after actual packaged/installed checks.

`npm run dev` launches source without an installer and with an isolated drawing
profile in `work/development-profile`. Renderer changes reload through the
current development watcher; main/preload changes require a restart. This makes
the edit/test cycle independent of installing release builds.

## Reports and evidence boundaries

The portable summary is `work/public-pure-results.json`. Gate summaries are
`work/public-test-results.json`, `work/public-test-desktop-results.json`,
`work/public-unpacked-results.json` and `work/public-release-results.json`.
Every attempt also retains its own logs and immutable results in
`work/public-gate-<command>-<timestamp>`.

Actual application reports are `tests/ordinary-grip-public-source-results.json`
and `tests/ordinary-grip-public-unpacked-results.json`. Native drawings, actual
PDFs, audit results and captures are under the report's unique
`work/acceptance/<prefix>-<timestamp>` folder. Profiles can contain temporary
control secrets; do not publish the profile directory. CI should upload only
selected reports, drawing/PDF and image evidence.

Native Open/Save/discard chooser responses are fixed test-owned stubs. The real
editor, native validation, filesystem writes and isolated PDF host still run.
Tests prevent the application from showing a window or reading/writing the OS
clipboard, and verify no HTTP requests. Hidden tests do **not** establish DPI,
focus, ordinary native chooser, physical mouse or installed human acceptance.
The runner-only installer CI may invoke:

```powershell
node desktop/dev-tools.cjs test-installed "C:\path\to\Linecraft CAD.exe"
```

That is a separate32/PDF9 hidden installed-binary test, not a claim of human
review or equivalence between Windows Server runners and a client workstation.
`tests/ordinary-grip-public-installed-results.json` records that flow.

## Planar paper SOLID regression

Run `node --test --test-reporter=tap tests/paper-solid-import.test.mjs` for the
36 synthetic source checks. Frozen beta3 digests in that suite prove preservation
of five old model-face outputs only; literal coordinates/areas establish the
new planar fill expectations independently. No private CAD is needed.

`npm run qa:candidate -- --manifest=qa/CANDIDATE-SOURCE-1.36.1-beta.6.json` also
runs the actual paper-SOLID workflow against source and unpacked applications.
It uses isolated hidden processes, owned chooser replies, the real controller
and production file/PDF services. The PDF reader keeps fixed 0.04 mm endpoint and
0.02 mm dimension tolerances plus opaque paint/order and 0.995 raster coverage.
These checks are separate from native Windows dialogs and installed acceptance.

## Ordered multi-sheet candidate coverage

The explicit candidate fast profile selects multisheet-reference.test.mjs. Candidate
application profiles run multisheet-workflow.cjs against their source/unpacked
executable, using hidden isolated profiles and owned chooser replies. Its independent
audit-multisheet-pdf.py checks actual page order, literal geometry, paper title-block
markers/ink and13 negative reader probes. The gate fingerprints all four new files.
See [the coverage record](../docs/MULTISHEET-QUALITY.md) for executed results and
the distinction from native, installed and client/font qualification.

## Registered-font candidate coverage

Candidate application selection also runs font-layout-workflow.cjs against source
and unpacked executables. For a focused invocation, supply an approved isolated
executable, the source entry or an empty argument for unpacked execution, a unique
`ordinary-grip-` prefix, and the explicit candidate manifest:

```text
node tests/font-layout-workflow.cjs EXE SOURCE_ENTRY_OR_EMPTY UNIQUE_PREFIX qa/CANDIDATE-SOURCE-1.36.1-beta.6.json
```

This needs Windows, the pinned PDF reader and locally registered regular Arial
and Times New Roman. Required unavailable fonts fail the stage; fallback is not
accepted as successful face fidelity. The independent auditor reads those fixed
installed font files in place under the system root, without packaging fonts.
It checks literal repeated-H advances/faces, baseline placement and synthetic A4
geometry, with nine measurements and seventeen negative reader controls. See
[the coverage record](../docs/FONT-LAYOUT-QUALITY.md). This is production PDF bridge
coverage with test-owned choosers, not plot-form/native-input or DWT acceptance.

Append `--architectural-fonts` after the manifest to select the separate ARCHITXT/
Technic repeated-H profile; use a different unique prefix for each profile. Its
independent `architectural_font_reference.py` resolves only those fixed registered
names, reads their existing faces in place and handles the verified Technic symbol
cmap without treating MuPDF's missing-ASCII-glyph fallback as an expected advance.
The regular fixture and reader defaults retain their original expectations.

`node --test tests/font-resources.test.mjs` exercises five synthetic service/plot
boundaries without actual font or registry changes. Candidate fast selection also
includes it. Missing-font/profile controls are distinct from missing-glyph coverage.

## Missing glyphs in an available registered profile

`node --test tests/missing-glyph.test.mjs` uses a deliberately sparse synthetic
profile to verify nine warning and preservation cases. Candidate fast checks select
this suite. Five expected failures are retained from pre-fix beta4.

The explicit `missing-glyph-workflow.cjs` takes the same executable/source-entry/
unique-prefix/manifest arguments as the registered-font workflow. It needs an
existing registered Technic face and checks real native persistence and production
PDF warning transport. It does not alter fonts or add that prerequisite to generic
CI. Its independent auditor checks eight measurements and eighteen rejection
controls, using a separately established unmapped U+2205 case. See
[the diagnostic record](../docs/MISSING-GLYPH-DIAGNOSTICS.md). Native input and
unsupported fallback-glyph shape/spacing remain separate acceptance work.

## Optional synthetic performance observations

performance-workflow.cjs accepts the same four executable/source-entry/unique-prefix/
manifest arguments. It measures seven actual hidden operations across one warm-up
and five measured rounds, against a frozen2,000-line profile. The separate stdlib
audit-performance.py reads hash-bound complete states and raw measurements with15
rejection controls. Benchmark files are fingerprinted but timing is not a default
gate or usability criterion. See [the baseline](../docs/PERFORMANCE-BASELINE.md)
for exact reproduction, saved-file reread scope, raw CSV, cache/frame boundaries
and unqualified workloads. Use only disposable source/QA-unpacked profiles.

## Explicit bounded reload/restart checks

reload-workflow.cjs uses the executable/source-entry/unique-prefix/manifest argument
shape above. Source mode requires shared exclusive development ownership: it
triggers the real watcher through stylesheet mtime and restores bytes/mtime. It
checks complete content/view, dirty/name, active-command cancellation and history/
selection reset, then controlled source-host profile recovery and intentional clean
close. Packaged mode checks disabled development reload and explicit saved-file
Open after a normal clean restart. The stdlib audit-reload.py binds all complete
files and rejects12 corrupt observations per variant. Existing historical suites
and results are preserved. See [scope and commands](../docs/DEVELOPMENT-RECOVERY-QUALITY.md);
crash/power-loss, draft/error recovery and native installed acceptance are distinct.

## Local synthetic development ledger

node --test tests/local-development-relay.test.cjs runs15 focused protocol checks
using retained disposable stores, including a real two-child claim race, fresh CLI
replay and simulated orphan pending-file recovery. It needs approved hardlink and
junction/symlink access on the chosen local filesystem. The explicit
local-development-relay-workflow.cjs takes a unique ordinary-grip- prefix and checks
18 actual CLI calls/8 immutable events, followed by audit-local-relay.py (stdlib).
These files are fingerprinted but not selected as default gate stages. See
[the protocol and limits](../docs/LOCAL-DEVELOPMENT-RELAY.md). No drawing execution,
production intake, outbound messaging or automatic worker is enabled.

## Import headline counts

node --test tests/import-headline.test.cjs selects seven tests of the actual
renderer function in a small text DOM. Literal report metadata covers six count/
format cases; warning/detail/modal text and nonmutation are separate compatibility
assertions. Candidate pure selection includes this suite. Candidate application
selection adds import-headline-workflow.cjs for source/newunpacked: actual original
synthetic DXF Open, independent model1/paper2 geometry, fresh headline/log and
complete SaveAs/New/Open. The three-check stage uses the same executable/entry/
unique-prefix/manifest argument shape above. See [the record](../docs/IMPORT-HEADLINE-COUNTS.md);
VM DWG labels are not actual DWG import or native fidelity evidence.

## Mixed paper profile

node --test tests/mixed-paper-reference.test.mjs runs4 new child references. Append
--mixed-paper to the existing multisheet-workflow.cjs executable/entry/prefix/manifest
arguments for targeted source/QA-unpacked A4portraitthenA3landscape execution. The
reader receives explicit --profile mixed-paper and requires producer identity;
regular remains the default. Mixed20measurements/23controls include raw page boxes,
rotation and literal physical geometry. The four pure checks are selected; default
application stage remains regular. See [scope and actual results](../docs/MIXED-PAPER-QUALITY.md).

## Synthetic plan/detail profile

node --test tests/plan-detail-reference.test.mjs runs4 new references. The separate
plan-detail-workflow.cjs uses executable/entry/prefix/manifest arguments and the
strict plan-detail reader profile. Independent50measurements/28controls include
16solidsegments,3polygonfills,11/22filled rounded-dash components and37/59 actual
432dpi raster samples. Original regular/mixed commands stay unchanged. See
[scope, failures and actual results](../docs/PLAN-DETAIL-QUALITY.md).

## Rotated annotation calibration

node --test tests/rotated-annotation-reference.test.mjs runs4 new tests. Explicit
rotated-annotation-workflow.cjs uses executable/entry/prefix/manifest arguments;
audit-rotated-annotation-pdf.py requires the matching profile and checks42
measurements plus28controls, including13segments/3filledarrows,exact semantictext,
independent text-baseline directions and14actual local1728dpi samples perpage.
Existing application profiles stay unchanged. See [scope](../docs/ROTATED-ANNOTATION-QUALITY.md).

## Registered rich-MTEXT calibration

node --test tests/richtext-reference.test.mjs runs4 references. Explicit
richtext-workflow.cjs accepts executable/entry/prefix/manifest arguments, requires
3available fixedTimesfaces with matchingrenderer/servicehashes and uses actual
persistence/PDFbridge. The independent auditor requires --profile richtext and
passes12measurements/26controls with directSFNTglyphmetrics andpositiveinkguards.
No fontassets are copied; no native Plot form/dialog claim. See
[scope](../docs/RICHTEXT-QUALITY.md). Existing default workflows stay unchanged.

## Synthetic structural file service

Candidate fast selects structural-files.test.cjs, structural-assignments-files.test.cjs,
structural-boundaries-files.test.cjs and structural-file-dispatch.test.cjs. Run them
under ordinary Node with --test and no application arguments. The37 original host
checks plus one literal V1 case and four callback-contract cases use fake Electron
and owned synthetic files. JSON reports stay under the QA run or source work
folder. See [the scope](../docs/STRUCTURAL-FILE-COVERAGE.md); native UI and real
external-engine execution are not covered.

## Non-inspector diagnostic

Candidate fast selects the eight cases in non-inspector-contract.test.cjs. The
explicit non-inspector-websocket.test.cjs needs approved loopback access; it is
fingerprinted but not a portable gate stage. non-inspector-probe.cjs is an explicit
Windows diagnostic with Node24 and PowerShell7, never a default application stage.
Its source listener-ownership prerequisite currently fails closed; do not rerun
Electron unchanged. See [scope and actual limits](../docs/NON-INSPECTOR-PROBE.md).


## Rejected fence recovery

`node --test tests/atomic-batch-independent.test.mjs` runs eight independent
synthetic trim/erase fence cases. A per-editor one-shot state-read fault fires
only after a proven accepted first mutation; it is not a malformed-file or GUI
claim. Cases cover selection/revision/content recovery, a content-dirty oracle,
clean and existing Undo/Redo history, earlier accepted edits, successful trim and
erase grouping, and pre-mutation rejection. The candidate fast profile includes
this suite and fingerprints beta8's beta7 parent manifest. See
[the bounded result](../docs/ATOMIC-BATCH-FAILURE-RECOVERY.md).


## Pending transform atomicity reference

`node --test tests/transform-atomicity-reference.test.mjs` is an explicit pending
LC-REL-01 contract, not a selected passing gate. On beta8 it produces four passes
and five expected failures across nine tests. Artificial per-editor read faults
occur after the literal two-object MOVE assignment at commit follow-up or history
snapshot; successful MOVE/typed ROTATE and invalid-input controls remain separate.
No normal drawing-loss, renderer dirty, native or installed claim follows. See
[the observations and proposed recovery boundary](../docs/TRANSFORM-FAILURE-BOUNDARIES.md).
Do not run all retained references by glob and call that the supported passing
profile; preserve these failures until the bounded recovery contract is repaired.


## Pending differential transform recovery reference

`node --test --test-concurrency=1 tests/transform-differential-reference.test.mjs`
is an explicit pending contract, outside the selected passing candidate profile.
Its reviewed beta8 result is 44 checks: 17 passes and 27 expected failures across
49 cached scenarios, with no harness errors. It covers repeated/single COPY,
MIRROR, typed/point ROTATE, mixed paper geometry/viewport and selected history
publication boundaries with literal success controls. No runtime repair occurs.
See [the fault envelope and remaining guard contract](../docs/TRANSFORM-DIFFERENTIAL-REFERENCES.md).
Optional LINECRAFT_REFERENCE_REPORT output is private: synthetic traces include
local stack paths. Do not run all retained pending references by glob and report
a green candidate gate or ordinary-input corruption finding.


## Beta9 terminal checkpoint recovery

Beta9 now selects transform-atomicity-reference.test.mjs (9),
transform-differential-reference.test.mjs (44), and the new
transform-checkpoint-preparation.test.mjs (8): all61focused checks pass. The first
two retain their original bytes and historical pending-beta8 descriptions above.
The preparation suite includes early/late one-shot capture failures, actual prior
history traversal, no tentative allocation and unrelated UI callback compatibility.
The candidate fast profile is45stages/1,122checks/215inputs. See
[the bounded repair and measured added cost](../docs/TRANSFORM-CHECKPOINT-RECOVERY.md).
Optional synthetic stack reports remain private. No native/file-loss/installed
or broad all-command atomicity claim follows.


## Existing-file save and native-import isolation

`node --test --test-concurrency=1 tests/save-isolation-reference.test.cjs`
runs36checks:31actual-main/fake-Electron/owned-filesystem cases and5real-core
malformed/successful import/history cases. The explicit candidate profile selects
it, now46stages/1,158checks/216inputs on beta9. Production main/core bytes and
manifest remain unchanged. See [the matrix and limits](../docs/SAVE-IMPORT-ISOLATION.md).
The test-only read-only association observer is appended in memory, never exported
by production. Optional LINECRAFT_SAVE_ISOLATION_REPORT includes local paths/raw
errors and must remain private. Real renderer/native/converter/crash acceptance
is not inferred; cleanup-denied and collided fixtures are intentionally retained.


## Renderer Save/Open/discard source functions

`node --test --test-concurrency=1 tests/renderer-isolation-reference.test.cjs`
runs 64 named VM scenarios plus inventory (65/65). It extracts actual fingerprint,
Save/discard/replacement/Open bodies and uses real core editors and zoomExtents
with explicit UI/IPC adapters. Rejected bridge Promises propagate from these
functions; runAction/full renderer integration is outside this reference.
The candidate profile selects it: 47 stages / 1,223 checks / 217 inputs on unchanged
beta9 runtime. See [oracles and limits](../docs/RENDERER-ISOLATION-REFERENCES.md).
Optional LINECRAFT_RENDERER_ISOLATION_REPORT must remain private. The initial
fixture void-API failure is preserved and is not a production defect.


`file-diagnostics-reference.test.cjs` runs actual main source under fake Electron
and owned files:22 controls for ordinary Save/Open/import diagnostic/privacy and
compatibility contracts, with canned import dispatch and no application/converter.
See [the scoped record](../docs/FILE-OPERATION-DIAGNOSTICS.md).


`development-state-reference.test.cjs` uses the shared Node-only
`development-state-host.cjs`:43 source/fake-host checks for development association
and discard/queued-adoption boundaries, owned profiles and no application/watchers.
See [the bounded record](../docs/DEVELOPMENT-STATE-REFERENCES.md).


`paired-recovery-reference.test.cjs` is an explicit pending safety contract,
not selected by the passing fast profile. Its10checks currently give6pass/4fail
with9source-model scenarios. A write barrier preserves unrelated synthetic A
before temporary creation. See [the pending record](../docs/PAIRED-RECOVERY-REFERENCES.md).


`development-identity-contract.test.cjs` is a pre-implementation recovery contract,
excluded from the passing fast profile. Its14checks currently report3pass/11fail:
nine protected routing probes and two absent-binding prerequisites, with13scenario
records. See [the bounded reference](../docs/DEVELOPMENT-IDENTITY-REFERENCE.md) and
[ADR-001](../docs/ADR-001-DEVELOPMENT-RECOVERY-IDENTITY.md).


`recovery-protocol-reference.test.cjs` is an explicit pending prerequisite pack:
37 checks, 6 pass and 31 expected failures across 36 semantic records. It is
excluded from the passing profile and bound only as an auxiliary input. See
[the reference and limits](../docs/RECOVERY-PROTOCOL-REFERENCE.md). Optional
LINECRAFT_RECOVERY_PROTOCOL_REPORT contains private local evidence.


## Pending renderer recovery negotiation

`node --test --test-concurrency=1 tests/recovery-negotiation-reference.test.cjs`
is a separate pending contract:23checks,4pass(three controls plus inventory)
and19expectedfailures across22namedcases, with no final harness errors.
It is auxiliary-only, excluded from the selected passing fast profile. Optional
LINECRAFT_RECOVERY_NEGOTIATION_REPORT writes private local traces only.
See [the source adapters, manual-clock expectations and limits](../docs/RECOVERY-NEGOTIATION-REFERENCE.md).
No main/preload/realIPC/native/application execution or working deadline follows.
The unchanged protocol37,identity14 and paired10 references were not rerun.


## Pending recovery ownership reference

`node --test --test-concurrency=1 tests/recovery-ownership-reference.test.cjs`
is explicit and auxiliary-only:18checks,8pass(seven controls plus inventory),
10expectedfailures and17namedcases, with no unexpected harness errors.
Actual main generation probes and renderer runAction/queue ownership projections
are distinguished in [the scope record](../docs/RECOVERY-OWNERSHIP-REFERENCE.md).
Optional LINECRAFT_RECOVERY_OWNERSHIP_REPORT contains private local traces.
The unchanged renderer23/protocol37/identity14/paired10 packs were not rerun.


## Beta11 recovery qualification

The candidate fast profile now selects all five frozen recovery packs:102/102
checks pass. Historical pending descriptions above retain their beta10 scope.
Fresh beta11 fast qualification is54stages/1,390checks/227inputs.
See [the source repair, fixture adaptations and limits](../docs/DEVELOPMENT-RECOVERY-BINDING.md).
No application/native/installed or real-transport acceptance follows.


The explicit pending converter lifecycle/warning reference is run with
`node --test tests/converter-lifecycle-reference.test.cjs`. Its frozen result is
28 checks:21pass/7expectedfail,27namedcases and zero unexpected harness errors.
It is fingerprinted as an auxiliary, excluded from passing candidate acceptance;
the selected beta11 profile is54/54stages,1390checks,228inputs. See
[its contract and fake-process limits](../docs/CONVERTER-LIFECYCLE-REFERENCE.md).
Do not substitute teardown closure for bounded product settlement or infer real
converter/process-tree/native acceptance from these source projections.


Beta12 selects the expanded converter lifecycle pack:48/48checks(47namedplus
inventory), including deferred cleanup/admission and reviewed warning-path cases.
The fresh selected profile passes55/55stages,1438checks,229inputs. The older
pending28 result above is historical beta11 evidence. See
[the repair and precise limits](../docs/CONVERTER-SETTLEMENT-CUSTODY.md).


Run the pending import-budget reference explicitly with
`node --test tests/import-budget-reference.test.mjs`. Frozen result:26checks,
19pass/7expectedfail,25named and no unexpected errors. It is an auxiliary only;
selected55/55stages,1438checks,230inputs do not qualify pending options. See
[the literal work/geometry oracles and limits](../docs/IMPORT-BUDGET-REFERENCE.md).
No production default or mid-parse/renderer cancellation is established.


The superseding work reference has36checks (20pass/16expectedfail), and
`node --test tests/import-cancellation-reference.test.cjs` has21checks
(6pass/15expectedfail), both with zero final unexpected errors. They are pending
auxiliaries, bound among231inputs and excluded from selected55/55stages and
1438checks. See [the reviewed contract](../docs/ADR-002-IMPORT-WORK-CANCELLATION.md)
and [source projection limits](../docs/IMPORT-BUDGET-REFERENCE.md). Runtime remains
beta12, zero LC-REL-04 repair approaches used; the older26-check record is history.


Beta13 selects import-budget36, import-cancellation22 and import-budget-compatibility9:
67/67pass, zero unexpected errors. The selected fast gate is58/58stages,1505checks,
233inputs, including converter48/recovery102. Separate legacy importer21 and
actual DXF24 are outside that total. Earlier pending results above are history.
See [the repair and projection limits](../docs/IMPORT-WORK-CANCELLATION.md).


The new performance-workloads-reference.test.mjs is a selected33-check headless
fixture/protocol suite. The separate stdlib audit-performance-workloads.py passes
25checks including15semantic corrupt copies; these are outside selected1538.
Four synthetic definitions and582planned rows are not measured CAD performance.
The selected profile is59/59stages/1538checks/237inputs, with unchanged beta13
runtime and original beta5 benchmark artifacts. See
[protocol, literals and limits](../docs/PERFORMANCE-WORKLOAD-CONTRACT.md).


performance-plan-loader.test.cjs selects60metadata-only checks; the expanded
source profile is60/60stages,1598checks,239inputs. Independent trusted pins are
separate from producer claims; all returned launch/geometry/environment flags
remain false and observed performance rows remain0. The retained stdlib25 audit
was not rerun. See [loader contract, failures and limits](../docs/PERFORMANCE-PLAN-LOADER.md).

Run the explicit pending flat-surface coverage reference with
`node --test --test-reporter=tap tests/mesh-surface-coverage-reference.test.cjs`.
Its frozen result is 11 tests: 9 pass, 2 expected seam-uniformity failures, exit 1.
Exact production paint traces feed independent unit-pixel coverage arithmetic;
this is not a browser raster test. It is outside the selected passing profile,
whose existing 241 input hashes remain unchanged. See
[the mechanism, controls and limits](../docs/MESH-SURFACE-COVERAGE-REFERENCE.md).


Beta15 selects the expanded mesh coverage reference: 15/15 analytic checks,
plus 17/17 exact-production renderer checks. The new fast gate is 62/62 stages,
1,630 portable checks and 243 inputs. The older 11-test pending result above is
historical beta14 evidence. Surface-colored internal edges pass the bounded
paint model; actual repaired browser rasters have not run. Corner/sliver bounds
are not pixel acceptance. See [current scope and limits](../docs/MESH-SURFACE-COVERAGE-REFERENCE.md).


Beta32 adds `dxf-capture-validator-reference.test.mjs` and
`source-manifest-additions.test.cjs` to the bounded source gate. Independent literal
capture spans, rejected hostile shapes, unchanged importer controls and explicit
manifest additions are synthetic source evidence. No native custody or app
acceptance follows. The published source manifest and older candidates are immutable.

`dxf-import-graph.test.cjs` isolates the actual development dependency guard with
inert filesystem data; it does not start Electron or qualify application reload.


Beta33 adds `dxf-document-generation.test.mjs` (12 cases) and
`dxf-generation-reentrancy.test.mjs` (7 cases) to the selected source gate. They
exercise actual core identity, serialization/API compatibility, import and idle
history boundaries, local Undo and bounded counter exhaustion across callbacks.
The reduced counter limit is lexical per isolated module; no native custody or
execution at the real maximum count is claimed.


Beta34 adds `dxf-editor-preparation.test.mjs` (35 cases) and
`dxf-preparation-boundaries.test.mjs` (49 cases), with immutable synthetic literals
under `fixtures/editor-preparation`. Actual core preflight/release exercises fixed
budgets, descriptor purity, history/ID preservation and private owner admission.
No commit, Linecraft/3 or source attachment is implied.


Beta35 adds `dxf-editor-commit.test.mjs` (9), `dxf-commit-lifecycle.test.mjs` (167),
and `dxf-commit-refinements.test.mjs` (9), sharing immutable preparation literals
and new `fixtures/editor-commit` inputs. Tests cover actual ordinary reserve/commit,
full native history, all94 members, callback conflicts and descriptor preservation.
No Linecraft/3, attachment, native or renderer/main qualification follows.


Beta36 adds `dxf-native-envelope.test.mjs` (153 cases) and independent synthetic
`fixtures/native-envelope` literals. The pure core validator exercises exact essential
authority, recursive descriptors, complete normalized UTF8 budgets, full native
projection, detached results and unverified status. Editor /3 admission stays disabled.

The additional `dxf-envelope-own-fields.test.mjs` pins four inherited-essential
field regressions with exact descriptor restoration in finally blocks.


Beta37 selects `dxf-source-preparation.test.mjs` (84 cases) and fingerprints the
complete independent `fixtures/source-preparation` literals and byte counts. It
checks actual capture/import/validator composition controls, same-source metadata
and projection, supported/unsupported separation, strict option descriptors and
ceilings, static errors, native combined overflow and fully detached output.
Original and strengthened prerequisite baselines remain private and immutable;
the public suite uses only repository-relative synthetic fixtures. No native or
current-editor /3 admission is exercised. See DXF-SOURCE-PREPARATION.md.

Independent review adds three `dxf-preparation-option-names.test.mjs` cases for
root/capture/custody own constructor, toString and __proto__ keys. All nine
combinations must refuse with static LIMITS; ordinary Object prototype names
never grant option authority. These augment the84-case composition suite.


Beta38 selects `dxf-release-preflight.test.mjs` (85 cases) and fingerprints all
eight `fixtures/release-preflight` inputs. Complete independent literals, genuine
ordinary history/generation/IDs, exact native/history/entry budgets, release-only
ticket lifecycles, detachment and negative /3 admission controls are source-only.
The public suite changes only imports/fixture paths from the reviewed oracle;
all assertions and immutable historical failures are preserved. See
DXF-RELEASE-PREFLIGHT.md for private-quiescence and memory-evidence limits.

An additional independent `dxf-release-preflight-format.test.mjs` control pins
raw format-getter refusal without invocation before route classification. This
is a regression guard for the new branch, not a newly reproduced historical defect.

The first required gate stopped at17/18stages: the existing153-case pure-envelope
suite had151passes and two historical controls still requiring valid /3 prepare
refusal. Those originals remain preserved. Only those two public controls now
expect complete release-only preparation, failed commit and rightful release;
constructor/import/reserve refusal and native/generation/member/history assertions
remain. This is the authorized API evolution, with no further runtime repair.


Beta42 `dxf-custody-reservation.test.mjs` adds8 publication, callback and native-history controls. Frozen selected48-case evidence is retained privately; source-only results do not qualify desktop custody.


`dxf-checkpoint-pair.test.mjs` runs42 actual renderer-function/genuine-editor cases:30 paired recovery controls with explicitly amended complete-native custody expectations and12 saved-view, Save/discard and diagnostic controls. Ordinary expected strings remain unchanged. No Electron or installed profile is used.


Beta44: `tests/dxf-export-guard.test.mjs` covers15 source-level renderer/main DXF refusal and ordinary controls, including real resource sidecar rollback over an inert filesystem. See docs/DXF-EXPORT-GUARDS.md for scope and limits.

## Beta45 main document authority

Dormant main adoption and immutable accepted text/binding/owner are implemented with exact bound metadata, CAS/owner rechecks and fail-closed legacy effects. Public32 and export-guard15 focused checks pass; private frozen main18 passes. Renderer/preload attachment, recovery and desktop qualification remain pending. See [DXF-MAIN-AUTHORITY.md](../docs/DXF-MAIN-AUTHORITY.md).


## Beta46: renderer acknowledged adoption

Dormant renderer synchronization coalesces complete native snapshots using an acknowledged transport cursor. Existing-editor custody admission uses real reserve/main-validation/synchronous-commit, with quiescence checks, stale/lost-reply quarantine and real clipboard/script pending tracking. Output binding does not bypass the main legacy-output refusal. Production preload/acquisition/native Save/reopen/original recovery remain incomplete; attachment, integrated readiness and daily-use readiness stay false. See DXF-RENDERER-ADOPTION.md and the exact selected-source gate receipt.

## Beta47: dormant transactional desktop acquisition

Native/DXF acquisition stages a bounded stable source, reserves the real existing editor, adopts exact main authority, commits synchronously, and then acknowledges file association. Forty-nine new cases and135 affected focused checks pass, including full native custody, source preservation and stale/lost-reply quarantine. Production preload/Open/launch, dirty-discard, bound Save/reopen, original-source recovery and desktop qualification remain unfinished; attachment and integrated readiness stay false. See [DXF-DESKTOP-ACQUISITION.md](../docs/DXF-DESKTOP-ACQUISITION.md) and the selected-source gate receipt. Prior completed suites remain historical evidence.

## Beta48: bound native Save and dirty-discard

Dormant accepted-document Save writes immutable main text through guarded atomic rename; exact confirmation, captured full-native baseline and owned dispatcher leases preserve late edits and quarantine stale/lost replies. New55 cases and281 affected focused checks pass, including real owned-file faults and DXF acquisition -> native Save -> core reopen with original source preserved. Production preload/attachment, separately named original recovery, remaining output guards and desktop qualification remain unfinished. See [DXF-BOUND-SAVE-DISCARD.md](../docs/DXF-BOUND-SAVE-DISCARD.md). No installed/client/daily-use readiness is claimed.

## Beta49: separately named decoded-original recovery

Accepted main custody supplies the actual neutral core reader for a separately named DXF recovery action. Guarded create-only publication refuses existing/concurrently created destinations and preserves native identity, dirty state and saved baseline. New30 actual-file cases pass with an approved test-only override; managed-sandbox hard-link EPERM evidence is retained. Production attachment and desktop qualification remain unfinished. See [DXF-ORIGINAL-RECOVERY.md](../docs/DXF-ORIGINAL-RECOVERY.md).

## Beta50: bound New and Close lifecycle

Bound New reuses staged replacement with complete custody Undo/Redo, cleared native association and exact saved-baseline acknowledgment. Close captures its original renderer identity before dirty confirmation and dispatches only under current main authority, without resetting association or deleting recovery. New37 focused cases and227 affected checks pass; both independently identified Close races were reproduced and corrected. Production attachment and actual desktop close/restart remain unqualified. See [DXF-BOUND-LIFECYCLE.md](../docs/DXF-BOUND-LIFECYCLE.md).


## Beta51: bound Open command

Ordinary Open uses staged acquisition under the actual dispatcher lease, with clean-or-authorized-discard checks through main validation and initial renderer identity checks across dirty confirmation. Native and DXF custody, saved-baseline/history, cancellation and lost replies have17new cases; affected244/244 pass. Production preload, queued launch/Open and actual desktop qualification remain unfinished. See [DXF-BOUND-OPEN.md](../docs/DXF-BOUND-OPEN.md).


## Beta52: bound queued native Open

Main-only queue claims retain the exact head through existing-editor commit and consume it synchronously with guarded finish publication. The bound pump owns an exact operation/action lease, distinguishes explicit cancellation from failed Save, and stops on uncertain delivery.40new cases and284affected checks pass. Production attachment still requires explicit queue retry/reconciliation, initial/reload authority and actual desktop qualification. See [DXF-BOUND-QUEUED-OPEN.md](../docs/DXF-BOUND-QUEUED-OPEN.md).


## Beta53: explicit queued Open retry

Retry Open is available under the bound bridge only for usable current authority or a known same-editor local conflict. It preserves the exact queued head, reconciles explicitly, and schedules the normal dirty-protected pump after acknowledgment. Unknown delivery and unresolved acquisition remain blocked.20new cases and304affected checks pass; production preload/bootstrap/reload and native qualification remain unfinished. See [DXF-QUEUED-OPEN-RETRY.md](../docs/DXF-QUEUED-OPEN-RETRY.md).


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

dxf-reference-search-field.test.mjs exercises20 real renderer/main guards with an explicit native-edit dispatch stub. Native browser history/clear/Escape, modal lifetime and Run focus evidence is separate and retains the initial11/18 and targeted7/7 results; see docs/DXF-REFERENCE-SEARCH-HISTORY.md.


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
