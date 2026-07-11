---
confer_id: 2026-07-10-2202-comprehensive-repair-approach
source_of_truth: "docs/superpowers/specs/2026-07-10-comprehensive-repair.md"
---
# Planning — comprehensive repair (3 live bugs + 3 PRs + ledger purge + safe architecture + comms/fill)

## STATUS
- Last updated: 2026-07-11 by planner (P4 COMPLETE — all 6 areas persisted)
- Areas: scr-save ✅ (ra1-ra4) · safe-bins ✅ (rb1-rb5) · dispatch-contract ✅ (rc1-rc4) ·
  ledger-purge ✅ (rd0/rd1/rd2a/rd2b) · safe-architecture ✅ (rf1-rf3 + assessment) ·
  comms-fill ✅ (rg1-rg4 + audit) — 25 milestone drafts total (ra0 added 2026-07-11: absorb
  PRs #25/#26 handoff-completeness + STOP-and-document; spec §12; muzg-knowledge#16 = Brain
  capture, no repo action)
- Decisions: 17 raised · 13 to-confirm · 4 confirmed (1201-1204, by confer consensus)
- Next step: P5 batch review with the user (13 to-confirm: 0901, 1001-1003, 1101, 1301-1304,
  1401-1404) — AFTER the §12-compliant /t-scr (user-ordered sequence: absorb PRs → t-scr per the
  new completeness rules incl. PUSHING repair/comprehensive to gh → then P5→P6→P7→execution) → P6 synthesis (reconcile placeholder depends_on ids: AREA-D-d1-renames→rd1,
  AREA-F-safe-push-design→rf1; wire rd2a's depends_on to every area's final milestone; resolve
  field-yml-schema.md owns overlap rf1↔rc3 by section/ordering) → finisher → P7 bootstrap.

Key planner findings (converging, independent): HEAD safe-write.mjs still implements the OLD
remote-push model while SKILL.md:234 promises the never-pushed local `safe` branch — the matching
impl sits UNMERGED on f1/safe-write-local-branch (decision 1303); launch-modes.md:31 INSTRUCTS
the banned isolation:worktree (rc2 removes); panel chat falls to an uncommitted no-inbox fallback
under the `_safe` worktree model (rg1); fill is flat-zero so thresholds never fire (rg2/rg3/1404);
this very worktree carries an inherited `.ledger/` with 19 ghost agents (1003, live specimen).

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

## Research AREAS (FINAL — decomposed from the confer consensus, record a600899)

| area | charter (consensus-amended) | owns hint (primary explore prefix) | spec | decisions |
|------|------------------------------|-------------------------------------|------|-----------|
| A scr-save | Fix A + implement #22 w/ severity split + .safe/scr-audit.jsonl bypass log | skills/threadmill-save/**, skills/threadmill-resume/** | §1, §4.2 | 09xx |
| B safe-bins | Fix B OWNERSHIP CLASSIFIER (bootstrap-only archival; resume report-only) + merge & verify #21 + safe.push IMPLEMENTATION (per F design) | skills/threadmill/bin/{bootstrap-agents,safe-write,safe-run,safe-selftest}.mjs | §2, §4.1, §7.2 impl | 10xx |
| C dispatch-contract | Fix C ban+pattern, merge #24, durable-capture contract, approvals minimal schema, dispatch writes agents/*.json status+worktree + SAFE_BEATS_DIR | skills/threadmill/SKILL.md, references/launch-modes.md | §3, §4.3, §9, §10.3 | 11xx |
| D ledger-purge | SPLIT: D0 §11 realpath guard NOW · D1 renames early (stable names) · D2 purge+hard-error+symlinks+machine-sweep LAST; live docs only | confer.mjs entrypoint guard, references/*.md renames, repo-wide live text | §5, §11 | 12xx |
| F safe-architecture | original-design audit, safe.push DESIGN (CAS-aware conflict path, own knob), backlog contract (timestamp IDs, frontmatter, Repro-for-defects) | references/field-yml-schema.md (safe.*), docs assessment, backlog reference | §7 | 13xx |
| G comms+fill | chat audit→fix e2e, fill thresholds + orchestrator fill path, backlog list in panel, panel INHERITED filter (B's classifier), drop stale --report-fill docs | skills/threadmill/bin/panel/**, bin/safe-beat.mjs, references/peasant-comms.md | §8, §2 panel-side | 14xx |

Cross-area contracts (threads, not shared edits): B defines the ownership classifier → G applies
it in panel discovery; F designs safe.push + backlog format → B implements push path, G renders
backlog; D1 renames land EARLY → A/B/C/F/G cite new names from day one. §8.4 auto-nudge →
DEFERRED to backlog (first ticket, F writes it as the format example).

## Run mode note

Full /t-pp contract. Confer probe (2026-07-09): codex 4 models, agy 8 models — both bound ⇒
P1.5 is HARD; user pre-consented and pre-picked models (ask-once satisfied — recorded above).
In-session planners (Plan agents) return drafts as text; the orchestrator persists every file
under `.safe/planning/` (one-writer invariant holds trivially). Plain local commits.

## Decisions index
(none yet)

## Open cross-area threads
(none yet)
