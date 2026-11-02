# Analyst report 4 — state of the art in agent workflows, late 2026 (2026-11-02)

Web research for the native-alignment run. Markers: [V] = verified in the source, [T] = the page exists in the official index but was not read, [I] = inference.

## Claude Code native features (code.claude.com/docs)

- **Subagents** — GA, run in the background by default, resumable through SendMessage. Frontmatter supports `isolation: worktree`, `background`, `memory`. [V] /en/sub-agents.md
- **Agent view / background agents** — `claude agents`, research preview. A supervisor keeps sessions alive without a terminal, each session runs in its own worktree, and it notifies on needs-input/finish/fail. It shows the PR and its checks, and never merges or pushes to main. [V] /en/agent-view.md
- **Agent Teams** — experimental and off by default. File-locked task claiming and JSON mailboxes. **No worktree isolation, no resume**, and the team config is deleted at session end. [V] /en/agent-teams.md
- **Workflows** — JS scripts that run `agent/pipeline/parallel`, up to 16 concurrent agents. They resume only **within the same session**, pause and continue across usage limits, and restart stalled agents. [V] /en/workflows.md
- **Worktrees** — `claude -w`, `.worktreeinclude`; `/batch` splits work into 5-30 worktree PRs. [V] /en/worktrees.md
- **Cross-session messaging** — ListAgents and SendMessage across local, remote and cloud sessions. [V]
- **Projects** — beta. Threads each get a branch and a PR, plus project `MEMORY.md` and an overview pane. [V]
- **Auto-fix PRs** — pushes CI fixes and replies to review threads. [V]
- **Hooks** — 32 events, including SubagentStop, TaskCompleted, WorktreeCreate and PreCompact. [V]
- **`/loop`** — a bare `/loop` tends the current PR: comments, CI, conflicts. [V]
- **Routines** — cloud scheduled tasks. [V]
- **`/goal`** — a separate model checks a completion condition. [V]
- **Code Review** — multi-agent; "never approves or blocks". [V]
- **Claude Tag (Slack)** — posts a checklist in the thread. [V]

**Still unique to Threadmill [I]:**
- a git-committed, shareable coordination record (native state lives in `~/.claude` or the cloud and is session-scoped)
- fenced locks and deadlock handling
- handoffs that work across machines and accounts
- per-file commits
- a definition of done that requires *approved*
- the promote gate
- cross-model review: in Claude Code's own docs, "In every approach the workers are Claude sessions" [V, agents.md]

## Other agents

**Codex**
- Per-task workspaces and automatic worktrees. [V]
- Linear: "posts updates back to the issue". Slack goes through @ChatGPT and replies in the thread. [V]

**Gemini CLI**
- Subagents are on by default; worktrees are experimental. [V]
- It was replaced by Antigravity CLI for unpaid and Google One users on 2026-06-18. [V]

**Copilot cloud agent**
- One PR per task, and it requests a review from the assigner. [V]
- **Platform-enforced gates:** it cannot mark a PR ready, approve, or merge. [V]

**Cursor and Devin**
- Started from Slack, GitHub or Linear; status goes back to the thread. [V/S]

**Jules**
- Plan review before changes; notifies on finish or needs-input. [V]

## Best practices

- **Prefer a single agent for sequential or same-file work.** Multi-agent costs about 15× the tokens; Cognition calls parallel coding subagents "fragile". [V]
- **Context management.** Anthropic now files "manage context aggressively" under *old advice*, because of 1M windows plus auto-compaction. `/clear` between tasks is still recommended. This weakens the main rationale for save→clear→resume, but not the crash/account-switch rationale. [V/I]
- **The long-running harness pattern matches Threadmill's handoff + git save-point model:** an initializer, a progress file, one feature at a time, commits as save points. [V] https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents
- **Working in public is converging** on: linked issue → draft PR → live logs → a checklist in the Slack thread → request review from the assigner → agent-authored replies labelled as such. [V/I]
- **Hard gates are platform-enforced.** Model instructions are "not enforced settings". The promote gate should therefore be backed by branch protection or deny rules/hooks, not prose alone. [I]

## Sources

- https://code.claude.com/docs/en/agents.md
- https://code.claude.com/docs/en/best-practices.md
- https://www.anthropic.com/engineering/multi-agent-research-system
- https://cognition.com/blog/dont-build-multi-agents
- https://learn.chatgpt.com/docs/agent-configuration/subagents
- https://geminicli.com/docs/core/subagents/
- https://docs.github.com/en/copilot/concepts/agents/cloud-agent/risks-and-mitigations
- https://cursor.com/docs/cloud-agent
- https://docs.devin.ai/product-guides/advanced-mode
- https://jules.google/docs
