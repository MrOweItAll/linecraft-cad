# Linecraft Git workflow

Use one repository with an integration branch and a separate worktree for each task. The primary checkout holds the combined local development source. A task worktree holds a named branch such as `codex/fix-dxf-layouts`. Review and commit that task, then integrate it into `codex/integration`.

Git does not require one particular branch naming scheme. These names are Linecraft's local convention. An integration commit is a development checkpoint; release qualification and publication retain their separate requirements.

## The four pieces

| Piece | Meaning in this workflow |
| --- | --- |
| Repository | The shared history, branches and tags stored in Git. |
| Branch | A name that advances when you commit, such as `codex/integration`. |
| Worktree | A separate folder containing checked-out files, with its own changes and index. Linked worktrees share the repository's commits and branch names. |
| Commit | A recorded snapshot with an explanation. Saving a file changes the worktree; committing records the selected changes in history. |

A chat is an instruction and review context. Its title does not create a Git branch, commit a file, merge work or publish software. Git permits a branch to be checked out in only one worktree at a time.

## Existing history

The existing history is retained. `codex/quality-loop-1.36.1` preserves the source tip from before this workflow setup. It is a historical reference; new integration work uses `codex/integration`.

The recent source commits already separate consolidation, development guidance, legacy-polyline linetype scale and test-reference repairs. Older evidence folders remain evidence. They are not automatically branches, and their contents are not automatically accepted or merged.

## Start a task

1. Select the actual application repository folder in Codex. Confirm its Git root contains `package.json`, `core.mjs` and `desktop/`. A surrounding folder that merely contains the repository can resolve to a different ancestor repository.
2. Start the task in a Codex worktree based on `codex/integration`. Use the supported worktree creation control or tool. The tool used for this setup starts from a committed ref and does not copy uncommitted changes. Preserve and deliberately transfer any needed dirty work.
3. Confirm the new worktree's actual folder and base commit. Codex can start it at detached HEAD; create a task branch before committing:

   ```powershell
   git switch -c codex/short-task-name
   ```

4. Read effective project instructions, the required autonomous workflow, live source custody and the current task contract. One application-code writer remains controlling for Linecraft. A second worktree supplies isolation, not permission for another writer or another native test run.

Tracked files are present in a worktree. Ignored dependencies, private pointers, profiles and evidence require separate setup when needed. Do not copy an entire private evidence folder or reuse another app's profile just to make a worktree runnable. Follow `DEVELOPER-GUIDE.md` for actual dependency and verification requirements.

## Inspect, verify and commit

From the checkout root, run the read-only overview:

```powershell
& ./tools/show-git-state.ps1
```

From another shell location, invoke the script with its full path. It reports the repository, branch, HEAD, changes, linked worktrees, remotes and recent commits. Its target comes from the script's own location. It never fetches, stages, commits or switches branches.

Inside the task worktree:

```powershell
git status --short --branch
git diff
# Run the meaningful checks required by the change and current project limits.
git add -- docs/example.md
git diff --cached
git commit -m "Describe the concrete behavior or documentation change"
```

The `docs/example.md` path is illustrative: stage only the actual reviewed files. Keep each commit focused enough to explain and inspect. Record tests that actually ran and their limitations. A clean worktree means Git has no pending tracked or non-ignored changes; it does not prove application correctness.

## Integrate the reviewed task

Only the authorized integration/source owner updates the primary checkout. Confirm it is clean and that no conflicting run holds it. For a task based on the current integration tip, run there:

```powershell
git switch codex/integration
git merge --ff-only codex/short-task-name
git status --short --branch
```

A fast-forward moves integration to the task's commit while keeping the commit IDs. If it refuses because the histories diverged, preserve both branches and have the integration owner reconcile the actual changes. Do not force the merge, reset a branch or rewrite someone else's commits to bypass the refusal.

After integration, record the actual commit and verification in the existing project handoff. The task branch and primary checkout can point to the same commit while remaining on different branch names.

## Finish a worktree

Retain an active worktree while its task or review still needs it. After its committed work is safely integrated and it is no longer needed, use Codex's supported archive/remove operation for a managed worktree. Preserve required ignored artifacts separately. Do not delete its folder in Explorer or manually move it; that can leave Git registration or a chat's workspace broken. The commit history remains in the repository after the worktree is archived.

## Retain evidence and reclaim working space

Task closeout includes storage housekeeping. Keep the primary repository and needed task worktrees; prefer a commit-bound worktree over another dated full-source copy. A qualification contract can still require an isolated exact replay, but give that copy an explicit purpose and retirement condition.

Before retiring a completed packet, retain its exact source commit or reconstructible base-plus-patch chain, source/fixture hashes, meaningful commands and results, unique native/DXF/PDF outputs, failed-attempt evidence and remaining limitations. Preserve dirty and ignored files deliberately. An old folder name, passing test or merged branch alone does not establish that every file in the folder is disposable.

Keep small completion records and archive routes at stable packet locations. Large closed test environments or historical source copies can move into an indexed private archive after its membership and content hashes are verified and a restore into a fresh location reproduces the required files. Preserve named streams and required empty directories when present. A restore operation must refuse to overwrite an existing working folder. Retain a route at the old location rather than silently breaking historical references.

Dependency installs, build outputs and owned test caches can be regenerated only when their pinned inputs and actual reproduction requirements are known. Distinguish browser cache directories from preferences, drawing associations, support files and recovery data. Test profiles isolate application instances; they must not be merged into ordinary user profiles or used as a way to consolidate drawing settings. Retain the current preview and designated rollback until their replacement is accepted.

For every deletion, review an exact path allowlist, verify resolved paths stay inside the intended workspace, reject links and unexpected files, verify that no live owner, process, or lock is using any target, and recheck the archived source snapshot immediately before removal. Keep a receipt of what was removed and the verified recovery location. Use no blanket age rule or recursive name pattern such as deleting every `source`, `profile`, or `*-run-*` directory.

Periodic maintenance should report storage growth and newly eligible cleanup candidates using these same rules. It does not grant source changes, another qualification run, publication or automatic deletion of unknown data. Scheduling is configured through the app separately; this guide starts no job.

## Local commits and GitHub

A local commit is not a push. This local development repository has no remote configured at setup. Adding a remote, pushing, opening a PR and publishing a release remain distinct actions under the project's existing authority and source/privacy gates. Keep release tags for the actual release process. Do not label the current development checkpoint a qualified stable build.

## References

- [OpenAI worktree documentation](https://learn.chatgpt.com/docs/environments/git-worktrees)
- [OpenAI local environment and Git controls](https://learn.chatgpt.com/docs/environments/local-environment)
- [Git worktree manual](https://git-scm.com/docs/git-worktree)
- [Git branching and merging](https://git-scm.com/book/en/v2/Git-Branching-Basic-Branching-and-Merging)
