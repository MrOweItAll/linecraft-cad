# Linecraft project instructions

Read [Linecraft agent startup](docs/agents/START_HERE.md) for the skill registry and current development handoff routes before working on this checkout. Use the registry’s exact project-local `SKILL.md` paths when skill discovery omits them. Open the supporting references needed for the task.

Follow applicable parent and directory instructions and verify checkout, writer and access before acting. Refresh affected catalog entries when creating, moving or retiring project files. For delegated work, pass the verified checkout root, effective instructions, relevant skill paths, authoritative handoff and task scope. Have each agent verify access independently and report precise gaps.

## Git branches and worktrees

Follow [the Git workflow](docs/GIT-WORKFLOW.md). Use the actual application repository as the Codex project folder. The local integration branch is `codex/integration`; new tasks use `codex/<task>` in a supported separate worktree. Preserve `codex/quality-loop-1.36.1` as the pre-setup historical reference. Review and commit only the task's files, then let the authorized integration owner merge them. Worktree isolation does not transfer application-source custody or renew test budgets. Use `tools/show-git-state.ps1` to inspect the current checkout without relying on the caller's working directory.

Apply the same guide's retention rules at task close. Preserve tested source and unique evidence, retire unneeded managed worktrees through supported controls, and reclaim other copies only through a verified archive or reproducible source identity. Reuse this policy rather than adding another cleanup queue or settings surface.

## Development and verification

Read the [Linecraft development recommendations](docs/LINECRAFT_DEVELOPMENT_RECOMMENDATIONS_2026-11-23.md) and the checkout’s CONTRIBUTING.md and DEVELOPER-GUIDE.md. The recommendations describe the DXF development contracts. Verify dated examples and historical test results against the current checkout.

Preserve the current working tree and recover uncommitted changes before editing. Use one application-code writer, one active implementation packet, and at most three next candidates. Keep the shared semantic drawing database and validated transaction path for UI, scripting, persistence, rendering, and DXF interchange. Preserve identifiers, relationships, units, ordered group codes, unsupported content, and undo, redo, and rollback.

Use the governing Linecraft autonomous workflow in the parent workspace instructions for all work, including delegation and handoffs. Resolve its installed skill and workflow guide through the workspace entry point. Keep the current run limits and record the exact evidence and next action in the existing handoff.

Use synthetic or explicitly cleared fixtures. Where the change applies, check import, editing, undo and redo, native save and reopen, DXF export and reopen, and independent inspection. Record which checks ran and what each established. Keep personal profiles, client data, machine-specific paths, credentials, and private evidence outside source commits.
