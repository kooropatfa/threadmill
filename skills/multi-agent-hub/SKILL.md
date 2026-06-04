---
name: multi-agent-hub
description: Use when N parallel Claude agents (a Traktor orchestrator + Peasant workers) need to work on disjoint slices (milestones/tickets) of one repository on one machine, coordinating through a git-backed file hub. Triggers on phrases like "start the hub", "multi-agent run", "parallel milestones", "be the traktor", "orchestrate the agents", "emit the plan contract", or when the repo contains `.agents-hub/`. Also use when authoring a roadmap intended to be executed by this hub (see "For planners" at the end).
---

# Multi-Agent Hub

This skill lets several Claude agents work in parallel on the same repository — each on its own worktree and branch — while coordinating through a git-backed file hub at `.agents-hub/` on the project's main branch. Built on top of, and fully compatible with, the `parallel-work` skill: worktrees, dedicated DB, atomic commits, autonomy contract, push protocol — all inherited.

The hub is the social layer. `parallel-work` is the isolation layer. Read this skill before doing any coordination work; defer to `parallel-work` for everything about your own branch/worktree/PR.

## Roles: Traktor and Peasants

This system has two roles. Know which one you are before doing anything.

- **Traktor** — the main supervising session the user chats with. It runs in the project's main repo, never owns a worktree of its own, and never writes feature code. Its job: analyze the incoming request, decide the regime (below), plan or delegate planning, split work into non-colliding pieces, launch or instruct the launch of workers, read the hub to report "state of the orchestra," relay escalations, and keep the machine awake. The Traktor is the conductor; it does not play an instrument.
- **Peasant** (parobek) — a worker session that does the actual milestone/ticket work, each in its own isolated worktree under `parallel-work`. A Peasant may itself spawn short-lived **sub-peasants** (`superpowers:subagent-driven-development`) to parallelize inside its own milestone. Peasants talk to each other only through the hub; they never reach into each other's terminals.

If you are a Peasant, your identity is in `.agent-session.md` (`agent-id`); skip to "Phase 0 — Boot ritual". If you are the Traktor, read "Traktor: classifying the request" and "Traktor: launching peasants" next.

## Traktor: classifying the request

When the user hands the Traktor a request, classify it **yourself** (the autonomy contract applies — act on a clear read, ask only on genuine doubt). Three regimes:

1. **Small, one cohesive chunk** (a short enigmatic bug, a single endpoint, a contained change): **do it yourself, inline.** No hub, no peasants — the coordination overhead would dwarf the work. If the chunk has a few genuinely independent pieces (e.g. three unrelated test files), you MAY spawn sub-peasants via `superpowers:subagent-driven-development`, but you stay a single session.

2. **Large, but UNSTRUCTURED** (a big goal with no decomposition: "build the whole payments milestone", "rewrite the dashboard"): **STOP — do not blind-plan-then-split.** Good splitting into non-colliding agents requires real thought about `owns`/`depends_on`, and that deserves its own session. Tell the user: *"This needs planning first. Run a planning session — I can print the plan contract (see 'Emit the plan contract' below) so you hand a separate session exactly the shape it must produce — then come back with a structured plan and I'll split it across the orchestra."*

3. **Large, WITH structure** (a plan already in the milestone shape — `id` / `owns` (disjoint globs) / `depends_on` (DAG) / `done_when` / `out_of_scope`, see "For planners"): **this is what the hub is for.** Verify disjointness (the sanity checklist), create/refresh the hub, and launch peasants per the wave structure.

The optimal Traktor input is a Regime-3 plan. Regimes 1 and 2 are the off-ramps for "too small to coordinate" and "not yet ready to coordinate."

## Traktor: launching peasants — two modes (ask which, per run)

There is **no default launch mode** — it is a per-run choice about *this orchestra session*, not a project setting. Ask the user once at the start of a wave.

**Manual Mode — the user queues the agents.** The user opens `claude` in each worktree terminal themselves. The Traktor prints the exact commands to paste (one per peasant), e.g.:
```
# paste into a new terminal, one per peasant:
cd ../<project>-worktrees/m3-<slug> && claude
# then tell it: "load multi-agent-hub, run Phase 0 boot ritual, you are m3"
```
Each peasant is a FULL independent session with its **own remote-control endpoint** → the user can talk to it directly from phone. The Traktor coordinates through the hub but **cannot resurrect** a dead peasant (it's the user's process) — it escalates "restart window m3".

