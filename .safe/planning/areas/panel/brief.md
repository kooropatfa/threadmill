# Area brief — `panel`

**CHARTER:** Land #39 and give it the regression it was never written, then finish the ownership seam
#43 opened — so the panel tells the truth about how many runs exist and who owns them.

**PRIMARY OWNS PREFIX:** `skills/threadmill/bin/threadmill-panel.mjs`,
`skills/threadmill/bin/panel-selftest.mjs`, `skills/threadmill/bin/panel/**`,
`skills/threadmill/bin/panel-metrics.mjs`. Explore here first. Flag any glob OUTSIDE this prefix as a
cross-area thread — do not silently claim it.

**MILESTONE ID PREFIX:** `pn` (`pn1`, `pn2`, …).  **DECISION NUMBER RANGE:** 1700-1799.

## What this area must cover
- **#39 (audit §3.3)** — land it. The chain is verified line by line: `runKey` (panel:221) hashes the
  worktree path alone; `safeRunRecord` re-keys a coordination record to its feature worktree;
  `featureWorktreeForCoordRecord` (panel:357) resolves that as the **main clone** via
  `--git-common-dir`, identically for every coordination worktree of one repo; discovery dedups on the
  key (panel:472-476). N concurrent runs collapse to one row, the rest dropped with no trace. Measured
  A/B in the PR: 118 runs listed → 124, live run invisible → visible.
- **§7.5 — the missing regression.** #39 shipped none, on the false premise that this repo has no test
  suite (§4.4). `panel-selftest.mjs` already builds a `_safe` coordination worktree fixture
  (`panel-selftest.mjs:142`), so a regression asserting **two** coordination records of one repo yield
  **two** rows is buildable in that harness today. This is the area's highest-value milestone: the fix
  is one line of hashing, the proof is what makes it permanent.
- **The prose that lied.** #39 also corrects two comments claiming the feature worktree is "the main
  clone **on run.json's `base_branch`**" — `base_branch` appears nowhere in that resolver. Carry that
  correction; a comment that describes a discriminator the code never applies is why the bug read as
  intent.
- **#43's panel half, followed through.** `threadmill-panel.mjs:1157` calls `ownershipClassify(...)`
  with **no** import (verified: the import block, lines 62-68, is Node built-ins only). The call sits
  inside a `try`, so it never surfaced — the panel silently degraded to its local mirror and reported
  `ownership.source: "panel-mirror"`. #43 adds the import and a `panel-selftest` assertion that
  verdicts carry `ownership.source === "safe-ownership"`. #43 lands in wave 0; your job is what remains
  after it: is any other panel path silently degrading the same way?
- **A dedup key is a correctness surface.** Consider whether other `runKey` call sites
  (panel:456, panel:501 — both keyed on `beats_dir`) can collide in the same way, and whether the
  beats-tier rows have their own collapse. Verify before claiming either way; `UNVERIFIED:` if you
  cannot.

## Known cross-area threads (open them, do not claim)
- `plan-record-location` owns the resolver and `safe-write.mjs`. If the panel's reading of record
  locations should go through the new `safe-resolve.mjs`, thread it rather than importing across areas.
- `plan-workflow-contract` owns `bin/panel-config.mjs` as a **schema surface**. You own
  `bin/panel-metrics.mjs`; if a new knob needs both, thread the shape.

## Who you are
You are the area planner `plan-panel` in a parallel planning run on `kooropatfa/threadmill`.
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
   `.safe/planning/areas/panel/milestones/<id>-<slug>.md`
3. **Every product decision** — a choice that changes behaviour, picks between incompatible
   approaches, or needs the human — is **never** a block and never a ping. Write ONE decision file,
   pick a `recommended` option, set `status: to-confirm`, and **keep planning under that
   recommendation**. The user reviews in batch.
   `.safe/planning/decisions/<NNNN>-panel-<slug>.md`  (use the number range given in your charter)
4. **Sketches/inventories** a decision needs for review →
   `.safe/planning/areas/panel/artifacts/<slug>.md`
5. **Interface questions to a peer area** → a git thread, **never `--block`**:
   `AGENT_ID=plan-panel node ~/.claude/skills/threadmill/bin/safe-write.mjs --send plan-<peer> --topic <t> --message "..."`
   No answer yet → record a *recommended assumption* as a decision and keep going.

## Durability — do this for EVERY file the moment it exists
Write the file locally first, then stage it. **Note:** the record dir here is `.safe` — hardcoded on
purpose. Do **not** use the `SAFE=$(test -d .safe && echo .safe || …)` one-liner: that is the exact
defective prose resolver PR #42 reports (audit §3.6), and this run does not propagate it.

```sh
AGENT_ID=plan-panel SAFE_PUSH=0 node ~/.claude/skills/threadmill/bin/safe-write.mjs \
  --stage ".safe/planning/areas/panel/milestones/<id>-<slug>.md" \
  --edit-cmd "mkdir -p .safe/planning/areas/panel/milestones && cp \"\$CALLER_CWD/<localfile>\" .safe/planning/areas/panel/milestones/<id>-<slug>.md" \
  --message "planning(plan-panel): <what>"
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
