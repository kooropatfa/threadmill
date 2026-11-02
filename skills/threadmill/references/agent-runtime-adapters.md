# Agent runtime adapters — the capability matrix

Threadmill specifies **capabilities**, not vendor tool names. This file is the **single home for
vendor names**: every other doc names a capability id (tagged `[cap:<id>]`) and its behaviour, and
this file says which harness offers it, under what tool name, and what to do when it is absent.
Detect the harness before Phase 0 and translate every named tool through this file. The safe,
worktree and commit contracts never change between harnesses.

**Rule: nothing fails silently.** When a capability is absent, use its degraded mode (§4), and
record the degradation in `.agent-session.md` and the run handoff
(`- **Degraded:** <cap> → <fallback used>`). Never pretend a worker, wakeup, notification, review
tool or keep-awake helper exists.

## 1. Skill root (`$THREADMILL_SKILL_ROOT`)

Every command in the Threadmill skills is written `$THREADMILL_SKILL_ROOT/bin/…`. Resolve it once,
before the first command, in this order; the first directory that contains `SKILL.md` wins:

1. `$THREADMILL_SKILL_ROOT`, when it is set and holds `SKILL.md`. (`$THREADMILL_SKILLS_DIR/threadmill`
   is also accepted, for older setups.)
2. The path the harness itself loaded the `threadmill` skill from, when it reports one: the
   **sibling** `threadmill` directory of the skill you are running.
3. Probe, in order:
   - `~/.claude/skills/threadmill` (Claude Code; `$CLAUDE_SKILLS_DIR/threadmill` if set)
   - `${CODEX_HOME:-~/.codex}/skills/threadmill` (Codex CLI)
   - `~/.agents/skills/threadmill` (shared agent-skills dir; install with `./install.sh --target ~/.agents/skills`)
   - `${OPENCODE_SKILLS_DIR:-${XDG_CONFIG_HOME:-~/.config}/opencode/skills}/threadmill` (OpenCode)

```sh
export THREADMILL_SKILL_ROOT="$(for d in \
  "${THREADMILL_SKILL_ROOT:-}" \
  "${THREADMILL_SKILLS_DIR:+$THREADMILL_SKILLS_DIR/threadmill}" \
  "${CLAUDE_SKILLS_DIR:-$HOME/.claude/skills}/threadmill" \
  "${CODEX_HOME:-$HOME/.codex}/skills/threadmill" \
  "$HOME/.agents/skills/threadmill" \
  "${OPENCODE_SKILLS_DIR:-${XDG_CONFIG_HOME:-$HOME/.config}/opencode/skills}/threadmill"; do
  [ -n "$d" ] && [ -f "$d/SKILL.md" ] && { echo "$d"; break; }; done)"
[ -n "$THREADMILL_SKILL_ROOT" ] || { echo "THREADMILL_SKILL_ROOT unresolved — STOP" >&2; exit 1; }
```

A stale `$THREADMILL_SKILL_ROOT` (no `SKILL.md`) falls through to the probes; an unresolved root
exits non-zero, so a command prefixed with this block never runs against an empty root.

- Many harnesses do **not** keep shell state between tool calls. Either prefix each command with the
  block above, or substitute the resolved **absolute** path into every command you run and write.
  A handoff always carries the absolute path, never the variable and never `~`.
- Never select the root from a *foreign* CLI (a confer participant); it is always this host's install.
- Inside a live run whose tree changes the skill itself, use the run worktree's real path
  (`<ABS_REPO_ROOT>/skills/threadmill`): the installed symlink still points at the main checkout
  until promote.
- `~/.claude/skills/traktor` is pre-rebrand syntax and must not enter new handoffs.

## 2. Hosts and participants

A **host** runs a Threadmill skill: it is installed by `install.sh`/`install.ps1` and drives the
run. A **participant** is a foreign CLI that a host calls (a confer turn, a Manual-mode paste); it
never needs Threadmill installed.

| Harness | Host (installable) | Confer participant | Installer flag |
|---|---|---|---|
| Claude Code | yes | Auto (verified) | `--claude` |
| Codex CLI | yes | Auto (verified) | `--codex` |
| OpenCode | yes, generic fallback (not verified against a live CLI) | custom adapter (`field.yml`) | `--opencode` |
| agy (Antigravity, the Gemini surface) | **no** | Auto (verified) | none |
| Copilot | **no** | **Manual only** (`manual_only: true`; `--list-models` rejects it) | none |
| other / custom | via `--target <dir>` only, generic fallback | custom adapter (`field.yml`) | `--target` |