**Auto Mode — the Traktor (Claude) queues the agents.** The Traktor launches peasants itself as background sessions (`Agent` tool, `run_in_background: true`, `isolation: "worktree"`). **Verified limit:** a background session does NOT get its own mobile remote-control — it is a task owned by the Traktor; the user sees only the Traktor on the phone and reaches peasants only through the hub. Upside: the Traktor can `TaskStop` + re-dispatch a hung peasant. Trade-off: lazier, but less interactive (no direct phone-to-peasant chat).

Whichever mode: the Traktor never becomes a peasant, and **no peasant ever launches another peasant** (sub-peasants via `subagent-driven-development` are in-session and don't count — they're not hub members).

## Status channels — three, not one

Every peasant (and the Traktor) keeps status legible on three channels with the **same label format**: `[<milestone>][<subtask>] <status>`, e.g. `[m3][chat-api] working`.

1. **Tab title** (terminal OSC, continuous, Manual Mode only): set via `parallel-work` Phase 0.5. State prefixes `⏸` (needs input) / `❌` (failed) / `✓` (done).
2. **Hub `agents/<id>.json` status** (both modes): the authoritative orchestra state the Traktor reads.
3. **`PushNotification` to phone** (both modes): fired ONLY on events that genuinely need the user — needs-input, blocked, done. This is the mobile attention channel; don't push routine progress.

## Heartbeat vs attention — two different signals

Do not conflate "am I alive" with "I need you." They run on different clocks:

- **Liveness heartbeat** — every 3 min, local `.agent-heartbeat` mtime (+ occasional hub commit). Slow on purpose: we never restart a peasant after 30s of silence. Detects only silent death.
- **Attention signal** — instant, event-driven. The moment a peasant needs input / is blocked / is done, it fires `PushNotification` + sets hub status + (Manual Mode) sets the `⏸` tab title — it does NOT wait for the next heartbeat. This is why the user learns about a block in seconds, not minutes.
- **Adaptive `quiet_until`** — before a long quiet operation (big build, install, generation), a peasant writes `"quiet_until": "<utc-iso>"` in its `agents/<id>.json`. The Traktor suppresses dead-peasant alarms until that time, so a legitimately busy peasant isn't falsely declared dead.

## Dead / hung / non-responding peasant

