# Existing-editor DXF custody

Beta39 admits a validated Linecraft/3 envelope through an existing editor's
`importJSON` method. This is a bounded core capability. The ordinary constructor,
reserve/commit routes, source attachment and desktop adoption remain separate.

The editor keeps detached complete native data and saved text as private
authority. Inspection, selection and canvas changes use a separate working root.
Custody serialization returns the saved native document, including its complete
decoded DXF capture. When the input already equals the validated native data,
its property order is retained. Otherwise normalization supplies the canonical
projection. This is decoded-source preservation, not original-file-byte recovery.

Custody entry, replacement, ordinary exit and tagged Undo/Redo each stage the
complete endpoint before publication. They preserve clipboard and canvas state,
reset selection and last point, advance the private document generation once,
and retain observable identity reservations through traversal. A new working
root severs old public aliases; custody getters return detached values. Ordinary
mode regains its ordinary public state after exit. The editor retains its
94-member API and introduces no recovery or status readers.

The 52 unsafe operation entries refuse before consuming their argument payloads.
They return `DXF_CUSTODY_READ_ONLY`; DXF export and image-asset export throw the
same bounded error instead. Standalone model and paper inspection remain
available, while active model-viewport navigation cannot rewrite custody data.
Both actual history stacks protect retained custody from drafting-preference
and active-command viewport history rewrites. Discarding the last relevant Redo
branch removes that retained-history restriction.

Admission uses the construction-time tightening-only limits: 25 MiB complete
pretty-printed UTF-8 native data, 64 MiB combined actual Undo/Redo plus prospective
entry charges, and 300 entries. History charges are twice the compact JSON string
length in UTF-16 code units. Charges are recomputed from actual endpoints rather
than trusted cached byte totals. Incoming caps do not strand a larger ordinary
original needed by Undo.

Private busy state and own state/command descriptors determine custody entry.
A pre-existing ticket alone does not make import busy. Every import invocation
still invalidates ordinary staged authority. Such a ticket becomes stale once
and invalid on replay; authentic release-only tickets created while ordinary
remain releasable across transitions. Fresh custody-current preparation and
reservation are still rejected.

Candidate reflection can run caller proxy callbacks. The core captures an entry
decision and document boundary before root routing, preserves intervening work,
and rejects conflicting custody publication. Failed boundary observation cannot
establish a new baseline. Neutral reads are allowed. Ordinary nested imports
retain their capacity semantics, including the last-slot exhausted response;
invocation epoch alone is not a document conflict. These are bounded reflective
observations, not a promise that arbitrary proxies never execute or that raw
unintercepted ABA mutations can always be detected.

Source evidence includes 337 selected frozen existing-editor acceptance cases
covering policy, complete history, budgets, ticket transitions, import entry and
callback conflicts. The public `dxf-existing-editor-custody.test.mjs` suite adds
19 representative cases using existing synthetic native literals. Four older
public refusal controls now verify the authorized import route while retaining
constructor, reserve and release-only boundaries. Original failures and review
corrections are retained in private evidence.

This does not enable constructor admission, custody reserve/commit, new readers,
source attachment, renderer/main adoption, IPC, cross-process quiescence, native
file recovery, safe DXF editing or faithful DXF export. Full integrated custody
readiness remains false. Application, native, client, installed and daily-use
qualification are unverified by these source tests.