agy and Copilot are participant-only until an installer flag supports them. Their host columns in
§3 describe the CLI, for confer and paste planning; they are not a claim that a run can be hosted there.

## 3. The matrix

**Legend:** `Y` yes · `P` partial (read the note) · `N` no · `?` unknown, **verify before relying**.

**Provenance.** The Claude Code column was **verified 2026-11-02** against the live harness and its
docs. The other columns are **reported 2026-11-02** by the portability audit
(`docs/audits/2026-11-02-native-alignment/02-portability.md`) and the 2026-07-11 cross-model check
(`cli-handoff-mapping.md`). They are not live-verified: treat their `Y`/`P` as reported, and verify
with the CLI before relying on one. When a row is months old, re-verify it.

| Capability id | What it means | Claude Code | Codex CLI | agy | Copilot | OpenCode / custom | Degraded mode (§4) |
|---|---|---|---|---|---|---|---|
| `subagents` | spawn an isolated worker agent | Y `Agent` | P sequential `codex exec` (native subagent tool only if the session exposes one) | Y `invoke_subagent` | N | P native subagent if exposed | Manual paste-commands; one Peasant at a time; or the `lite` tier |
| `background` | the worker runs while the spawner keeps working | Y background subagents | P | ? | N | ? | foreground, sequential waves |
| `notify` | completion/failure notice delivered to the spawner | Y task notification on agent finish/fail | ? | ? | N | ? | beats + bounded poll of `agents/<id>.json` |
| `message` | steer a running agent | Y `SendMessage`, `ListAgents` | ? | ? | N | ? | safe threads (`safe-write --send`), read at the agent's next check |
| `task_control` | stop or restart a running agent | Y `TaskStop` | N | ? | N | ? | restart = human escalation |
| `file_watch` | wake on a file change | Y `Monitor` | N | ? | N | ? | bounded poll |
| `timed_wakeup` | resume the session at a later time | P `ScheduleWakeup` (may be reserved for `/loop`) | N (session polling) | ? | N | ? | poll within the turn |
| `ask_user` | structured blocking question | Y `AskUserQuestion` | P `request_user_input` (mode-dependent) | ? | ? | ? | direct question; headless → escalation + stop |
| `push` | notify the operator off-screen | Y `PushNotification` | N | N | N | N | safe attention state + escalation entry |
| `slash_review` | built-in review/simplify commands | Y `/simplify`, `/code-review` | N | N | N | N | self-review checklist, or a confer reviewer |
| `superpowers` | the `superpowers:*` skill pack | P only if installed (check the skill list) | N | N | N | N | inline minimal fallbacks |
| `worktree_isolation` | harness-made per-agent worktree | Y (`isolation: "worktree"` — **banned** for Peasants) | P automatic per-task worktrees | P experimental | ? | ? | none needed: Threadmill always runs its own `git worktree add` |
| `hooks` | harness lifecycle hooks | Y (32 events) | ? | ? | ? | ? | prose gate + branch protection |
| `instruction_file_install` | consented self-install into the harness's global instruction file | Y `~/.claude/CLAUDE.md` | N | N | N | N | native skill discovery only |
| `context_clear` | wipe the context losslessly | P `/clear` — typed by the **operator**, never the agent | P `/new` (operator) | ? | ? | ? | save the handoff; the operator restarts the session |
| `context_fill_signal` | the harness exposes a context-fill figure | N (no env var; statusline only) | N | N | N | N | self-report with an explicit `--fill`, or "unknown" |
| `post_to_chat` | post to Slack/Teams | P only via a connected connector/MCP | ? | ? | ? | ? | signed message into the handoff `## Outbox` |
| `model_select` | choose the model per dispatched agent | Y `Agent` `model` (opus/sonnet/haiku/fable); session: operator `/model` | Y `-m <model>` on `codex exec` | ? | ? | ? | inherit the session model; record which model actually ran |
| `effort_select` | choose reasoning effort per dispatched agent | Y `Agent` `effort` (low…max, only on an explicit instruction — the model plan is one); session: operator `/effort` | Y `-c model_reasoning_effort=<level>` | ? | ? | ? | inherit; record it |
| `tracker` | read/write the work item | P `gh` for GitHub issues; other trackers via a connected connector/MCP | P `gh` via shell | ? | ? | P `gh` via shell | signed message into the handoff `## Outbox` |

