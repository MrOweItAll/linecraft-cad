# Pure native custody envelope validation

The explicit core export validateDXFNativeEnvelope(native, options?) validates
one detached Linecraft/3 envelope. It accepts native JSON text or ordinary own-data
input. It never creates an editor, attaches custody, creates tickets, modifies
operation policy, executes renderer/main code or grants graph/export authority.
All existing editor admission/preparation/reservation routes continue refusing /3.

The result and status records have Object.prototype and exact own enumerable data
fields; the result is {native,text,status}. native is
the complete normalized Linecraft/3 document; text is its two-space JSON encoding.
status is exactly {mode:'preserved-only',inputVersion,projectionEquivalence:'unverified',
graphAdmission:'blocked'}. Status is informational, not admission or commit authority.
Returned data is detached from input, options and other calls. No current editor
is observed. A schema-valid projection may differ from the source; never assert
equivalence or repair that projection from the opaque source.

Require format:'Linecraft/3' plus own nonnull dxfMetadata and dxfCustody. Top-level
fields are the existing native projection whitelist plus dxfCustody; transient,
unknown and authority-looking extra fields refuse. dxfMetadata is exactly
{schemaVersion:1,inputVersion}. dxfCustody is exactly {format:'LinecraftDXFNativeCustody/1',
mode:'preserved-only',inputVersion,capture}. All three versions (metadata, capsule,
fresh strict source declaration) must agree, including null for absent declaration
and syntactically valid unknown ACxxxx. Never manufacture omitted essential fields.
Fresh validateDXFSourceCapture verifies every capture/span/section field under the
existing tightening-only 4MiB UTF8/65536pair/4096section limits. It preserves decoded
original string/BOM/endings/comments, not original encoding bytes.

Perform the existing bounded descriptor-safe copy before normalization/stringifying:
plain or null-prototype objects, ordinary dense arrays, own enumerable data only,
no accessors/symbols/toJSON/foreign prototypes/cycles/undefined/nonfinite values.
Root depth0/max128 and2,000,000 examined properties/array slots; repeated noncyclic
aliases count once per detached occurrence. Standard array length is excluded.
Proxy traps are outside the execution-free guarantee. Refuse unknown essential
authority recursively where its schemas are exact; ordinary semantic projection
normalization/default behavior otherwise stays unchanged. Do not duplicate it.

Reuse core normalizeDocument and the existing pure native projection helpers after
stripping validated custody and choosing ordinary /1 or /2 from architecture nullness.
Reattach freshly reconstructed custody with format /3. Preserve complete model/paper
views, layouts, architecture source and ordinary metadata; omit derived caches just
as ordinary native serialization does. No generic restore or editor schema changes.

Options, if present, are exactly own-data {captureLimits?,maxNativeBytes?}. Undefined
options means defaults; explicit undefined fields refuse. maxNativeBytes is a positive
safe integer at most26,214,400. captureLimits accepts only maxBytes<=4,194,304,
maxPairs<=65,536,maxSections<=4,096, each positive safe integer. Both empty option
objects are valid; limits tighten only. History options are not part of this pure
boundary. Validate options before input so invalid options invoke no input accessors.

Measure the complete normalized two-space native JSON in UTF8, including source
escaping, spans, projection/resources and essential metadata. Accept exactly the
limit; refuse above it. Neither raw source bytes, compact JSON, UTF16 length nor
per-component limits substitute for this combined count. Incoming pretty text
whitespace is not native serialized size. Invalid capture limits/options throw
DXFCustodyError/DXF_CUSTODY_LIMITS. Exceeding a valid tightened capture ceiling is
an invalid stored capture and maps to INVALID. Capture/shape/projection/JSON errors map to
DXFCustodyError/DXF_CUSTODY_INVALID; size uses DXF_CUSTODY_NATIVE_LIMIT. Messages
are bounded static strings (<180 characters), with no underlying diagnostic/source
echo. Errors expose only standard stack/message plus name/code own fields; no cause,
diagnostics, source, capture or native payload. Native Error stack is not a source-data
diagnostic. No partial result returns.

Historical parent custody/transaction/editor oracles and completed source gates stay
unchanged. New baseline missing-export failures were prerequisites, not independently
reached defects. Independent fixture controls establish these literals, not broad
native compatibility. One coherent pure-validator approach used, one remains.


## Evidence

Original141=7pass134fail; strengthened150=7pass143prerequisites; reviewed152
=8pass144; final153=9pass144. The original six malformed-JSON assertions caught
the missing-export prerequisite; the strengthened suite checks that prerequisite
before its expected-error catcher. Independent review added negative-zero capture
identity, full graph detachment and error-payload privacy checks with helper controls.
All original baselines and fixture-authoring/checkpoint-script failures remain
preserved privately. First runtime153/153 passed on the exact reviewed inputs.
The selected source gate binds the final153 cases. Only core runtime changes;
the new core-to-dxf-source dependency remains acyclic and both files were already
in the development graph. No editor /3 admission, custody attachment, application,
native, client, converter, build or installation qualification follows.


Independent own-field refinement: the initial validator read required root fields
without an explicit own-presence test. A controlled inherited-property oracle froze
four reached failures: missing own format could be accepted, missing capsule or
metadata invoked inherited getters, and the valid own-field control encountered an
inherited getter-only property during output assignment. The new boundary checks
all three required own fields before reading them and constructs output authority
with own object-literal fields. All four targeted cases now pass; original failures
and cleanup-protected prototype fixtures remain preserved. The final gate binds
157 envelope cases. No ordinary normalization or editor route was changed.
