---
confer_id: 2026-09-09-0035-open-pr-repair-approach
source_of_truth: ".safe/planning/artifacts/2026-09-09-open-pr-audit.md"
---
# Planning — the eight open PRs: land them, then close what they only reported

## STATUS
- Last updated: 2026-09-09 by planner (P1.5 COMPLETE — whole-approach confer reached consensus;
  areas rebuilt from its outcome. P2 chartering next, then parallel planners.)
- Anchor: `.safe/planning/artifacts/2026-09-09-open-pr-audit.md` — every claim in all eight PRs
  reproduced against `gh/main` @ `797a3ae`. Milestones cite its § ids.
- Confer: `2026-09-09-0035-open-pr-repair-approach` — **consensus**, 5 turns, codex `gpt-5.5` at
  `xhigh`. Record: `.safe/confer/2026-09-09-0035-open-pr-repair-approach.md`. Plan is
  **review-ready**.
- Predecessor: the *comprehensive repair* plan (25 milestones, PR #35) is COMPLETE and archived at
  `.safe/planning/archive/v8-comprehensive-repair/`. This is a fresh run, not its resume.
- Areas: 4 (`record-location`, `panel`, `confer-adapter`, `workflow-contract`) + orchestrator-owned
  wave 0. Not yet chartered.

## Distilled intent
Eight PRs are open, filed by other agents from live runs in other repos. Two things are true at once
and the plan serves both:

1. **Four of them fix real, reproduced defects and one feature is dead on arrival.** They are
   mutually compatible: the seven-way integration is green (94/94 + 43/43), and the eighth is one
   trivial union edit from clean. But landing them is *not* a merge queue — see the wave-0 shape below.
2. **Two of them are reports that fix nothing, and every PR leaves something owed.** Audit §7
   enumerates nine items and the confer added three more. The valuable half of this run is closing
   those, not merging the eight.

## Locked constraints
- **Wave 0 is orchestrator-owned and ordered:** `.safe` hygiene first, then **#43 alone**, then
  rehearse the #38+#40 union. #43 is the unblock — until it lands, `confer.mjs` cannot start without
  `SAFE_BEATS_DIR` exported (§3.1), and a write path already trusted an inconsistent record.
- **#37 never lands before #43** (§3.4, §4.1), lands onto an **integration branch**, and is **not
  promoted to `main`** until one real successful `--with claude` round is recorded. Quota blocks it →
  the docs get downgraded to unproven before any promotion.
- **#38 + #40 land together**, their `SKILL.md` collision resolved as the union of both edits in one
  commit (§4.2). Neither rebases onto the other's conflict.
- **The resolver fix is intent-aware, never blanket.** Write/start paths must not silently write to a
  legacy dir; migrate mode may read legacy; read-only diagnostics may read legacy **loudly**. Audit
  §7.3's blanket gate is **superseded** — five bins depend on read-both behaviour today.
- **Executable bins do not import other executable bins; they may import side-effect-free `bin/lib`
  helpers.** This is the rule that settles §4.6, and it makes the resolver a lib plus a
  `safe-resolve.mjs --intent write|read|migrate --json` surface that prose calls instead of embedding
  `SAFE=$(test -d …)`.
- **A static undefined-symbol audit is necessary and not sufficient.** #43's S92b catches a missing
  binding, never semantic drift ("bootstrap returns `.ledger` while safe-write dies"), so the resolver
  needs a behavioural gate of its own.
- **`tracked_by:` before `fixed_by:`.** A report may carry `tracked_by:` naming the milestone that will
  fix it; only the milestone that actually merges the fix writes `fixed_by:`. Metadata must never claim
  a closure that has not happened — §4.5's failure mode moved from tests to metadata.
- **Every behaviour change is gated by a shipped harness, and tests live with the behaviour they
  gate.** This repo has two (`safe-selftest.mjs`, `panel-selftest.mjs`). The "no test suite" claim in
  #38/#39/#40 is false (§4.4) and no milestone may repeat it.
- **A harness that exports the mask proves nothing about the unset path** (§4.5). A gate for an
  env-masked defect builds its own spawn with the variable `env -u`'d out.
- Baseline is `797a3ae`; all eight branches are 0 behind it, so no freshness rebase is needed (§4.7).
- `promote: ask-each-time` (field.yml) — nothing merges to `main` without an explicit go-ahead.

## Explicit non-goals
- **Not** renaming the `safe/<slug>-planning` branch convention. #41 declined to smuggle it into a bug
  fix and that was right; it is its own decision if anyone raises it.
- **Not** migrating `hooper-api` or any other consuming repo. #42 reports a stale `.ledger/` on that
  repo's `master`; cleaning it belongs to its owners.
- **Not** reworking #43 before it lands. Its copied helper is priced instead: the lib-extraction
  milestone is accountable for every existing copy of that derivation.
- **Not** re-litigating what the audit settled by reproduction. A PR body's *reasoning* may be wrong
  (§4.4 catches three) while the defect it reports is real; the plan inherits that split.

## Areas (chartered from the confer outcome)

**Wave 0 — orchestrator-owned, not an area.** `.safe` hygiene (the dead `base_branch`, the legacy
`traktor` block, 19 of 31 inconsistent agent files, the unchecked rr5 checklist), then land #43 alone,
then rehearse the #38+#40 union. It owns no repo surface except that one conflict hunk.

| area | charter | owns hint |
|---|---|---|
| `record-location` | #41, plus the inert `bin/lib` resolver + `safe-resolve.mjs --intent`, the declared `field.yml` record-location/branch key (with `SAFE_BRANCH` as its env tier and a gated override precedence), the three prose sites + generated mirror, the `SAFE_BRANCH` doc drift, and intent-scoped behavioural gates. Absorbs #36's content; #42 lands with `tracked_by:` pointing here. | `bin/safe-write.mjs`, `bin/bootstrap-agents.mjs`, `bin/lib/**`, `bin/safe-resolve.mjs`, `skills/threadmill-parallel-planning/SKILL.md`, `references/field-yml-schema.md` |
| `panel` | #39 plus the regression proving two coordination records of one repo yield two rows, and the follow-through on #43's panel half (the ownership import). | `bin/threadmill-panel.mjs`, `bin/panel-selftest.mjs`, `bin/panel/**` |
| `confer-adapter` | #37 onto an integration branch; one real successful `--with claude` round as the promotion gate, or a docs downgrade. Carries codex's CLI-flag check as evidence. | `bin/confer.mjs`, `references/confer-protocol.md`, `skills/threadmill-confer/SKILL.md` |
| `workflow-contract` | The #38+#40 union, `commit_granularity` in `field-config.mjs` / `panel-config.mjs` and in `planning-safe.md`'s index schema, the written copy-vs-import policy, and an aggregate test command so `field.yml` names **both** harnesses. | `skills/threadmill/SKILL.md`, `references/launch-modes.md`, `references/planning-safe.md`, `bin/field-config.mjs`, `bin/panel-config.mjs`, `field.yml.example` |

Broad docs sit **behind** the code decisions, so `references/` and `SKILL.md` are not edited by two
areas on day one — the seam problem the seed decomposition had.

## Next step
P2 — write the four area briefs to `areas/<area>/brief.md`, then dispatch the parallel planners (P3).
