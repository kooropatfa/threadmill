---
id: 20260910-2210-branch-model-drift-in-the-unowned-reference-documents
title: The branch model still says "the default branch" in six reference documents no milestone owns
status: fixed
tracked_by: "cs6"
fixed_by: "cs6"
type: defect
origin: "run:close-the-books · milestone:cb5-the-branch-model-in-every-remaining-document (its unowned remainder) · backlog:20260910-1617 (fixed by cb5) · backlog:20260807-2245 (fixed by fc6) · rfc:docs/rfcs/2026-07-11-safe-architecture-assessment.md §3.2 / §7 rec. 3"
priority: medium
created: 2026-09-10T22:10:00Z
updated: 2026-09-11T06:25:36Z
cites: ["decision:1304", "decision:1503", "decision:1601", "§3.2"]
---
# The branch model still says "the default branch" in six reference documents no milestone owns

## Context

Third generation of the same remainder. `fc6` settled ONE branch model in `references/safe-protocol.md`
(canonical section *Where the safe lives*) and `skills/threadmill/SKILL.md`, and recorded the
survivors as `20260910-1617`. `cb5` then propagated the model into the four sibling SKILL.md files it
owned (plus their generated mirrors) and closed `20260910-1617`. Each pass fixes what it owns and
enumerates what it does not — this ticket exists so the enumeration outlives the closing stamp.

**`cb7` holds `handoffs.md` and `launch-modes.md` this wave** and is threaded
(`2026-09-10-2155-cb5-asks-cb7-branch-model-pointer-wording`); they are NOT in this ticket. What is
left here is what no milestone in `close-the-books` owns.

## Repro

On `cb5/the-branch-model-in-every-remaining-document` (forked from `run/close-the-books`):

```sh
rg -n 'default branch' docs/feature-catalog.md \
   skills/threadmill/references/field-yml-schema.md \
   skills/threadmill/references/remediation.md \
   skills/threadmill/references/confer-protocol.md \
   skills/threadmill/references/peasant-comms.md \
   skills/threadmill-parallel-planning/references/planning-safe.md
```

- `docs/feature-catalog.md:46` — "the single lock-guarded path for ALL `.safe/` writes on the
  default branch"; `:156` — "default branch, durable, material-transition cadence".
- `skills/threadmill/references/field-yml-schema.md:82` — "auto-on when `.safe/` exists on the
  default branch"; `:393` — "so on the default branch it is at most ~`safety_fold` stale".
- `skills/threadmill/references/remediation.md:37` — "minute-cadence commits landing on the default
  branch".
- `skills/threadmill/references/confer-protocol.md:14` — "default branch *per turn* — exactly the
  per-minute default-branch spam the safe forbids".
- `skills/threadmill/references/peasant-comms.md:131,134` — "default-branch spam", "never emulate
  the minute cadence with default-branch commits".
- `skills/threadmill-parallel-planning/references/planning-safe.md:6` — "durable git-tier state: it
  lives on the default branch"; `:371` — "every artifact is a committed git blob on the default
  branch". **These two were never in any previous ticket's repro** — `cb5` found them because its
  `owns` covered `threadmill-parallel-planning/SKILL.md` but not that skill's `references/`.

Observable consequence, unchanged across all three generations: a reader who follows any of these
lines looks for the record on the repository's default branch. This repo's live record is on a
coordination branch off `run/close-the-books`, and `main` carries an older run's `.safe/` — so the
documented lookup finds nothing, or the wrong run.

## Proposed fix

Word-level, deferring — never restating. The pointer form is settled twice over
(`2026-09-10-1616-fc6-asks-fc5`, `2026-09-10-2155-cb5-asks-cb7`):
`references/safe-protocol.md` → *Where the safe lives*.

- **Record location** (`feature-catalog.md:46,156`; `planning-safe.md:6,371`) → "on the run's
  coordination branch" + the pointer. Where the sentence is about the record DIRECTORY, say "the
  record dir (`safe.dir`, default `.safe/`)" — dir, branch and base are three separate answers.
- **Anti-pattern nouns** (`remediation.md:37`, `confer-protocol.md:14`, `peasant-comms.md:131,134`)
  → the rule is right, only the branch noun is wrong: "per-minute commits on the **record branch**".
- **`field-yml-schema.md:82`** → "auto-on when the record (`safe.dir`, default `.safe/`) exists" —
  auto-detection is about the record's presence, not any branch. `:393` → "on the coordination
  branch".
- **Durability claims** (`planning-safe.md:6`) must be qualified on the `safe.push` mirror: durable
  across sessions through local git; it reaches another machine only with the mirror ON.

## Out of scope

- Re-opening the model (locked: decisions 0101-B/0102-A + 1302/1303/1304, ladder 1601, base 1503).
- Renaming the `safe/<slug>-planning` convention — still its own open decision.
- `handoffs.md` / `launch-modes.md` — `cb7`'s this wave, threaded not ticketed.
- `skills/threadmill/SKILL.md` and `references/safe-protocol.md` — `fc6` settled both; they are the
  source these documents must defer to.

## Note for whoever takes this

Scope the `owns` by DIRECTORY, not by `SKILL.md`. `cb5`'s `owns` listed
`skills/threadmill-parallel-planning/SKILL.md` and six alias directories, which is how
`planning-safe.md` — a reference inside a skill `cb5` was otherwise fixing — reached a third
generation of this ticket unnoticed. The same omission left `t-s` and `t-save` out of `owns` while
`t-scr`, a mirror of the same canonical, was in it.

## Resolution — cs6, run clear-the-shelf (2026-09-11T06:25:36Z)

Fixed by `cs6` (10 commits, 7 files, +91/-54), collected at `f14a160`. Re-verified ON THE COLLECTED TREE: the ticket's own repro — `rg -n 'default branch'` over the six named files — returns **zero hits** (rg exit 1). Every replacement is a pointer-form deferral to `references/safe-protocol.md` → *Where the safe lives*, never a restatement; durability claims in `planning-safe.md` are qualified on the `safe.push` mirror. The directory sweep the ticket's closing note demanded was done: `skills/threadmill-parallel-planning/references/` holds exactly one file, `planning-safe.md`. cs6 also ran a widened drift sweep (`on main`, `committed to main`, `the record lives`, `single branch`) across all seven owned files: one hit, `field-yml-schema.md:162`, a comment naming the `safe:` block's KEYS — knobs, not a branch model, correct as written.
