---
id: cs14
slug: the-finisher
area: pr-gate
depends_on:
  - cs13
owns:
  - skills/**
  - docs/**
  - install.sh
  - install.ps1
  - README.md
done_when: The field.yml pr_gate has run over the whole run — `/simplify` then standard `/code-review` over `git diff main...HEAD` excluding `.safe/**` and `docs/handoffs/**` — every Critical and Important finding is fixed with an atomic commit (or rebutted in the report with its reason) and the rest filed as backlog tickets; the documents cs13's last change made stale (traktor-purge-allowlist entry 8, its survivors row and its file count; bin-architecture's table for the two new libs) are true on the collected tree; backlog 20260911-1321 is fixed and 20260911-1320 fixed or left open with a written reason; and the aggregate selftest exits 0.
cites:
  - "field.yml:workflow.pr_gate"
  - "backlog:20260911-1321-s92b-lexer-misreads-every-line-after-an-astral-character"
  - "backlog:20260911-1320-safe-run-and-a-direct-panel-metrics-report-still-key-the-mirror-on-cwd"
---
## Scope

The last member. Thirteen milestones landed on `run/clear-the-shelf`, each reviewed only by its own
author and gated by the aggregate selftest. `field.yml` makes `/simplify` + `/code-review` a requirement
before the PR is done — run them once, over the whole run, and fix what they find.

- **The gate.** `/simplify`, then `/code-review` at standard effort (NOT `ultra` — billed, user-invoked
  only), both over `git diff main...HEAD` excluding `.safe/**` and `docs/handoffs/**`. Fix every Critical
  and Important finding with its own commit and a test where behaviour changes; rebut any you disagree
  with in the report; file Minor findings as tickets rather than folding them in.
- **What cs13 left stale.** `docs/traktor-purge-allowlist.md` entry 8 and the survivors-table row still
  say the dashboard's legacy fallback has no fixture (cs13 gave it one), and the final-state count is
  now 28, not 27 — re-measure with `git grep -l -i -a traktor -- skills/`. `references/bin-architecture.md`
  has no rows for `bin/lib/fast-lane.mjs` and `bin/lib/beacon-mirror.mjs`.
- **1321** — cs13 verified a one-line fix; land it with its test. **1320** — fix if it stays small,
  otherwise leave it open with a written reason (it is the remainder of 0915).

## Out of scope

- Every SKILL.md `/traktor-*` trigger phrase (R5; S90) and `safe-beat`'s R5-true refusal message.
- `safe-protocol.md`'s *Where the safe lives* section, and the classifier's rules (decision 1001).
- Re-opening any decision this run recorded (subtree-scoped safe; the farm; the parity gate).
- `/code-review ultra`, and any push or merge — the orchestrator opens and merges the PR.

## Expected coordination

You run alone, after cs13. The whole tree is yours, so there is nobody to thread — but every file you
touch was written by a member whose collection note is in the handoff; read it before changing its
behaviour, because several of those choices were deliberate and are recorded as such.
