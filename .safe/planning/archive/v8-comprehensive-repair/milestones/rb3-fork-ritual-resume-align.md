---
id: rb3
slug: fork-ritual-resume-align
depends_on:
  - rb2
  - rd1
owns:
  - skills/threadmill/references/safe-protocol.md
done_when: The protocol reference (safe-protocol.md, post-D1 name) contains a 'Forking off a run branch' section whose copy-pasteable commands archive run.json + agents/ to the exact run-<base*>-INHERITED.json + agents-<base*>-INHERITED/ names from decision 1001 (`<base*>` sanitized per 1001 — the commands must sanitize, not paste the raw branch; mirroring precedent commits 191209f/0304636), and the thread to area A confirming the resume runbook's aligned report-only behavior (classify by the locked predicate, print the exact cd, name the archive files, never archive) is resolved.
cites:
  - "§2.2 — fork-time archival ritual documented"
  - "§2.1 — resume-side stays report-only"
  - "decision:1001"
---
## Scope
Document the fork-time archival ritual (§2.2) as a copy-pasteable section of the protocol reference (post-D1 name `safe-protocol.md`): before forking a feature branch off a run branch, archive `run.json` + `agents/` using the exact INHERITED names from decision 1001, mirroring precedent commits 191209f/0304636 (which archived `planning/`). Drive resume-side alignment through a thread to area A: resume stays report-only — same predicate as rb2, prints the exact `cd`, names the archive files, never archives.

## Out of scope
- Editing `skills/threadmill-resume/SKILL.md` directly (area A owns it — thread only; its existing branch-ownership guard already reports-and-stops, this is a wording/predicate alignment).
- The `ledger-protocol.md` → `safe-protocol.md` rename itself and the all-callers sweep (area D, rd1).
- Any bin code (rb2/rb4 own the bins).
- SKILL.md / launch-modes.md edits (area C).

## Expected coordination
Depends on rb2 (the ritual documents the exact archive naming the classifier implements — write them once, in decision 1001) and on rd1 (area D's early-rename milestone) so this section is written into the stable file name with safe-wording only, giving D2's final sweep nothing to touch here. OWNS-OVERLAP FLAG (for the sanity gate, like the rc chain's): safe-protocol.md appears in both rd1's owns (the `git mv`) and this milestone's (the new section) — deliberate, serialized by this milestone's depends_on rd1. Thread to area A per done_when — the CARRIER is ra2 (its scope now includes the 1001 wording alignment of the resume runbook's guard); thread to D noting the new section exists so the rd2a sweep treats it as already-clean.
