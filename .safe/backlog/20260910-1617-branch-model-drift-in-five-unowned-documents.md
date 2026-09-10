---
id: 20260910-1617-branch-model-drift-in-five-unowned-documents
title: The safe's branch model is still stated as "the default branch" in five documents no milestone owns
status: open
type: defect
origin: "run:finish-the-class · milestone:fc6-one-branch-model-for-the-safe · backlog:20260807-2245-safe-branch-model-doc-drift (its unowned remainder) · rfc:docs/rfcs/2026-07-11-safe-architecture-assessment.md §3.2 / §7 rec. 3"
priority: medium
created: 2026-09-10T16:17:00Z
updated: 2026-09-10T16:17:00Z
cites: ["decision:1304", "decision:1503", "decision:1601", "§3.2"]
---
# The safe's branch model is still stated as "the default branch" in five documents no milestone owns

## Context

`fc6` settled ONE branch model across the two files it owns — `references/safe-protocol.md` (new
canonical section *Where the safe lives*, commit `0dba041`) and `skills/threadmill/SKILL.md:248`
(commit `6f46ed0`): the record is committed on the run's **coordination branch** (`SAFE_BRANCH` →
`field.yml safe.branch` → `safe`, decision 1601's ladder), forked off the **run's base branch**
(`SAFE_BASE` → `run.json.base_branch` → refuse — never the remote default; decision 1503), with the
never-pushed local `safe` branch described as the DEFAULT rather than the invariant (`safe.push`,
decision 1302; canonical paragraph: `docs/rfcs/2026-07-11-safe-push-design.md` → "Canonical branch
model", decision 1304).

Ticket `20260807-2245-safe-branch-model-doc-drift` scoped the doc-side fix to `README.md`,
`docs/feature-catalog.md`, `safe-protocol.md` and `SKILL.md`. `README.md` is clean and the two
skill files are now done, so that ticket's remainder is `docs/feature-catalog.md` — plus four more
documents the §3.2 catalogue never enumerated. None of them is in any `owns` of run
`finish-the-class` (`fc5` owns `peasant-comms.md` + `launch-modes.md`, threaded separately as
`2026-09-10-1616-fc6-asks-fc5-branch-model-wording`; `field-yml-schema.md` was `wc2`'s in the
previous run and already documents `safe.dir`/`safe.branch`/`safe.push` correctly in its `safe:`
section — only two of its prose lines drifted).

## Repro

At commit `6f46ed0` on `fc6/one-branch-model-for-the-safe`:

```sh
rg -n 'default branch' docs/feature-catalog.md \
   skills/threadmill/references/handoffs.md \
   skills/threadmill/references/confer-protocol.md \
   skills/threadmill/references/field-yml-schema.md \
   skills/threadmill/references/remediation.md \
   skills/threadmill-save/SKILL.md
```

- `docs/feature-catalog.md:46` — "`safe-write.mjs` — the single lock-guarded path for ALL `.safe/`
  writes on the default branch"; `:156` — "default branch, durable, material-transition cadence".
- `skills/threadmill/references/handoffs.md:48` — "safe dir: `<abs path to .safe/ on the default
  branch>`"; `:74` — "coordination is `.safe/` (default branch)"; `:78` — "the handoff lives **on
  the default branch**, written via `bin/safe-write.mjs`". All three are wrong the same way: a
  handoff written through `safe-write.mjs --stage` lands in `_safe`, i.e. on the coordination
  branch, exactly like the rest of the record.
- `skills/threadmill/references/confer-protocol.md:14` — "default branch *per turn* — exactly the
  per-minute default-branch spam the safe forbids" (the anti-pattern is real; its branch is not).
- `skills/threadmill/references/field-yml-schema.md:82` — "`multi_agent`: safe behavior. auto-on
  when `.safe/` exists on the default branch"; `:393` — "so on the default branch it is at most
  ~`safety_fold` stale".
- `skills/threadmill/references/remediation.md:37` — "minute-cadence commits landing on the default
  branch" (same anti-pattern, same wrong branch).
- `skills/threadmill-save/SKILL.md:16` — "the safe is the run record; on disk it is `.safe/` on the
  default branch".

Observable consequence, unchanged from the parent ticket: a reader who follows any of these lines
looks for the record on the repository's default branch. On this repo the live record is on the
coordination branch off `run/finish-the-class`, and `main` carries an older run's `.safe/` — so the
documented lookup finds nothing, or the wrong run.

## Proposed fix

Word-level, one sentence per document, no restatement of the model:

- Replace "on the default branch" with "on the run's coordination branch" and point at
  `references/safe-protocol.md` → *Where the safe lives* (which itself defers to decision 1304's
  canonical paragraph).
- For the two anti-pattern lines (`confer-protocol.md:14`, `remediation.md:37`) the fix is just the
  branch noun: the rule is "no per-minute commits on the record branch".
- `handoffs.md` additionally needs `:48`/`:74`/`:78` to say the handoff is committed *with* the
  record (through `_safe`), not on the default branch.
- `field-yml-schema.md:82` should read "auto-on when the record (`safe.dir`, default `.safe/`)
  exists" — the auto-detection is about the record's presence, not any branch.

## Out of scope

- Re-opening the model (locked: decisions 0101-B/0102-A + 1302/1303/1304, ladder 1601, base 1503).
- Renaming the `safe/<slug>-planning` convention — still its own open decision.
- `peasant-comms.md` / `launch-modes.md` — `fc5`'s files this wave; threaded, not ticketed.
