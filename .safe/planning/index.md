---
confer_id: ""
source_of_truth: ".safe/planning/artifacts/2026-09-09-open-pr-audit.md"
---
# Planning — the eight open PRs: land them, then close what they only reported

## STATUS
- Last updated: 2026-09-09 by planner (P1 complete — intent distilled, audit doc is the anchor;
  P1.5 confer next, then decompose)
- Anchor: `.safe/planning/artifacts/2026-09-09-open-pr-audit.md` — every claim in all eight PRs
  reproduced against `gh/main` @ `797a3ae`. Milestones cite its § ids.
- Predecessor: the *comprehensive repair* plan (25 milestones, PR #35) is COMPLETE and archived at
  `.safe/planning/archive/v8-comprehensive-repair/`. This is a fresh run, not its resume.
- Confer: not yet run. `confer_id: ""` → **not review-ready**.
- Areas: seeded below (5), not yet chartered — P2 builds them *from* the confer outcome.

## Distilled intent
Eight PRs are open, filed by other agents from live runs in other repos. Two things are true at once
and the plan must serve both:

1. **Four of them fix real, reproduced defects and one feature is dead on arrival.** They are
   mutually compatible: the seven-way integration is green (94/94 + 43/43), and the eighth is one
   trivial union edit from clean. Landing them is choreography, not engineering — but the ordering is
   forced (#43 before #37, audit §4.1) and one conflict must be resolved as a union, not by a rebase
   race (§4.2).
2. **Two of them are reports that fix nothing, and every PR leaves something owed.** Audit §7
   enumerates nine items. The valuable half of this run is closing those, not merging the eight.

The run therefore has a cheap front (land eight PRs correctly) and a real back (nine owed items,
several of which are one fix for a class rather than N fixes for instances).

## Locked constraints
- **Ordering is forced.** #43 lands first and alone; #37 never lands before it (§3.4, §4.1).
- **#38 + #40 land together**, their `SKILL.md` collision resolved as the union of both edits in one
  commit (§4.2). Neither rebases onto the other's conflict.
- **Every behaviour change is gated by a shipped harness.** This repo has two
  (`safe-selftest.mjs`, `panel-selftest.mjs`); `field.yml:30` names one as `test`. The "no test suite"
  claim in #38/#39/#40 is false (§4.4) and no milestone may repeat it.
- **A harness that exports the mask proves nothing about the unset path** (§4.5). A gate for an
  env-masked defect builds its own spawn with the variable `env -u`'d out.
- **Fix the class, not the instance.** The silent legacy fallback exists in a bin resolver, a prose
  resolver and (correctly) a hard error — three implementations of one documented rule (§4.3). One
  fix, not two.
- Baseline is `797a3ae`; all eight branches are 0 behind it, so no freshness rebase is needed (§4.7).
- `promote: ask-each-time` (field.yml) — nothing merges to `main` without an explicit go-ahead.

## Explicit non-goals
- **Not** renaming the `safe/<slug>-planning` branch convention. #41 declined to smuggle it into a bug
  fix and that was right; it is its own decision if anyone raises it.
- **Not** migrating `hooper-api` or any other consuming repo. #42 reports a stale `.ledger/` on that
  repo's `master`; cleaning it belongs to its owners.
- **Not** closing any of the eight. The two report-only PRs (#36, #42) land as knowledge with their
  fixes tracked as milestones — a merged report whose fix is owed is not a closed defect.
- **Not** re-litigating what the audit already settled by reproduction. A PR body's *reasoning* may be
  wrong (§4.4 catches three) while the defect it reports is real; the audit separates the two and the
  plan inherits that split.

## Seed areas (pre-confer, subject to change in P2)
| seed | charter | owns hint |
|---|---|---|
| `land` | Land the eight in the §6 order; resolve the §4.2 union in one commit; keep #36/#42 open as tracked debt rather than closed. | merge choreography + `skills/threadmill/SKILL.md` union hunk |
| `resolver` | One hard-error legacy resolver for the whole class: the bin (§7.1), the prose × 3 sites + mirror (§7.2), and a `field.yml` key so a repo states its record location instead of being guessed at (§7.4). | `bin/bootstrap-agents.mjs`, `skills/threadmill-parallel-planning/SKILL.md`, `references/field-yml-schema.md` |
| `gates` | The tests the PRs owed: every record-dir-resolving bin exits non-zero with the migrate hint on a legacy-only repo (§7.3); two coordination records of one repo yield two panel rows (§7.5). | `bin/safe-selftest.mjs`, `bin/panel-selftest.mjs` |
| `contract` | Write the rules the PRs assumed: copy-vs-import for bin helpers (§7.7), the `SAFE_BRANCH` doc drift (§7.6), and why three cold agents concluded this repo has no tests (§7.8). | `references/*.md`, `skills/threadmill/SKILL.md` prose |
| `adapter` | Prove #37's Claude adapter happy path against a live model — its only verification was a 429 (§7.9). | `bin/confer.mjs`, `references/confer-protocol.md` |

Known cross-area collision to thread, not to silently claim: `land` and `contract` both touch
`skills/threadmill/SKILL.md`; `resolver` and `contract` both touch `references/`.

## Next step
P1.5 — the whole-approach confer (codex `gpt-5.5`, reasoning `xhigh`, per the intake answer), then
decompose **from its outcome**.
