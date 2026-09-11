---
id: cs13
slug: the-loose-ends-this-run-found
area: consolidation
depends_on:
  - cs12
owns:
  - skills/threadmill/SKILL.md
  - skills/threadmill/bin/lib/**
  - skills/threadmill/bin/safe-write.mjs
  - skills/threadmill/bin/safe-beat.mjs
  - skills/threadmill/bin/threadmill-panel.mjs
  - skills/threadmill/bin/panel-metrics.mjs
  - skills/threadmill/bin/panel/**
  - skills/threadmill/bin/panel-selftest.mjs
  - skills/threadmill/bin/safe-selftest.mjs
  - skills/threadmill/references/safe-protocol.md
done_when: Each of the six tickets this run filed against itself is closed with a test that is red against the pre-change code (or, for prose and comments, the repro that produced it) — the fast-lane append has one definition in bin/lib imported by all three bins that wrote it, safe-beat never writes its beacon mirror into an arbitrary cwd, the dashboard's legacy-orchestrator fallback is driven by a fixture again, threadmill/SKILL.md's status-clock summary names the fourth band, the three comments that promise an ungated fill report are corrected, and the open threads of runs archived before the opener stop reaching a booting member's triage without anyone editing a dead run's thread file — and the aggregate selftest exits 0.
cites:
  - "backlog:20260911-0900-three-copies-of-the-fast-lane-append"
  - "backlog:20260911-0915-safe-beat-writes-its-beacon-mirror-into-any-cwd"
  - "backlog:20260911-0906-the-panels-legacy-orchestrator-fallback-lost-its-only-fixture"
  - "backlog:20260911-0907-the-core-skill-names-three-alive-dot-bands"
  - "backlog:20260911-0912-three-comments-still-promise-the-ungated-fill-report"
  - "backlog:20260911-0930-open-threads-of-runs-archived-before-the-opener"
---
## Scope

Six small tickets, every one filed by a member of THIS run against something a sibling changed. None is
large; together they are the difference between "the shelf is clear" and "the shelf is clear except
for what clearing it knocked over". Read each ticket first — each carries its own repro.

- **0900 — one fast-lane append.** cs9 added a third copy of `- <text> (hash: <h>)` + its FNV-1a
  (safe-write, the panel, now panel-metrics). Extract `bin/lib/fast-lane.mjs`, import it in all three,
  behaviour-neutral — the hash must stay byte-identical, because acks on disk reference it.
- **0915 — safe-beat's beacon mirror.** It writes `.agent-beacon.local.json` into whatever directory it
  runs from; cs12's first beats from the main checkout overwrote a pre-existing gitignored mirror there.
  Resolve the mirror against the agent's own worktree (or `local_beats_dir`), never a bare cwd.
- **0906 — the dashboard's legacy fallback.** It still falls back to a `traktor` orchestrator series
  (the R5 read-both half, which STAYS), and since cs7 no fixture drives that path. Give it one.
- **0907 — the core skill's legend.** `threadmill/SKILL.md`'s status-clock summary names three bands;
  cs2 added `I`. Prose only — **no SKILL.md trigger phrase may change** (R5; S90 pins them).
- **0912 — three stale comments** (`safe-beat.mjs:~106`, safe-selftest `S61`, `S88`) still say the fill
  report fires on EVERY beat; since cs7 it fires only with an off-model signal.
- **0930 — the legacy open threads.** cs12's opener closes a predecessor's threads for every FUTURE
  opening; the 31 left open by v8–v11 (archived by hand) are not reached. **Do not edit a dead run's
  thread files** — their opener is gone and the single-writer rule does not lapse with the run. Prefer a
  READ-side rule: a booting member's triage (Phase 0 step 7, and any bin that lists threads for it)
  skips threads whose opener belongs to no agent in the current run's `agents/`; state it in
  `safe-protocol.md` beside cs12's reader norm. If that cannot be done cleanly, file the one-time sweep
  as a decision instead and say why.

## Out of scope

- Any SKILL.md trigger phrase, and `safe-beat.mjs`'s R5-true refusal message.
- `safe-protocol.md`'s *Where the safe lives* section.
- The classifier's rules (decision 1001).
- New features — this milestone only closes what this run opened.

## Expected coordination

You are the only member in flight, after cs12. Read the NOTES FOR COLLECTION of cs7, cs8, cs9, cs11 and
cs12 in the run handoff/tickets before touching their files. A finisher (the pr_gate's `/simplify` +
`/code-review`) runs after you on the whole run's diff — leave it nothing of yours to find.
