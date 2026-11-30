# Scope, corrections, and deletion

## Read and apply

Use an authorized source with a known owner, project and client scope, and revision. Select current confirmed records relevant to the task. Apply a project or client preference only inside its recorded scope. Keep unrelated biography and client data out of the workflow. Treat a time-limited exception as task context and a guess as inactive.

## Record a durable change

1. Establish the current canonical record and revision. Preserve stable record identity, purpose and scope, the confirmation source and date, and the new revision.
2. For a correction, supersede the earlier value and prevent the old value from being applied. Keep the required correction metadata at the authorized destination.
3. For a deletion, remove the stored content and preserve a content-free tombstone with an opaque record ID, scope if needed for matching, deletion date, and revision. Ensure a stale copy or import cannot restore the deleted content.
4. Merge against the canonical current revision and verify the resulting state. If histories conflict, retain the correction or deletion and resolve the authoritative revision before importing disputed content.

If authorized retrieval or writing is unavailable, disclose the access gap in the current task and rely on current project instructions. Keep real profile data out of public Git and out of application defaults. A product integration should verify scoped retrieval, precedence, correction, and deletion with a synthetic fixture before enabling its configured workflow.

## Synthetic project-only example

Suppose a fictional Linecraft development team confirms that a smoke-check report should include the fixture name. An entry could use opaque ID `pref-example-01`, scope `fictional-linecraft-project`, state `confirmed`, a synthetic confirmation reference and date, and revision 1. A later correction adds the operation under the same ID at revision 2. A deletion at revision 3 removes the text and keeps only the deletion metadata. A revision-2 import for that ID must leave the tombstone in force.
