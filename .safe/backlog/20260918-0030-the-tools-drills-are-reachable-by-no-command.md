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

## CORRECTION 2026-09-18 — tz10: an "optional" verdict does NOT solve this

The fix proposed above is wrong, and the reason matters. `runHarness`
(`skills/threadmill/bin/selftest.mjs:174-178`) resolves **every entry against `BIN`**
(`skills/threadmill/bin`). A `tools/` harness would have to escape that with `../../..` to be found
at all — and README's `tools/` section states plainly that these are *operator tools, not part of the
installed skill: no installer links them*.

So in an installed copy the entry is not merely "absent and reported wrongly" — it is **permanently
unresolvable**. That is not a reporting state the runner can paper over with a third verdict. The
harness genuinely is not there, and no amount of vocabulary in the runner changes it.

**tz10's proposal, which is the better shape:** a separate runner that lives beside the tools in
`tools/`, never wired into the shipped aggregate. The installed test command then keeps meaning
exactly what it means today, and the operator tools get a gate of their own that is honest about
being an operator gate.

Also corrected: **tz10 wrote no committed drill**, so only tz11 and tz12 are in the collision
position. Its verification of `collect-milestone.sh` used deliberately uncommitted scratch fixtures —
which means **nothing currently pins that script's behaviour**, including the seven exit codes it now
produces. That gap is real and is called out here rather than left implicit.

## Also filed by tz10: `README.md:295` is stale

It documents the collector's exit codes as `0 ok · 2 conflict · 3 gate red · 4 lost`. The script now
documents and produces `0 ok · 1 cannot start · 2 conflict · 3 gate red · 4 lost · 5 code moved ·
6 write-lock busy`, all seven verified. **Assigned to tz10 in-run** (orchestrator extended its `owns`
to that line): its change made the line stale, no other live lane owns README, and a run does not ship
its own defects.

## tz12 — the requirement the runner actually lacks, and a harder reason not to ship

**"Absent" and "could not run" are not the same verdict.** A harness absent **by design** on an
installed skill is a pass-by-omission; a harness absent **unexpectedly** is exit 2. The runner cannot
tell them apart today, and that — not vocabulary — is why a naive entry goes permanently red. This
reframes the ticket: the missing thing is a distinction, not a label.

**And a reason not to ship that is specific to one file, stronger than "tools/ is not installed."**
`tools/migrate-legacy-orch-artifacts.mjs` lives outside `skills/` **precisely because it must name
the pre-rebrand orchestrator to do its job**, and `skills/` deliberately no longer recognises that
name in any read path. Installing it into the farm would put the legacy name back into the installed
surface and **partly undo tz3** — the milestone this entire run was built around. So the answer for
this file is not "tools/ happens not to ship", it is "this tool must never ship".

**Two lanes, two different conclusions from the same evidence — both recorded, neither forced:**

- **tz10:** a separate runner beside the tools in `tools/`, never wired into the shipped aggregate.
  Grounded in `runHarness` resolving against `BIN`, which makes a `tools/` entry unresolvable rather
  than merely misreported.
- **tz12:** the fixture runs in the REPO's gate, where `tools/` exists and the legacy name is
  expected, never in the installed one — which needs the absent-by-design verdict above.

They agree on the diagnosis and differ on the remedy. Whoever executes this ticket should read both
before choosing, rather than inheriting one of them by accident.

**Known conformance facts, so this can be executed without rediscovery:**

| harness | command | assertions | exit codes |
|---|---|---|---|
| `migrate-legacy-orch-artifacts.mjs` | `node tools/migrate-legacy-orch-artifacts.mjs --self-test` | 19 | 0 pass · 3 assertion fail · 2 usage |
| `agent-budget.mjs` | (see tz13's report) | 77 | usage exits 2 |
| `collect-milestone.sh` | none — fixtures deliberately uncommitted | 0 | 7 exit codes, **nothing pins them** |

Note the collision worth remembering: `2` is simultaneously a usage code for these harnesses AND the
runner's COULD-NOT-RUN verdict, so a genuinely missing file and a genuine usage error are
indistinguishable by exit code alone.
