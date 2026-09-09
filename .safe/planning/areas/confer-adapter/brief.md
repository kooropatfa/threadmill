# Area brief — `confer-adapter`

**CHARTER:** Get #37's Claude-as-participant feature to a state where it is either **proven** against a
live model or **honestly labelled** — never merged to `main` claiming a verification it does not have.

**PRIMARY OWNS PREFIX:** `skills/threadmill/bin/confer.mjs`,
`skills/threadmill/references/confer-protocol.md`, `skills/threadmill-confer/SKILL.md` (+ its generated
`t-c` / `t-confer` / `threadmill-c` mirrors), `skills/threadmill/bin/panel/confer.js`. Explore here
first. Flag any glob OUTSIDE this prefix as a cross-area thread — do not silently claim it.

**MILESTONE ID PREFIX:** `ca` (`ca1`, `ca2`, …).  **DECISION NUMBER RANGE:** 1800-1899.

## What this area must cover
- **#37 (audit §3.4)** — 13 files, +479/-199: a Claude CLI adapter, host-neutral role derivation, and
  regenerated confer aliases. Substantial and wanted. **It is also unrunnable on its own branch** for
  the reason #43 fixes: its `confer.mjs` calls `recordedBeatsDirFor` at line **91** and never defines
  it. Reproduced. #43 lands first in wave 0; after that #37 merges clean and the combined tree is green
  (94/94 + 43/43). **Land #37 onto an integration branch, not `main`.**
- **The promotion gate.** #37's only live verification was an **HTTP 429** — its happy path has never
  run against a live model, while its docs claim verified Auto support. The gate for promotion to
  `main` is **one real successful `--with claude` round, recorded**, plus `--extract-reply` normalising
  the real envelope. If quota blocks it, the alternative is not "merge anyway": the docs get downgraded
  to experimental / manual-unproven **before** any promotion. Plan both branches of that fork.
- **Evidence already gathered, carry it.** The confer's codex participant independently checked the
  installed Claude Code CLI and confirmed it accepts the flags the adapter assumes — `-p`, `--model`,
  `--effort`, `--safe-mode`, `--permission-mode plan`, `--allowed-tools`, `--disallowed-tools`,
  `--no-session-persistence`, `--output-format json`, `--json-schema`. That lowers CLI-shape risk; it
  does **not** prove the adapter path. Cite it as what it is.
- **§4.5 is your area's cautionary tale, and #37 is its victim.** `safe-selftest.mjs:128` injects
  `LEDGER_BEATS_DIR` into every child spawn, so every confer scenario (S31-S47, S55, S66, S71) ran the
  masked path and #37 cited the inherited **92/92 PASS** as verification of a bin that cannot start.
  Any gate you add for an env-masked behaviour must build its own spawn with the variable `env -u`'d
  out, the way #43's S92a does.
