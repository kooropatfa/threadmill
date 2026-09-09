# Area brief — `record-location`

**CHARTER:** Make "where is this repo's record, and which branch holds it" a *declared, verified*
answer instead of a guess — and land #41, whose deterministic failure is the same question asked at
the branch level.

**PRIMARY OWNS PREFIX:** `skills/threadmill/bin/safe-write.mjs`,
`skills/threadmill/bin/bootstrap-agents.mjs`, `skills/threadmill/bin/lib/**`,
`skills/threadmill/bin/safe-resolve.mjs` (new), `skills/threadmill-parallel-planning/SKILL.md`,
`skills/threadmill/references/field-yml-schema.md`, `skills/threadmill/references/safe-protocol.md`.
Explore here first. Flag any glob OUTSIDE this prefix as a cross-area thread — do not silently claim it.

**MILESTONE ID PREFIX:** `rl` (`rl1`, `rl2`, …).  **DECISION NUMBER RANGE:** 1600-1699.

## What this area must cover
- **#41 (audit §3.2)** — land it. A ref-name collision is deterministic and must not be reported as a
  race. Verified complete in code (all four hardcoded branch-name sites in `safe-write.mjs`), so this
  is a landing + follow-through, not a re-implementation.
- **§7.1 / §3.5 — the bin resolver.** `bootstrap-agents.mjs:63` returns `.ledger` silently, exit 0, no
  migrate hint, while its own comment claims it "Mirrors safe-write.mjs's resolveSafeDir" — and
  `safe-write.mjs` hard-errors. #36's report is accurate; **#36 itself is being closed as superseded
  (it filed a bug report under `docs/handoffs/`, which `references/handoffs.md:1` defines as the resume
  contract and line 226 makes a boot-time scan target), so its content is yours to carry.**
- **§7.2 / §3.6 — the prose resolver.** `SAFE=$(test -d .safe && echo .safe || (test -d .ledger && …))`
  at three sites in `skills/threadmill-parallel-planning/SKILL.md` (253, 289, 356) plus the generated
  `skills/t-pp/SKILL.md` mirror. Two compounding defects: resolution is **branch-local** and never says
  so, and the fallback is **silent**. Mirrors are generated — regenerate with
  `skills/_aliases/generate-aliases.mjs`, never hand-edit.
- **§7.4 + the confer — one mechanism, not two.** A declared `field.yml` record-location/branch key,
  consulted **first**; probing only when absent; hard error on the half-migrated shape. Plus the
  **inert `bin/lib` resolver + `safe-resolve.mjs --intent write|read|migrate --json`** CLI surface that
  skill prose calls instead of embedding the one-liner.
- **The override precedence is gated, not described.** env/CLI **above** the declaration **above**
  probing, so emergency recovery and hermetic tests have a legal path. #41's `SAFE_BRANCH` survives as
  the env tier rather than being replaced by the declaration.
- **Intent-scoped behavioural gates.** Audit §7.3's blanket version is **superseded**: verified that
  `safe-ownership.mjs`, `safe-table.mjs`, `scr-audit.mjs`, `safe-beat.mjs` and `panel-metrics.mjs` all
  carry intentional read-both legacy behaviour (7-10 references each). A blanket hard-error gate would
  break working diagnostics. Gate by intent.
- **§7.6 — the `SAFE_BRANCH` doc drift.** SKILL prose still hardcodes `git worktree add -B safe`.
- **The lib extraction owns the copies it leaves behind.** Its `done_when` must cover every existing
  copy of `recordedBeatsDirFor` — `safe-run.mjs`, `safe-beat.mjs`, `safe-table.mjs`, `confer.mjs` (the
  copy #43 adds) — each migrated to `bin/lib` **or** carrying a written justification for staying, so
  the temporary copy never becomes undocumented precedent.
- **#42 lands with `tracked_by:` pointing at your resolver milestone** — never `fixed_by:`. Only the
  milestone that actually merges the fix writes `fixed_by:`.

## Known cross-area threads (open them, do not claim)
- `plan-workflow-contract` owns `references/field-yml-schema.md`'s `workflow` block and the config-bin
  schema surfaces (`field-config.mjs`, `panel-config.mjs`). **Your new `field.yml` key needs a home in
  both** — thread the key's name and shape rather than editing their files.
- `plan-panel` owns `bin/threadmill-panel.mjs`. If your resolver changes what the panel reads, thread it.

## Who you are
You are the area planner `plan-record-location` in a parallel planning run on `kooropatfa/threadmill`.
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
   `.safe/planning/areas/record-location/milestones/<id>-<slug>.md`
3. **Every product decision** — a choice that changes behaviour, picks between incompatible
   approaches, or needs the human — is **never** a block and never a ping. Write ONE decision file,
   pick a `recommended` option, set `status: to-confirm`, and **keep planning under that
   recommendation**. The user reviews in batch.
   `.safe/planning/decisions/<NNNN>-record-location-<slug>.md`  (use the number range given in your charter)
4. **Sketches/inventories** a decision needs for review →
   `.safe/planning/areas/record-location/artifacts/<slug>.md`
5. **Interface questions to a peer area** → a git thread, **never `--block`**:
   `AGENT_ID=plan-record-location node ~/.claude/skills/threadmill/bin/safe-write.mjs --send plan-<peer> --topic <t> --message "..."`
   No answer yet → record a *recommended assumption* as a decision and keep going.

## Durability — do this for EVERY file the moment it exists
Write the file locally first, then stage it. **Note:** the record dir here is `.safe` — hardcoded on
purpose. Do **not** use the `SAFE=$(test -d .safe && echo .safe || …)` one-liner: that is the exact
defective prose resolver PR #42 reports (audit §3.6), and this run does not propagate it.

```sh
AGENT_ID=plan-record-location SAFE_PUSH=0 node ~/.claude/skills/threadmill/bin/safe-write.mjs \
  --stage ".safe/planning/areas/record-location/milestones/<id>-<slug>.md" \
  --edit-cmd "mkdir -p .safe/planning/areas/record-location/milestones && cp \"\$CALLER_CWD/<localfile>\" .safe/planning/areas/record-location/milestones/<id>-<slug>.md" \
  --message "planning(plan-record-location): <what>"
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
