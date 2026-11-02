# Custody reservation and commit

Beta42 extends `reserveEditorDocumentReplacement` to validated Linecraft/3
candidates and custody-current editors. It stages a complete native replacement
without publishing it. One rightful commit publishes one tagged full-native
Undo entry and advances generation once. Ordinary exits and custody-to-custody
transitions retain complete saved before/after authority, including original
source and saved views. Undo and Redo use those complete native endpoints.

Reservation captures private epoch, generation, anchors and a descriptor guard
before inspecting candidate data. A candidate callback that changes current data
or descriptors preserves its effects and refuses the stale reservation. Publication
must be possible both while staging and immediately before commit, including
handover through the public state property. A nonwritable state property refuses
atomically; descriptor restoration allows a fresh retry. Complete candidate native
size and actual Undo plus Redo plus the prospective pair are charged against
construction-captured limits. No future IDs or generation are consumed by staging.

`prepareEditorDocumentReplacement` remains release-only, including from custody.
A failed commit of its ticket leaves rightful release available. Existing genuine
ordinary-created release-only tickets remain releasable after transitions. Staged
commit tickets remain single-use and fail stale on intervening work.

Selected unchanged frozen evidence passes48/48:30 history/reservation,15 transition
and publication, and three reader/ticket cases. Eight public regressions cover
native history, current-custody release, full saved before endpoints, input ordering,
nonwritable publication and candidate callback value/descriptor conflicts. Focused
public compatibility passes282/282. Original failures and exact candidate source
identities are retained in private run receipts; no historical fixture was changed.

Core dependencies now include existing-editor import, readers, native construction,
and reservation/commit. Desktop acquisition/adoption, complete dirty and save
identity, paired recovery, early output guards and separately named original-source
recovery remain unfinished. Attachment remains disabled and integrated readiness
false. This unit establishes no editable opaque records, faithful DXF export,
original encoding-byte recovery or native/client/daily-use qualification.
