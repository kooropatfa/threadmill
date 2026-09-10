---
id: wc2
slug: knobs-in-every-schema
area: workflow-contract
depends_on:
  - wc1
  - rl1
  - rl4
owns:
  - skills/threadmill/bin/field-config.mjs
  - skills/threadmill/bin/panel-config.mjs
  - skills/threadmill/references/field-yml-schema.md
  - skills/threadmill-parallel-planning/references/planning-safe.md
  - field.yml.example
done_when: `field-config.mjs --schema --json` and `panel-config.mjs --schema` both list `workflow.commit_granularity`, `safe.dir` and `safe.branch` with matching type, default and enum; `field.yml.example` carries all three lines inside a `safe:` block that exists; `field-yml-schema.md` documents each with every prose section OUTSIDE the fenced YAML block; `planning-safe.md` carries the granularity field #38's intake claims is stamped on the index and no `test -d .safe` one-liner survives in it; `field-yml-schema.md`'s `default_cli` line (98 on baseline) reflects `plan-confer-adapter`'s ca4 verdict — on BLOCKED the same unproven/experimental qualifier ca3 writes into the confer docs, with `tracked_by: ca4`, instead of #37's bare `(claude | codex | agy; verified-headless)`; on PROVEN, ca4's committed proof record cited; registration in both bins is proved through `--schema` and NEVER through `--set` (measured: `panel-config.mjs --set panel.discovery_roots …` — a knob that IS in its schema — dies with "unknown path (no matching leaf line)" and exits 2, so a failing `--set` says nothing about registration); and `panel-config.mjs --selftest` plus `safe-selftest.mjs` stay green.
cites:
  - "§3.7 — `commit_granularity` appears in neither field-yml-schema.md nor field.yml.example on baseline; a knob in prose and example but no schema"
  - "§7.4 — a `field.yml` key letting a repo state its record location and coordination branch, ending the guessing for both resolvers"
  - "§4.3 — one fix for the class, not two for the instances; #42's third suggestion removes the guessing rather than annotating it (corrected by §8.1-5: three instances, not two — safe-write.mjs --inbox at :631 is the third)"
  - "§3.6 — the prose resolver `SAFE=$(test -d .safe && … || … .ledger …)` is branch-local and silent"
  - "§7.2 — that silent branch-local prose resolver is still live after #42 merges"
  - "§8.2-12 — #38's `### Commit granularity` section lands INSIDE the fenced YAML block (fence 15 → 209), so ~25 lines render as literal YAML"
  - "§8.2-13 — the two config schemas already disagree (60 vs 54 knobs, 9 paths vs 3, five group names spelled differently), neither registers any `safe.*` knob although `safe.push` is live, neither can `--set` a key whose line is absent from field.yml, and `--set workflow.push totally-invalid` exits 0"
  - "decision:1902"
  - "decision:1906"
---
## Scope
Make every knob this plan introduces exist in every surface that claims to know it: register `workflow.commit_granularity`, `safe.dir` and `safe.branch` in both config bins with matching type, default and enum; document them in `field-yml-schema.md` with the record-location precedence ladder; add them plus the missing `safe:` block to `field.yml.example`; give `planning-safe.md`'s index schema the granularity field #38's intake already promises; and replace the defective silent resolver one-liner that document carries.

