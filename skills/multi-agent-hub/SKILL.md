---
name: multi-agent-hub
description: Use when N parallel Claude agents need to work on disjoint slices (milestones/tickets) of one repository on one machine, coordinating through a git-backed file hub. Triggers on phrases like "start the hub", "multi-agent run", "parallel milestones", or when the repo contains `.agents-hub/`. Also use when authoring a roadmap intended to be executed by this hub (see "For planners" at the end).
---

# Multi-Agent Hub

This skill lets several Claude agents work in parallel on the same repository — each on its own worktree and branch — while coordinating through a git-backed file hub at `.agents-hub/` on the project's main branch. Built on top of, and fully compatible with, the `parallel-work` skill: worktrees, dedicated DB, atomic commits, autonomy contract, push protocol — all inherited.

The hub is the social layer. `parallel-work` is the isolation layer. Read this skill before doing any coordination work; defer to `parallel-work` for everything about your own branch/worktree/PR.

**Hard rules — read first, never break:**
- You write only files **you own**: your `agents/<your-id>.json`, and threads where `opened_by == <your-id>`. Replies in someone else's thread are an exception — see "Replying in a thread" below.
- **Hub writes happen only through `bin/hub-write.sh`** (or its equivalent in this repo). Never `cd` into `_hub` and push manually. The helper holds the `flock`, runs the rebase-retry, and prevents the one race condition the hub design has.
- **Never edit another agent's `agents/*.json`.** If you think you need to, you don't — open a thread instead.
- **Migrations and any other globally-serialized resource go through `.agents-hub/locks/`.** Grab the lock through the hub, do the work, release it through the hub. If the lock is held, wait or work on something else.
- **Read the hub before every work session and after every wakeup.** Specifically: scan `agents/*.json` to know who is alive and what they own; scan `threads/*.md` for any frontmatter line `addressed_to: <your-id>` or `addressed_to: broadcast` with `status: open`. Five files, milliseconds, done.

## What the hub is

```
<repo>/
  .agents-hub/
    README.md                              # protocol summary, links to this skill
    checklist.md                           # roadmap progress (owned by all, edits via hub-write)
    agents/
      m1-fundament.json                    # one file per agent, sole writer = that agent
      m2-silnik-gry.json
      ...
    threads/
      <ts>-<from>-asks-<to>-<topic>.md     # one file per conversation, sole writer = opener (replies = exception)
    human-escalations/
      <ts>-<from>-<topic>.md               # user-visible; created when no agent can help
    locks/
      migration.lock.json                  # held by one agent at a time
      <other-resource>.lock.json
```

