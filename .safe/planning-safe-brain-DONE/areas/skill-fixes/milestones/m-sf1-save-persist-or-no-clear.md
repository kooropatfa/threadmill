---
id: m-sf1
slug: save-persist-or-no-clear
depends_on: []
owns:
  - skills/threadmill-save/**
---
## Scope
Fix the broken plan-mode guard in `skills/threadmill-save/SKILL.md` so a durable safe write is an
inviolable PRECONDITION of `/clear`. Replace the current two-option guard (SKILL.md:104-112) — which
falsely offers "the handoff can only go to the plan file" — with a single rule: `/t-save` always
works; in plan mode it immediately asks the user for permission to EXIT plan mode, then writes the
full handoff to `.safe/`, verifies committed (+pushed), THEN `/clear`. Cannot-persist → STOP and
escalate, never degrade, never clear. Also make Step 3 (SKILL.md:66-71) emit a full self-contained
copy-paste resume block.

## Done when
The guard's two-option block (SKILL.md:104-112) is replaced by a single "cannot persist permanently
→ do not clear, escalate" rule, no path in the skill reaches `/clear` without a confirmed durable
`.safe/` handoff, and Step 3's final output is the full copy-paste block (saved-path line + complete
`/threadmill-resume` invocation with inline resume context + "copy it, /clear, paste").

## Out of scope
- Editing `skills/threadmill-resume/**` or what `/threadmill-resume` reads (only what scr WRITES).
- Editing `skills/threadmill/SKILL.md` (that is m-sf2 / m-sf3 territory).
- Regenerating the alias mirrors (t-scr/t-save/t-s) — that is m-sf4's job after this lands; do not
  hand-edit the generated alias dirs.
- Changing the `bin/ledger-write.mjs` writer, the safe-write path, or the `.ledger/` fallback.
- Adding a `/compact` path or any non-`.safe/` "durable enough" location.

## Expected coordination
The exact replacement guard text and the copy-paste block template are pre-drafted in
`.safe/planning/areas/skill-fixes/artifacts/b1-save-guard-and-resume-block.md` — apply them verbatim
(adjusting only path/line drift). m-sf4 (alias regeneration) depends on this milestone: once the
canonical `threadmill-save/SKILL.md` body changes, `node skills/_aliases/generate-aliases.mjs` must
re-run so the t-scr/t-save/t-s mirrors carry the new text — sequence m-sf4 AFTER m-sf1.
