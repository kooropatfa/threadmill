# Agent runtime integrations

Threadmill is a protocol, not a Claude Code API. A runtime adapter maps the protocol's
capabilities to the tools exposed by the current coding agent. The durable contract stays the
same: isolated worktrees, atomic commits, the git-backed safe, explicit ownership and resumable
handoffs.

## Runtime detection

Use the skill source locator supplied by the harness when available. Otherwise probe in this
order and use the first directory containing `threadmill/SKILL.md`:

1. `$THREADMILL_SKILLS_DIR`
2. `$CODEX_HOME/skills` or `$HOME/.codex/skills`
3. `$HOME/.claude/skills`
4. `$XDG_CONFIG_HOME/opencode/skills` or `$HOME/.config/opencode/skills`

`THREADMILL_SKILL_ROOT` means `<detected-skills-dir>/threadmill`. Any legacy example that starts
with `~/.claude/skills/threadmill` must be resolved through this rule before execution.

## Capability map

| Protocol capability | Claude Code | OpenAI Codex | OpenCode / unknown harness |
|---|---|---|---|
| Read a skill | skill/slash-command discovery | installed Codex skill from the session skill list | native skill discovery, or read `SKILL.md` directly |
| Ask a blocking question | `AskUserQuestion` | direct question; `request_user_input` when exposed | native question tool, else direct question |
| Isolated worker | `Agent` / `Task` | native agent tool when exposed; otherwise sequential `codex exec` in the owned worktree | native subagent when exposed; otherwise a documented paste command |
| Wait for running work | `TaskOutput` / scheduled wakeup | `wait` or session polling with a bounded interval | native task wait; otherwise bounded polling |
| Notify attention | push/desktop notification tools | commentary plus safe attention state; desktop notification only when available | native notification, else safe attention state |
| Keep machine awake | runtime/system helper | best effort; absence is recorded and never blocks correctness | best effort |

Tool names are examples, not requirements. Before following a runbook, translate every named
tool to the current row. If a capability is unavailable, use the documented fallback and record
that degradation in `.agent-session.md` and the run handoff. Never pretend that a worker, wakeup,
notification or keep-awake mechanism exists.

## Codex execution rules

- Codex skills are discovered from `$CODEX_HOME/skills` (normally `~/.codex/skills`); install with
  `./install.sh --codex` and start a new Codex session so discovery is refreshed.
- `request_user_input` may be limited by collaboration mode. A concise direct question is the
  portable blocking fallback.
- A yielded shell session is live work. Resume it with the runtime's wait/session API and do not
  finish a turn while required sessions are still running.
- If no first-class subagent tool is exposed, run one worker at a time in its dedicated worktree.
  Concurrent writers in one worktree are forbidden.
- Sandbox restrictions are environment facts, not protocol failures. Request the narrowest
  required approval; when approval cannot be obtained, write a handoff with the exact command.
- Safe commits have no model attribution by default. Set `THREADMILL_COMMIT_TRAILER` only when
  the runtime or operator explicitly requires a commit trailer.

## Portability requirement

New Threadmill instructions must name capabilities first and put vendor-specific invocations in
this adapter. Tests and docs must cover at least Claude Code and Codex. OpenCode may use the
generic fallback until its integration is verified against a live CLI.
