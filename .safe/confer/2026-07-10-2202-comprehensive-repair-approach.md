---
confer_id: 2026-07-10-2202-comprehensive-repair-approach
plan: .safe/planning/index.md
subject: [.safe/planning/index.md, docs/superpowers/specs/2026-07-10-comprehensive-repair.md]
participants: [planner, codex, agy]
models: { planner=claude-fable-5, codex=gpt-5.5, agy=Gemini 3.1 Pro (High) }
mode: auto
status: consensus
turns: 6
created: 2026-07-10T20:07:10Z
closed: 2026-07-10T20:52:21Z
linked_artifact: .safe/planning/index.md
---

## Decision / consensus

The comprehensive-repair approach (six areas over spec §1-§11) is approved with amendments. The
planner's original shape survived; both foreign models corrected the two riskiest mechanisms:

**Fix B (§2) uses an ownership classifier, not a branch-presence predicate.** A `.safe` record is
OWNED iff current branch == `run.json.base_branch`, OR the current branch/canonical cwd matches an
`agents/*.json` branch/worktree, OR `.agent-session.md` maps to a valid agent of that run;
otherwise INHERITED. Archival of inherited records fires ONLY in bootstrap; resume reports and
prints the `cd`, never archives; the panel additionally filters/marks inherited records at the
render layer (ghosts die in both places). The planner's initial "base_branch != any local branch"
predicate was rejected — local branch presence proves nothing about ownership (codex).

**Area D (ledger purge, §5) is split, not monolithic-last:** D0 = the §11 confer.mjs realpath
entrypoint-guard fix IMMEDIATELY (wave 0 — it breaks this run's own tooling); D1 = renames to
canonical safe-names EARLY so every other area targets stable names; D2 = final purge, `.ledger/`
hard-error fallback (+`--migrate-legacy` hint), `ledger-*.mjs` symlink removal, machine sweep LAST.
`LEDGER_*` env aliases stay silently accepted. The purge touches LIVE docs/runbooks/bins only —
historical handoffs and archives are not rewritten.

**safe.push (§7.2) is its own knob** (never overloading `workflow.push`): after each successful
local safe commit — fetch; if behind, re-run the JSON state transform against remote HEAD for CAS
mutations (beacon/run/lock/thread) and rebase plain-content stages; plain push, no force;
fail-SOFT on network (warn + retry next write) while local commit/lock failures stay hard. A
generic `pull --rebase` was rejected — it silently breaks `safe-write.mjs`'s reset-and-rerun CAS
semantics (codex, confirmed agy).

**scr-audit (§4.2) splits severity:** structural checks (handoff/resume/checklist/next_step
non-empty) are NON-forceable; heuristic checks (skeleton markers, tmp-scratch detection) accept
`--force --reason`; every bypass appends to a single `.safe/scr-audit.jsonl` (agy's single-log
over codex's per-file variant).

**Backlog (§7.3):** per-ticket files named `YYYYMMDD-HHMM-slug.md` (timestamp IDs — no central
allocator, multi-machine safe; codex), frontmatter `id/title/status/type/origin/priority/created/
updated/cites`, `Repro` mandatory only for defect tickets; the panel sorts by timestamp prefix.

## Key tradeoffs considered

- Fix B carve-out: ownership classifier → chosen over branch-presence predicate because presence
  of a local branch proves neither ownership nor safety; classifier reuses data the safe already
  has (agents/*.json, .agent-session.md).
- D sequencing: split (D0 now / D1 early / D2 last) → chosen over both "monolithic last" (permanent
  old-name churn for every other area) and "monolithic first" (blocks all areas on a text sweep).
- safe.push conflict handling: fetch + re-transform for JSON CAS, rebase only for content →
  chosen over plain `pull --rebase` (corrupts CAS mutation semantics) and over hard-fail (a run
  must never block on network).
- scr-audit escape hatch: severity split → chosen over blanket `--force` (would let agents skip
  the structural checks that ARE the point) and over no-escape (false positives would trap agents
  in bloated contexts).
- Backlog IDs: timestamp prefix → chosen over sequential NNNN (needs an allocator; multi-machine
  collision-prone).
- `.ledger/` endgame: hard error + migrate hint → chosen over silent read-both (user directive:
  ledger must be GONE; silent compat hides stragglers).

## Unresolved / deferred

- §8.4 auto-nudge (inbox ping at fill threshold) — DEFERRED to the safe backlog per anchoring
  rules; optional and easy to make noisy (codex), unless it falls out free of threshold work.
- Comms board integration stays PARKED (pre-existing; out of this run's spec).

## Provenance

Full transcript (ephemeral, off-git): /tmp/claude/safe/threadmill/confer/2026-07-10-2202-comprehensive-repair-approach.md
Turn-by-turn signal log: 2026-07-10-2202-comprehensive-repair-approach.jsonl (gone with the machine)
Flow: planner proposal (7 pressure-test points) → codex amendments (5) → agy adjudication +
additions (approvals schema gap) → planner synthesis → codex CONFIRM → agy CONFIRM → judge
CONSENSUS (all sides resolved, no open items).
