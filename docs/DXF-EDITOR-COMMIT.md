# Ordinary staged replacement authority

This beta35 core boundary replaces ordinary documents through explicit staged
authority. Renderer/main adoption, Linecraft/3 and source attachment stay disabled.
Historical parent integrated oracles and prior gates remain unchanged evidence.

## Explicit authority and compatibility

Keep prepareEditorDocumentReplacement(editor,native) release-only exactly as
beta34 documents. Add reserveEditorDocumentReplacement(editor,native) for staged
commit authority. Both share the existing pure preflight and one private slot per
editor. Both return exactly own enumerable data {ok:true,changed:false,reservation,text};
the empty frozen ticket has no public kind/authority field. The new commit export
commitEditorDocumentReplacement(editor,ticket) accepts only a genuine staged ticket.
Passing a release-only ticket returns DXF_CUSTODY_INVALID without consuming its
rightful release slot. releaseEditorDocumentReplacement accepts either kind once.
Wrong owner, forged, cloned, inherited, proxy, released or old tickets cannot
consume the current rightful slot; authentication observes no token properties.

This explicit reserve route supersedes the earlier same-prepare commit assumption
for new work. The portable existing-editor extraction changes its prerequisite and
preparation route to reserve; it does not claim passage of the parent protocol.
Later renderer/main integration must adopt the reviewed reserve route separately.

Reserve uses the genuine existing editor, captured fixed limits and actual Undo
AND Redo. Reuse beta34 descriptor/native/history validation; no scratch editor,
history pruning, ID consumption, public method dispatch or live snapshot/result.
Reserve preserves state, diagnostics, clipboard, history, generation and IDs.
Reject preexisting publication-incompatible state descriptors as INVALID.
One staged candidate is retained privately, bounded by the same25MiB native,
64MiB history and300entry limits. Caller input and returned text/reply mutation
cannot mutate staged data. Retained empty tickets alone must not retain drawings.

## Invalidation and callbacks

The operation matrix covers exactly94 existing editor members:91 functions,
two neutral history getters and the raw state-alias property. It is an ordinary
mutation inventory, not the older custody allow/refuse classification.
The62 mutation-capable APIs invalidate staged authority at entry, including
failed, no-op and dry-run calls. response.ok/changed is not a purity criterion.
Original methods must be guarded before exposure, including retained references
and parameter-destructuring callbacks. Use an unbounded private identity epoch,
not an exposed/resettable public revision or an overflowing numeric counter.

Seven effectful reads invalidate only when scope stamping, object-order allocation
or selection replacement actually mutates state/private bookkeeping. In particular
getSelectionObjects replaces its selectionIds array even for equal contents.
Twenty-two ordinary observational functions and canUndo/canRedo retain authority
when they have no actual effect. Public serialize still dispatches as before;
ordinary reads must not become a blanket automatic-stale condition.

Track ordinary API operation depth. Reserve called during any actual API callback
returns BUSY before candidate observation. A rightful commit during an in-flight
operation refuses STALE, consumes only its ticket and publishes nothing. Outside
callback side effects are not undone. Existing release-only preparation need not
acquire future commit authority or block ordinary edits.
Depth covers original neutral functions and the two history getters as well as
mutation-capable methods; an entirely replaced caller function is not intercepted.

Invalidate heavy candidate/guard data immediately, retaining only a stale slot
tombstone until rightful release or commit. A rightful stale attempt returns exact
{ok:false,changed:false,code:'DOCUMENT_GENERATION_STALE',message:<static>} once;
replay becomes INVALID. Ordinary intervening state/history/IDs remain intact.

Capture and recheck exact current object identities, own-key order, prototypes,
extensibility, descriptor flags/values/accessor identities, private history/order/
allocation/view/buffer state, generation, epoch, limits and quiescence. Equal-value
object replacement or a currently changed method/descriptor is stale. Do not invoke
getters or public methods to inspect it. Supported call-mediated mutate/restore ABA
is stale even when public revision, message and native text are restored. Arbitrary
raw alias or descriptor/function swap-and-restore with no intercepted operation is
unobservable; neither this oracle nor the implementation may claim its detection.
Proxy traps remain outside the execution-free input guarantee. All public refusals
are exact own data fields with bounded static messages and no source disclosure.

## Publication and history

Stage all fallible normalization, architecture derivation, complete before/after
envelopes, separate history payload graphs, view state and allocator/order unions
before the first live write. The synchronous private publisher invokes no caller
callback, public importJSON/serialize/getModelView, snapshot/result/record or second
editor. Preserve the genuine state object and all94 editor member descriptors.
Publish the detached ordinary target, reset selection and lastPoint as ordinary
import does, retain clipboard/canvas/command-history metadata and monotonic prior
entity/layout/viewport/sheet-set identities, and advance generation once.

Success has exactly own enumerable data {ok:true,message:<bounded>,changed:true}.
Commit and each successful tagged idle Undo/Redo increment state.revision once;
state.message equals the returned bounded ordinary diagnostic. Refusals change neither.
Append exactly one reversible replacement entry even for identical native text;
clear Redo only on successful publication and never prune retained Undo.
Use a private tagged whole-document history entry with complete saved native views
and model-view state. Its idle Undo/Redo dispatches through the same staged private
publisher and advances generation. Keep legacy entries and generic restore intact.
Current ordinary snapshots omit views and cannot substitute for this new entry.
Tagged idle Undo/Redo validate publication descriptors and stage before stack pop;
unsafe current publication fields return DXF_CUSTODY_INVALID without effects.
Existing generation exhaustion refuses before that pop. The native-size admission
limit applies to a newly reserved candidate, not retroactively to a valid retained
before endpoint whose ordinary constructor was permitted to exceed that limit.
Candidate/live/history graphs must not alias. Failed/stale/released reservations
consume no IDs; successful commit then Undo leaves all candidate identities reserved.

Generation cap refuses reserve before input hooks. Reserve at cap-minus-one may
commit once; a later ordinary replacement changes generation and makes the old
ticket STALE. Reduced-cap actual-source instrumentation is branch evidence only.
The new prospective fixtures are prerequisite failures until the genuine reserve/
commit exports exist; passing fixture controls do not qualify deeper publication.
Private retention disposal is a static ownership-review obligation, not a claim
of measured JavaScript garbage collection or exact heap usage.


## Reversibility and reviewed regression evidence

Validate the current before endpoint against normalized field/value semantics before
retaining authority. Refuse unrepresentable fields or invalid current layers. Keep
verified original native property ordering, including ordinary-created geometry,
while rebuilding derived architecture only through the normalizer. Commit uses a
private in-flight barrier and rechecks epoch, generation and private anchors after
descriptor inspection. Tagged history movement likewise rechecks after staging;
mediated callback edits are retained and cause refusal before stack movement.
Original method/getter name, arity, own descriptors and nonconstructability remain.

Original145=4pass141missing-reserve; strengthened147=6pass141; expanded/reviewed176
=13pass163prerequisites. First runtime passed176/176. Independent review then added
nine cases: one control passed and eight reached assertion failures. The focused
refinement passed9/9. All failures and exact inputs are retained privately. An
ambiguous preexecution patch anchor refused before writes; an accidental unchanged
176-case baseline repeat is preserved and is not runtime evidence. The final source
gate binds185 new cases; unchanged historical parent baselines were not repeated.
One coherent implementation approach used, one remains. No native qualification.