Adding a capability means adding a row here and a degraded mode in §4, in the same change.

## 4. Degraded modes

Each entry is the behaviour to use when the capability is absent (`N`, `?` not verified, or `P`
where the partial does not cover the need). Record which one you used (rule above).

- **`subagents` absent** → Manual mode (`launch-modes.md`): print one paste-command per Peasant for
  the operator to run in its own terminal, or run Peasants one at a time yourself. If neither works,
  select the `lite` tier (§5).
  - **Codex as a worker** (the truth today): no verified native subagent. A Codex Peasant is a
    **sequential `codex exec`** started in the Peasant's owned worktree with a Manual-style paste
    brief as its prompt, one at a time. Never two writers in one worktree.
- **`background` absent** → foreground sequential waves: run each worker to completion, then the next.
- **`notify` absent** → read beats and the agent files with a bounded poll. A stale beat on an
  in-session agent is never acted on alone.
- **`message` absent** → steer through safe threads (`safe-write --send`); the recipient reads them at
  its next boot or check.
- **`task_control` absent** → a hung worker cannot be stopped or restarted by the orchestrator:
  **restart = human escalation** (a `human-escalations/` entry naming the agent, its worktree, and the
  exact restart command for the operator).
- **`file_watch` absent** → bounded poll (an interval, a maximum count, then escalate).
- **`timed_wakeup` absent** → **poll within the turn**, with a bounded interval. **Never end a turn
  while work is live** (a running CI job, a yielded shell session, an in-flight worker): nothing will
  wake you to finish it.
- **`ask_user` absent** → ask a concise direct question in the chat and wait. **Headless** (no human
  can answer, e.g. `codex exec`, a background worker) → write a `human-escalations/` entry with the
  question, the options and your recommendation, then **stop**. Never guess an answer that needed a
  human.
- **`push` absent** → set the safe attention state and write the escalation entry; the operator sees
  it at their next look. Never block correctness on a notification.
- **`slash_review` absent** → run the **SELF-REVIEW CHECKLIST** below on `git diff <base>...HEAD` and
  record the result (`self-review: 5/5, findings: …`) in the PR body or the handoff. Alternatively, run
  a confer with a foreign CLI as the reviewer (`/threadmill-confer`, subject `diff: <base>..HEAD`).

  **SELF-REVIEW CHECKLIST** (each item is answered in writing, not ticked):
  1. **Correctness** — re-read every hunk as a reviewer. Does each change do what the milestone's
     `done_when` says? Check the empty, error, boundary and concurrent cases on every changed path.
  2. **Reuse / simplify** — does this duplicate logic that already exists? Remove dead code, needless
     abstraction, leftover debug output and commented-out code.
  3. **Tests** — new behaviour has a test that fails without the change; the full relevant suite ran,
     and its result is quoted, not paraphrased.
  4. **Security** — no secrets, tokens or personal data in the diff or the logs; input is validated at
     the boundaries; no shell or SQL built by unescaped string concatenation; permissions widen only
     where intended.
  5. **Diff hygiene** — only owned files changed; no unrelated reformatting; no hand-edited generated
     files; atomic commits with honest messages; `git status --porcelain` is empty.
- **`superpowers` absent** → inline minimal fallbacks:
  - *worktree* (`using-git-worktrees`): `git fetch <remote> <base>`, then
    `git worktree add <ABS_WORKTREES_ROOT>/<slug> -b <branch> <remote>/<base>`; verify with
    `git -C <path> rev-parse --abbrev-ref HEAD`; confirm the worktrees root is outside the repo or
    git-ignored; run the baseline tests once before changing anything.
  - *plan* (`writing-plans`, `brainstorming`): write the plan as the milestone fields — `id` + `slug`,
    a scope paragraph of at most 80 words, `owns:` globs, `depends_on:`, a one-sentence testable
    `done_when:`, and `out_of_scope:` (at least three bullets). Then list the steps inside it.
  - *debug* (`systematic-debugging`): **reproduce** (a command that shows the failure) → **hypothesis**
    (one, written down) → **minimal fix** → **regression test** that failed before and passes after.
    One hypothesis at a time; after three failed hypotheses, stop and escalate.
  - *execute* (`subagent-driven-development`): do the plan's steps sequentially yourself, with a
    commit after each.
  - *finish* (`finishing-a-development-branch`): run the tests, push, open the PR, and after the
    merge remove the worktree with `git worktree remove <path>`.
  - *review feedback* (`receiving-code-review`): verify each comment on its technical merit, then fix
    it with a commit, or reply with the reason and resolve the thread.
