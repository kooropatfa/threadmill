# Plan — Generalize `parallel-work` and align with Anthropic's superpowers

## Context

User has two of his own skills today:

1. **`~/.claude/skills/parallel-work/SKILL.md`** — written originally for the `tonsser-api` repo. Hard-codes Tonsser-specific details: branch naming initials (`mlo/...`), database naming (`tonsser_dev_<slug>`), remote name (`gh`), Heroku staging, mise+Ruby+figaro+rubocop, `application.yml`. It encodes a strong universal *contract* (caffeinate, tab title, autonomy contract, atomic commits, push policy, Slack thread continuity, remote-control mention, PR + CI loop, staging merge gate) — and a bunch of project-specific Phase 2.5 plumbing that does not generalize.
2. **`~/.claude/skills/multi-agent-hub/SKILL.md`** — written in this conversation. Generic. Coordinates N parallel agents through `.agents-hub/` (per-agent JSON, threads, locks, escalations) and assumes each agent runs `parallel-work` on top.

Meanwhile, Anthropic's `superpowers` plugin ships skills that overlap *some* of this surface — `dispatching-parallel-agents`, `using-git-worktrees`, `subagent-driven-development`, `writing-plans`, `executing-plans`, `finishing-a-development-branch` — but solve different problems and do not replace either of the user's skills.

The user wants:
- **`parallel-work` to be project-agnostic and self-configuring** (ask the user how to adapt to *this* project), so it works for ejajowanie (Next.js + Supabase + Vercel), for any future TS/Python/Rust project, and still for Tonsser.
- **`multi-agent-hub` to stay as-is** in spirit but be referenced cleanly from a generalized `parallel-work` so a "main" orchestrator session can spin up N hub agents on demand.
- A clear understanding of **what Anthropic already provides vs. what stays user-owned**, so we don't duplicate or fight built-ins.
- Hard requirements that **must survive** the rewrite: `caffeinate` (no sleep), `remote-control` mention (he already enables it via shell default), terminal tab title, atomic commits, push protocol, autonomy contract.

This plan covers two refactors plus the comparison the user explicitly asked for.

## Comparison — Anthropic superpowers vs. user's two skills

### What Anthropic superpowers covers

| Skill | What it actually does | Mechanism |
|---|---|---|
| `dispatching-parallel-agents` | One-shot fan-out: spawn `Task()`-style subagents for independent investigations (e.g. 3+ test failures). No persistent state, no callbacks. | In-session Agent-tool dispatch |
| `using-git-worktrees` | Utility: detect existing isolation, prefer `EnterWorktree`, fallback to `git worktree add`, verify `.gitignore`, run baseline tests | Worktree creation only |
| `subagent-driven-development` | Execute a plan by spawning a *fresh* subagent per task, two-stage review (spec compliance → code quality), in **one** parent session | Sequential subagent loop |
| `executing-plans` | Read plan file, walk tasks sequentially, mark in_progress/completed; defers to `using-git-worktrees` and `finishing-a-development-branch` | Plan-file loop |
| `writing-plans` | Author a complete plan document with full code (no TBD), saved to `docs/superpowers/plans/...` | Markdown plan file |
| `finishing-a-development-branch` | Detect worktree/branch state, present 4 options (merge / PR / keep / discard), cleanup if owned | Menu + branch surgery |

### What's identical, what's adjacent, what's missing

**Identical, can defer to Anthropic:** worktree creation (use `using-git-worktrees`), plan authorship for big tasks (`writing-plans`), in-session fan-out for narrow questions (`dispatching-parallel-agents`).

**Adjacent but different — keep ours:** `finishing-a-development-branch` is single-agent and asks the user via menu; `parallel-work`'s Phase 5/6 is autonomous, runs CI/review loop, monitors PR, and has explicit push/merge policies captured upfront. They overlap on "open a PR" but ours is more opinionated.