The hub lives on `main` (or whatever the project's default branch is — check `git symbolic-ref refs/remotes/<remote>/HEAD`). Every agent has read-only awareness of the whole hub and write access only to its own files plus shared locks (acquired/released through the helper).

## Phase 0 — Boot ritual (every session, every wakeup)

Before any feature work or any response to the user:

1. **Confirm your identity.** Read `.agent-session.md` in your worktree (created by `parallel-work` Phase 1). Note your `agent-id` (e.g. `m3`) — it must match `.agents-hub/agents/<id>-*.json`. If `.agent-session.md` is missing or has no `agent-id`, you were not started under this protocol — stop and ask the user.

2. **Refresh hub view.** From your worktree:
   ```bash
   git fetch <remote> main 2>/dev/null
   git --git-dir=.git --work-tree=. show <remote>/main:.agents-hub/agents/ 2>/dev/null  # sanity
   # Easier: read the files directly from the _hub worktree (always on main)
   ls ../<project>-worktrees/_hub/.agents-hub/agents/
   ```
   You do NOT need to switch your own branch to `main`. The `_hub` worktree exists exactly so you can read the latest hub state without disturbing your work.

3. **Triage incoming.** In a single pass, list:
   - Threads where `addressed_to: <your-id>` AND `status: open` → respond.
   - Threads where `addressed_to: broadcast` AND `status: open` AND not opened by you → decide if it's in your scope (see your `owns` + `scope`); if yes, reply claiming it; if no, ignore.
   - Threads you opened where the other party hasn't replied for >10 minutes → consider re-broadcasting (see "Escalation ladder").

4. **Update your status** if anything material changed (started a new sub-task, finished one, hit a blocker). Status changes go through `bin/hub-write.sh` (see "Writing to the hub").

5. **Now proceed with feature work.** When you decide you need help, jump to "Asking another agent."

## Agent file format (`agents/<id>-<slug>.json`)

You are the sole writer of this file. Keep it small (<2KB). Schema:

```json
{
  "id": "m3",
  "name": "m3-rozmowa-z-ai",
  "milestone": "3-rozmowa-z-ai",
  "worktree": "../ejajowanie-worktrees/m3-rozmowa-z-ai",
  "branch": "m3/rozmowa-z-ai",
  "scope": "Short paragraph: what this agent is responsible for, in human terms.",
  "owns": [
    "app/api/ai/**",
    "lib/ai/**",
    "supabase/migrations/*_ai_*.sql"
  ],
  "depends_on": ["m1", "m2"],
  "status": "working",
  "current_task": "Implementing /api/ai/chat with streaming",
  "blocked_on": null,
  "open_threads": [
    "2026-05-28-1430-m3-asks-m2-event-bus"
  ],
  "last_heartbeat": "2026-05-28T14:32:11Z",
  "last_commit_on_branch": "abc1234",
  "notes_for_other_agents": null
}
```

- **`id`** — short stable identifier (`m1`..`m9` for milestones; any short slug for tickets).
- **`status`** — one of: `idle | working | waiting_for_agent | waiting_for_human | broadcasting_help | blocked_on_lock | done`.
- **`owns`** — glob patterns. Other agents read this to figure out who to ask. Be generous but honest — if you're not sure, don't claim it.
- **`depends_on`** — agent ids you need outputs from. Used by planners and humans to visualize the wave structure.
- **`blocked_on`** — `null` or `{ "type": "agent"|"lock"|"human", "ref": "<thread-id>|<lock-name>|<escalation-id>" }`.
- **`last_heartbeat`** — UTC ISO. Updated **locally** (file in your worktree) every 3 minutes; committed only when something else changed too. So in the committed `agents/<id>.json` on `main` it may be stale by 5–15 min; that's fine. Other agents trust `last_commit_on_branch` (read via `git log -1 <your-branch>`) more than heartbeat for liveness.

### Heartbeat — local mtime, commit on change

Heartbeating every 3 minutes by committing would flood `main` with ~180 commits/hour. Don't do that. Instead:

- Every 3 minutes (after each `ScheduleWakeup` you set up, or after each meaningful work step), **touch a local file** in your worktree: `echo "$(date -u +%FT%TZ)" > .agent-heartbeat`. This file is gitignored. Its only job is to let humans inspect "is this session alive" by mtime.
- Update the `last_heartbeat` field in your `agents/<id>.json` only when you're already committing the file for another reason (status change, task change, thread opened/closed). One commit = many fields updated.
- If you want other agents to know you're alive without changing status, push an empty-ish update: change `last_heartbeat` only, commit with message `hub(<id>): heartbeat`. Use this **at most every 30 minutes** if status is unchanged. Don't be chatty.

## Thread file format (`threads/<ts>-<from>-asks-<to>-<topic>.md`)

Filename rules:
- `<ts>` = `YYYY-MM-DD-HHMM` UTC. Stable across rebases (don't rename).
- `<from>` = your agent id.
- `<to>` = target agent id, or `broadcast`.
- `<topic>` = 1–4 kebab-case words.

```markdown
---
id: 2026-05-28-1430-m3-asks-m2-event-bus
opened_by: m3
addressed_to: m2
status: open
created: 2026-05-28T14:30:00Z
updated: 2026-05-28T14:30:00Z
tags: [event-bus, integration]
---

## m3 @ 2026-05-28T14:30Z

Potrzebuję wiedzieć jak emitować zdarzenie `task_completed` z silnika gry,
żebym mógł je odebrać w czacie AI. Czy masz już event bus, czy zbudować
własny? Jeśli masz — gdzie shape eventu?
```

### Replying in a thread (the one exception to "you write only files you own")

You are allowed to **append** to a thread someone else opened *if you are the addressee* (`addressed_to == <your-id>`) or you self-claim a broadcast. You are not allowed to edit prior messages, change the thread's `opened_by`, or rewrite the frontmatter beyond what's listed below.

Append format:
```markdown
## <your-id> @ <utc-iso>

<your message in Polish for user-facing context; English if it's pure code/architecture talk>
```

Frontmatter changes you are allowed to make as a replier:
- Bump `updated` to your reply's timestamp.
- If you have the answer and consider the thread done, set `status: resolved` (only the opener should normally close, but if your reply is definitive — e.g. you gave the code reference — you can propose resolution by setting `status: resolved` and ending your message with a one-line summary; the opener can re-open if needed).
- If you are not the right agent: set `status: open`, add a frontmatter field `redirected_to: <other-id>` and a message starting with "Not my scope — try @<other-id> because ...". Do NOT change `addressed_to`; let the opener re-target if they want.

### Statuses (`status`) on threads

- `open` — needs action from someone.
- `resolved` — answered. Skip when scanning.
- `abandoned` — opener gave up, no further work. Skip when scanning.
- `escalated` — moved to `human-escalations/`. Skip when scanning.

## Asking another agent

Two flows, depending on whether you know who to ask:

### A) You know the right agent

1. Read their `agents/<id>.json` to confirm they're alive (`status != done`) and the topic is in their scope.
2. Through `bin/hub-write.sh`, in one atomic commit:
   - Create `threads/<ts>-<you>-asks-<them>-<topic>.md` with `addressed_to: <them>`, `status: open`.
   - Update your `agents/<you>.json`: append the thread id to `open_threads`, set `status: waiting_for_agent`, set `blocked_on: { type: "agent", ref: "<thread-id>" }`.
   - Commit message: `hub(<you>): open thread with <them> re <topic>`.
3. Continue with other unrelated work if possible. Don't busy-wait. The next heartbeat triage will pick up the reply.

### B) You don't know who can help — broadcast

1. Through `bin/hub-write.sh`, in one atomic commit:
   - Create `threads/<ts>-<you>-asks-broadcast-<topic>.md` with `addressed_to: broadcast`, `status: open`.
   - Update your `agents/<you>.json`: `status: broadcasting_help`, `blocked_on: { type: "agent", ref: "<thread-id>" }`.
2. Other agents' triage will see it on their next wakeup (within 3 min). If nobody self-claims within ~10 min, escalate.

## Replying as the addressee (or self-claiming a broadcast)

1. Read the thread frontmatter + body.
2. If it's not really in your scope, append a "Not my scope" reply (see above) and stop.
3. If it is: do whatever's needed (write the code, look up the answer, propose an approach), then through `bin/hub-write.sh`:
   - Append your reply to the thread (you, as replier, are temporarily allowed to write this file — the helper enforces "append only").
   - If the answer is definitive, set thread `status: resolved`.
   - Update your own `agents/<id>.json` only if your status changed (it usually doesn't — you're still `working`).
   - Commit message: `hub(<you>): reply in <thread-id>`.

## Closing a thread

The opener closes a thread by setting `status: resolved` (or `abandoned`) and removing the thread id from their `open_threads`. If `blocked_on.ref` referred to this thread, clear it; set `status: working` (or whatever you were doing). One commit, helper-driven.

## Escalation ladder — when no agent can help

Step 1: targeted ask → wait ~10 min for reply.
Step 2: no reply → through `bin/hub-write.sh`, change the thread's `addressed_to` to `broadcast` and append a note "no reply from <them>, broadcasting". (The opener IS allowed to amend their own thread, including `addressed_to`.) Update your status to `broadcasting_help`.
Step 3: broadcast got "Not my scope" from everyone reachable, or no reply within ~10 min → create `human-escalations/<ts>-<you>-<topic>.md`:

```markdown
---
agent: m4
thread_ref: threads/2026-05-28-1430-m4-asks-broadcast-cache-strategy.md
created: 2026-05-28T16:00:00Z
attempted_helpers: [m3, m6]
---

# Problem
<two sentences max — what you need decided>

# What I tried
<one line per agent you asked>

# What I need from you
<the concrete decision or input>
```

Then in the SAME hub-write commit: set thread `status: escalated`, set your `agents/<you>.json` `status: waiting_for_human`, `blocked_on: { type: "human", ref: "<escalation-id>" }`. The user sees the file in `git status` after their next pull and replies by editing the file or pinging you directly. Don't poll the user; they'll come back.

If the user resolves the escalation by giving you the answer in chat (not via the file), still record the resolution by editing the escalation file with `## Resolution` section and committing — so future agents can search past decisions.

## Writing to the hub — `bin/hub-write.sh`

All hub writes go through this helper. It exists for one reason: the *only* race in this whole design is two agents pushing to `main` at the same millisecond. The helper:

1. Acquires `flock` on `.agents-hub/.write-lock` (file inside the `_hub` worktree). Blocks until free or times out (default 30s).
2. In the `_hub` worktree: `git fetch <remote> main && git reset --hard <remote>/main`. `_hub` is always exactly `main`.
3. Runs your edits (callback or `--stage <paths>` mode).
4. `git add <only-the-paths-you-touched>` (no `-A`, ever).
5. `git commit -m "<message>"` with the Claude Co-Authored-By trailer.
6. `git push <remote> main`. If rejected (non-fast-forward), `git fetch <remote> main && git rebase <remote>/main && git push`. Up to 5 retries with exponential backoff (1s, 2s, 4s, 8s, 16s). After 5 failures: release the flock, return non-zero, and let the agent escalate.
7. Releases the flock.

Usage (illustrative — the actual helper is in the repo):

```bash
# Stage-mode: edit files in _hub worktree first, then commit known paths.
cd ../<project>-worktrees/_hub
# (the helper itself does this cd, so from your worktree you call it via path)
bin/hub-write.sh --message "hub(m3): open thread with m2 re event-bus" \
                 --paths ".agents-hub/agents/m3-rozmowa-z-ai.json,.agents-hub/threads/2026-05-28-1430-m3-asks-m2-event-bus.md" \
                 --edit-script "/tmp/m3-edit.sh"
```

The edit-script is a small bash file the helper sources after `reset --hard`. It contains the actual JSON/markdown edits. This keeps the helper generic.

You **may** call git directly in `_hub` only if you are reading. Any writing must go through the helper. Writing manually from inside `_hub` will (a) skip the flock and risk corruption, (b) skip the rebase-retry and lose your commit on a race.

## Migration lock (shared Supabase)

We have ONE shared Supabase project. Schema migrations are not parallelizable. Therefore:

1. Before you run `supabase migration new` or any DDL, **grab the migration lock**:
   ```bash
   bin/hub-write.sh --acquire-lock migration --reason "m3 adds input_audit table"
   ```
   This writes `.agents-hub/locks/migration.lock.json`:
   ```json
   {
     "holder": "m3",
     "reason": "m3 adds input_audit table",
     "acquired": "2026-05-28T14:00:00Z",
     "expires": "2026-05-28T15:00:00Z"
   }
   ```
   If the lock is already held, the helper returns non-zero with the current holder. You: open a thread to the holder asking ETA, or work on something that doesn't touch migrations.

2. Write your migration. Apply it locally against the shared Supabase. Commit the migration file on YOUR branch (not in the hub). Push your branch.

3. Open a thread `threads/<ts>-<you>-asks-broadcast-migration-applied.md`:
   ```markdown
   ---
   addressed_to: broadcast
   status: open
   ---
   ## m3 @ ...
   Migration `20260528_input_audit.sql` applied to shared Supabase. If your local
   schema is out of sync, run `supabase db pull` before next session.
   ```
   This is the "hey everyone, schema moved" notice.

4. **Release the lock immediately** after the migration is applied AND the broadcast thread is created:
   ```bash
   bin/hub-write.sh --release-lock migration
   ```
   The lock has a 1-hour TTL safety net — if you die holding it, the next agent can claim it after expiry (with a warning logged to `human-escalations/`).

**Rule of thumb:** hold the migration lock for minutes, not hours. If you need to think through a schema change, do that thinking BEFORE grabbing the lock. The lock covers `migration new` → `db reset` → `db push` only.

## Roadmap checklist (`.agents-hub/checklist.md`)

Lightweight tracking of overall progress. Format:

```markdown
# Roadmap checklist

## M1 — Fundament konta role
- [x] auth + 4 roles
- [x] parent → child profiles
- [ ] basic app shell
- [ ] preview deploy

## M2 — Silnik gry
- [ ] grid + objects + commands
- [ ] PixiJS renderer
- [ ] one playable game type
...
```

Each agent owns their own milestone's section. Edits go through `bin/hub-write.sh` like any other hub write. The checklist is the file the human (you, Marek) checks to know "where are we." Keep entries terse — one line each.

## Running the show (operator's runbook)

This is for the human (or for Claude when invoked with no specific milestone, in "operator" mode):

1. **Wave 1:** start agents whose `depends_on` is empty. For ejajowanie that's `m1`.
2. When `m1` flips `status: done` in its agent file, **start Wave 2:** agents whose `depends_on` ⊆ {done agents}. Usually `m2`, sometimes `m5` and `m8` in parallel with `m2`.
3. Continue waves until all done.

Wave decisions belong to the human — they look at `agents/*.json` statuses and decide who to spawn next. No agent should spawn another agent.

Started agents launch through the `parallel-work` skill (which sets up their worktree, branch, DB scope, etc.), then load this skill on top, then run Phase 0 boot ritual.

## PR opening — special rule for ejajowanie

The user wants every milestone agent to run `/simplify` and `/code-review` on their own branch BEFORE opening the PR. So in `parallel-work` Phase 5, between "local tests green" and "push + open PR", insert:

```
local green
  → run /simplify in this session, address findings, commit
  → run /code-review in this session, address findings, commit
  → only THEN: push + open PR
```

If `/simplify` or `/code-review` produce no findings, that's fine — just note it in the PR body ("ran /simplify and /code-review clean").

## Things this skill explicitly does NOT do

- Does not start or stop other agents. Wave orchestration is the human's job.
- Does not modify another agent's `agents/*.json` ever, even with good intentions.
- Does not bypass `bin/hub-write.sh` for hub writes.
- Does not poll the user — escalations are file-based, the user comes to you.
- Does not duplicate `parallel-work`'s rules. If something is about *your branch/worktree/DB/PR*, read `parallel-work`. If it's about *talking to other agents*, read this skill.

---

# For planners — writing roadmaps that work with this hub

If you are an agent (or human) **authoring a roadmap** that will later be executed by agents loading this skill, follow these rules. A roadmap is "hub-ready" when each milestone can be picked up by a single agent and that agent has, from the milestone document alone, everything they need to fill in their `agents/<id>.json` and start work.

## Per-milestone document must contain (and only contain)

1. **`id` and `slug`** at the top, matching the directory name. E.g. `id: m3`, `slug: rozmowa-z-ai`. The agent will use these verbatim for `agents/m3-rozmowa-z-ai.json` and `branch: m3/rozmowa-z-ai`.

2. **One-paragraph scope** (≤80 words). Plain prose. This becomes `scope:` in the agent file. Read by other agents to decide "is this the agent I should ask?" — so write it from the perspective of *what they own*, not *what they will do*.

3. **`owns:` list of glob patterns.** Concrete file/directory globs the agent will write. Be generous but disjoint with other milestones. If two milestones own the same glob, you have a planning bug — resolve it now, not during execution.

4. **`depends_on:` list of milestone ids.** Hard dependencies only — milestones whose `done` status is required before this one can start. Used to compute waves. Don't list soft "would be nice if done first" deps; those become threads at runtime.

5. **`done_when:` one sentence.** Concrete, testable. The agent flips `status: done` when this sentence is true. Vague `done_when` = milestone never ends.

6. **`out_of_scope:` bullet list.** Critically important. Without explicit out-of-scope, agents will gold-plate. Pull these from the PRD's per-milestone "does NOT include" sections.

7. **`expected_threads_with:` list.** Optional but recommended. "I expect to need to talk to m1 about RLS shape, m2 about event bus." Helps the executing agent know early who to expect to interact with, and helps the planner verify dependencies are correctly modeled.

## What planners must NOT do

- **Don't decompose milestones into per-day or per-PR tasks.** That's the executing agent's job. The milestone is the unit. If a milestone is too big for one agent, split it into two milestones at planning time.

- **Don't write code in the milestone document.** Write *intent* and *constraints*. The agent figures out implementation.

- **Don't reference other milestones' implementation details.** The planning document for m3 should not say "use the `events.ts` module from m2". It should say "needs event subscription mechanism from m2 — open a thread to ask shape". Implementation details bind too early.

- **Don't sequence within a milestone.** Sequencing is the agent's job. Just list what's in scope and what's not.

- **Don't pre-emptively name files.** "owns: app/api/ai/**" is fine. "Create file `app/api/ai/chat/route.ts` with handler X" is over-specified. The agent decides file structure.

## Suggested milestone document template

```markdown
# Milestone <id> — <human title>

id: <id>
slug: <kebab>
depends_on: [<list-of-ids>]
owns:
  - <glob>
  - <glob>
done_when: <one sentence>

## Scope (≤80 words)

<paragraph — from the perspective of "what this agent owns">

## In scope

- <bullet>
- <bullet>

## Out of scope (explicitly)

- <bullet from PRD's NOT-include section>
- <bullet>

## Expected coordination

- m<x>: <one line — what you'll probably ask them about>
- m<y>: <one line>

## Notes

<any tactical guidance the agent needs that isn't a constraint: gotchas,
references to docs, suggested order of attack. Optional.>
```

## Sanity checks before declaring the roadmap hub-ready

Run this checklist mentally over the full set of milestones:

- [ ] Every milestone has a unique `id` and `slug`.
- [ ] `owns:` globs are disjoint across milestones (no two milestones own the same file).
- [ ] `depends_on:` graph is acyclic. (If you can't draw it as a DAG, fix it.)
- [ ] At least one milestone has `depends_on: []` — it's Wave 1.
- [ ] Every `done_when:` is testable from outside the agent (a human or another agent can verify it).
- [ ] Every `out_of_scope:` block has at least 3 bullets — if it's shorter, you're missing protective fencing.
- [ ] For each pair (m_a, m_b) where m_a depends on m_b: m_a's `expected_coordination` mentions m_b. (Forces planners to think about what info actually crosses the boundary.)

If the checklist passes, the roadmap is ready: drop the milestone documents into `_build_plan/milestones/<id>-<slug>/prompt.md`, and the hub bootstrap script (`bin/bootstrap-agents.sh`) will read them to prefill `agents/*.json`. Agents started against this roadmap will have everything they need from the moment they load.