- **`worktree_isolation`** → not needed. Threadmill always creates Peasant worktrees itself, and never
  passes the harness's own isolation parameter.
- **`hooks` absent** → the gate stays prose. Recommend branch protection on base/deploy branches.
- **`instruction_file_install` absent** → rely on native skill discovery. Never modify another
  harness's instruction file.
- **`context_clear`** (absent, or present but operator-only) → save the handoff
  (`/threadmill-save-clear-resume`), print the resume paste-block, and **the operator** clears or
  restarts the session. The agent never types `/clear` itself.
- **`context_fill_signal` absent** (everywhere today) → no automatic fill figure exists. Report fill
  only when you can state it (`--fill <0..1>`); otherwise record "unknown".
- **`post_to_chat` / `tracker` absent** → write the exact message, already signed
  (`work-in-public.md` §4), into the handoff's `## Outbox` section, and tell the operator in **one
  line** where to post it or which connector to connect. Never fail the run, never skip silently.

## 5. Contract tiers

Threadmill has two contracts. Pick one at entry and keep it for the run.

| Tier | Who | What it allows |
|---|---|---|
| `full` | a frontier model on a harness with `subagents` **and** `background` | everything: orchestration, Auto mode, confer, panel, metrics |
| `lite` | a small-context or weaker model, **or** a harness without `subagents` | a **single-member safe**, Phases 0–6 only. No orchestration, no confer, no panel, no metrics. A second agent runs in Manual mode at most |

**Selection rule.**
1. `subagents` is `N` or `?` on this harness → `lite`.
2. The model is small-context (it cannot hold the core skill plus one reference with room to work) or
   is a weaker model → `lite`.
3. Otherwise → `full`.
4. The operator may force either tier; record the reason.

**Record the tier** in the handoff header as `- **Contract tier:** full | lite` and in
`.agent-session.md`. A successor reads it and keeps the tier, unless it re-runs the rule on a
different harness or model, in which case it records the change.

## 6. Per-harness notes

**Claude Code** (verified 2026-11-02)
- Background subagents report completion and failure as notifications; `SendMessage`/`ListAgents`
  steer and list them; `TaskStop` stops one. These are the primary liveness channels for in-session
  Peasants; beats remain for Manual mode and the cross-session view.
- `/clear` is typed by the operator. The agent writes the save, prints the paste-block, and stops.
- Slack and trackers are reachable only through a connector or MCP server that is connected in this
  session; `gh` covers GitHub issues.
- No harness variable exposes context fill.

**Codex CLI**
- Install with `./install.sh --codex`; skills are discovered from `${CODEX_HOME:-~/.codex}/skills`.
  Start a new session so discovery refreshes.
- `request_user_input` may be limited by collaboration mode; a concise direct question is the
  portable fallback.
- A yielded shell session is live work. Resume it with the session wait API; never finish a turn
  while a required session is still running.
- No verified first-class subagent tool: run one worker at a time in its own worktree (§4).
- Sandbox restrictions are environment facts, not protocol failures. Request the narrowest approval;
  when approval cannot be obtained, write a handoff with the exact command.
- Safe commits carry no model attribution by default. Set `THREADMILL_COMMIT_TRAILER` only when the
  runtime or operator requires a trailer.

**OpenCode / custom**: generic fallbacks until an integration is verified against a live CLI.

**agy, Copilot**: participants only (§2). Confer adapters live in `confer-protocol.md`; observed tool
names for handing work to them live in `cli-handoff-mapping.md`.

Only Claude Code may offer the consented `CLAUDE.md` self-install. Other runtimes must not modify
foreign instruction files; native skill discovery is enough.
