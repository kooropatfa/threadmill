---
id: 20260911-0640-an-install-removes-nothing-so-a-rename-dangles-forever
title: "An install ADDS only, so every renamed or dropped skill leaves a dangling farm entry forever — four are dead on this machine right now"
status: open
tracked_by: "unassigned — half (a) needs the operator's go-ahead; half (b) is a follow-up milestone"
type: defect
priority: medium
created: 2026-09-11T06:40:00Z
updated: 2026-09-11T06:40:00Z
origin: "run:clear-the-shelf · found by cs5's new doctor pointed READ-ONLY at the operator's real farm; predates this run"
cites: ["backlog:20260808-0700-alias-farm-repointed-to-temp-dir"]
---
# Four slash-commands are dead on this machine, and nothing would have noticed

## Repro (read-only, verified by the orchestrator independently of cs5)

```sh
for e in ~/.claude/skills/*; do t=$(readlink "$e"); [ -n "$t" ] && [ ! -e "$t" ] && echo "DANGLING $(basename $e) -> $t"; done
# DANGLING traktor                   -> /Users/m/projects/threadmill/skills/traktor
# DANGLING traktor-parallel-planning -> /Users/m/projects/threadmill/skills/traktor-parallel-planning
# DANGLING traktor-report            -> /Users/m/projects/threadmill/skills/traktor-report
# DANGLING traktor-resume            -> /Users/m/projects/threadmill/skills/traktor-resume
```

`node skills/_aliases/farm-guard.mjs --doctor ~/.claude/skills --source /Users/m/projects/threadmill`
(cs5's new doctor) exits 1 and names the same four. The canonical entries are healthy
(`threadmill`, `threadmill-resume`, `t-r`, `t-scr` … all resolve).

## Why `20260808-0700`'s fix does not cover it

That ticket's failure was a **temp-dir source**; cs5's link-time gate closes it. This one is a
**rename**: the repo dropped `skills/traktor*` in the rebrand, and an install **adds only** — it never
removes an entry whose target the repo no longer ships. So the hole is permanent and grows with every
rename or deletion, and the link-time gate can neither catch it (the source was a real checkout) nor
repair it.

It is also user-visible in a way the temp-dir case was not: `skills/threadmill/SKILL.md` still
advertises `/traktor`, `/traktor-resume`, `/traktor-report` and `/traktor-parallel-planning` as live
triggers. The documentation promises four commands that silently do nothing.

## Two halves

- **(a) This machine, one-time, needs the operator's go-ahead** — a write under `~/.claude/skills/`,
  which the hard rules put outside any agent's authority without consent. cs5's doctor prints the
  restore line; the decision "restore `traktor` vs remove all four and stop advertising them" is a
  product call about whether the pre-rebrand aliases are still supported at all.
- **(b) The durable half** — an install (or a doctor `--fix`) must reconcile: report, and on explicit
  request remove, every farm entry whose target no longer exists, distinguishing *renamed* from
  *dropped*. Pin it with a fixture farm holding one dangling entry whose source checkout is healthy —
  the case `20260808-0700`'s fixture cannot express.

## Out of scope

- Writing to the real `~/.claude/skills/` from any test (cs5's hard rule; it read only).
- cs5's link-time refusal — correct and unaffected.
- Whether the `/traktor*` aliases should exist at all (that is half (a)'s decision, not this
  ticket's).
