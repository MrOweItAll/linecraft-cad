# Release-only custody candidate preflight

Beta38 extends `prepareEditorDocumentReplacement(editor, native)` to validate a
complete Linecraft/3 candidate against a genuine ordinary current editor. This
explicit preparation is release-only: it returns detached complete text and an
empty frozen one-use ticket. It does not publish, attach or retain a staged
candidate. Ordinary editor construction, import and commit reservations still
reject Linecraft/3. Committing a release-only ticket refuses without consuming its
rightful release.

The existing private identity, busy/quiescence, generation, state-alias and
command-descriptor checks precede candidate inspection. A bounded own-data copy
then selects the pure native-envelope validator only for an own Linecraft/3
format on the non-commit route. The ordinary path keeps its whitelist and
normalization. The validator rechecks exact capture/source/version and normalized
projection; full native text and source capsule count toward the captured native
limit. Only an own-data native-limit error maps to the corresponding preparation
refusal; all other validator errors produce the existing static invalid result.

The complete normalized candidate shares existing accounting for the actual
current native state, all retained Undo and Redo entries, and the prospective pair.
Fixed constructor limits remain tightening-only: native25MiB UTF8, history64MiB
compact UTF16, and300entries. Extra call arguments or later caller-options changes
do not relax them. Current drawing/history/IDs/generation, selection, views and
clipboard remain unchanged. Release still works after ordinary editing/history,
navigation, ordinary import, and hostile public descriptor changes. Two genuine
editors' live tickets cannot be crossed, cloned or replayed.

The85-case independent oracle uses complete literals and actual beta37 source
preparation. Original85 had14controls/70prerequisites/1constructor-string fixture
error; corrected and strengthened85 had15controls/70valid-preflight prerequisites.
The string constructor rejects primitive input before format inspection; this
control preserves that distinction. Retained original-state observers and crossed
live slots strengthen later fixtures. First runtime passed85/85. Independent
constants pin7027native bytes, plain22254/drafting22264history bytes, exact and
one-below limits, retained Redo and entry counts, and post-traversal allocations.
Original baselines and the earlier116-case history suite remain preserved.

This suite reaches the visible active LINE guard, not a fresh full private
quiescence inventory. Source review must preserve the existing common guard and
verify commitAuthority=false, no stagePublication call and no retained staged
candidate. Black-box tests are not private-memory or garbage-collection evidence.

Native/source custody remains preserved-only with projectionEquivalence unverified
and graphAdmission blocked. This adds no current-editor Linecraft/3 admission,
attachment, safe editing/export, main/renderer adoption, recovery, native/client
or daily-use qualification. No application/build/install/converter action follows.
Installed beta18 and exhausted checkpoint repair budgets remain unchanged.

An additional independent `dxf-release-preflight-format.test.mjs` control pins
raw format-getter refusal without invocation before route classification. This
is a regression guard for the new branch, not a newly reproduced historical defect.

The first required gate stopped at17/18stages: the existing153-case pure-envelope
suite had151passes and two historical controls still requiring valid /3 prepare
refusal. Those originals remain preserved. Only those two public controls now
expect complete release-only preparation, failed commit and rightful release;
constructor/import/reserve refusal and native/generation/member/history assertions
remain. This is the authorized API evolution, with no further runtime repair.
