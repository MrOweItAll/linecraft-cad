# Explicit DXF source preparation

Beta37 adds `prepareDXFNativeCustody(source, options?)` in the existing importer.
It returns a complete detached Linecraft/3 native object containing the exact
decoded source capture and the ordinary projection produced from that same source.
It is an explicit pure composition API; no application workflow calls it yet.

Options are exact own enumerable data records with ordinary or null prototypes.
Only `captureLimits` and `custodyLimits` are accepted. Numeric fields are positive
safe integers that may tighten these ceilings:

| Record | Fields and ceilings |
|---|---|
| captureLimits | maxBytes4194304 UTF8, maxPairs65536, maxSections4096 |
| custodyLimits | maxNativeBytes26214400 UTF8, maxHistoryBytes67108864, maxHistoryEntries300 |

History limits are checked for valid syntax only: preparation owns no retained
history or editor reservation. Empty option records retain defaults. Unknown keys,
accessors, symbols, hidden fields, callbacks, coercible source objects and caller
editor/projection/trust options refuse. Proxy traps are outside the no-callback
guarantee. Caller inputs and options remain unchanged.

The bounded parser validates primitive decoded source, UTF8 bytes, pair/section
counts, structure and source version before the ordinary importer is invoked.
The existing importDXF internal ordinary editor normalization remains unchanged.
Metadata must agree with the fresh capture version. Pure envelope validation then
rechecks capture and complete normalized escaped pretty-printed native size and
returns detached data. Both source and derived capture/projection count toward
the native limit. No caller-supplied editor, projection or importer options enter
this route. The ordinary importer body is unchanged.

Failures are DXFCustodyError with own name/code/message fields. Static messages
and codes are DXF_CUSTODY_LIMITS for options, DXF_CUSTODY_INVALID for refused source
or projection, and DXF_CUSTODY_NATIVE_LIMIT for the complete native limit. There is
no source/report/cause payload. Intrinsic Error.stack is not a payload observer.

Complete independently authored literals pin exact source/projection/defaults,
Unicode and mixed newlines, known/unknown/missing versions, opaque source changes,
supported LINE plus unsupported RAY, detachment and exact/inclusive limits. A
3300063-byte/60009-pair admissible source produces a 29508346-byte native envelope
and must refuse at the default25MiB limit. The small full literal is7027 UTF8 bytes.
Original68=9controls/59prerequisites, strengthened72=9/63 and reviewed84 with three
observer failures remain preserved privately. Those observer failures came from
an intrinsic lazy Error.stack accessor; corrected final84=11controls/73missing
export prerequisites. First runtime passed84/84. These are source/synthetic checks.

Unsupported geometry remains unsupported; empty/all-unsupported sources refuse
when the ordinary importer has no supported projection. Decoded capture does not
recover original file bytes. Pure validation still reports preserved-only,
projectionEquivalence unverified and graphAdmission blocked. No editor Linecraft/3
admission, source attachment, operation policy, recovery, renderer/main adoption,
native/client/daily-use or export qualification follows. Installed beta18 remains
unchanged. This child does not reopen exhausted checkpoint repair budgets.

Independent review adds three `dxf-preparation-option-names.test.mjs` cases for
root/capture/custody own constructor, toString and __proto__ keys. All nine
combinations must refuse with static LIMITS; ordinary Object prototype names
never grant option authority. These augment the84-case composition suite.