- **#37 edits this repo's live `field.yml`** (a one-word comment: `built-in codex/agy` → `built-in
  claude/codex/agy`). Harmless, but decide deliberately whether a feature PR should touch the repo's
  own live profile, or whether that belongs in `field.yml.example`.
- **The alias mirrors.** #37 rewrites four confer SKILL mirrors (~102 lines each). Mirrors are
  **generated** — verify they match `skills/_aliases/generate-aliases.mjs` output rather than trusting
  the diff.

## Known cross-area threads (open them, do not claim)
- `plan-record-location` owns `bin/lib/**`. `recordedBeatsDirFor` currently exists as **four copies**
  (`safe-run`, `safe-beat`, `safe-table`, and the one #43 adds to `confer.mjs`); the lib extraction that
  migrates or justifies them is **theirs**. Do not migrate `confer.mjs`'s copy yourself — thread it.
- `plan-workflow-contract` owns the copy-vs-import policy text. Your area is its main exhibit.

## Who you are
You are the area planner `plan-confer-adapter` in a parallel planning run on `kooropatfa/threadmill`.
You are **NOT a safe member** — no worktree, no `agents/<id>.json`, no beats, no execution boot
ritual. Your durable output is **FILES** under `.safe/planning/`. Your returned summary is only a
pointer; the committed files are the real output, so a context reset loses nothing.

## The anchor — this plan is ANCHORED
`source_of_truth: .safe/planning/artifacts/2026-09-09-open-pr-audit.md`

Read it first. It reproduces every claim in all eight open PRs against `gh/main` @ `797a3ae`, and its
`§` ids are the citation targets. Three anchored-only rules apply to you, **by reference** to the
`threadmill` skill's "For planners" contract — do not restate that contract, cite it:

- **`cites:`** — every milestone draft you write carries `cites:` naming the audit `§` ids (and/or
  confirmed decision ids) it implements.
- **Out-of-doc → defer to backlog.** Work you cannot trace to the audit is **never** a silent
  milestone: write ONE decision file with `recommended: defer` and keep planning **without** it.
- **No guessing.** A claim about the audit or the code is verified-and-cited, or written
  `UNVERIFIED:` and queued as a decision. Cite or mark — never recall.

Also read the confer record — it **supersedes parts of the audit** and you must follow it where they
differ: `.safe/confer/2026-09-09-0035-open-pr-repair-approach.md`. Most important: audit §7.3's
blanket "every record-dir-resolving bin hard-errors on legacy-only" gate is **superseded** by an
intent-scoped rule.

## Locked constraints (from `.safe/planning/index.md` — read it in full)
- **Wave 0 is orchestrator-owned, not yours:** `.safe` hygiene, then land **#43 alone**, then rehearse
  the #38+#40 union. Do not plan those; depend on them.
- **Executable bins do not import other executable bins**; they may import side-effect-free
  `bin/lib` helpers.
- **The resolver fix is intent-aware, never blanket** (write/start never silently writes legacy;
  migrate may read legacy; read-only diagnostics may read legacy **loudly**).
- **A static undefined-symbol audit is necessary, not sufficient** — it never catches semantic drift.
- **`tracked_by:` before `fixed_by:`** — metadata must never claim a closure that has not happened.
- **Tests live with the behaviour they gate.** This repo HAS two harnesses:
  `skills/threadmill/bin/safe-selftest.mjs` (91 scenarios on baseline) and
  `skills/threadmill/bin/panel-selftest.mjs` (42 assertions). The "this repo has no test suite" claim
  in PRs #38/#39/#40 is **false** (audit §4.4) — never repeat it.
- **A harness that exports the mask proves nothing about the unset path** (§4.5). A gate for an
  env-masked defect builds its own spawn with the variable `env -u`'d out.
- `promote: ask-each-time` — nothing merges to `main` without an explicit go-ahead.

## Your job
1. **Explore your slice.** Understand what exists; reuse before inventing.
2. **Draft milestones** in the `threadmill` "For planners" shape — cite that contract, do not redefine
   it: `id`, `slug`, ≤80-word scope under a `## Scope` heading (the real scope on the **first
   non-empty line** under it — the bootstrap parser reads that line), `owns` globs disjoint **within
   your area**, `depends_on` (a DAG), one-sentence **testable** `done_when`, **≥3** `out_of_scope`
   bullets, optional `expected_coordination`, plus `cites:`. Frontmatter is **flat YAML only**
   (scalars, `- ` lists, inline `[...]`). Write each to:
   `.safe/planning/areas/confer-adapter/milestones/<id>-<slug>.md`
3. **Every product decision** — a choice that changes behaviour, picks between incompatible
   approaches, or needs the human — is **never** a block and never a ping. Write ONE decision file,
   pick a `recommended` option, set `status: to-confirm`, and **keep planning under that
   recommendation**. The user reviews in batch.
   `.safe/planning/decisions/<NNNN>-confer-adapter-<slug>.md`  (use the number range given in your charter)
4. **Sketches/inventories** a decision needs for review →
   `.safe/planning/areas/confer-adapter/artifacts/<slug>.md`
5. **Interface questions to a peer area** → a git thread, **never `--block`**:
   `AGENT_ID=plan-confer-adapter node ~/.claude/skills/threadmill/bin/safe-write.mjs --send plan-<peer> --topic <t> --message "..."`
   No answer yet → record a *recommended assumption* as a decision and keep going.

## Durability — do this for EVERY file the moment it exists
Write the file locally first, then stage it. **Note:** the record dir here is `.safe` — hardcoded on
purpose. Do **not** use the `SAFE=$(test -d .safe && echo .safe || …)` one-liner: that is the exact
defective prose resolver PR #42 reports (audit §3.6), and this run does not propagate it.

```sh
AGENT_ID=plan-confer-adapter SAFE_PUSH=0 node ~/.claude/skills/threadmill/bin/safe-write.mjs \
  --stage ".safe/planning/areas/confer-adapter/milestones/<id>-<slug>.md" \
  --edit-cmd "mkdir -p .safe/planning/areas/confer-adapter/milestones && cp \"\$CALLER_CWD/<localfile>\" .safe/planning/areas/confer-adapter/milestones/<id>-<slug>.md" \
  --message "planning(plan-confer-adapter): <what>"
```

- `SAFE_PUSH=0` is **required** — `field.yml` sets `safe.push: true` and nothing in this run is
  authorised to leave the machine yet.
- Do **not** set `SAFE_BASE`. `run.json` records a dead `base_branch` (`repair/comprehensive`) and
  safe-write refuses any `SAFE_BASE` that disagrees with it; unset, it warns and works. Fixing that
  record is wave-0 work, not yours.
- The coordination worktree is `/Users/m/projects/threadmill-worktrees/_safe` on branch
  `planning/open-pr-audit`. `--edit-cmd` runs **there**, with `$CALLER_CWD` pointing back at your cwd.

**Allowed safe-write modes: `--stage`, `--send`, `--reply`, `--inbox`. NOTHING else** — never
`--beacon`, `--run`, `--claim`, `--block`.
