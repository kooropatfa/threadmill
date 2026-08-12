---
id: ra4
slug: scr-runbook-wiring-alias-regen
area: scr-save
depends_on:
  - ra0
  - ra1
  - ra2
  - ra3
owns:
  - skills/threadmill-save/SKILL.md
  - skills/t-s/**
  - skills/t-scr/**
  - skills/t-save/**
  - skills/t-r/**
  - skills/t-resume/**
  - skills/threadmill-r/**
done_when: skills/threadmill-save/SKILL.md gates the "type /clear" instruction on scr-audit exit 0 (Step 1.5, severity split + bypass log documented) and mandates the Filesystem-context-first handoff shape with `cd <ABS_REPO_ROOT>` as the first line of the resume paste-block and of next_step, and re-running skills/_aliases/generate-aliases.mjs afterwards produces zero git diff.
cites:
  - "§12.3 — hard 5-point verify-before-clear gate (porcelain empty, NOT ahead of remote/push mandatory, deliverables pushed, scr-audit exit 0, epoch fence)"
  - "§12.4 — pre-write items: promised deliverables = real pushed files; per-CLI mapping; out-of-repo sources flagged"
  - "§1.1 — /t-scr writes every handoff with ## Filesystem context at the TOP + hard cd as the first instruction of next_step + siblings that MUST NOT be written"
  - "§4.2 — Step 1.5 completeness audit wired into the scr runbook; 'type /clear' printed only after exit 0"
  - "decision:0901"
---
## Scope
Wire Fix A and the audit into the scr runbook — AND distill PR #26 into it (ra0 lands its proposal doc): pre-write checklist items 5-6 (promised deliverables become real committed+PUSHED files; per-CLI action→tool mapping; out-of-repo sources flagged as needing read access) and the 'Verify before clearing' section hardened into the §12.3 five-point gate (porcelain empty; `git rev-list @{u}..HEAD` empty — PUSH mandatory; promised deliverables are pushed files, grep TODO/skeleton; scr-audit.mjs exit 0; beacon epoch fence ok; any fail → STOP, fix, re-verify), then regenerate the generated mirrors: Step 1 requires the handoff to OPEN with `## Filesystem context` (per ra1's template) and the resume paste-block and `resume.next_step` to START with the hard `cd <ABS_REPO_ROOT>`; a new Step 1.5 runs scr-audit.mjs and prints "type /clear" ONLY after exit 0, documenting the non-forceable/`--force --reason`/`.safe/scr-audit.jsonl` split; finally regenerate t-s/t-scr/t-save/t-r/t-resume/threadmill-r via `node skills/_aliases/generate-aliases.mjs` — mirrors are GENERATED, never hand-edited.

- Step 1.5 sits between the pre-write verification and the plan-mode guard's hard invariant: no path reaches /clear without audit exit 0 — the audit is the machine check behind the existing prose "Verify before clearing".
- `skills/traktor-save` and `skills/traktor-resume` are repo-internal symlinks to the canonicals — they track automatically, no regeneration or edit.

## Out of scope
- references/handoffs.md content (ra1) and the resume runbook guard (ra2)
- scr-audit.mjs internals or check semantics (ra3 — this milestone only documents and invokes them)
- alias mirrors not derived from the save/resume canonicals (t-c, t-confer, threadmill-c, t-pp, t-report — Area D's final sweep)
- editing skills/_aliases/generate-aliases.mjs itself
- ledger→safe wording purge beyond the new sections this milestone adds (Area D)

## Expected coordination
- Depends on ra0 — the PR #26 pre-write items and gate text this milestone distills come from the proposal doc ra0 materializes (read the hunks via `git show pr/26:<path>`)
- ra1's template and ra2's resume edits must land first — this milestone points the runbook at ra1's canonical shape and regenerates the resume mirrors (t-r/t-resume/threadmill-r) that carry ra2's body
- The generator rewrites ALL alias mirrors, not only the six owned dirs — commit only the owned six (`git checkout --` the rest); rd2a's final full regen is the canonical pass for the remainder
- The generator's ensureSymlink() REPOINTS ~/.claude/skills/<alias> to the RUNNING checkout (invisible to git diff!) — after regen, `readlink` the farm entries and restore any that flipped away from the main checkout (§11.4 invariant: the farm points at main until promote)
- ra3 defines the gate this milestone wires as Step 1.5; invocation path per decision 0901 (`node ~/.claude/skills/traktor/bin/scr-audit.mjs`)
- thread to ledger-purge (Area D): rd2a's final alias regen must scope its owns to the remaining alias dirs; the generator is idempotent so D's later re-run is safe