Detection: **3 missed liveness heartbeats (~10 min)** not covered by `quiet_until` → presumed dead. (Also reached via the escalation ladder: a thread the peasant should answer goes unanswered past its window AND the peasant looks dead.)
- **Auto Mode:** the Traktor auto-restarts ONCE (`TaskStop` + re-dispatch the same brief, same worktree/branch), logs it in `human-escalations/`. Dies again → escalate to the user via `PushNotification` + a `human-escalations/` entry.
- **Manual Mode:** the Traktor cannot resurrect (user's process). Escalate immediately: push "restart window m3", write the escalation, surface it in the next state report.

A peasant that comes back from a restart re-runs Phase 0 boot ritual and resumes from its branch + hub state — nothing is lost, because work lives in commits and the hub, not in session memory.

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
      m1-<slug>.json                       # one file per agent, sole writer = that agent
      m2-<slug>.json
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
  "name": "m3-<slug>",
  "milestone": "3-<slug>",
  "worktree": "../<project>-worktrees/m3-<slug>",
  "branch": "m3/<slug>",
  "scope": "Short paragraph: what this agent is responsible for, in human terms.",
  "owns": [
    "<dir>/<feature>/**",
    "<dir>/<shared-lib>/**",
    "<migrations-dir>/*_<feature>_*"
  ],
  "depends_on": ["m1", "m2"],
  "status": "working",
  "current_task": "Implementing the <feature> module",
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

Potrzebuję wiedzieć jak emitować zdarzenie `task_completed` z Twojego modułu,
żebym mógł je odebrać u siebie. Czy masz już event bus, czy zbudować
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
                 --paths ".agents-hub/agents/m3-<slug>.json,.agents-hub/threads/2026-05-28-1430-m3-asks-m2-event-bus.md" \
                 --edit-script "/tmp/m3-edit.sh"
```

The edit-script is a small bash file the helper sources after `reset --hard`. It contains the actual JSON/markdown edits. This keeps the helper generic.

You **may** call git directly in `_hub` only if you are reading. Any writing must go through the helper. Writing manually from inside `_hub` will (a) skip the flock and risk corruption, (b) skip the rebase-retry and lose your commit on a race.

## Migration lock (shared database)

When the project uses ONE shared database, schema migrations are not parallelizable. Whenever such a serialized resource exists, guard it with the lock:

1. Before you create a migration or run any DDL, **grab the migration lock**:
   ```bash
   bin/hub-write.sh --acquire-lock migration --reason "m3 adds <table> table"
   ```
   This writes `.agents-hub/locks/migration.lock.json`:
   ```json
   {
     "holder": "m3",
     "reason": "m3 adds <table> table",
     "acquired": "2026-05-28T14:00:00Z",
     "expires": "2026-05-28T15:00:00Z"
   }
   ```
   If the lock is already held, the helper returns non-zero with the current holder. You: open a thread to the holder asking ETA, or work on something that doesn't touch migrations.

2. Write your migration. Apply it locally against the shared database. Commit the migration file on YOUR branch (not in the hub). Push your branch.

3. Open a thread `threads/<ts>-<you>-asks-broadcast-migration-applied.md`:
   ```markdown
   ---
   addressed_to: broadcast
   status: open
   ---
   ## m3 @ ...
   Migration `<migration-id>` applied to the shared database. If your local
   schema is out of sync, pull the latest schema before your next session.
   ```
   This is the "hey everyone, schema moved" notice.

4. **Release the lock immediately** after the migration is applied AND the broadcast thread is created:
   ```bash
   bin/hub-write.sh --release-lock migration
   ```
   The lock has a 1-hour TTL safety net — if you die holding it, the next agent can claim it after expiry (with a warning logged to `human-escalations/`).

**Rule of thumb:** hold the migration lock for minutes, not hours. If you need to think through a schema change, do that thinking BEFORE grabbing the lock. The lock covers create-migration → apply → push only.

## Roadmap checklist (`.agents-hub/checklist.md`)

Lightweight tracking of overall progress. Format:

```markdown
# Roadmap checklist

## M1 — <milestone title>
- [x] <done item>
- [x] <done item>
- [ ] <pending item>
- [ ] <pending item>

## M2 — <milestone title>
- [ ] <pending item>
- [ ] <pending item>
- [ ] <pending item>
...
```

Each agent owns their own milestone's section. Edits go through `bin/hub-write.sh` like any other hub write. The checklist is the file the human checks to know "where are we." Keep entries terse — one line each.

## Running the show (Traktor's runbook)

The Traktor (or the human, in Manual Mode) drives waves off the `depends_on` DAG:

1. **Wave 1:** launch agents whose `depends_on` is empty (typically the foundational milestone, e.g. `m1`).
2. When `m1` flips `status: done`, **launch Wave 2:** agents whose `depends_on` ⊆ {done agents}. Usually `m2`, sometimes `m5`/`m8` alongside.
3. Continue until all done.

How "launch" happens depends on the mode chosen for this run:
- **Manual Mode:** the Traktor does NOT spawn anyone. It prints the paste-commands and the human opens the terminals. Wave timing is the human's call, informed by the Traktor's state reports.
- **Auto Mode:** the Traktor spawns the wave itself (`Agent`, `run_in_background`, `isolation: worktree`), watches `agents/*.json` for `done`, and spawns the next wave automatically. It still surfaces each wave transition to the user via `PushNotification` so they're never surprised.

Either way: a launched agent comes up through `parallel-work` (worktree, branch, DB scope, env), loads this skill, runs Phase 0 boot ritual. **No peasant launches another peasant** — only the Traktor launches, and only hub members (not in-session sub-peasants) count as launches.

## Emit the plan contract (the planning-handoff command)

When the user wants to plan a large effort in a **separate session** (Regime 2 above), the Traktor can print the exact contract that a planning session must satisfy, so the resulting plan drops cleanly into the hub. Trigger it with an English phrase like *"print the Traktor plan contract"*, *"emit the plan spec"*, or *"what does a hub-ready plan need?"*.

On that trigger, output (verbatim, ready to paste into another session):
1. The per-milestone required fields and the "What planners must NOT do" rules from the **"For planners"** section below.
2. The **milestone document template**.
3. The **sanity checklist** ("hub-ready" gate).
4. A one-line instruction: *"Produce one such document per milestone, ensure `owns` globs are disjoint and `depends_on` is a DAG, then hand the set back to the Traktor."*

This is the bridge between "I have a big vague goal" and "I have a Regime-3 plan the Traktor can split." Planning stays a deliberate, separate act; the Traktor just defines the shape and later consumes the result.

## Relationship to Claude Code Agent Teams

Claude Code ships a native **Agent Teams** feature (experimental; `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`). It overlaps this hub: a team lead, teammates as independent sessions, a shared task list with dependency tracking + file-lock claiming, and a mailbox for direct messaging. Where it fits:

- **Prefer Agent Teams** for short, in-session parallel work that finishes in one sitting — research, multi-angle review, competing-hypothesis debugging, a feature split across a few files for an hour. It's lighter to start and the messaging is built in.
- **Prefer this git-backed hub** when the work: spans **days or weeks** (peasants restart, sessions die, context compacts — the hub survives because state is in commits); needs an **audit trail** (every status change and decision is a commit); needs **true worktree isolation** (Agent Teams teammates share one workspace and can overwrite each other's files — its own docs warn "break the work so each owns different files"); touches a **shared database / serialized resource** (Agent Teams has no migration lock — this hub does); or must be **driven from a phone over time**.

These are not mutually exclusive: a Traktor running this hub can let an individual peasant use Agent Teams *inside* its own worktree for a sub-burst of parallel exploration. The hub coordinates across the long-lived orchestra; Agent Teams (or sub-peasants) handle short bursts within one peasant.

## Optional layer: external launchers (paseo.sh, conductor.build, etc.)

This hub is a coordination **protocol**, agnostic to how sessions are launched and surfaced. If the user runs an external launcher/control-plane — **paseo.sh** (open-source, launches & supervises existing CLIs, mobile/desktop/web/CLI, "your skills stay intact"), **conductor.build** (macOS app, worktree-per-session, dashboard, merge/PR UI, Linear), or similar — the split of responsibilities is:

- **Launcher owns:** spawning sessions, the worktree-per-session plumbing, the cross-device/mobile UI, and the visual dashboard.
- **Traktor + hub own:** what each agent works on (`scope`/`owns`/`depends_on`), how they talk (threads), shared-resource locks, escalations, and the autonomy contract.

Concretely, when such a launcher is present the Traktor **delegates Manual-Mode launching and mobile to it** instead of printing paste-commands: the user spawns the worktree sessions from the launcher's UI, each session loads this skill and runs Phase 0, and the launcher's mobile view replaces (or augments) the Traktor's `PushNotification` channel. The Traktor stops trying to own launching and keeps only coordination. Detect this from the environment or just ask once: *"Are you launching these through paseo/conductor, or should I print paste-commands (Manual Mode) / spawn them myself (Auto Mode)?"* Nothing else in the protocol changes — the hub files are the same regardless of who pressed start.

## PR opening — optional pre-PR gate

Some projects want every milestone agent to run pre-PR checks (e.g. `/simplify` and `/code-review`) on their own branch BEFORE opening the PR. If the project's profile defines such a gate (`pr_gate` in `parallel-work`'s profile), then in `parallel-work` Phase 5, between "local tests green" and "push + open PR", insert:

```
local green
  → run each pr_gate command in this session, address findings, commit
  → only THEN: push + open PR
```

If a gate command produces no findings, that's fine — just note it in the PR body (e.g. "ran the pre-PR gate clean").

## Things this skill explicitly does NOT do

- **Peasants** do not start or stop other agents — only the **Traktor** launches, and only in Auto Mode (in Manual Mode the human launches). Sub-peasants via `subagent-driven-development` are in-session and don't count.
- Does not modify another agent's `agents/*.json` ever, even with good intentions.
- Does not bypass `bin/hub-write.sh` for hub writes.
- Does not poll the user — escalations are file-based + a single push; the user comes to you.
- Does not reinvent what Agent Teams or an external launcher already provides — it defers per the two sections above and keeps only the coordination protocol.
- Does not duplicate `parallel-work`'s rules. If something is about *your branch/worktree/DB/PR*, read `parallel-work`. If it's about *talking to other agents or orchestrating them*, read this skill.

---

# For planners — writing roadmaps that work with this hub

If you are an agent (or human) **authoring a roadmap** that will later be executed by agents loading this skill, follow these rules. A roadmap is "hub-ready" when each milestone can be picked up by a single agent and that agent has, from the milestone document alone, everything they need to fill in their `agents/<id>.json` and start work.

## Per-milestone document must contain (and only contain)

1. **`id` and `slug`** at the top, matching the directory name. E.g. `id: m3`, `slug: <kebab-slug>`. The agent will use these verbatim for `agents/m3-<kebab-slug>.json` and `branch: m3/<kebab-slug>`.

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
