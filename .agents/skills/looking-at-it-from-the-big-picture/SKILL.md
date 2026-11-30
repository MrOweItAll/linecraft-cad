---
name: looking-at-it-from-the-big-picture
description: Explain how Linecraft subsystems interact, evaluate an architecture decision, or check the causal limits of an analogy.
---

# Looking at It from the Big Picture

This project-scoped fallback implements contract E of the November 27, 2026 Linecraft Codex Knowledge Setup brief. See the [skill registry](../../../docs/agents/SKILL_REGISTRY.json) for provenance.

Start with the observable outcome the user cares about. Use the [Linecraft startup route](../../../docs/agents/START_HERE.md) to locate owning source or validation evidence. Explain the interacting parts and causal sequence in plain language. Preserve the useful core of the user's hypothesis and state which links are supported by evidence, assumed, or limited by what was checked.

Use one concrete example where it helps. For a DXF edit, show how import populates the semantic drawing database, a validated typed command uses a transaction to change it, rendering reflects the committed state, and native save or DXF export serializes the relevant result. Identify what undo, reopen, or an independent reader can establish for the actual example. Add a compact diagram when it clarifies a dependency or sequence. Keep routine implementation focused on the authorized work.
