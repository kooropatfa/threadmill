# Per-CLI handoff mapping — observed tool names and ingestion methods

**Volatile by design.** These tables describe what specific coding-agent CLIs offered *on the date
noted*. They change with every CLI release, so they live here instead of in the normative standard
(`handoffs.md`, Rule 2). The rule that never changes is in that file: **verify the mapping with the
target CLI itself, don't guess it.** Ask the foreign CLI to dry-run the first task block from the
handoff and report what blocks IT specifically, then update the row below.

When a row is older than a few months, treat it as a hint, not a fact — re-verify before relying on it.

**Roles.** Which harness can **host** a run (installable) and which is only a foreign
**participant** is stated once, in `agent-runtime-adapters.md` §2: Claude Code, Codex and OpenCode
can host; agy and Copilot are participants only. Capability support and degraded modes are in the
same file's matrix (§3–§4). This file only records observed tool names, for writing a handoff that
another CLI will pick up.

## Action → tool mapping

| action | Claude Code | Codex | Antigravity (agy) | OpenCode |
|---|---|---|---|---|
| load a skill | `Skill` tool | — (paste/read SKILL.md) | no `Skill` tool — `view_file` on SKILL.md | ? |
| run a command | `Bash` | `exec_command` | `run_command` | ? |
| edit a file | `Edit` / `Write` | `apply_patch` | `write_to_file` / `replace_file_content` | ? |
| search | `Grep` / `rg` | `rg` | `rg` | ? |
| spawn a subagent | `Agent` | — (no verified tool: sequential `codex exec` in the owned worktree) | `invoke_subagent` | ? |
| plan tracking | `TaskCreate`/`TaskUpdate` | `update_plan` | markdown artifact | ? |
| read an image | `Read` | `view_image` | `view_file` | ? |

Verified 2026-07-11 by cross-model check. That check caught a concrete trap: Codex has **no**
`run_command` and no generic "edit tools" — a guessed table would have misled the picker-upper.
The OpenCode column was never verified: `?` means **verify before relying** — dry-run the first
task block with OpenCode and fill the row. Copilot is not listed: it is a Manual-only confer
participant, and no handoff-pickup run has been observed.

**A Codex worker, concretely.** Codex has no verified subagent tool, so a Codex Peasant is a
sequential `codex exec` started **in that Peasant's owned worktree**, with a Manual-style paste
brief (the same text `launch-modes.md` prints for Manual mode) as its prompt. Replace the `claude`
command in that paste-command with `codex exec`. Run one at a time; never two writers in one worktree.

## Ingestion method per model

**Antigravity / agy** (stated by agy itself, 2026-07-11): read the WHOLE handoff in one `view_file`
— it ingests roughly 800 lines per call, so a ~300-line handoff arrives in one shot and it has full
context before acting. Then execute ONE task block at a time and verify before moving on; do **not**
parallelize the `↳ DETAIL:` sub-bullets, it loses focus. It treats `- [ ]` checkboxes as state, and
for long workflows it wants a markdown artifact tracking plan/progress (this stabilizes its context).
Each `↳ DETAIL:` is read as a verifiable acceptance criterion.

**Claude Code**: reads STATUS first and resumes from `resume.next_step`; the Phase 0 boot ritual in
the threadmill skill is the entry point, so a handoff that names the skill and the agent id is enough.

**Codex**: no session memory between invocations — the handoff text IS its context, so anything left
only in a transcript is lost to it. Inline what it must know rather than referencing a path it would
have to be told to open.
