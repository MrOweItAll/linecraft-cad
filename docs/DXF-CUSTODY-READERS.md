# Custody status and decoded-original readers

Beta40 adds two neutral methods to the existing editor. The historical 94-member
surface is retained; `getDXFCustodyStatus()` and `recoverDXFOriginal()` bring the
current own-member count to 96. Both methods close over their creating editor's
current private saved native authority. Calling a retained method with another
or hostile receiver cannot redirect it. Public state, methods and metadata are
not sources of authority.

Ordinary status is `null`. Ordinary recovery throws `DXFCustodyError` with code
`DXF_CUSTODY_ABSENT` and a stable bounded message. Custody status contains exactly
`mode: 'preserved-only'`, `inputVersion`, `projectionEquivalence: 'unverified'`,
and `graphAdmission: 'blocked'`. Recovery contains exactly
`format: 'LinecraftRecoveredDXFSource/1'`,
`kind: 'unmodified-decoded-original'`, `inputVersion`, and `source`.

Records contain only own enumerable primitive data. They are detached snapshots:
caller mutation cannot change native custody, and an earlier result does not
change when the editor imports, exits custody or traverses Undo/Redo. Declared,
unknown and absent source versions remain distinct. Recovery preserves the exact
decoded source, including its BOM, line endings, Unicode, numeric text and suffix.
It does not recover original encoding bytes or export the current projection.

Neither reader creates a revision, invalidates a staged replacement ticket,
changes generation, cancels an active command or alters history/clipboard/views.
Reading absence also leaves an authentic ordinary replacement stage committable.
The existing wrapper and generation policy remain unchanged.

Frozen source acceptance exercises all 39 imported-reader cases and four selected
complementary cases from the older 34-case suite, for 43 executed cases. The other
30 older cases were not selected; their constructor requirements remain separate.
Before implementation, 10 controls passed and 33 cases stopped at missing-reader
prerequisites. All 43 pass with the readers. Eight representative public cases
and five narrow live API expectation updates retain the historical inventories;
The selected-source gate also runs the public compatibility suites.

This completes the core readers, not desktop recovery, source attachment or full
custody integration. Constructor/reopen, reservation/commit, complete dirty
fingerprints and checkpoint pairs, renderer/main adoption and output guards need
their own implementation and validation. Application, native, client, installed
and daily-use qualification are not established by source tests.
