---
confer_id: 2026-07-10-2202-comprehensive-repair-approach
source_of_truth: "docs/superpowers/specs/2026-07-10-comprehensive-repair.md"
---
# Planning — comprehensive repair (3 live bugs + 3 PRs + ledger purge + safe architecture + comms/fill)

## STATUS
- Last updated: 2026-07-10 by planner (post-confer)
- Areas: (P2 decompose next — FROM the confer consensus)
- Decisions: 0 raised · 0 to-confirm · 0 confirmed (2 pre-locked by user, listed below)
- Next step: P2 — decompose per the confer consensus (ownership classifier for Fix B; D split
  D0/D1/D2; safe.push own knob w/ CAS-aware conflict path; scr-audit severity split; timestamp
  backlog IDs; coverage adds → C/G). Then P3 briefs + parallel planners.

> Reviewed via confer 2026-07-10-2202-comprehensive-repair-approach — see
> .safe/confer/2026-07-10-2202-comprehensive-repair-approach.md (status: consensus).

## The goal (distilled intent)

Execute the comprehensive repair defined in the anchor spec (`source_of_truth` above): fix the
three live-run bugs (§1 /clear-cwd, §2 inherited run.json, §3 isolation:worktree), absorb the
three open PRs (§4: merge #21 + verify, implement #22, merge #24), purge "ledger" for "safe"
everywhere (§5), retire heat gating from instructions (§6 — DONE inline pre-planning), audit the
safe architecture and add optional remote push + first-class backlog (§7), extend comms +
context-fill reporting with dashboard surfacing incl. the backlog list (§8), and make durable
capture a skill-level automatic contract (§9).

## Hard constraints (locked — cite spec §10; do not re-litigate)

- Base gh/main @ e0289c7; run branch `repair/comprehensive`; this worktree; fresh `.safe/`.
- The NEW meeting-controls contract is live and applies to THIS run: ready-to-build approvals
  (`.safe/approvals/<id>.json`) before Peasants start; anchored planning — every milestone cites
  spec sections (`cites:`); out-of-spec work → defer-to-backlog decision, never silently built;
  no-guess (`UNVERIFIED:` markers).
- Dev repo = live-skills source (symlinks) → repo writes need dangerouslyDisableSandbox; plain
  local commits `--no-verify` + trailers; promote to main ask-each-time.
- Selftest stays green after every integration (62/62 + S1b once #21 lands).
- agy CLI runs OUTSIDE the sandbox (binds a local port).

## Pre-locked user decisions (2026-07-02 → 2026-07-10; recorded, not re-asked)

- Fix A guard = ABORT + print `cd` (hard, report-only). (spec §1.2)
- Fix B = BOTH mechanisms: detect-on-read INHERITED + fork-time archival. (spec §2)
- Confer participants/models: codex=gpt-5.5:high, agy="Gemini 3.1 Pro (High)". (spec §10.2)
- Post-teleport plan /code-review: subsumed by the P6 finisher (/simplify → /code-review).
- No heat gating — name scale informationally, proceed. (spec §6)

## Non-goals

- Re-executing plan 1 (meeting-controls) — DONE, merged as PR #23.
- Salvaging the familyhub Peasants' work (that run's job, not this repo's).
- Any Notion/board integration (comms board stays PARKED from the meeting-controls run).
- New confer transport.

## Research AREAS (seed — final split comes FROM the P1.5 confer)

| area | charter | owns hint (primary explore prefix) | spec |
|------|---------|-------------------------------------|------|
| A scr-save | Fix A + implement #22 scr-audit gate | skills/threadmill-save/**, skills/threadmill-resume/** | §1, §4.2 |
| B safe-bins | Fix B (both mechanisms) + merge & verify #21 | skills/threadmill/bin/** | §2, §4.1 |
| C dispatch-contract | Fix C ban+pattern, merge #24, durable-capture contract | skills/threadmill/SKILL.md, references/launch-modes.md | §3, §4.3, §9 |
| D ledger-purge | "always safe" sweep, renames + all callers, machine sweep | repo-wide text + bin symlinks (coord. B via threads) | §5 |
| F safe-architecture | original-design audit, optional remote push knob, backlog contract | references/field-yml-schema.md (safe.*), safe-write push path | §7 |
| G comms+fill | dashboard chat audit→fix, fill thresholds+alerts, backlog list in panel | skills/threadmill/bin/panel/**, bin/safe-beat.mjs | §8 |

Overlaps flagged upfront: B↔D (bin renames vs bin logic — D renames, B edits logic; threads),
F↔G (backlog format F, backlog rendering G), F↔B (safe-write push path vs archival logic).

## Run mode note

Full /t-pp contract. Confer probe (2026-07-09): codex 4 models, agy 8 models — both bound ⇒
P1.5 is HARD; user pre-consented and pre-picked models (ask-once satisfied — recorded above).
In-session planners (Plan agents) return drafts as text; the orchestrator persists every file
under `.safe/planning/` (one-writer invariant holds trivially). Plain local commits.

## Decisions index
(none yet)

## Open cross-area threads
(none yet)
