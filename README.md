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

- **`threadmill-parallel-planning`** — *aliases:* `threadmill-pp`, `t-pp`. Takes a large,
  unstructured goal and turns it into a set of milestones recorded in the [safe](#the-safe), ready
  for the next agent — or your own later continuation — to pick up. The *planning itself* runs as
  parallel planner agents (one per area: auth, data, UI…); product decisions are queued durably and
  you review them in a batch, never blocking a planner. Every decision, sketch, and milestone is a
  committed file from the first moment, so the plan survives a restart/crash/branch-switch. *Input:*
  a big goal in prose. *Output:* a milestone set the core `threadmill` skill executes.

- **`threadmill-save-clear-resume`** — *aliases:* `threadmill-scr`, `threadmill-save`,
  `threadmill-s`, `t-scr`, `t-save`, `t-s`. The honest way to drop a session's context **without
  losing the run**. While the agent still holds full context it writes a complete, resume-ready
  handoff into the [safe](#the-safe); then it tells you, in plain words, that it's saved and **hands
  you the exact command to copy** — *"saved a detailed handoff to the safe (`docs/handoffs/…`); now
  type `/clear`, then paste `/threadmill-resume` to continue losslessly."* You `/clear` (free,
  lossless — **not** `/compact`, which burns tokens and paraphrases your work), paste, and the same
  agent picks up exactly where it stopped. The agent never types `/clear` itself — you do. *Use it
  when:* you might lose the session (a usage limit, a crash, a machine restart, an account switch)
  or you are handing the run to another agent. With 1M-token windows and auto-compaction, routine
  context hygiene is a secondary reason.

- **`threadmill-resume`** — *aliases:* `threadmill-r`, `t-resume`, `t-r`. Revives a run from the
  [safe](#the-safe) after a restart, crash, sleep, or usage-limit re-login. One command: it reads
  the safe, classifies every agent live / suspect / dead, takes over as the successor Threadmill,
  and re-dispatches the dead with compact resume briefs — no dead session's context needed. Run it
  inside a Peasant's worktree and it resumes **as** that Peasant. Idempotent: if nothing died, it
  just prints the status table.

- **`threadmill-confer`** — *aliases:* `threadmill-c`, `t-confer`, `t-c`. A cross-model design
  review: you and a foreign CLI (Claude Code, Codex, Gemini via agy, Copilot in Manual mode only, or
  custom) discuss a plan or solution **in turns**, in the same worktree, until you reach consensus — politely, fast, and never
  looping forever (a deterministic judge forces "summarize and decide", or escalates to you). It
  first asks **which model** to bring in. The foreign model is read-only — it comments, it never
  edits. Works standalone, or as an opt-in plan-review step before a big build.

- **`threadmill-report`** — *alias:* `t-report`. Reports the current Threadmill's Peasants — the
  full live status table — from any session with repo access. Read-only: no live Threadmill needed,
  writes nothing.

- **`threadmill-uninstall`** — reverses the self-install (below): removes the meta-instruction block
  from your global and per-project `CLAUDE.md` and prints the symlink-teardown. Removes nothing else.

---

## Install

This repo is the source of truth. The installer symlinks every canonical skill and short alias into
the selected harness's discovery directory, so `git pull` updates the installed skills.

The tooling is **pure Node standard library** — no npm packages, no `node_modules`, no build step
(every bin imports only `node:fs`, `node:http`, `node:child_process`, …). So it runs anywhere Node
runs — **macOS, Linux, Windows alike** — for any user, with nothing to install beyond Node and Git.

```bash
# Choose the runtime that will load the skills:
./install.sh --codex
./install.sh --claude
./install.sh --opencode
./install.sh --all       # Claude Code, Codex and OpenCode

# PowerShell equivalents:
./install.ps1 -Codex
./install.ps1 -Claude
./install.ps1 -OpenCode
```

Use `--target <dir>` for another skill-based harness. Restart the agent session after installation.
Claude Code, Codex and OpenCode can **host** a run; agy (Gemini) and Copilot take part only as
foreign confer participants. See [AGENT_INTEGRATIONS.md](AGENT_INTEGRATIONS.md) for the summary and
`skills/threadmill/references/agent-runtime-adapters.md` for the capability matrix, the degraded
mode of each capability, and the full/lite contract tiers.

**Claude Code self-install.** In Claude Code, Threadmill may ask once before adding its reversible
meta-instruction to `CLAUDE.md`. Other runtimes must not write Claude-specific instruction files;
they use native skill discovery and the runtime adapter instead.

Verify the toolchain end-to-end any time. **This repo ships several self-tests, and one command
runs all of them** — `safe-selftest.mjs` (the whole safe toolchain on a hermetic git fixture),
`panel-selftest.mjs` (the Control Panel, self-hosted end-to-end over real HTTP),
`panel-config.mjs --selftest` (the panel's `field.yml` knob schema and line editor) and
`scr-audit.mjs --selftest` (the `/threadmill-scr` completeness gate). The aggregate never
short-circuits: every self-test runs, and each is named with its result in the summary.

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
- **Git tier — durable, committable, travels with the repo.** Lives in `.safe/` on the default
  branch (a legacy `.ledger/` is no longer read — it is a hard error carrying a one-command migrate
  hint, `safe-write.mjs --migrate-legacy`): per-agent state files (status, the
  `resume` successor contract, an `epoch` incarnation fence), run metadata, threads, fenced locks,
  backlog, and the roadmap checklist. Written **only at material transitions + a ≥10-min safety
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
orchestrator's job is to **track** every Peasant. Everything it writes now says Threadmill: the
orchestrator's heartbeat file is `threadmill.jsonl`, its identity is `AGENT_ID=threadmill`, its
commits read `safe(<id>):`.

Nothing you typed before stopped working, though. The `/traktor-*` slash commands still reach their
skills, "be the traktor" still starts a run, and a run already beating into `traktor.jsonl` when the
rename landed keeps being read there instead of being orphaned. Those are recognized, not
advertised — you will not see the old name anywhere in the docs, and you never have to learn it.

## Where it sits

```
L1  transport / UI        conductor.build, paseo.sh, Agent Teams  (launch + show sessions)
L2  coordination          ← THREADMILL (what + how-they-talk)      ← this repo
L3  agent engine          Claude Code / Codex / OpenCode
```

Threadmill runs **with or without** an L1 launcher. If one is present, Threadmill can delegate
launching and mobile control to it and keep only the coordination role. It delegates to
`superpowers:*` for worktrees, plan authoring, debugging, and branch wrap-up when that pack is
installed, and uses minimal inline fallbacks when it is not.

## Handy one-liners

All portable Node, zero dependencies, invoked from the skill install path
(`$THREADMILL_SKILL_ROOT` — e.g. `~/.claude/skills/threadmill` or `~/.codex/skills/threadmill`):

```bash
export THREADMILL_SKILL_ROOT=~/.claude/skills/threadmill   # your harness's install path

# message an agent (you're a first-class sender too):
AGENT_ID=user node "$THREADMILL_SKILL_ROOT/bin/safe-write.mjs" --send m3 --topic q --message "ship today?"

# read your inbox / reply / resolve:
node "$THREADMILL_SKILL_ROOT/bin/safe-write.mjs" --inbox
node "$THREADMILL_SKILL_ROOT/bin/safe-write.mjs" --reply <thread-id> --message "done" --resolve

# serialized resources (migrations etc.) — fenced, liveness-recovered:
node "$THREADMILL_SKILL_ROOT/bin/safe-write.mjs" --acquire-lock migration --reason "add users table"
node "$THREADMILL_SKILL_ROOT/bin/safe-write.mjs" --check-lock migration --fence 7   # before ANY DDL

# render the status table / list dead agents, from anywhere:
node "$THREADMILL_SKILL_ROOT/bin/safe-table.mjs" [--dead] [--json]

# launch the dashboard (local web Control Panel):
node "$THREADMILL_SKILL_ROOT/bin/threadmill-panel.mjs"   # then open http://127.0.0.1:4317
```

(The bins are named `safe-*.mjs`; the old `ledger-*.mjs` compatibility symlinks have been removed.)

## Status

Working and self-tested — `node skills/threadmill/bin/selftest.mjs` runs every self-test the repo
ships and exits 0 when they all pass; evolving in the field. (No count is quoted here on purpose:
the one that used to be was stale, and a stale count reads as "there is nothing to run".) See
`docs/` for the system design and the interactive demo.
