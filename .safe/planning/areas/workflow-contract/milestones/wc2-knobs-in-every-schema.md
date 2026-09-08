---
id: wc2
slug: knobs-in-every-schema
area: workflow-contract
depends_on:
  - wc1
owns:
  - skills/threadmill/bin/field-config.mjs
  - skills/threadmill/bin/panel-config.mjs
  - skills/threadmill/references/field-yml-schema.md
  - skills/threadmill-parallel-planning/references/planning-safe.md
  - field.yml.example
done_when: "`field-config.mjs --schema --json` and `panel-config.mjs --schema` both list `workflow.commit_granularity` and the two record-location keys with matching type, default and enum; `field.yml.example` carries all three lines and a `safe:` block; `field-yml-schema.md` documents each of them with every prose section OUTSIDE the fenced YAML block; `planning-safe.md`'s index schema carries the granularity field #38's intake claims is stamped there; and both `panel-config.mjs --selftest` and `safe-selftest.mjs` stay green."
cites:
  - "§3.7 — `commit_granularity` appears in neither field-yml-schema.md nor field.yml.example on baseline; a knob in prose and example but no schema"
  - "§7.4 — a `field.yml` key letting a repo state its record location and coordination branch, ending the guessing for both resolvers"
  - "§4.3 — one fix for the class, not two for the instances; #42's third suggestion removes the guessing rather than annotating it"
  - "decision:1902"
  - "decision:1906"
---
## Scope
Make every knob this plan introduces exist in every surface that claims to know it: register `workflow.commit_granularity` and `plan-record-location`'s `safe.record_dir` / `safe.branch` in both config bins with matching type, default and enum; document all three in `field-yml-schema.md` with the record-location precedence ladder; add them plus the missing `safe:` block to `field.yml.example`; and give `planning-safe.md`'s index schema the granularity field #38's intake paragraph already promises.

- Relocate #38's `### Commit granularity` section out of the fenced YAML block it landed inside (it opens at line 15 and closes at 209 on that branch; every other prose section sits after the fence). Correct home: immediately after the fence, before `### Example profiles`, so the in-fence `see "Commit granularity" below` resolves to real prose.
- Registration mechanics are measured and recorded — `areas/workflow-contract/artifacts/config-schema-surface-inventory.md` §2: one SCHEMA entry in `field-config.mjs`, one `k()` call in `panel-config.mjs`, and `commit_granularity` must **not** join that bin's `BASIC` set (its selftest asserts `basic === 18` exactly, and `knobs.length` within `52..55` where 54 is today's value, so three additions need that window widened in the same commit).
- Correct `field-config.mjs`'s header comment, which claims `--set` creates an absent key under an existing parent map; measured behaviour is exit 3 even when the parent exists (decision 1902 §1-2). Fix the comment, not the behaviour.

## Out of scope
- Reconciling the pre-existing drift between the two schema surfaces — 60 knobs versus 54, nine paths in one and three in the other, five group names spelled differently, no `safe.*` knob in either. Deferred to the backlog by decision 1906; this milestone only refuses to add to it.
- Implementing `--set` auto-create for absent keys, or enum validation on `--set` (measured: `--set workflow.push totally-invalid` exits 0 today). Both are behaviour changes nothing in the audit asks for.
- Writing the resolver, the `bin/lib` extraction, the `safe-resolve.mjs --intent` surface, or the gate that asserts the precedence ladder — all `plan-record-location`'s. This milestone registers and documents the keys; it does not consume them.
- Touching this repo's live `field.yml`, or the aggregate test command that `project.stack.test` will name (`wc4`). The **generic** rule — `project.stack.test` names ONE command that runs every harness the repo ships, and a harness that cannot run must exit 2, never 1 — is written here; the runner is not.
- The three prose resolver sites and the generated `t-pp` mirror in `skills/threadmill-parallel-planning/SKILL.md` (`plan-record-location`). Only `references/planning-safe.md` under that skill is claimed here.

## Expected coordination
- `depends_on: wc1` — #38's `field-yml-schema.md` and `field.yml.example` hunks arrive with the union merge, including the misplaced section this milestone relocates; landing them twice would conflict.
- `plan-record-location`: adopts decision 1601's spelling verbatim (`safe.record_dir`, `safe.branch`) and writes 1601's precedence ladder into the schema doc. Thread sent; a different spelling at confirmation changes only the registration lines here. Their resolver is not blocked on this milestone — both bins' `--get` already answer unregistered paths.
- `plan-panel`: `panel-config.mjs` is claimed here while `panel-metrics.mjs` and `threadmill-panel.mjs` are theirs; a knob either of us adds must land in both schema surfaces. Thread sent.
