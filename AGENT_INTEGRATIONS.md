# Agent runtime integrations

Threadmill is a protocol, not a Claude Code API. A runtime adapter maps the protocol's
capabilities to the tools exposed by the current coding agent. The durable contract stays the
same: isolated worktrees, atomic commits, the git-backed safe, explicit ownership and resumable
handoffs.

**The capability matrix, the degraded modes, the contract tiers and the skill-root resolution all
live in one file:** [`skills/threadmill/references/agent-runtime-adapters.md`](skills/threadmill/references/agent-runtime-adapters.md).
This page is the installer-facing summary and does not repeat the matrix.

## Hosts and participants

| Harness | Can host a run (installable) | Confer participant |
|---|---|---|
| Claude Code | yes — `./install.sh --claude` | Auto (verified) |
| Codex CLI | yes — `./install.sh --codex` | Auto (verified) |
| OpenCode | yes — `./install.sh --opencode`; generic fallbacks, not verified against a live CLI | custom adapter |
| agy (Antigravity, the Gemini surface) | **no** — participant only | Auto (verified) |
| Copilot | **no** — participant only | **Manual only** |
| anything else | `./install.sh --target <skills-dir>`; generic fallbacks | custom adapter in `field.yml` |

A participant is a foreign CLI a host calls, for a confer turn or a Manual-mode paste. It never
needs Threadmill installed. Observed tool names for handing work to each CLI are in
[`cli-handoff-mapping.md`](skills/threadmill/references/cli-handoff-mapping.md).

## Skill root

Every command is written `$THREADMILL_SKILL_ROOT/bin/…`. Resolve `THREADMILL_SKILL_ROOT` from the
env var if set, else the path the harness loaded the skill from, else the first of
`~/.claude/skills/threadmill`, `${CODEX_HOME:-~/.codex}/skills/threadmill`,
`~/.agents/skills/threadmill` and the OpenCode skills dir that contains `SKILL.md`. The exact rule
and a copy-paste snippet are in `agent-runtime-adapters.md` §1.

## Workers on Codex

Codex has no verified first-class subagent tool. A Codex worker is a **sequential `codex exec`**
started in the Peasant's owned worktree, with a Manual-style paste brief as its prompt, one at a
time. Concurrent writers in one worktree are forbidden. On a harness without `subagents`, the run
uses the `lite` contract tier unless the operator drives a second agent in Manual mode.

## Portability requirement

New Threadmill instructions must name a capability (`[cap:<id>]`) and its degraded mode, and put
vendor-specific invocations in `agent-runtime-adapters.md`. A change that adds a forced behaviour
without a matrix row is incomplete.

**Not yet met:** there is no automated host or adapter test for any harness. The selftests
(`safe-selftest.mjs`, `panel-selftest.mjs`, `farm-guard-selftest.mjs`) exercise the bins and the
installer, not a live Claude Code or Codex session. Host-level tests for at least Claude Code and
Codex are a requirement, not a current fact. OpenCode uses the generic fallbacks until its
integration is verified against a live CLI.
