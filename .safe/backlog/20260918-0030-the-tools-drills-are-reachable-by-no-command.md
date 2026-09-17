---
id: 20260918-0030-the-tools-drills-are-reachable-by-no-command
title: "Four `tools/` harnesses exist and nothing runs them — and registering them naively makes the shipped test command permanently red, because `tools/` is deliberately not installed"
status: open
tracked_by: "unassigned"
type: defect
priority: medium
created: 2026-09-18T00:30:00Z
updated: 2026-09-18T00:30:00Z
origin: "run:traktor-zero · tz13 hit it and refused to act outside its owns; tz10, tz11 and tz12 are in the same position"
cites:
  - "README.md:271 — tools/ is deliberately NOT installed into the skill farm"
  - "skills/threadmill/bin/selftest.mjs:176 — a missing harness file becomes exit 2"
---

## The problem

Wave 5 gave each `tools/` file a real test harness. **None of them is reachable by any command.**
`skills/threadmill/bin/selftest.mjs` — THE aggregate, the thing `field.yml` names as this repo's test
— has no entry for any of them. So four harnesses, written to pin four defects, run only when someone
remembers to invoke them by hand. They will rot.

The obvious fix is an entry each. It is a trap:

- `README.md:271` states `tools/` is **deliberately not installed** into the skill farm.
- `selftest.mjs:176` turns a **missing harness file into exit 2** ("could not run").

Together: add the entries, and every user who installs this skill gets a permanently failing
`node skills/threadmill/bin/selftest.mjs`, because the files those entries point at were never
shipped to them. The aggregate's whole value is that a red result means something. This would make
red the normal state.

## Why no lane fixed it

`selftest.mjs` is in **nobody's `owns`**. Three tools lanes were live simultaneously; had each added
its own entry they would have collided on a file none of them owns. tz13 stopped and reported instead
— correctly — and tz10, tz11 and tz12 were told to do the same.

## The decision this needs (it is a runner decision, not a cleanup)

The runner needs a verdict it does not currently have: **"optional — not shipped here"**, distinct
from both `PASS` and `could not run`. A harness that is absent because it was deliberately not
installed is not a failure; a harness that is absent because someone deleted it is. Today those are
the same exit code, which is the actual defect.

Decide, in order:

1. Does `tools/` ship with the skill or not? `README.md:271` says not. If that stands, the runner
   must be able to say so without going red.
2. If it does not ship: add the optional verdict, then register the four harnesses under it, so they
   run for anyone working in this repo and are silently skipped for anyone who installed the skill.
3. If it should ship: that is a different change with its own blast radius (install surface, farm
   contract, the uninstaller), and it is not this ticket.

## What is waiting on it

`tools/agent-budget.mjs` — 77 cases. Plus whatever `tz10`, `tz11` and `tz12` produced; their reports
carry the exact invocation and pass count of each, recorded so this ticket can be executed without
rediscovering them.
