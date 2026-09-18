# Threadmill

**A project-agnostic, multi-agent orchestration framework for coding agents** - shipped as plain
skills for Claude Code, OpenAI Codex and compatible skill-based harnesses.

Instead of talking to one agent that does the work itself, you talk to one **supervising agent —
the Threadmill** — and it does four things for you:

- **Plans complex work *with* you.** In plan mode it turns a big, fuzzy goal into a concrete,
  milestone-shaped plan — together, before a single token is spent building.
- **Splits the work into a fleet of Peasants**, each in its own isolated git worktree, carved so
  they own disjoint files and never collide.
- **Records everything to the [safe](#the-safe)** — a durable, git-committed run record. Because
  the work lives in files and commits, not in one session's context, the run survives a rate-limit,
  an exhausted session, a re-login, even a dead machine. And because the record is shared, Peasants
  **coordinate over the resources they touch** (fenced locks) instead of clobbering each other.
- **Lets you review before you burn tokens.** Before committing to a big feature, you can invite
  **other models to review the plan** with you ([`threadmill-confer`](#what-threadmill-can-do)) — a
  second (and third) opinion, on your terms, first.

And a **dashboard** (a local web Control Panel) shows every agent and sub-agent and its live status
in one window: review their work, watch them confer, and unblock any of them — all from one place,
without hunting through terminals.

## what threadmill can do:

The skills below. *If you don't like it you can of course `/threadmill-uninstall` it easily.*

---

- **`threadmill`** — the core skill. Drives a run end to end: classifies the request, plans (or
  delegates planning), creates the [safe](#the-safe), launches Peasants by wave, monitors them,
  breaks deadlocks, and recovers what dies. Handles everything from one isolated feature up to N
  parallel agents. *Triggers:* `/threadmill`, "be the threadmill", "multi-agent run", "work on
  ticket X", or any repo that already has a `.safe/` / `field.yml`.

- **`threadmill-parallel-planning`** — *alias:* `t-pp`. Takes a large,
  unstructured goal and turns it into a set of milestones recorded in the [safe](#the-safe), ready
  for the next agent — or your own later continuation — to pick up. The *planning itself* runs as
  parallel planner agents (one per area: auth, data, UI…); product decisions are queued durably and
  you review them in a batch, never blocking a planner. Every decision, sketch, and milestone is a
  committed file from the first moment, so the plan survives a restart/crash/branch-switch. *Input:*
  a big goal in prose. *Output:* a milestone set the core `threadmill` skill executes.

- **`threadmill-save`** — *aliases:* `t-save`, `t-scr`, `t-s`. The honest way to shed a bloated context **without
  losing the run**. While the agent still holds full context it writes a complete, resume-ready
  handoff into the [safe](#the-safe); then it tells you, in plain words, that it's saved and **hands
  you the exact command to copy** — *"saved a detailed handoff to the safe (`docs/handoffs/…`); now
  type `/clear`, then paste `/threadmill-resume` to continue losslessly."* You `/clear` (free,
  lossless — **not** `/compact`, which burns tokens and paraphrases your work), paste, and the same
  agent picks up exactly where it stopped. *Use it when:* "context is getting full" / before a long
  session keeps growing.

- **`threadmill-resume`** — *aliases:* `threadmill-r`, `t-resume`, `t-r`. Revives a run from the
  [safe](#the-safe) after a restart, crash, sleep, or usage-limit re-login. One command: it reads
  the safe, classifies every agent live / suspect / dead, takes over as the successor Threadmill,
  and re-dispatches the dead with compact resume briefs — no dead session's context needed. Run it
  inside a Peasant's worktree and it resumes **as** that Peasant. Idempotent: if nothing died, it
  just prints the status table.

- **`threadmill-confer`** — *aliases:* `threadmill-c`, `t-confer`, `t-c`. A cross-model design
  review: you and a foreign CLI (Claude Code, Codex, Gemini via agy, Copilot, or custom) discuss a plan or
  solution **in turns**, in the same worktree, until you reach consensus — politely, fast, and never
  looping forever (a deterministic judge forces "summarize and decide", or escalates to you). It
  first asks **which model** to bring in. The foreign model is read-only — it comments, it never
  edits. Works standalone, or as an opt-in plan-review step before a big build.

- **`threadmill-report`** — *alias:* `t-report`. Reports the current Threadmill's Peasants — the
  full live status table — from any session with repo access. Read-only: no live Threadmill needed,
  writes nothing.

- **`threadmill-uninstall`** — reverses the self-install (below): removes the meta-instruction block
  from your global and per-project `CLAUDE.md` and prints the symlink-teardown. Removes nothing else.

That is the whole of what reaches a skill: **seven canonical skills and eleven short aliases**, one
directory each under `skills/`, and the installer links exactly those eighteen. A spelling not in
this list is not a command — `threadmill` and `threadmill-uninstall` ship no short alias at all.

---

## Install

This repo is the source of truth. The installer symlinks every skill directory it ships into the
selected harness's discovery directory, so `git pull` updates the installed skills.

The tooling is **pure Node, zero dependencies** — no npm packages, no `node_modules`, no build step:
every import is either a `node:` builtin or another file in this repo. So it runs anywhere Node runs
— **macOS, Linux, Windows alike** — with nothing to install beyond Node and Git.

```bash
# Choose the runtime that will load the skills:
./install.sh --claude
./install.sh --codex
./install.sh --opencode
./install.sh --all                # all three

./install.sh --check  --claude    # audit only; writes nothing
./install.sh --prune  --claude    # install, then remove the stale entries the reconcile reports

# PowerShell equivalents: -Claude / -Codex / -OpenCode / -All / -Target / -Check / -Prune
./install.ps1 -Claude
```

Use `--target <dir>` for another skill-based harness. Restart the agent session after installation.
See [AGENT_INTEGRATIONS.md](AGENT_INTEGRATIONS.md) for capability mappings and fallbacks.

**What an install does, in order — it refuses, it links, it reports.**

1. **The source has to outlive the install.** `skills/_aliases/farm-guard.mjs` runs before a single
   link is made and refuses a source that sits under a temporary directory or is not a git checkout:
   exit `3`, and nothing has been linked yet, so there is nothing to undo. This is not theoretical —
   an install run from a throwaway checkout once left every short alias on a machine dangling, and
   the breakage was silent, because nothing reads a skill entry until someone types its command.
2. **It links every `skills/*` directory that has a `SKILL.md`** — the seven canonical skills and
   the eleven aliases, and nothing on top of them.
3. **Then it reconciles, and only reports.** Every entry pointing into this checkout under a name
   the checkout no longer ships is named and classed **renamed** (the checkout ships that skill
   under a new name) or **dropped** (it ships no successor). Nothing is removed, and the install
   still exits `0`: a report is not a failure. Entries pointing anywhere else are never judged.

`--check` runs that same guard's **read-only doctor** over the selected skill dirs instead of
installing — it names every entry that dangles or lives under a temporary directory, prints the
command that restores each one, and exits `0` clean / `1` findings. `--prune` is the other end:
install, then remove exactly the entries the reconcile reported, and only symlinks that point into
this checkout. Asking for both at once is refused (exit `2`).

**Claude Code self-install.** In Claude Code, Threadmill may ask once before adding its reversible
meta-instruction to `CLAUDE.md`. Other runtimes must not write Claude-specific instruction files;
they use native skill discovery and the runtime adapter instead.

Verify the toolchain end-to-end any time. **This repo ships five self-test harnesses, and one
command runs all of them** — `safe-selftest.mjs` (the whole safe toolchain on a hermetic git
fixture), `panel-selftest.mjs` (the Control Panel, self-hosted end-to-end over real HTTP),
`panel-config.mjs --selftest` (the panel's `field.yml` knob schema and line editor),
`scr-audit.mjs --selftest` (the `/threadmill-scr` completeness gate) and
`skills/_aliases/farm-guard-selftest.mjs` (the installers' farm guard, on fixture farms only — it
snapshots the real farm and fails on any difference). The aggregate never short-circuits: every
harness runs, and each is named with its result in the summary.

```bash
node ~/.codex/skills/threadmill/bin/selftest.mjs    # Codex
node ~/.claude/skills/threadmill/bin/selftest.mjs   # Claude Code
node skills/threadmill/bin/selftest.mjs             # from a checkout of this repo
```

`--list` names the self-tests without running them · `--verbose` streams their output · `--help`
prints the contract. It is what `field.yml`'s `project.stack.test` names, so an agent that reads
the project profile and runs what it names runs everything.

**Read the exit code, not just the word `FAIL`:**

| exit | meaning |
|---|---|
| `0` | every self-test ran and passed |
| `1` | an assertion actually failed — the suite regressed |
| `2` | a self-test could **not run at all** — nothing was learned about it, and nothing regressed |

The usual cause of a `2` is `panel-selftest.mjs`: it self-hosts the panel on an ephemeral loopback
port, and a sandbox or firewall that denies the bind makes it print `could not start the panel
server on any ephemeral port` and exit `1` — the same status it uses for a real failure. The
aggregate recognises that startup line ahead of the exit code and reports **COULD NOT RUN**, so a
denied port never reads as a broken panel. The fix is a bindable port, not the self-test.

## The safe

The **safe** is the run record — the durable place every agent writes what it's doing, so the run
is shareable across agents and survives anything one session can't. It has **two tiers**, and the
split is deliberate:

- **Beat tier — fast, local, *not* persistent.** Lives off-git in `/tmp/claude/safe/<repo>/`: one
  JSONL "beat" per agent per step (a ≤60s liveness heartbeat), fast-lane inbox messages, the live
  cross-model `confer/` transcripts. It is minute-grade and **dies with the machine** — and that's
  fine, because a dead machine means everything on it is dead anyway. This is the tier the dashboard
  watches to show you live status second-by-second.
- **Git tier — durable, committable, travels with the repo.** Lives in `.safe/` on the run's
  **coordination branch** — a dedicated branch, resolved `SAFE_BRANCH` → `field.yml safe.branch` →
  the `safe` default, and local unless the `safe.push` mirror is switched on. It holds per-agent
  state files (status, the `resume` successor contract, an `epoch` incarnation fence), run metadata,
  threads, fenced locks, backlog, and the roadmap checklist. A pre-rename `.ledger/` record makes
  every **write** refuse, naming the one command that converts it
  (`safe-write.mjs --migrate-legacy`); the read-only status table still renders such a record, and
  prints the same hint. Written **only at material transitions + a ≥10-min safety
  fold** — never on a minute cadence (that would spam the branch). This is what makes a run
  *resumable*: `/threadmill-resume` rebuilds the whole run from it after a crash, with no live
  session's memory needed.

So "why isn't the safe fully persistent?" — the *fast* tier intentionally isn't (it's a scratch
heartbeat that's cheap to lose); the *durable* tier is, because it's committed to git. You get
minute-grade liveness without spamming commits, and a permanent record without paying per beat.

## Not a metaphor

I don't like how the word **"harness"** gets used. People building complex LLM systems throw it
around constantly, and almost always wrongly. The farming-and-draft analogy underneath it isn't
accidental, so let's take it seriously.

So we're all talking about the same thing, go image-search **`horse harness`** (the *horse* is there
on purpose). A harness is, by definition, a **connector** — it couples the draft animal to the load
it pulls. It is neither the animal nor the load: it's the **interface between power and work**.

- The **animal** is the **LLM** — Claude, or ChatGPT.
- The **harness** is **Claude Code** (or Codex): it harnesses the model's power and points it at the
  task.

Now we have a horse. But we don't like tiring animals — we're humane — so we hire a **Peasant** to
do the pulling. The Peasant is harnessed to the work. Many Peasants make a **team** — but a team
travels from point to point and then it's done. We don't want a trip; we want a **machine that runs
continuously**.

So picture it: instead of walking in a straight line, the Peasants walk **in a circle**, and that
circular motion drives the whole system — without end. A device where the draft animal walks a
circle to power a mill has a name: a **treadmill** (a horse-mill, *kierat*).

That's the machine. That's the name. **Threadmill.**

**What happened to the old name.** This thing was called *Traktor* — from *track*, because the
orchestrator's job is to **track** every Peasant. Everything it writes says Threadmill: the
orchestrator's heartbeat file is `threadmill.jsonl`, its identity is `AGENT_ID=threadmill`, its
commits read `safe(<id>):`.

**The old name is not an entrance any more.** The `/traktor-*` slash-command symlinks are gone from
the skill farm, and the trigger phrases that used to route `/traktor-resume` or "be the traktor" to a
skill are gone from every skill description. For a while both were kept matchable on the argument
that a repo sweep can prove no code calls them but not that a human has no habits; that argument was
overruled, and the surface it protected no longer exists. Typing the old name now does nothing at
all — it is not recognized, and there is nothing left to fall back to.

So the canonical names are the way in, and the only way in: `/threadmill`, `/threadmill-resume`,
`/threadmill-report`, `/threadmill-save`, `/threadmill-confer`, `/threadmill-parallel-planning`,
`/threadmill-uninstall`, plus the eleven short aliases listed at the top. You never have to learn
the old word; `docs/traktor-removal.md` is the record of its removal, kept for the people who have
to maintain what still reads pre-rename data on disk.

## Where it sits

```
L1  transport / UI        conductor.build, paseo.sh, Agent Teams  (launch + show sessions)
L2  coordination          ← THREADMILL (what + how-they-talk)      ← this repo
L3  agent engine          Claude Code / Codex / OpenCode
```

Threadmill runs **with or without** an L1 launcher. If one is present, Threadmill can delegate
launching and mobile control to it and keep only the coordination role. It delegates to
`superpowers:*` for worktrees, plan authoring, debugging, and branch wrap-up.

## Handy one-liners

All portable Node, zero dependencies, invoked from the skill install path:

```bash
# message an agent (you're a first-class sender too):
AGENT_ID=user node ~/.claude/skills/threadmill/bin/safe-write.mjs --send m3 --topic q --message "ship today?"

# read your inbox / reply / resolve:
node ~/.claude/skills/threadmill/bin/safe-write.mjs --inbox
node ~/.claude/skills/threadmill/bin/safe-write.mjs --reply <thread-id> --message "done" --resolve

# serialized resources (migrations etc.) — fenced, liveness-recovered:
node ~/.claude/skills/threadmill/bin/safe-write.mjs --acquire-lock migration --reason "add users table"
node ~/.claude/skills/threadmill/bin/safe-write.mjs --check-lock migration --fence 7   # before ANY DDL

# render the status table / list dead agents, from anywhere:
node ~/.claude/skills/threadmill/bin/safe-table.mjs [--dead] [--json]

# launch the dashboard (local web Control Panel):
node ~/.claude/skills/threadmill/bin/threadmill-panel.mjs   # then open http://127.0.0.1:4317
```

## `tools/`

Four programs an orchestrator wrote and ran during a real run, kept because the measurement was the
hard part. They are **operator tools, not part of the installed skill**: no installer links them,
and `collect-milestone.sh` and `fleet-watch.mjs` carry one machine's absolute paths hard-coded — read
the header before pointing either at another checkout. Every file's header carries the full
derivation; below is one line each and the command that runs it.

- **`agent-budget.mjs`** — what every agent has spent. Per-agent context fill **measured** from each
  agent's own transcript (every turn carries `usage`), the rolling five-hour billed total (an
  estimate of what the limit counts, and labelled one), and the exact `resetsAt` + `rateLimitType`
  from the harness's own `quotaLimits` once a rejection exists. It never reads a transcript into an
  agent's context — it parses in a child process and prints numbers.

  ```bash
  node tools/agent-budget.mjs --tasks <session tasks dir> \
       --session ~/.claude/projects/<slug>/<session-id>.jsonl [--window <tokens>] [--json]
  ```

- **`collect-milestone.sh`** — collect one Peasant branch into the run branch. It merges in a
  throwaway worktree and runs the aggregate gate there **outside** the write-lock, then takes the
  lock and fast-forwards `_safe` — re-merging onto the current tip when everything that landed
  during the gate was record-only. A fleet that keeps committing its beacons cannot starve the
  collector.

  ```bash
  bash tools/collect-milestone.sh <peasant-branch>
  # exit: 0 ok · 1 cannot proceed · 2 conflict · 3 gate red · 4 lost · 5 code moved · 6 write-lock busy
  #       7 collected but UNPROVEN — the run branch moved and provenance could not be shown
  ```

- **`fleet-watch.mjs`** — the orchestrator's watcher. One stdout line per *transition* and nothing
  else: a status change, an attention flag, a beat going stale, a new thread or escalation for the
  orchestrator — silence means nothing changed. It never calls a member stale on the beat alone; the
  branch's commit clock is the second input, so a member that under-beats while committing is not
  reported as a corpse.

  ```bash
  node tools/fleet-watch.mjs        # runs until you stop it
  ```

- **`migrate-legacy-orch-artifacts.mjs`** — the one-time migration for pre-rename orchestrator
  artifacts already on a machine's disk: the two halves of a beat or metrics series merged back into
  one clock in time order, machine-local run mirrors re-keyed and renamed, and the orchestrator key
  inside any `run.json` renamed in place without rewriting the record. Dry by default, idempotent,
  and it carries its own fixture self-test.

  ```bash
  node tools/migrate-legacy-orch-artifacts.mjs <root>...           # the plan; changes nothing
  node tools/migrate-legacy-orch-artifacts.mjs --apply <root>...
  node tools/migrate-legacy-orch-artifacts.mjs --self-test
  ```

## Status

Working and self-tested — `node skills/threadmill/bin/selftest.mjs` runs every self-test the repo
ships and exits 0 when they all pass; evolving in the field. (No count is quoted here on purpose:
the one that used to be was stale, and a stale count reads as "there is nothing to run".) See
`docs/` for the system design and the interactive demo.
