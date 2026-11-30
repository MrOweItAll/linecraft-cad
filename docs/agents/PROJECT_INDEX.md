# Linecraft project map

[Agent startup](START_HERE.md) routes new work. The [source catalog](PROJECT_FILES.json) lists ordinary source paths and individual entry points. The [skill registry](SKILL_REGISTRY.json) gives the exact local skill paths, conditional resources and provenance.

| Resource | Role and authority | Access route |
| --- | --- | --- |
| Instructions and development | Checkout instructions, contributor workflow and actual gate entry points | [AGENTS](../../AGENTS.md), [Contributing](../../CONTRIBUTING.md), [Developer Guide](../../DEVELOPER-GUIDE.md) |
| Semantic drawing and UI | Current checkout implementation and launch entry points | [Core](../../core.mjs), [renderer](../../app.mjs), [HTML](../../index.html), [drawing plane](../../drawing-plane.mjs), [scripting](../../linecraft-scripting.mjs) |
| Desktop and DXF | Electron main and preload, retained exchange data, and design references | [Main](../../desktop/main.cjs), [preload](../../desktop/preload.cjs), [DXF source module](../../dxf-source.mjs), [DXF architecture](../DXF-DATABASE-ARCHITECTURE.md), [DXF reference index](../DXF-REFERENCE-INDEX.md), [interoperability roadmap](../DXF-INTEROPERABILITY-ROADMAP.md) |
| Test and packaging workflow | Manifests, fixture areas and versioned procedures | [Manifest](../../package.json), [lockfile](../../package-lock.json), [tests](../../tests), [samples](../../samples), [QA](../../qa), [tools](../../tools), [Windows beta instructions](../RELEASE-1.36-BETA.md), [public release workflow](../../.github/workflows/windows-beta.yml), [quality workflow](../../.github/workflows/quality-loop.yml) |
| Ownership, current acceptance and next action | Live policy ledger, canonical project index and summary, current exact-candidate evidence, closed integration and frozen references, and the DXF handoff | Resolve the current checkout’s local pointer at `work/linecraft-knowledge/ROUTES.json`. Follow the resource roles in its private catalog. If the task worktree lacks the ignored pointer, use the private workspace entry if available. |
| Development recovery and worktree roles | Repository guidance explains how to recover and use source snapshots. Verify representative copied bytes, prerequisites and custody separately. | [Unattended development guide](../UNATTENDED-DEVELOPMENT.md), [recovery identity](../ADR-001-DEVELOPMENT-RECOVERY-IDENTITY.md), [recovery binding](../DEVELOPMENT-RECOVERY-BINDING.md) |
| Git branches, commits and worktrees | Local integration and task workflow, with a read-only checkout overview | [Git workflow](../GIT-WORKFLOW.md), [Git overview](../../tools/show-git-state.ps1) |
| Isolated packets, candidate manifests and capabilities | Candidate receipt applies to its recorded source and scope. Live packet and capability records are routed through the private catalog. | [QA manifests](../../qa) and private route |
| Installed, preview, historical audits and build evidence | Version-specific records and reference artifacts. Check exact app or candidate identity when needed. | Private project front door from the pointer |
| Private project references and external documents | Local DXF reference copies, prior audits, drafting reference catalogs, and restricted remote leads | Private location catalog, with access status and fallback per resource |
| Public upstream | Comparison, public CI and published releases | [Linecraft CAD on GitHub](https://github.com/MrOweItAll/linecraft-cad). Verify live refs or release identity before use. |

`PROJECT_FILES.json` is a generated inventory at its stated scan date. A private companion holds unpublished path names and machine locators. See [maintenance](MAINTENANCE.md) for coverage, refresh and privacy checks.
