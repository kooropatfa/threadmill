---
id: 20260911-0640-an-install-removes-nothing-so-a-rename-dangles-forever
title: "An install ADDS only, so every renamed or dropped skill leaves a dangling farm entry forever — four are dead on this machine right now"
status: fixed
tracked_by: "half (a) DONE (operator decision); half (b) -> cs11"
fixed_by: "operator decision (half a) + cs11 (half b)"
type: defect
priority: medium
created: 2026-09-11T06:40:00Z
updated: 2026-09-11T09:19:13Z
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

## Half (a) — done, 2026-09-11T07:18Z

The operator answered: **remove all four and close the rebrand.** The four dangling entries
(`traktor`, `traktor-parallel-planning`, `traktor-report`, `traktor-resume`) were removed from
`~/.claude/skills/` by the orchestrator under that explicit authorization — each verified to be a
DANGLING SYMLINK before removal, nothing else touched, no target written. The farm now reports zero
dangling entries and every canonical entry resolves (`threadmill`, `threadmill-resume`,
`threadmill-report`, `t-r`, `t-scr`, `t-pp`).

The decision has a second half the operator also asked for: **the documents must stop promising
`/traktor*`.** That is milestone `cs11` of this run, together with the installer no longer creating
the `traktor` link. Note for cs11: `safe-beat.mjs`'s new refusal message says "the trigger phrases
(/traktor-*) still work" — true when cs7 wrote it, false after this decision.

**Half (b) remains open** and is cs11's: an install must reconcile, not only add.

## Correction — the orchestrator, 2026-09-11T08:36:51Z

This ticket (and the question put to the operator) said "`skills/threadmill/SKILL.md` still advertises
`/traktor`, `/traktor-resume`, … as live triggers. The documentation promises four commands that silently
do nothing." **That conflated two different things, and the conflation was mine.** The dead entries were
SYMLINKS — mechanical shims, which the area-R consensus's R5 split says die. The `/traktor-*` strings in
SKILL.md frontmatter are TRIGGER PHRASES, which R5 keeps matchable indefinitely on purpose ("recognized,
never advertised"; S90 pins them). They were never broken: with the symlinks gone they are precisely what
still routes an old habit to the right skill. So the symlink removal stands; the trigger phrases stay;
`cs11` removes the installer line that re-creates a `traktor` shim on every install. Whether to reverse
R5 itself is a separate question put back to the operator with the correct facts.

## Resolution — operator decision (half a) + cs11 (half b), run clear-the-shelf (2026-09-11T09:19:13Z)

**Both halves closed.** Half (a): the four dead `~/.claude/skills/traktor*` shims were removed by the orchestrator on the operator's explicit decision (recorded above). Half (b): fixed by `cs11` (`3a96f8a` red, `e3c3c94`, `67f3bc1`, `726e216`), collected at `c23937b` — every install ends with a report of each farm entry pointing into the checkout under a name the checkout no longer ships, classed **renamed** (a `RENAMED` map names the successor) or **dropped**; nothing is removed without `--prune` / `-Prune`. Red-before: `farm-guard-selftest: 30/43 PASS, 13 FAIL` → 43/43; the fixture is a healthy checkout plus a farm holding a dangling renamed entry, a live old `traktor` shim and a dangling dropped entry. **And the shim that would have undone the operator's decision is gone:** `install.sh:115` / `install.ps1:102` no longer create a `traktor` link (re-verified: 0 mentions of traktor in either installer). **Under the R5 split, as corrected above:** zero SKILL.md trigger-phrase lines changed across the whole run (`git diff main -- 'skills/*/SKILL.md'`), S90 green. One residue outside the operator's decision, reported rather than touched: `~/.codex/skills/traktor` (the Codex farm's working shim, Aug 21) — the next `install.sh --codex` reports it and `--codex --prune` removes exactly that entry; that is the operator's call.
