# Area brief — `workflow-contract`

**CHARTER:** Land the two prose PRs as one union, then close the gap they share with every other PR in
this run — a contract asserted in prose but absent from the surfaces that enforce it.

**PRIMARY OWNS PREFIX:** `skills/threadmill/SKILL.md`,
`skills/threadmill/references/launch-modes.md`, `skills/threadmill/references/planning-safe.md`,
`skills/threadmill/references/field-yml-schema.md` (the `workflow` block),
`skills/threadmill/bin/field-config.mjs`, `skills/threadmill/bin/panel-config.mjs`,
`field.yml.example`. Explore here first. Flag any glob OUTSIDE this prefix as a cross-area thread —
do not silently claim it.

**MILESTONE ID PREFIX:** `wc` (`wc1`, `wc2`, …).  **DECISION NUMBER RANGE:** 1900-1999.

## What this area must cover
- **#38 + #40 land TOGETHER as one union (audit §4.2).** They are the run's **only** merge conflict, in
  `skills/threadmill/SKILL.md`, on the same Regime-3 bullet, and the two edits are semantically
  orthogonal: #38 appends "at the run's `commit_granularity` — by default after EVERY file" to the
  commit mandate; #40 inserts a sentence about per-member ports. The resolution is the **union of both
  in one sentence, in one commit**. Neither PR rebases onto the other's conflict. `launch-modes.md`
  auto-merges in the same pair. Wave 0 rehearses this union; your milestone lands it.
- **#38's real gap (found in the confer, verified).** #38 adds `workflow.commit_granularity` to prose
  and to `field.yml.example` but to **neither** `bin/field-config.mjs` nor `bin/panel-config.mjs` —
  verified: it touches no config bin — even though both are the schema surfaces the panel/config
  tooling reads. It also states that `/t-pp` stamps `commit_granularity` onto the planning index, while
  `references/planning-safe.md` carries no such field and this run's own `index.md` does not have it.
  A knob that exists in prose and in the example but in no schema is exactly the drift class this run
  is repairing.
- **#40 (audit §3.8)** — verified: `launch-modes.md` contains **zero** real occurrences of `port`,
  `server`, `measure` or `browser` (the six regex hits are substrings — *reported*, *exported*,
  *reports*, *support*). Its load-bearing rule is the second one: allocating a port per member makes
  collision unlikely, but only "hash the served bytes, compare to the local build, `exit 2` on
  mismatch" makes it **loud**. Preserve the `exit 1` / `exit 2` split — *the page regressed* versus
  *nothing was learned* — because collapsing them turns "I cannot open the thing I measure" into "the
  thing I measure is broken", and a green run into evidence.
- **§7.7 — write the copy-vs-import rule.** The confer settled it: *executable bins do not import other
  executable bins, but they may import side-effect-free `bin/lib` helpers.* Today one bin imports a
  sibling (`safe-ownership.mjs` → `safe-write.mjs`, plus `bootstrap-agents.mjs`) and four carry copies
  of the same derivation, with **no written rule**. Write the rule; `plan-record-location` implements
  the lib it licenses and `plan-confer-adapter` is its main exhibit.
- **§7.8 — make discoverability concrete, not a note.** `field.yml:30` names only
  `node skills/threadmill/bin/safe-selftest.mjs` as the project `test`, so a cold agent following the
  project profile misses `panel-selftest.mjs` entirely. **Three independent agents (#38, #39, #40) each
  concluded this repo has no test suite** and each skipped a gate because of it. The fix is an
  aggregate test command that runs **both** harnesses and a `field.yml` / schema change that names it —
  not a sentence telling people to look harder.

## Known cross-area threads (open them, do not claim)
- `plan-record-location` needs a home in `field-yml-schema.md` **and** the two config bins for its new
  record-location/branch key. Those files are yours — thread the key's name and shape, then land it in
  your milestone so `references/` and the config surfaces have exactly one writer.
- `plan-panel` owns `bin/panel-metrics.mjs`; you own `bin/panel-config.mjs`. Thread any knob needing both.
- Wave 0 (the orchestrator) rehearses the #38+#40 union before you land it. Depend on it; do not redo it.

## Who you are
You are the area planner `plan-workflow-contract` in a parallel planning run on `kooropatfa/threadmill`.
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
   `.safe/planning/areas/workflow-contract/milestones/<id>-<slug>.md`
3. **Every product decision** — a choice that changes behaviour, picks between incompatible
   approaches, or needs the human — is **never** a block and never a ping. Write ONE decision file,
   pick a `recommended` option, set `status: to-confirm`, and **keep planning under that
   recommendation**. The user reviews in batch.
   `.safe/planning/decisions/<NNNN>-workflow-contract-<slug>.md`  (use the number range given in your charter)
4. **Sketches/inventories** a decision needs for review →
   `.safe/planning/areas/workflow-contract/artifacts/<slug>.md`
5. **Interface questions to a peer area** → a git thread, **never `--block`**:
   `AGENT_ID=plan-workflow-contract node ~/.claude/skills/threadmill/bin/safe-write.mjs --send plan-<peer> --topic <t> --message "..."`
   No answer yet → record a *recommended assumption* as a decision and keep going.

## Durability — do this for EVERY file the moment it exists
Write the file locally first, then stage it. **Note:** the record dir here is `.safe` — hardcoded on
purpose. Do **not** use the `SAFE=$(test -d .safe && echo .safe || …)` one-liner: that is the exact
defective prose resolver PR #42 reports (audit §3.6), and this run does not propagate it.

```sh
AGENT_ID=plan-workflow-contract SAFE_PUSH=0 node ~/.claude/skills/threadmill/bin/safe-write.mjs \
  --stage ".safe/planning/areas/workflow-contract/milestones/<id>-<slug>.md" \
  --edit-cmd "mkdir -p .safe/planning/areas/workflow-contract/milestones && cp \"\$CALLER_CWD/<localfile>\" .safe/planning/areas/workflow-contract/milestones/<id>-<slug>.md" \
  --message "planning(plan-workflow-contract): <what>"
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
