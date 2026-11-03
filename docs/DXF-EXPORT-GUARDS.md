# Ordinary DXF export refusal for preserved custody

Beta44 refuses the actual renderer export action before menu/help cleanup, pending
viewport navigation, draft cleanup or busy-state changes. Direct core export already
refuses preserved-only custody. Neither path falls back to decoded original source.

The main endpoint checks trust first, then examines its current declared native text.
An own Linecraft/3 format or own dxfCustody field causes a static
DXF_CUSTODY_READ_ONLY reply before the operation queue, payload validation, asset
preparation or chooser. This is a defensive declared-state check; it is not accepted
custody authority and does not validate the native capsule or establish adoption.

The same check repeats at queue entry, after the chooser and after awaited image
sidecar preparation, before starting the DXF write. If custody appears during sidecar
preparation, the existing rollback helper attempts removal of this operation's newly
created, matching sidecars. Pre-existing or unrelated files are retained. Cleanup
remains best effort; no rollback of a DXF write already in progress is claimed.
Ordinary export success, cancellation and association behavior remain unchanged.

The selected three frozen export checks improve from one pass/two failures to three
passes. The15 public cases improve from seven passes/eight failures to15 passes;
the focused run also includes42 checkpoint-pair cases, totaling57 passes. The sidecar
controls use actual resource validation/write/rollback over an inert memory filesystem.
Source-sliced renderer/main controls use inert output boundaries; they do not qualify
an actual desktop session. Candidate gate and exact source identities are recorded
separately. Original failures and the corrected test-harness anchor are retained.

Main accepted binding, transactional acquisition/adoption, separately named original
recovery, broader plot/clipboard/image refusal and complete desktop qualification
remain work. General stale ordinary-to-ordinary output identity is not established.
Source attachment remains disabled and integrated readiness false. No app execution,
build, installation, client use or publication qualification follows from this unit.
