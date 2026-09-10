# Handoff — run `finish-the-class`

## STATUS

**COMPLETE.** 6/6 milestones done and collected onto `run/finish-the-class`; every agent record reads
`status: done`; the checklist has no unticked box. Nothing on `main`.

**One human decision left:** merge the run PR. `promote: ask-each-time`.

This run was anchored on `.safe/backlog/` — the tickets the previous run (`open-pr-repair`, PR #44)
produced — not on a spec document. Every milestone cites the ticket ids it closes, and every ticket
was *measured* during that run, never speculated.

## Filesystem context

- Repo: `/Users/m/projects/threadmill` (on `main`, untouched)
- Run branch: `run/finish-the-class`, checked out in `/Users/m/projects/threadmill-worktrees/_safe`
- Predecessor record archived at `.safe/planning/archive/v9-open-pr-repair/`
- Beat tier: `/tmp/claude/safe/threadmill`

## Verify in one command

```sh
cd /Users/m/projects/threadmill-worktrees/_safe
node skills/threadmill/bin/selftest.mjs     # sandbox disabled — panel-selftest binds a port
# selftest: exit 0 — 4 passed, 0 failed, 0 could not run
```

Counters at the tip: `safe-selftest` **112/112** · `panel-selftest` **78** · `scr-audit` 34 ·
`panel-config` 22. Session-wide: safe-selftest 91 → 104 → 112, panel-selftest 41 → 70 → 78. **No count
is pinned in any document** — each harness reports its own.

## What shipped

| id | what |
|---|---|
| `fc1` | The confer record names the model that **ran**, not the alias asked for; `--open` refuses a duplicate role; `--check-schema` fails closed **before** a foreign call is spent; `--extract-reply` strips leaked scaffolding; `confer.mjs` imports the beats-dir derivation from `bin/lib` (the last §3.4 exception discharged) |
| `fc2` | All five read-intent bins **name** the legacy record they resolve, with the verbatim migrate hint; `safe-table` resolves through the 1601 ladder instead of the caller's cwd; the RED dot requires all three clocks stale, now gated |
| `fc3` | `safe-write.mjs` **cannot commit its own lock** — path identity, refusal before `--edit-cmd` spawns and again inside `stageAndCommit`, one `:(exclude)` pathspec, index post-condition |
| `fc4` | `POST /api/runs/archive` resolves a **run** and takes its target from that run's own row; a **shared** tier is no longer removed at all (only per-agent artifacts that run accounts for); ambiguity is refused, never guessed |
| `fc5` | Commit recency is the tree's **second liveness input** — R4 needs `beat_age > T_liveness` AND `last_commit_age > T_liveness`; the beat mandate lands in the dispatch brief, where a Peasant actually reads it |
| `fc6` | The branch model is **three separate answers** (record dir · coordination branch · run base), none of them "the default branch" by rule; the never-pushed local branch is the DEFAULT, not the invariant, and the name is a knob because `safe/<slug>` refs cannot coexist with `refs/heads/safe` |

## The thing this run proved by accident

**The entire wave died at once.** All five in-flight Peasants were killed simultaneously by an account
session limit, each mid-step. After a re-login: **five resumed, six green, zero work lost.**

Every member had committed work at the moment of death. Three had unstaged edits, which the
orchestrator committed **AS FOUND** with that fact recorded in the message — they parsed, but no gate
had been run against them by their author, and a successor was told to re-verify before building on
them. Each got a `resume` block naming where it stopped.

Had the briefs said "don't commit, I'll collect at the end" — the anti-pattern `launch-modes.md` warns
about and PR #38 argued from measurement — **six milestones would have been lost.**

## Where the orchestrator was wrong, and who caught it

`fc2`'s resume block asserted, with confidence, *six failures, ONE cause, do not chase them
separately*. **Half wrong.** `S92b` and `S93` did go green on the one-line fix, but `S84`/`S85`/`S30`/
`S81` had a second, independent cause the block never named: the predecessor's `safe-table` commit made
it honour an env-named root (decision 1601 tier 2 — the milestone's own point) while `run()` injects
`LEDGER_WORKTREE` into every spawn, so those four were silently grading the suite's shared `hub` clone.

`fc2` treated the handed-down diagnosis as a hypothesis, verified it, found the second cause, and fixed
it per scenario without weakening one assertion. That property — a chain that does not carry someone
else's certainty as fact — is the only thing that stops an orchestrator's error from scaling across six
branches.

## The gate stack caught its own defect class, live

Mid-run, `fc2`'s predecessor died one line into an import swap, leaving `safe-ownership.mjs:81` calling
helpers line 58 no longer imported — **the exact defect class PR #43 opened this whole repair with.**
`S92b` (built by #43, widened by `rl5` to `bin/**/*.mjs`) named the cause statically; `S93` named the
file:line and exit code; four more scenarios showed the blast radius. Its message reads *"a lifted
helper whose call site stayed behind — it throws the moment the code path is walked"* — a sentence
written to describe #43's bug, which then described one that arose on its own.

## Open, recorded, not smuggled

New this run: `20260910-1700` (a Peasant that hits the sandbox EPERM on its first beat goes silent for
the rest of its run — **high**, and it removes exactly the redundancy `fc5`'s fix depends on),
`20260910-1617` (six documents outside this run's `owns` still say "the default branch", per-line
repro), plus `fc2`'s three follow-ups in thread `2026-09-10-2051`: `safe-run.mjs` + `confer.mjs` still
owe the same loudness; R4's `quiet_until` clause is unimplemented in the dot band;
`bin-architecture.md` §4.2's settled rows now describe the pre-lib implementation for two bins.

Still deliberately deferred: per-run beat-tier keying (`20260910-0100`) and the 60-vs-54 config schema
drift (decision 1906).

## Next step

Merge the run PR. Nothing else is owed by this run.