**Missing from superpowers entirely — must remain user-owned:**
- `caffeinate` (no-sleep) — required, user explicit.
- Terminal tab title (`OSC ]0;`) — required for multi-window visual disambiguation, user explicit.
- Slack thread continuity / macOS notification protocol — required.
- Remote control (Claude Code remote session + mobile app) mention — required; user already enables by default but skill should still verify.
- **Persistent multi-agent file hub** (`.agents-hub/agents/*.json`, threads, locks, escalations) — *only* `multi-agent-hub` does this; superpowers has nothing like it.
- **N independent long-running Claude sessions** in separate terminals — superpowers assumes "agents" = in-session subagents that share a parent context; we want truly independent processes the user can mobile-control individually.
- **Migration lock** for shared databases — unique to `multi-agent-hub`.
- **Autonomy contract** — superpowers expects approval gates; ours pre-authorizes whole classes of action.

**Bottom line:** keep both user skills. `parallel-work` becomes the universal autonomy contract + per-session bootstrap (project-agnostic). `multi-agent-hub` stays as the coordination layer when multiple agents run. Where Anthropic provides a clean primitive (worktree setup, plan authoring), reference it — don't reinvent.

## What changes

### 1. Generalize `~/.claude/skills/parallel-work/SKILL.md`

Goal: same contract, zero Tonsser hardcoding, asks the user once per project then persists the answers so they're not re-asked.

**Universal contract (kept verbatim, just delete Tonsser-specific examples):**
- Hard rules (only own files, never force-push, etc.)
- Autonomy contract + stop-and-ask list
- Phase 0 `caffeinate -dims -t 28800` - make it universal for every system
- Phase 0.5 terminal tab title (OSC escape)
- Slack thread continuity, atomic commits as save points
- Push/merge policy captured in Phase 1

**Project-specific, must become asked or auto-detected:**

