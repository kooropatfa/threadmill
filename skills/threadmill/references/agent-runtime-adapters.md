# Agent runtime adapters

Threadmill specifies capabilities, not vendor tool names. Detect the harness before Phase 0 and
map every named tool through this file. Safe, worktree and commit contracts do not change.

## Skill root

Prefer the source locator exposed by the harness. Otherwise probe for `threadmill/SKILL.md` in:

1. `$THREADMILL_SKILLS_DIR`
2. `$CODEX_HOME/skills` or `~/.codex/skills`
3. `~/.claude/skills`
4. `$OPENCODE_SKILLS_DIR` or `~/.config/opencode/skills`

Resolve `~/.claude/skills/threadmill` examples to the detected root before execution.
`~/.claude/skills/traktor` is pre-rebrand syntax and must not enter new handoffs.

## Capabilities

- **Question:** runtime question tool; a direct blocking question is the fallback.
- **Worker:** native isolated agent when exposed; otherwise one CLI worker at a time in its owned
  worktree or a Manual-mode paste command. Never create concurrent writers in one worktree.
- **Wait:** runtime task/session wait API with bounded polling intervals.
- **Attention:** safe attention state first, then any available notification surface.
- **Keep awake:** best effort. Record an unavailable helper; it never blocks correctness.

For Codex, session polling replaces scheduled wakeups, and `request_user_input` may be
mode-dependent. Unknown harnesses use the fallbacks and record degradation in the handoff.

Only Claude Code may offer the consented `CLAUDE.md` self-install. Other runtimes must not modify
foreign instruction files; native skill discovery is sufficient.
