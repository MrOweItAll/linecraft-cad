# Bound native Save and dirty-discard — beta48

The dormant accepted-document path can now save the exact native text retained by main and confirm dirty-discard against that same authority. Actual renderer Save and canDiscard select it when the acknowledged-document bridge is present. Production preload still does not expose that bridge; attachment and integrated readiness remain false.

## Save authority and file effects

Main accepts exactly version, binding and saveAs. It never takes native text or a destination from the renderer. The current accepted record, trusted frame/load epoch, association and metadata reference must match. Existing file exclusion prevents competing acquisition/adoption/output. A main-owned chooser is used for Save As, absent native path or unverified development association.

Only absolute native .linecraft/.json destinations are accepted; extensionless names receive .linecraft. Other extensions, Windows stream paths and device namespaces are refused before temporary-file effects. DXF acquisition therefore requires a separately named native output, and its original source stays unchanged. This validation does not implement a general external-file change detector or every filesystem alias policy.

Development recovery identities are allocated before file creation. atomicWrite retains its unique wx/0600 sibling, flush, cleanup and bounded Windows retries. An optional synchronous main-owned guard executes immediately before every rename dispatch, including retries. Legacy callers use the unchanged unguarded default. A stale guard before dispatch preserves the prior target and cleans the owned sibling. Once a rename is dispatched, ownership may change while the operating system completes it: the response conservatively identifies uncertain or written state, does not publish a false clean association and never rolls the target back. Refusals contain bounded static messages and no path/token details.

After a known completed write, main rechecks authority before publishing path/name/clean metadata and preallocated recovery identity. The reply echoes the exact binding. Renderer captures editor identity, generation, complete native text and its saved fingerprint; only a matching acknowledgment installs that captured baseline. Same-editor edits retain their dirty state and allow explicit reconciliation; replacement editors cannot inherit the old saved identity. Lost or malformed replies quarantine output and cannot trigger an automatic retry. A validated cancellation or known stable pre-write failure permits a later explicit retry.

## Discard and dispatcher ownership

Main confirmation binds the trusted owner, accepted cursor, metadata and association across the dialog. Renderer checks its exact current snapshot both inside the confirmation helper and after the await in actual canDiscard. Save-before-discard uses the bound Save and rechecks remaining dirty state. Obsolete continuations return without clearing a newer stream's binding, failure or leases.

The existing action dispatcher passes a private identity token for its document-action lease. Nested Save/confirmation may use only that exact lease; unrelated busy actions still refuse, and nested cleanup retains the caller's busy state. Metadata-only synchronization does not allocate a new CAS sequence, so actual update -> syncDesktop does not invalidate an otherwise successful Save or confirmation. Existing unbound ordinary wire shapes remain compatible.

## Evidence and remaining work

The new55-case suite uses actual handler/renderer/dispatcher functions, actual core, real owned files and the actual atomic writer, with controlled chooser/IPC adapters. It covers exact ordinary/custody current-path Save and Save As, source/extension/stream refusal, cancellation, descriptor safety, chooser/metadata races, open/write/sync failures, pre-rename and retry ownership loss, dispatched writes, allocation failures, identity publication, late edits, replacement editors, lost replies, real Save/Discard/Cancel choices, caller completion races and action-lease exclusion. The coupled DXF acquisition -> ordinary Save -> core-native reopen case preserves the full capsule and decoded original source. The55 cases and affected extraction/recovery/renderer checks pass281/281. The retained actual-file Save-isolation assertions also passed unchanged; source-gate results bind the complete selected candidate.

Existing extraction adapters now name the new optional actionLease signatures and provide its private storage where needed. Assertions and inventories are unchanged. The new read/write facade returns actual read handles for acquisition; it does not simulate core parsing or atomic replacement.

This is source/function and owned-file evidence, not real Electron/preload/IPC/OS chooser or installed/client/daily-use acceptance. External concurrent target replacement, crash/power-loss durability and network filesystems are unqualified. Development recovery persistence uses the existing checkpoint mechanism. Unknown-delivery recovery remains a separate dependency. New/Open/launch/close/reset and other legacy output paths still refuse accepted authority as appropriate; exposing Save alone would not make the whole workflow usable.

Next: separately named decoded-original recovery from immutable accepted main authority, remaining unsafe-output guards, then coherent production preload/Open/launch/reset/close integration and desktop native Save/reopen qualification. Preserve the full architecture mandate and existing attempt limits. Installation/publication completion conditions remain unmet.
