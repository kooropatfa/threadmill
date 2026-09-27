# Handoff — run `traktor-zero`: all lanes collected and gated, PR NOT opened

## Filesystem context (READ FIRST — /clear may drop you in the wrong cwd)
- **Repo (ABS):** `/Users/m/projects/threadmill` — `cd` here before ANY command. **The main checkout is NOT on the run branch** and wandered across `worktree-reclaim`, `handover-ledger` and `gate/mutation-must-reach-the-artifact` during this run. Run `git rev-parse --abbrev-ref HEAD` before assuming anything, and never let a bare `HEAD` stand in for a run ref.
- **This session's cwd is NOT a lane worktree:** the orchestrator ran in the main checkout and owned none.
- **Do NOT write these siblings:**
  - `/Users/m/projects/threadmill-worktrees/_safe` — the record's home, on `run/traktor-zero`; write ONLY through `safe-write.mjs`
  - `/Users/m/projects/threadmill-worktrees/_collect` — throwaway collection worktree (**removed at end of run**)
  - ~20 worktrees under that root from EARLIER runs — not this run's to touch
  - `/Users/m/.superset/worktrees/**` and `/Users/m/projects/traktor-worktrees/**` — other tools' checkouts
- safe dir: `/Users/m/projects/threadmill-worktrees/_safe/.safe` · coordination branch: `run/traktor-zero`
- peasant worktrees root: `/Users/m/projects/threadmill-worktrees/` — **this run's seven were removed at end of run; every branch is preserved and is an ancestor of `run/traktor-zero`**
- base_branch: `run/traktor-zero` (mirrored to `gh/run/traktor-zero`) · PR target: `main`
- beat tier: `/tmp/claude/safe/threadmill` — **empty for every lane of this run** (`20260917-2155`)

## STATUS

**ALL SEVEN LANES COLLECTED AND GATED at `aee3d69`. THE PR IS NOT OPEN. Nothing of this run is the live skill.**

Twelve collections, **aggregate `selftest` exit 0 after every one**, zero conflicts in all twelve.
The run-level `/code-review` over the full diff to `main` returned 1 HIGH / 4 MEDIUM / 4 LOW; **all of
them were fixed in-run**, not filed, because almost all were in code this run adds.

| lane | closed |
|---|---|
| `tz8` ×3 | the pre-rebrand block is removable again as a **migration read, never written**; an orphaned fence no longer eats the user's prose; two unvalidated numeric gates that failed in **opposite** directions |
| `tz9` | the panel's read-state survives the rename — proven in real headless Chrome, including the half-migrated operator the first fix missed |
| `tz10` | the collector cannot hang on an orphaned lock, nor name a tip the conflict never touched; eight exit codes |
| `tz11` | a clock that has taken no measurement **refuses** instead of guessing |
| `tz12` ×3 | the beat migration keeps the order it promises; **a canonical key is not a canonical block**; the record path stopped truncating |
| `tz13` | a valueless flag refuses; an unscanned estimate is UNKNOWN, not `0.0M` |
| `tz14` ×2 | the shipped documents caught up with the tool; its own safety ritual stopped aborting every correct uninstall |

## The finding this run is about

**Ten checks were found that could not fail**, across seven files and seven lanes:

| where | what could not fail |
|---|---|
| `tz9` | fixture keyed the way real legacy state never was |
| `tz13` | `0.0M — an ESTIMATE` over nothing scanned |
| `tz8` S52c | orphan fence tested **alone** — green over a bug that ate user data |
| `tz8` | a surface fix that shipped untested; reverting it left the suite 153/153 green |
| `tz14` | a pre-flight grep reading its own target shape as "safe to proceed" |
| `tz14` | a repair returning **PROCEED** on the real-loss fixture (caught pre-merge) |
| `tz12` | `keyed.sort()` deletable at 20/20 after **seventeen** commits of fixtures written to pin it |
| `tz12` | its own **mutation string** wrong, reporting a live mutation green |
| `tz12` | `--depth` validation with **no assertion** — the mutation passed 28/28 |
| `tz11` | a fixture harness with no assertions that always exits 0 (self-reported) |

**Every one was found by an adversarial pass** — a scoped review, a non-vacuity drill, `/simplify`, a
mutation matrix. **None by the aggregate, which was green throughout.**

`tz8`'s formulation of the cause: *a fixture written from the fix rather than from the failure
exercises the path the author was already thinking about.* `tz11`'s of the consequence: *absence of
evidence scored as the strongest evidence of death.*

## What is owed — the run is NOT finished

1. **Open the PR** from `run/traktor-zero` to `main`. A body is drafted at
   `docs/handoffs/` sibling — see `.safe/planning/` or re-derive from this handoff's tables.
2. **Merge** (standing operator authorization 2026-09-11) and **`git pull --ff-only` in the main
   checkout** — the step that makes any of this the live skill, and it has not happened.
3. Re-run the aggregate on `main` after the merge.

## Carried out of this run

- **`tz5`** (context fill measured) and **`tz6`** (the run knows its own budget) — written, never
  dispatched; the operator confirmed on 2026-09-16 that both must still be done. **Rescue their docs
  from `planning/milestones/` before the next `--run --open` archives them.**
- **~22 open backlog tickets.** Lead with `20260918-0030` (three lanes paid for a harness reachable by
  no command; `tz11` itemised the bill), `20260917-2155` (every liveness clock is blind to this
  dispatch mode — **a resume would relaunch live agents**), `20260918-0245` (the status enum is
  enforced by nothing).

## Things a successor would otherwise relearn the hard way

- **The four-lane cap is real.** Six concurrent members died together on the session limit, then four
  more hours later. The override was the operator's and is recorded as such. Treat four as hard.
- **`HEAD` is cwd-dependent; the reviewer forks from the session root.** Pin BOTH sides:
  `<merge-base sha>..gh/<lane-branch>`, merge-base computed against the **branch name**. Four ranges
  were issued before this was understood; one handed a lane eleven confident findings about files it
  had never touched.
- **A lane's out-of-owns report describes ITS FORK, not the run branch.** Four times this run. Twice
  it cost a false alarm; once a lane caught it and avoided shipping a lie.
- **Marking a lane `done` is not collecting it.** Three lanes were `done` with nothing merged.
- **Lanes dispatched as plain subagents write no beats**, so `status` is the orchestrator's last write,
  not the agent's report. Four hand corrections in one run.

**Next step:** `cd /Users/m/projects/threadmill` and open the PR from `run/traktor-zero` to `main`.
