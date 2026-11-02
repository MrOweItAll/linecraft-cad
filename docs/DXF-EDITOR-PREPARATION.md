# Ordinary existing-editor preparation and release

Current scope: beta42 supports validated Linecraft/3 construction, existing-editor
import, private readers and staged reservation/commit. Release-only preparation is
available from ordinary or custody-current editors. See
[custody reservation](DXF-CUSTODY-RESERVATION.md) and
[release-only preflight](DXF-RELEASE-PREFLIGHT.md). The beta34 account below is
historical; its 94-member API and /3 refusal boundaries are not current status.

This child implements only prepareEditorDocumentReplacement(editor,native) and
releaseEditorDocumentReplacement(editor,ticket), as core module exports. The editor
retains its exact 94 own members. No commit export or success stub is introduced.
The parent transaction protocol remains a separate integrated acceptance target.

Preparation authenticates the genuine editor and its saved state alias privately.
It validates descriptor-safe, detached native input, uses existing normalization,
and returns exact own enumerable data {ok:true,changed:false,reservation,text}.
The empty frozen reservation is authenticated only by private owner/slot identity.
Text is the complete normalized ordinary native JSON, pretty printed with 2 spaces.
Object and JSON string inputs share validation. /1 and /2 use existing native schema;
omitted format retains ordinary defaults. /3 and any own dxfCustody field refuse.
Top-level native projection fields are the existing ordinary document fields,
including format and dxfMetadata (preserved; never synthesized);
unknown/transient fields refuse, including architectureDerived. No custody is erased.

Native input must be plain/null-prototype own enumerable data, recursively, with
dense ordinary arrays and no extra array fields. Explicit undefined, function,
symbol, bigint, nonfinite numbers, getters, toJSON, hidden/symbol/inherited authority,
custom prototypes, cycles, depth above128 or over2,000,000 examined own properties
and array slots refuse before normalization/stringification. Descriptor traversal
is iterative and bounded. Direct input is unproxied plain data; Proxy traps remain
outside the no-callback guarantee, but nested preparation cannot steal a slot.
Root container depth is0; each nested container adds1. Each enumerable data key
costs1, including array indices but excluding the mandatory array length descriptor.
The limit counts detached occurrences, so repeated noncyclic aliases are allowed
and copied independently; ancestor cycles refuse. The limit is per copied graph.

The genuine saved live state and both history stacks are copied using descriptors
before measurement; live undefined ordinary fields are allowed. Its public state
alias must remain an own enumerable data property pointing to the genuine state.
Harmless replaced public serialize/getModelView functions are ignored. Preparation
does not call mutating live snapshot, result, record, allObjects or public methods.
It reflects private model-view/scopes without stamping scopes or consuming IDs.

Quiescence includes public command state, private pending transactions/edit/cut
buffers and beta33 replacement-in-progress state. Masking public prompts does not
make an active editor idle. Check BUSY before observing candidate properties.
Private preparation-in-progress admission precedes candidate/state descriptor
inspection; it is always cleared, including failure. Generation exhaustion refuses
before input hooks. Preparation does not increment or reserve future generation.

Native size is UTF8 byte length of complete normalized pretty candidate text,
ceiling26,214,400. History charge is recomputed from CURRENT before/after data for
every retained Undo AND Redo entry: 2*(compact(before).length+compact(after).length).
Then add 2*(compact(fullCurrentNative).length+compact(fullCandidateNative).length)
and one entry. Ceilings are67,108,864 bytes and300 entries. Do not trust cached bytes,
prune history, use a scratch editor, or modify state, diagnostics, selection, IDs,
clipboard, history, generation or ordinary edit behavior to make preparation fit.

createEditor(initialState, options?) captures tightening-only custodyLimits once.
Omitted/undefined options and plain/null-prototype empty options use defaults.
Only own enumerable data custodyLimits is accepted; a present undefined is invalid.
Limits are own enumerable data positive safe integers maxNativeBytes,
maxHistoryBytes,maxHistoryEntries, each at/below its ceiling. Unknown, hidden,
symbol, accessor, inherited/custom-prototype, null/array or invalid numeric values
throw static DXFCustodyError with own data code DXF_CUSTODY_LIMITS, without hooks.
These options never tighten legacy ordinary construction or importJSON behavior.

There is one live slot per editor. A second prepare is DXF_CUSTODY_BUSY until
rightful release, even after ordinary edits/import/Undo/Redo. Those operations stay
usable. Release authenticates only genuine editor and exact ticket, inspects no
current drawing, and returns exact {ok:true,changed:false} once. Fake, wrong-owner,
replayed or older tickets refuse without consuming the rightful/newer ticket.
Release remains available after descriptor corruption or generation exhaustion.

No heavyweight staged drawing is retained after preparation returns. This ticket
is a release-only slot, not the parent's future commit-authoritative reservation.
Future commit requires its own guarded staging/publication, mutation epoch, API ABA
and descriptor-stale validation. None is implemented or claimed by this child.

Refusals are exact own enumerable data {ok:false,changed:false,code,message}; static
messages must not expose input/state. Codes: DXF_CUSTODY_INVALID, DXF_CUSTODY_BUSY,
DXF_CUSTODY_NATIVE_LIMIT, DXF_CUSTODY_HISTORY_LIMIT, DOCUMENT_GENERATION_EXHAUSTED.
No renderer/main adoption, Linecraft/3, source attachment, app/build/install/native
or client qualification follows. The independent extraction retains35 existing-editor oracle cases;
child boundary/lifecycle/Unicode/limit/reentrancy fixtures supplement those checks.


The original70-case baseline passed9/failed61; strengthened73 passed10/failed63.
Reviewed83 and corrected83 baselines passed10/failed73. Every baseline failure
stopped at the missing preparation export; deeper bodies were not yet exercised.
The proxy-reentry oracle was corrected to assert the nested response outside the
caught trap. First runtime passed82/83. Its one failure was a partial-input fixture
that omitted camera3d while expecting explicit custom camera values. The fixture
now supplies that camera and adds an independent omitted-default control; those
two targeted checks pass without a runtime change. All original failures remain
retained. The final selected-source gate binds84 cases and exact source inputs.
Only core runtime changes; no app, build, native or installed qualification follows.
