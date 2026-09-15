# Handoff — run `traktor-zero`

## Filesystem context (READ FIRST — /clear may drop you in the wrong cwd)
- **Repo (ABS):** `/Users/m/projects/threadmill` — `cd` here before ANY command. HEAD `098b481` on `main` (the orchestrator's checkout; it owns no worktree and writes no feature code).
- **This session's cwd is NOT the repo:** n/a — the orchestrator runs in the repo itself.
- **Do NOT write these siblings:**
  - `/Users/m/projects/threadmill-worktrees/_safe` — the record's home; write it ONLY through `safe-write.mjs`
  - `/Users/m/projects/threadmill-worktrees/_collect` — the throwaway collection worktree
  - the four member worktrees of this run: `the-typed-surface-dies`, `the-panel-forgets-the-old-name`, `the-dated-record-is-rewritten`, `the-code-forgets-how-to-read-it`
  - fourteen worktrees under the same root from earlier runs (`a-beat-that-cannot-fail-silently`, `comprehensive-repair`, `confer-claude-cli`, `rb4-safe-push-impl`, …) — not this run's to touch
  - `/Users/m/.superset/worktrees/**` and `/Users/m/projects/traktor-worktrees/**` — other tools' checkouts
- safe dir: `/Users/m/projects/threadmill-worktrees/_safe/.safe` · coordination branch: `run/traktor-zero` (the `_safe` worktree's HEAD; the run branch IS the coordination branch here, as in the four runs before)
- peasant worktrees root: `/Users/m/projects/threadmill-worktrees/`
- main clone: `/Users/m/projects/threadmill` — `~/.claude/skills/threadmill` is a symlink into it, so **nothing in this run is the live skill until the PR merges and the main checkout is pulled**
- base_branch: `run/traktor-zero` (mirrored to `gh/run/traktor-zero`; `safe.push: true`) · code base for the PR: `main`
- beat tier: `/tmp/claude/safe/threadmill` (ephemeral — wiped on reboot)

## STATUS

**WAVE 1 AND 2 COLLECTED (4/4 dispatched milestones). WAVE 3 IS PLANNED AND NOT YET DISPATCHED.**

The operator reversed the area-R **R5 split**: the `/traktor-*` trigger phrases had been kept
"matchable indefinitely, recognized never advertised" on the argument that *a citer sweep can prove no
repo calls them but cannot prove a human has no habits*. The human said to remove the name everywhere —
**including the dated records**, which overrides decisions 1202/1203 and is recorded as such.

| milestone | collected | what it did |
|---|---|---|
| `tz1` | `74d0a51` | every trigger phrase gone from all seven canonical frontmatters; mirrors REGENERATED (byte-identical on re-run); **S90 inverted** (it used to fail when a skill LOST a phrase) and proven non-vacuous by poisoning a canonical skill and a mirror; README's unverified claim replaced; the allowlist doc renamed to `docs/traktor-removal.md` as the record of a completed removal |
| `tz2` | `a59b0c7` | the panel's wire id, CSS classes and `localStorage` key are canonical, with a **one-time migration** so the operator's read-state survives; `--traktor` CSS alias gone. **Live boot verified**: `/` 200 byte-identical, `/styles.css` smaller by exactly the removed aliases, zero `traktor` in the served page or CSS, `--brand` unchanged, panel-selftest 93 → 102 |
| `tz4` | `28dfed9` | ~20 dated records rewritten, 530 hits → 184, **every survivor listed with the command that proves it is real** (a branch, a commit subject, a path, a captured transcript). Its report states the evidentiary cost plainly |
| `tz3` | `0a9e5fa` | inventory FIRST, then `tools/migrate-legacy-orch-artifacts.mjs` (dry by default, self-tested), then the deletions. Refused to migrate a paused run in another repo and replaced the key-name read with a **shape-based refusal**, so that record still fails loudly instead of being silently adopted |

`skills/` went 28 files → **6 files / 28 lines**, each enumerated with its reason in
`docs/traktor-removal.md`. Every farm on the machine (`~/.claude/skills`, `~/.codex/skills`) is clean.

**Collected since this handoff was written:** `tz7` (`af406b0`) — the README, the feature catalog and
the farm contract are true again, `tools/` is documented, and nine installer scenarios were verified by
RUNNING them against fixture farms with both real farms proven untouched. It deleted four command names
the README advertised that no skill ships — including `/threadmill-save-clear-resume`, where the
`SKILL.md` `name:` is not the invocation because the harness registers the directory (`/threadmill-save`).
Two things it left for the operator: `tools/collect-milestone.sh` and `tools/fleet-watch.mjs` carry one
machine's absolute paths (documented, not hidden — parameterising them is a code change), and
`field.yml`'s test comment still names four harnesses (`20260915-1945`).

**Next step:** `cd /Users/m/projects/threadmill` — dispatch the rest of wave 3 (`tz5`, `tz6`; their milestone docs
are written and in `.safe/planning/milestones/`), then the `.safe/` prose sweep (orchestrator's own —
see below), then the `pr_gate` finisher, then the PR.

## Wave 3 is the operator's own feature request, and its sources are already VERIFIED

The operator asked to see every agent's context usage and to have the Threadmill watch the session and
weekly limit. Both sources were measured before the milestones were written — do not re-derive them:

- **Per-agent context fill (exact).** Every agent's session transcript JSONL carries `usage` on every
  turn (`input_tokens`, `cache_read_input_tokens`, `cache_creation_input_tokens`, `output_tokens`). The
  largest single turn's input side is that agent's high-water mark. Measured on run `clear-the-shelf`:
  cs13 **500k (50%)**, cs12 429k, cs14 408k, cs11 388k — and the orchestrator **862k (86%)** of a 1M
  window. **Never read a transcript into a context; parse it in a child process and emit numbers.**
  The whole fill chain (writer → row → chart → 75%/95% alert → cs9's nudge → the save baton) already
  exists and is merely starved of a real source — `tz5` feeds it.
- **The limit (exact on rejection, estimated before).** A rejected line carries
  `quotaLimits: {status:"rejected", resetsAt:<unix>, rateLimitType:"five_hour"|…}` — the precise reset
  epoch and which limit. It appears ONLY after a rejection, so "are we heading into it" is the
  orchestrator's own rolling arithmetic and must be labelled an estimate (1404's discipline). Measured
  on this session: **364.8M tokens over 13 hours, 65.9M in one hour, 109.5M in the last five**, and
  **five** distinct reset times in one day. `tz6` builds it.

## Still owed by this run

1. **Wave 3:** `tz5` (the fill number is measured) and `tz6` (the run knows its own budget). Both
   depend on `tz3`, which is collected — they are launchable now. Create worktrees and stamp BEFORE
   the briefs.
2. **The `.safe/` prose sweep — the orchestrator's, never a member's.** A member that commits `.safe/`
   from its worktree clobbers live coordination state, so this is done through `safe-write --stage`.
   Apply the same rule the run used everywhere else: rewrite prose, keep data (run ids, branch names,
   ticket ids, quoted commands), and keep the word where the sentence's SUBJECT is the removed name —
   which is most of `.safe/backlog/`'s traktor hits.
3. **The `pr_gate` finisher** (`/simplify` then standard `/code-review` over `main...HEAD`), then the
   PR to `main` with the definition of done stated rather than implied (this repo has **no CI** and
   **no required review** — say so), then merge (standing authorization) and `git pull --ff-only` the
   main checkout, which is what makes any of this the live skill.

## Open questions for the operator (neither blocks)

- **`docs/branding/2026-06-27-branding-session-brief.md`** — the document in which the name was
  *evaluated as a candidate* ("The current name is **Traktor**", "Cons: collision with Native
  Instruments"). `tz4` deliberately left all 14 hits: rewriting it produces a brief that deliberates
  whether to keep the name Threadmill and rebrand away from it. Three options: purge and accept
  incoherence; **retire it the way `tz1` retired the allowlist** (rename to what it now is — the
  recommendation); or add one dated header line and leave the body.
- **The orchestrator is at 86-87% of its context window.** The disciplined move is
  `save → /clear → resume`; the run survives it untouched because everything is in `.safe/` and here.
  Offered to the operator, not yet answered.

## Two things this run proved about the tooling it inherited

- **cs1's opener works** — one command archived `clear-the-shelf`, wrote a fresh `run.json` and closed
  two threads its members had left open — **and it had a regression**: it archived milestones and
  agents but left the predecessor's `run.json` and `checklist.md` behind, so a finished run's checklist
  stayed LIVE. Filed as `20260911-2250` and fixed by `tz3` in the same run that found it.
- **cs1's mirror fix works** — `gh/run/traktor-zero` was created by the first write, with no hand push,
  unlike the run before.

## Everything that was only in the orchestrator's head — written down before its /clear

The operator asked for this explicitly. None of it is derivable from the code.

### The three tools it actually ran are now in `tools/`

- **`tools/agent-budget.mjs`** — the verified prototype behind `tz5`/`tz6`; run it, do not re-derive it:
  ```sh
  node tools/agent-budget.mjs --tasks <the session's tasks dir> --session <~/.claude/projects/<slug>/<id>.jsonl>
  ```
  Prints per-agent context fill (MEASURED from each transcript's per-turn `usage`), the rolling
  five-hour billed total (an ESTIMATE of what `five_hour` counts, labelled so), and the exact
  `resetsAt`/`rateLimitType` from the harness's own `quotaLimits` when a rejection exists. `--json`
  for machines. Its header carries the whole source derivation.
- **`tools/collect-milestone.sh`** — collection the way `20260911-0010` demanded, with the fix for a
  failure this run hit live: the first attempt died `FF-LOST after 5 attempts` because the tip was
  captured BEFORE the gate and three members kept folding beacons during it. Now the gate runs outside
  the write-lock and, inside the lock, the merge is REDONE onto the current tip whenever the delta is
  record-only. A fleet that commits cannot starve the collector.
- **`tools/fleet-watch.mjs`** — the watcher, carrying R4's commit conjunct: a member is called stale
  only when its beat AND its branch commit clock are both stale. Before that fix it cried dead over a
  member that had committed three minutes earlier.

### Measurements taken this session, with their dates

- **Five** distinct `five_hour` reset times in one day (2026-09-11): **04:30, 08:10, 13:00, 14:40,
  19:40** local. The run was parked three times; the other two were absorbed by the orchestrator's own
  turns. This is the evidence behind the four-member concurrency cap.
- This session billed **364.8M tokens over 13 hours**, **65.9M in a single hour** (22Z), 109.5M in the
  last five at the time of measuring.
- Per-agent peaks on run `clear-the-shelf`: cs13 **500k (50%)**, cs12 429k, cs14 408k, cs11 388k,
  cs7/cs9 312k — and the orchestrator **862k (86%)**. **Context was never the constraint; the session
  limit was.** A run can therefore be planned around the budget, not around context anxiety.

### Two operational facts a successor would otherwise relearn the hard way

- **`/clear` is the operator's command, not an agent tool.** The Threadmill can do the *save* half —
  write the handoff — but it cannot clear itself. The move is: the operator types `/clear`, then
  `/t-r`. Verified before the clear: this handoff is the newest by date prefix (the only 2026-09-12
  one, so no tie-break needed), its anchor and `Next step` are in place, and the record classifies
  `owned`/`coordination-record`.
- **A third liveness clock exists and is better than both:** the agent's own transcript. Its last
  turn's timestamp says whether the process is producing, when the beat and the commit clocks are both
  ambiguous. Used live this run to clear a false STALE by two seconds. `tz5` should record the
  transcript handle in the agent file at dispatch instead of guessing by mtime — the orchestrator's
  one attempt to guess picked the wrong file.

### Loose ends carried out of the previous run, confirmed closed

A late notification from `cs7` (run `clear-the-shelf`) reported an abandoned background command,
killed for memory, not a work failure; its two follow-ups had already been applied by `cs11` and its
eight commits are reachable from `main`. Nothing is owed there.
