---
id: rr0
slug: read-both-substrate
depends_on:
  - rd2b
owns:
  - skills/threadmill/bin/safe-write.mjs
  - skills/threadmill/bin/safe-table.mjs
  - skills/threadmill/bin/safe-selftest.mjs
  - .gitignore
done_when: safe-selftest passes with NEW cases proving (a) a resume-smoke drill — takeover via --run --takeover succeeds against BOTH a legacy `traktor:`-only run.json fixture AND a dual-key one, with the fold writing `threadmill:` canonical plus `traktor:` alias copy in the same commit, (b) AGENT_ID=threadmill and AGENT_ID=traktor are both accepted by --run/--claim, (c) both mirror filenames (`.threadmill-run.local.json` preferred, `.traktor-run.local.json` legacy) are read and only the new one written, (d) no resolver or fallback path ever reads `.ledger.bak/` (poisoned-fixture case), and `.gitignore` covers both mirror names.
cites:
  - "confer:2026-08-06-2324-area-r-rebrand-approach — R0 dual-key transition"
  - "decision:1503-resume-compat-during-rebrand"
  - "artifact:.safe/planning/areas/rebrand/artifacts/damage-inventory.md §Structural 3,5,10"
---
## Scope
Dual-key read-both substrate in the safe bins: run.json written with `threadmill:` canonical AND `traktor:` alias copy (same values, one writer, one commit); readers prefer `threadmill:`, accept `traktor:`. `AGENT_ID` accepts both spellings everywhere `traktor` is required today. Run mirror: read both filenames, write `.threadmill-run.local.json`; gitignore both. Env: `SAFE_THREADMILL_DEAD_MIN` canonical (existing read-both chain kept). Add the resume-smoke selftest case (decision 1503 enforcement: kill → classify → CAS takeover on both fixture shapes) and the `.ledger.bak` read-isolation case. This is the FIRST area-R milestone; every later rr* keeps these cases green.

## Out of scope
- Commit-prefix and bin-name renames (rr1).
- Any prose/skill-text sweep (rr2) or field.yml/claude-md changes (rr3).
- Removing any legacy acceptance — this milestone only ADDS the new spellings (removal is rr5).
- Beat-file rename traktor.jsonl→threadmill.jsonl (rr1 owns beat identity).

## Expected coordination
Runs strictly after rd2b (area D complete; rb4/rb5 have finished their safe-write/selftest edits, so no same-file races). rr1-rr5 depend on this landing first — the dual-key window opens here.
