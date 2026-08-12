---
id: 1205-ledger-purge-pr28-absorption
area: ledger-purge
raised_by: planner
created: 2026-07-13T00:00:00Z
status: confirmed
recommended: absorb-as-input
chosen: absorb-as-input
confirmed_by: marek
confirmed_at: 2026-07-13T00:00:00Z
affects_milestones: [rd0-confer-realpath-guard, rd2a-final-purge-hard-error, rb5-selftest-coverage]
artifact: null
options:
  - key: absorb-as-input
    label: Merge PR #28 verbatim (doc-only handoff) and wire it as normative INPUT to rd0 (ready patch + regression spec) and rd2a (write-path inventory + acceptance criteria); no new milestones
    tradeoff: the PR's own checklist routes remediation to this run's areas D/B; both root causes are already owned by planned milestones; recommended
  - key: new-milestone
    label: Add a dedicated remediation milestone
    tradeoff: duplicates rd0/rd2a scope wholesale; violates the PR's own no-competing-changes note
  - key: defer
    label: Leave the PR open, unwired
    tradeoff: rd0/rd2a executors would miss verified evidence, a ready patch, and a file:line inventory produced for exactly their work
---
## Decision
PR #28 (`docs/ledger-eradication-handoff`, doc-only: `docs/handoffs/2026-07-12-ledger-eradication-and-silent-entrypoint-guard.md`, merge-tree CLEAN) arrived after P6 synthesis. How does this run absorb it?

## Why this matters now
The handoff's two root causes map 1:1 onto planned milestones: (1) live contracts re-break the fixed bins — `threadmill-confer/SKILL.md:69-75` mandates `export LEDGER_BEATS_DIR` (highest-precedence branch in confer.mjs:73-74 / safe-beat.mjs:42-43, silently defeating the write-new-to-safe default), `:210-227` stages into `.ledger/confer/` (creates fresh `.ledger/` in migrated repos), `threadmill/SKILL.md:234` + others still say `.ledger`, `threadmill-parallel-planning/SKILL.md:338` tail-defaults to `.ledger` — all inside rd2a's sweep scope and caught by its done_when grep (doc mandates are NOT on the 1201 allowlist — 1201 keeps env READS in code silently accepted, not doc text instructing the export); (2) the silent confer.mjs entrypoint guard (l.729) — exactly rd0, now with a verified repro, an only-confer-affected audit, a ready realpath-both-sides patch, and a symlink regression-test spec.

## Disposition (confirmed under the standing user directive of 2026-07-11: analyze + fold new PRs into the repair plan)
- Merge `pr/28` verbatim at planning time (doc-only, clean); the handoff lands as a historical doc (decision 1202: never rewritten).
- rd0 gains the cite — its executor consumes the ready patch + regression-test spec instead of re-deriving them.
- rd2a gains the cite — its executor consumes the file:line write-path inventory + acceptance criteria; the alias-mirror regeneration note is already in rd2a's scope.
- No new milestones; no scope change beyond the two cites (the work was already planned — the PR supplies evidence and specs).
- PR #28 closes at integration with "absorbed in comprehensive-repair" (same pattern as #22/#25/#26).
