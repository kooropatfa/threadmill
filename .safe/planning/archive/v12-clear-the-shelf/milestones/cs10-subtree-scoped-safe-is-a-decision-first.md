---
id: cs10
slug: subtree-scoped-safe-is-a-decision-first
area: record-model
depends_on: []
owns:
  - docs/rfcs/2026-09-11-subtree-scoped-safe.md
done_when: docs/rfcs/2026-09-11-subtree-scoped-safe.md evaluates PR #27's fix 3 against the mechanisms that have landed since the ticket was filed (classifier 1001, write guard 1004, the fork-time ritual, bootstrap's archival, cs1's run opener) and against the locked stances it touches (0102-C — the own record stays tracked; "the remedy is the fork-time ritual, not a gitignore"), measures the residual leak on this repository today, and ends in ONE decision-queue entry with a recommended option and its cost — and no code is changed.
cites:
  - "backlog:20260807-2245-subtree-scoped-safe-foreign-gitignore"
  - "decision:1004"
  - "decision:1001"
  - "decision:0102"
  - "rfc:docs/rfcs/2026-07-11-safe-cross-branch-leak-write-guard.md"
---
## Scope

The ticket proposes two things: a subtree-scoped record (one run writes only under its own subtree)
and **gitignoring foreign safe subtrees on non-run branches**. The second collides with a stance the
resume runbook states as locked — *"the remedy is the fork-time ritual, not a gitignore"* — so this
milestone produces the decision, not the diff. Building against a locked stance is a product call.

- Check what actually landed since 2026-08-07: fixes 1 and 2 (rb4), the classifier, the fork ritual,
  bootstrap's archival of INHERITED records, and — this wave — cs1's sanctioned run opener.
- Measure the residual leak here: `main` carries `close-the-books`' `.safe/` right now and classifies
  it `inherited` from the main checkout. What does a reader on a fresh fork actually get wrong today?
- Weigh the options, including "close the ticket: the landed mechanisms suffice", and recommend one.

## Out of scope

- Any code or reference-doc change.
- Fixes 1 and 2 of PR #27 — shipped.
- Rewriting or deleting any already-leaked historical record (decisions 1202/1203).

## Expected coordination

Ask cs1 on a thread for the shape of its run opener before you describe it; do not wait on its
merge. The decision-queue entry goes in the RFC; the orchestrator files the human escalation at
collection.
