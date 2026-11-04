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