| Today (hardcoded) | Generalize via |
|---|---|
| Branch initials `mlo/`, naming convention | Phase 1 question: "Branch naming convention for this repo?" with sensible default detected from recent commits' branch names |
| Remote name `gh` | Auto-detect: `git remote` — if exactly one remote, use it; if multiple, ask. Stop calling it "gh remote" |
| Base branch `master` / `staging` | Auto-detect: `git symbolic-ref refs/remotes/<remote>/HEAD` for main; ask if there's a staging-equivalent or not |
| Worktree path `../tonsser-api-worktrees/<slug>` | Always `../$(basename PWD)-worktrees/<slug>` — already mostly right |
| Postgres DB `tonsser_dev_<slug>` | Phase 2 question: "Does this project need a per-worktree database? (postgres / mysql / supabase-branch / none)" — if yes, ask naming pattern; default `<repo>_dev_<slug>` |
| mise + Ruby + figaro + bundler + rubocop | **Delete** the entire current Phase 2.5. Replace with a *generic* environment bootstrap: detect language (`package.json` → Node, `Gemfile` → Ruby, `pyproject.toml` → Python, `Cargo.toml` → Rust), run the standard install for it, copy a `.env*` example if present, run a smoke test (the project's standard "is this alive" command) |
| `.git/hooks/pre-push` Ruby pinning trick | Generic: "if push fails because of an env/PATH issue, surface the error verbatim and ask the user" |
| Heroku staging push | Replaced by Phase 6 "promote to next environment" — ask Phase 1 what that means for this repo (staging branch on GitHub? Vercel preview promote? Heroku? none?) |

**New Phase 1 questions (batched, `AskUserQuestion`):**

1. Branching: new branch / continue existing / continue PR — *(same as today)*
2. Push policy — *(same as today)*
3. "Promote to next env" policy — generalize "staging merge". Options: GitHub branch merge / Vercel promote / Heroku push / no next-env step.
4. Notifications — *(same as today)*
5. **New:** "Is this repo part of a multi-agent run?" — yes (load `multi-agent-hub`, expect `.agents-hub/` to exist) / no (single agent, ignore hub). Default: yes if `.agents-hub/` exists on the default branch, no otherwise.

**Project profile cache.** After Phase 1, write `.claude/parallel-work.json` at the repo root (gitignored or committed — ask). Subsequent invocations in the same repo read it and skip identical questions. Stale fields are re-asked. Tonsser's profile file would set `language: ruby, runtime: mise, db_kind: postgres, env_file: config/application.yml, hooks_quirk: pre-push-ruby-pin` to preserve the current behavior as data, not code.

**Hand-off to superpowers where useful.** Phase 2 worktree creation should call `superpowers:using-git-worktrees` rather than reimplementing it. Phase 4 "execute a written plan" should defer to `superpowers:executing-plans` if a plan file exists. Both are referenced explicitly in SKILL.md so the agent knows when to delegate.

### 2. Tighten the `multi-agent-hub` ↔ `parallel-work` seam

`multi-agent-hub` already says "each agent loads `parallel-work` on top." After the generalization, two clarifications:

- The hub's `bootstrap-agents.sh` writes `.agent-session.md` with `agent-id`, `milestone-doc`, and the hub-specific Phase 1 answers pre-filled, so each spawned agent's `parallel-work` Phase 1 only asks the per-agent questions (branch is already known, push policy inherited from hub config). **New file**: `.agents-hub/parallel-work-defaults.json` — copied into each agent's session so they don't all re-ask.
- A "main orchestrator" session — the one the user actually chats with — gets a clear pattern in `multi-agent-hub`: when the user says "rozkmiń ten wielki plan i odpal go na agentach," the orchestrator calls `superpowers:writing-plans` to produce milestone-shaped tasks, then bootstraps a hub for them, then tells the user to start fala 1 in their own terminals. The orchestrator itself does **not** become one of the agents — it stays as the planner/observer.

### 3. Migrate the ejajowanie hub off any Tonsser assumptions

Already done: `multi-agent-hub` is generic. The ejajowanie `.agents-hub/` and `bin/hub-write.sh` already work with `gh` remote (with `origin` fallback) and no Ruby plumbing. **No code changes needed for ejajowanie.** Just make sure the new `parallel-work` doesn't reintroduce Tonsser names when an ejajowanie agent loads it.

## Critical files

- `~/.claude/skills/parallel-work/SKILL.md` — full rewrite (~30% deleted, ~20% rewritten as questions, ~50% kept). Single file.
- `~/.claude/skills/multi-agent-hub/SKILL.md` — small edit: add the orchestrator pattern and the `parallel-work-defaults.json` mechanism.
- `~/.claude/skills/parallel-work/profile-template.json` — new tiny file documenting the project profile schema with comments.
- `/Users/m/projects/ejajowanie/bin/bootstrap-agents.sh` — minor: also drop `.agents-hub/parallel-work-defaults.json` for inheriting hub-level Phase 1 answers.
- `/Users/m/projects/ejajowanie/.agents-hub/parallel-work-defaults.json` — new file, hub-level pre-fills (push policy, promote-to-next-env policy, notification channels) so 9 agents don't all re-ask.

## Traktor / Peasant orchestration (added after review)

**Naming (locked):** main supervising session = **Traktor**. Worker sessions/sub-agents = **Peasant** (parobek). Deeper sub-sub-agents are also peasants. Naming legible at a glance on mobile: enforced format `[<milestone>][<subtask>] <status>`, e.g. `[m3][chat-api] ⏸ waiting-input`.

### Two launch modes (both implemented; user picks at start)

**Manual Mode — manual / interactive.** User opens `claude` in each worktree terminal himself. Each peasant is a FULL independent session with its own remote-control endpoint → user can talk to it directly from phone. Traktor coordinates via hub but cannot resurrect a dead peasant. Cost: user launches N windows.

**Auto Mode — lazy / autonomous.** Traktor launches peasants itself as background sessions (`Agent` tool, `run_in_background`, `isolation: worktree`) in their worktrees. Verified harness limit: **a background session does NOT get its own mobile remote-control** — it is a task owned by Traktor; user sees only Traktor on phone and talks to peasants only through the hub. Upside: Traktor can `TaskStop` + re-dispatch a hung peasant. Trade-off accepted: lazier = less interactive.

Traktor's job in both modes: read `.agents-hub/`, either tell the user exactly which commands to paste into new terminals (Manual Mode) or launch peasants itself (Auto Mode); relay escalations; never become a peasant.

### Three status channels (not one)

1. **Tab title** (terminal OSC, continuous, Manual Mode): `[m3][chat-api] working` / `⏸` / `❌` / `✓`.
2. **Hub `agents/<id>.json` status** (Traktor reads, both modes) — authoritative orchestra state.
3. **`PushNotification` to phone** (both modes) — ONLY on events needing the user: needs-input, blocked, done. The mobile attention channel, since there's no clean API to rename a mobile session.

### Heartbeat vs attention — corrected

- **Liveness heartbeat** — 3 min, "am I alive", local `.agent-heartbeat` mtime + occasional hub commit. 3 min is fine; we never restart after 30s silence.
- **Attention signal** — instant, event-driven, "need input / blocked / done". Fires `PushNotification` + hub status + (Manual Mode) `⏸` tab title the MOMENT it happens. Does NOT wait a heartbeat cycle. Closes the "waiting minutes to learn a peasant needs input" worry.
- **Adaptive `quiet_until`** — before a long quiet op (build/install) a peasant writes `quiet_until: <ts>` in its agent json; Traktor suppresses false dead-alarms until then.

### Dead / hung / non-responding peasant

Detection: 3 missed liveness heartbeats (~10 min), not covered by `quiet_until` → presumed dead.
- **Auto Mode:** Traktor auto-restarts ONCE (`TaskStop` + re-dispatch), logs it; dies again → escalate via push + `human-escalations/`.
- **Manual Mode:** Traktor cannot resurrect (user's process) → escalate immediately: push "restart window m3" + `human-escalations/` + status report.

Covers the original "Traktor wrote to peasant, no reply" case: thread stays `open`, broadcasts after the wait window, and if the peasant looks dead it becomes a dead-peasant escalation rather than hanging forever.

### Interactive HTML demo (new deliverable)

Build `_build_plan/multi-agent-system.html` — single self-contained interactive page visualizing: the three levels (Traktor ↔ peasants ↔ sub-peasants), Manual Mode vs Auto Mode side by side, the three status channels, heartbeat-vs-attention timing, and the dead-peasant decision tree. Pure HTML/CSS/vanilla-JS layout + state toggles — NOT raster graphics, NOT brand assets (consistent with the no-self-generated-graphics rule, which targets product illustration). A presentable visual demo of the system logic. Lives in `_build_plan/` for now.

## What we explicitly do NOT change

- Anthropic's superpowers skills. We reference them from ours; we don't fork or modify.
- `multi-agent-hub`'s protocol (threads, locks, escalations, heartbeats). Already generic.
- `remote-control` mention — user already enables it by default via shell. Skill mentions it once during setup as before; no new logic.
- `bin/hub-write.sh` semantics. The flock + rebase-retry remain.

## Verification

After the rewrites, verify by walking through these scenarios mentally and on disk:

1. **ejajowanie M1 agent boot.** New terminal in `../ejajowanie-worktrees/m1-fundament`. Run `claude`, ask it to load `parallel-work` + `multi-agent-hub` and start M1. It should: (a) start caffeinate, (b) set tab title `claude:m1-fundament`, (c) read `.agent-session.md` (agent-id present), (d) skip Phase 1 questions that are already in `.agents-hub/parallel-work-defaults.json`, (e) detect Next.js (package.json present), run `npm install`, smoke-test `npm run dev`, (f) write hub status `working` via `bin/hub-write.sh`. No Tonsser names should appear anywhere.
2. **Fresh project, single agent.** `mkdir /tmp/foo && cd /tmp/foo && git init && claude` → "let's start a new feature." `parallel-work` should ask Phase 1 questions, auto-detect there's no remote and no `.agents-hub/`, set `multi-agent: no`, ask for language stack since no project files exist, and proceed.
3. **Tonsser regression.** In an actual `tonsser-api` clone (or simulated by dropping the right marker files), `parallel-work` should produce a worktree with DB `tonsser_dev_<slug>`, copy `config/application.yml`, run mise/bundler — driven entirely by the profile file, not by hardcoded text in SKILL.md. If the profile file doesn't exist yet, the skill should write it after Phase 1 so the next run is faster.
4. **Multi-agent orchestrator.** In ejajowanie main repo, ask the main session "skoordynuj falę 2 dla m2, m4, m5." Orchestrator should: read `.agents-hub/agents/*.json`, confirm m2's deps are satisfied (m1 done), tell the user "open three new terminals for m2/m4/m5 and run them" with exact commands. It should NOT itself become one of the worktree agents.

End state: same contract, zero project-specific code, multi-agent setup unchanged, ejajowanie ready to go without further rework.
