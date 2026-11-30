# ADR: incremental DXF drawing-database integration

Status: accepted; parser and input-version packets integrated in beta20 source.
Date: November 1, 2026.

## Context

The existing editor already supplies the shared semantic drawing, commands,
script transactions, undo/redo, native persistence and DXF export. The importer
already retains ordered repeated tags in its temporary record representation.
Replacing these working modules would duplicate existing behavior.

The current semantic schema does not preserve arbitrary source records, source
handles, XDATA, extension dictionaries or proxy payloads. Import expansion also
loses block-instance identity. Rendering success does not establish preservation.
The existing DXF-INTEROPERABILITY-ROADMAP.md remains the capability narrative;
qa/dxf-capabilities.json adds operation-specific evidence slots for the 73 named
record families in the reference contents. Unmapped evidence stays unverified.

## Decision

Extend the current modules in small end-to-end packets. The current semantic
fields in core.mjs remain authoritative for supported edits. Rendering geometry,
snaps, tessellation and bounds remain derived. Do not add a second editor/API.

The first packet strengthens readDXF's section envelope before schema decoding.
It validates SECTION/name/ENDSEC/EOF transitions and complete code/value pairs,
without sorting tags or requiring full TABLE scaffolding. It returns structured
errors before importDXF constructs a candidate editor. The existing desktop
adapter continues to validate the candidate before returning it to its caller.

Future packets must extend normalization, snapshots and native serialization
together. Explicit input-version metadata precedes a source-custody envelope.
That envelope must distinguish graphical records, nongraphical objects, typed
symbol tables, block definitions/instances, spaces/layouts and opaque content.
Identity uses hexadecimal strings, including DIMSTYLE code 105; ownership and
pointer classes must remain distinct. Clone/delete/merge reference rules and
XDATA handle remapping need their own fixtures before enabling those operations.

Opaque source cannot be attached as an unrestricted fallback export. A defined
edit must reconcile its authoritative semantic fields with ordered source tags;
unknown dependencies require refusal/rollback, with intact recoverable source.
Same-version unchanged preservation, safe editing and cross-version conversion
are separate evidence states. No opaque preservation is implemented here.

Geometry work must reuse the existing coordinate/transform services and preserve
analytic parameters. Native properties retain stored values and derive effective
layer/block/viewport appearance. Blocks, dimensions and title blocks must retain
their identities rather than defaulting to unrelated display primitives.
Existing UI, scripts and context-menu actions continue through shared commands.

Plotting work must distinguish model, paper, viewport and plot units. Inch-based
controls and fractions remain requirements for Letter, Tabloid, ARCH C and ARCH D.
DXF PLOTSETTINGS physical fields retain their specified millimeter storage units.
The 48-inch line at 1:48, explicit foot/inch site-scale cases at 1:360, and ARCH D
1728-by-2592-point page boxes remain future packet acceptance fixtures. They are
not newly qualified by parser tests. VPORT tables and VIEWPORT entities remain
separate record families.

## Options and consequences

An unrestricted source blob without invalidation rules would preserve bytes but
permit stale or inconsistent export after editing. A whole database rewrite would
replace working transactions before there is migration evidence. Incremental
schema/custody adapters make each dependency and loss boundary independently
reviewable, while leaving full graph fidelity an explicit unfinished requirement.

ASCII decoding, envelopes, schema decoding, reference resolution, validation and
serialization remain distinct responsibilities, introduced only as packets use
them. Binary DXF remains unsupported with an explicit diagnostic. The baseline
edition is AC1018-era; the existing writer emits AC1027, whose coverage requires
separate version evidence. DWG conversion remains a separate boundary.

## Evidence and next action

See qa/dxf-source-index.json for verified reference anchors and the scoped
supplemental source. tests/dxf-section-reference.test.mjs covers malformed
envelopes, transports, ordered unknown tags, bounded diagnostics and the actual
desktop adapter's candidate boundary. Full renderer/native-open, independent
reader and AutoCAD verification remain unexecuted.

The integrated parser packet has a separate reviewed beta19 source identity.
Application and installed qualification remain separate. Declared input-version
persistence is specified in DXF-SOURCE-VERSION.md. Next, define bounded opaque
custody and typed graph rules before claiming preservation.

## Bounded ordered capture prerequisite

DXF-SOURCE-CUSTODY.md freezes the decoded-source capture API and later native,
reference and unsafe-operation gates. Beta22 adds captureDXFSource as an explicit
parser API retaining the original string, every admitted pair and distinct
section spans. Normal readDXF/import output and fixed writer remain unchanged.
It provides no native opaque custody, typed-reference classification or export
fallback. Native persistence and graph-safe editing remain future gated slices.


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

The command reference query now has one original isolated native search lifetime, exact session/category revisions and connected result Run guards. Parent result/category rerenders preserve the query identity. The remaining focused controls, production attachment and native/client paths still require their own evidence.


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
