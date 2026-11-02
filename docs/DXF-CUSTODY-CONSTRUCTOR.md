# Native custody construction and reopen

Beta41 accepts complete Linecraft/3 native objects in `createEditor`. It validates
the essential custody envelope and the captured native byte limit before creating
the editor. Malformed capture spans, missing custody, downgraded envelopes carrying
custody and invalid projection data produce bounded custody errors. Accessor
payloads are not evaluated by the custody copy. Ordinary primitive-input rejection
and the ordinary normalization route remain unchanged.

Construction initializes two separate values: private complete saved native data
and text, and the working projection used for inspection. Public custody state is
a detached facade from the first exposure. The saved native retains validated
property ordering, original decoded source, source version and saved views;
active paper/viewport working adjustments cannot rewrite it. Caller input and
returned public data cannot change private authority.

A fresh editor starts at document generation zero, revision zero and empty Undo
and Redo. Construction does not invoke import or charge a fictional history entry.
For the independently pinned paper fixture, a5560-byte native ceiling succeeds
even with a one-byte history ceiling;5559 bytes refuses. Reopening serialized
native data as an object creates another fresh editor with the same complete
saved document. Current readers and operation guards apply immediately.

Evidence selects25 unchanged frozen cases:14 constructor/import-transition cases,
five exact status/source/reopen cases and six constructor policy cases. All25
originally stopped at missing construction and now pass. Nine representative
public constructor tests and narrowly migrated constructor expectations pass
within274 focused checks. Historical fixtures are unchanged. Exact selected-source
identity is bound by the candidate gate and local checkpoint receipts.

This is core native construction, not complete desktop persistence qualification.
Custody reserve/commit, complete dirty fingerprints and checkpoint pairs,
renderer/main adoption, output guards and original-recovery UI remain subsequent
work. Source attachment and integrated readiness remain disabled. Original
encoding bytes, safe DXF editing, faithful export, native/AutoCAD/client and
daily-use acceptance are not established here.
