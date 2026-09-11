---
id: 20260808-0700-alias-farm-repointed-to-temp-dir
title: "An install from a temp checkout can repoint the whole alias farm at a dir that is later deleted"
status: fixed
type: defect
priority: medium
created: 2026-08-08T07:00:00Z
updated: 2026-09-11T07:15:10Z
tracked_by: "cs5"
fixed_by: "cs5"
triaged: "2026-09-11 · run clear-the-shelf wave 0 · re-checked on main@34a850f"
triage_evidence: "Farm links are healthy TODAY (t-r/t-scr/t-pp/t-c → /Users/m/projects/threadmill/skills/*), but neither install.sh nor skills/_aliases/generate-aliases.mjs refuses an ephemeral source or reports dangling entries. Still open."
---
id: bk-alias-farm-temp-dir
slug: alias-farm-repointed-to-temp-dir
scope: An installer run from an ad-hoc temp checkout repointed all 11 SHORT alias entries in
  ~/.claude/skills at that temp dir. When the temp dir was deleted, every short slash-command
  (/t-scr /t-save /t-s /t-r /t-resume /threadmill-r /t-c /t-confer /threadmill-c /t-pp /t-report)
  was silently dead machine-wide, while the canonical entries kept working — so the breakage was
  invisible unless you happened to type a short alias.
owns:
  - skills/_aliases/generate-aliases.mjs
done_when: The installer/alias tooling cannot leave the farm pointing at a path outside a real
  checkout — either it refuses to link from a temp/ephemeral dir, or a doctor check reports
  dangling farm entries and names the restore command.
out_of_scope:
  - The alias CONTENT (generate-aliases.mjs already regenerates bodies correctly — ra4 verified).
  - The canonical entries, which were never affected.
  - Restoring the links on this machine — already done (see Resolution).
Repro: `readlink ~/.claude/skills/t-scr` pointed at
  /private/var/folders/8s/.../T/tm-pp-caffeinate/skills/t-scr, a deleted dir. `ls` on it failed.
  The name suggests an ad-hoc checkout used for the pp-caffeinate work (PR #33).
Resolution (2026-08-08, orchestrator, with the user's explicit go-ahead — this is an out-of-repo
  write): all 11 relinked to /Users/m/projects/threadmill/skills/<alias>; verified each resolves
  and serves a readable SKILL.md; zero dangling entries remain in the farm.
Provenance: found by ra4 (W3) during alias regeneration; it correctly did NOT touch the farm
  (out of repo) and reported the restore loop instead. Relevant to rr3 (farm-install-config) and
  rr4 (machine-sweep) — the durable fix belongs to one of them.

## Resolution — cs5, run clear-the-shelf (2026-09-11T07:15:10Z)

Fixed by `cs5` (`659af8c` + `dbb2c01` + `ea08fab`), collected at `b9cbe27`. Both halves the spec allowed, because both were cheap: a **link-time refusal** (`farm-guard.mjs --source`, exit 3, naming source + temporary root + the fix, run before the first `mkdir` so a refusal leaves even the farm directory untouched) and a **read-only doctor** (`--doctor`, also `install.sh --check` / `install.ps1 -Check`, exit 1 on findings, printing the restore command and never naming a temp checkout as the restore source). "Durable" = a git checkout under no temporary root, compared on the literal AND the real path. `codex/install.sh`/`.ps1` `exec` the top-level installers, so they inherit the gate with no edit. Red→green: `13/25 PASS, 12 FAIL` before the wiring (the repro installed from a temp checkout and exited 0, repointing the whole fixture farm) → `25/25`. The harness is registered in the aggregate, which now runs FIVE harnesses. **C13 pins that the real `~/.claude/skills` is untouched, and it passed in both runs** — cs5 verified the real farm only through the read-only doctor, which is how it found the four dangling entries (backlog `20260911-0640`).