- Relocate #38's `### Commit granularity` section out of the fenced YAML block it landed inside (that fence opens at line 15 and closes at 209 on #38's branch; every other prose section sits after it). Correct home: immediately after the fence, before `### Example profiles`, so the in-fence `see "Commit granularity" below` resolves to real prose.
- Registration mechanics are measured — `areas/workflow-contract/artifacts/config-schema-surface-inventory.md` §2: one SCHEMA entry in `field-config.mjs`, one `k()` call in `panel-config.mjs`, and `commit_granularity` must **not** join that bin's `BASIC` set (its selftest asserts `basic === 18` exactly, and `knobs.length` within `52..55` where 54 is today's value, so three additions need that window widened in the same commit).
- `planning-safe.md:116` carries one occurrence of `SAFE=$(test -d .safe && echo .safe || (test -d .ledger && echo .ledger || echo .safe))` — §3.6's defect, in this area's file. `plan-record-location`'s rl4 hands the replacement (a `safe-resolve.mjs --intent` call); this milestone does not invent its own.
- **This milestone is the owner of #37's `verified-headless` claim on line 98.** rl4 flagged it and does not own the file; ca3 owns the confer docs but not this one. wc2 owns `field-yml-schema.md` and runs in **wave 2** while ca4 runs in **wave 1**, so the verdict already exists when this milestone starts — no `depends_on` edge is needed and none is added (adding one would not cycle, but the wave arithmetic already orders them). Write the label once, from ca4's committed record; never both ways.
- Correct `field-config.mjs`'s header comment, which claims `--set` creates an absent key under an existing parent map; measured behaviour is exit 3 even when the parent exists (decision 1902). Fix the comment, not the behaviour.
- **`--set` is not a registration check on either bin, and the two bins do not even fail the same way.** On a key registered in both schemas but absent from `field.yml` (`project.source_of_truth`, `workflow.ready_gate`), `field-config.mjs` exits **3** and `panel-config.mjs` exits **2**; and `panel-config.mjs` fails identically on `panel.discovery_roots`, which its own `--schema` lists. `--set` only reports whether a leaf line exists in `field.yml`. So verify every registration this milestone adds through `--schema` on both bins — that is the surface the `done_when` names, and the only one that answers the question.

## Out of scope
- Reconciling the pre-existing drift between the two schema surfaces — 60 knobs versus 54, nine paths in one and three in the other, five group names spelled differently, no `safe.*` knob in either. Deferred to the backlog by decision 1906; this milestone only refuses to add to it.
- Implementing `--set` auto-create for absent keys, or enum validation on `--set` (measured: `--set workflow.push totally-invalid` exits 0 today). Both are behaviour changes nothing in the audit asks for.
- Writing the resolver, the `bin/lib` extraction, the `safe-resolve.mjs --intent` surface, or the gate asserting the precedence ladder — all `plan-record-location`'s. This milestone registers and documents the keys and calls their CLI from prose; it does not build either.
- The three prose resolver sites in `skills/threadmill-parallel-planning/SKILL.md` and the generated `t-pp` mirror (`plan-record-location`). Only `references/planning-safe.md` under that skill is claimed here.
- This repo's live `field.yml` and the aggregate test command `project.stack.test` will name (`wc4`). The **generic** rule — `project.stack.test` names ONE command that runs every harness the repo ships, and a harness that cannot run must exit 2, never 1 — is written here; the runner is not.

## Expected coordination
- `depends_on: wc1` — #38's `field-yml-schema.md` and `field.yml.example` hunks arrive with the union merge, including the misplaced section this milestone relocates; landing them twice would conflict.
- `plan-record-location`: `safe.dir` / `safe.branch` are settled in both directions (decision 1902 ↔ their 1601, converged in thread `field-yml-record-keys`), and their rl4 supplies both the `planning-safe.md` resolver replacement and the §7.6 wording for `field-yml-schema.md:144`. Their resolver is not blocked on this milestone — both bins' `--get` already answer unregistered paths.
- `plan-panel`: `panel-config.mjs` is claimed here while `panel-metrics.mjs` and `threadmill-panel.mjs` are theirs; any knob either area adds must land in both schema surfaces.
- `plan-confer-adapter`: decision 1801 asks for #37's `<claude|codex|agy>` adapter comment to appear in `field.yml.example` beside `multi_agent.confer.adapters`, which is this area's file — carried here as a one-word comment, no knob change. Separately, **ca4's PROVEN/BLOCKED verdict is an input to this milestone's `done_when`** for `field-yml-schema.md:98`; ca4 publishes it as soon as it is committed (their own coordination note), and wave 2 begins after wave 1 closes.
