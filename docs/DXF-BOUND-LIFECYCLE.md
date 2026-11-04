# Bound New and Close lifecycle — beta50

The accepted-document path now provides New through the existing staged acquisition transaction and Close through a separate bound endpoint. The production preload remains unchanged and does not expose these methods. This source milestone is a prerequisite for coherent desktop attachment, not an installed application qualification.

## New and reset

The exact prepare-new request carries the accepted binding only. Main creates the empty native candidate using the real core; the renderer cannot supply a reset payload or destination. Main requires a clean drawing or matching explicit discard authorization at preparation and throughout asynchronous adoption validation. Trusted owner/frame/load epoch, exact accepted record, metadata reference and association must remain current. No file chooser or source overwrite occurs.

Renderer reserves replacement in the existing editor before adopting main authority, commits the reservation synchronously, and then acknowledges completion. Main clears the native association only at finish, after preallocating the development recovery nonce. The new development binding is null and recoveryVerified is false. Lost or malformed replies quarantine without blind retry or rollback of accepted authority. Same-editor late edits retain the empty saved baseline and remain dirty; a replacement editor cannot inherit that baseline or association.

Bound New is intentionally one Undoable document replacement. Undo restores the previous native contents and complete DXF custody, but never restores the former native file path. Restored content is dirty against the empty baseline, and a later Save must choose a native destination. Redo returns to the clean empty drawing. Legacy unbound New behavior is unchanged.

## Close

The renderer captures the original editor/native snapshot, binding and stream epoch before the dirty-decision await. It rechecks them afterward, so an older Close cannot retarget a newly acknowledged drawing. Dirty Save/Discard/Cancel uses the existing bound Save and confirmation contracts. Dispatcher preflight runs before draft cleanup, and acquisition/close retains the caller's action lease and busy state.

Main accepts only version and exact binding at linecraft:document-close. It checks current authority, competing operations and clean/matching-discard status immediately before synchronous window close dispatch. There is no reset, association write or recovery deletion between that check and dispatch. The temporary allowWindowClose flag is reset in finally, including thrown or canceled close attempts; legacy unbound close cannot bypass accepted authority.

The successful reply acknowledges dispatch, not proof that the operating system closed the window. A verified current pre-dispatch refusal permits an explicit later attempt. Invalid/stale authority and uncertain/lost delivery quarantine instead of restoring an obsolete renderer binding. Current drawing, association and recovery information remain available; no automatic close retry or preemptive checkpoint deletion occurs. Actual Electron cancellation, shutdown and restart/recovery behavior still require the later desktop qualification.

## Evidence and limits

The37-case lifecycle suite exercises actual core and extracted main/renderer/dispatcher functions with controlled IPC/window adapters. It covers clean and dirty decisions, custody New/Undo/Redo, development identity allocation failure, discard revalidation, owner turnover, pending-operation exclusion, descriptor safety, late edits, replacement editors, lost replies and both Close races identified during independent review. The affected lifecycle/acquisition/Save/authority/renderer suites pass227/227. These are source/function checks; no real Electron window, OS chooser, installed profile or client drawing was used.

The pre-existing dev-tools.cjs packaged-name normalization is retained. ASAR produces platform-separated names, while the manifest uses forward slashes. Source review confirms the normalization preserves membership checks. The current source gate binds the runner containing it; it does not execute packaged verification. The separate tools/verify-public-source.cjs --packaged route remains outside this normalization and is not claimed qualified.

Next: remaining unsafe-output guards, coherent production preload/Open/launch integration and reload/epoch turnover, then isolated desktop DXF import -> native Save/reopen -> separately named original recovery, with actual close/restart acceptance. Full architecture/native/client/daily-use work and installation/publication conditions remain unfinished.
