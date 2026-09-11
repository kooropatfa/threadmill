---
id: cb7
slug: collection-asserts-provenance-and-closes-its-tickets
area: contract
depends_on: []
owns:
  - skills/threadmill/references/launch-modes.md
  - skills/threadmill/references/handoffs.md
done_when: `launch-modes.md`'s collection step states that a milestone whose job is to land an existing PR carries `git merge-base --is-ancestor gh/<branch> HEAD` in its own `done_when`, that a Peasant intending to REIMPLEMENT rather than merge must say so in its report before collection, and that stamping the backlog tickets a milestone closes happens in the same commit as its checklist tick — with `handoffs.md`'s STATUS contract naming an unstamped closed ticket as a resume hazard.
cites:
  - "backlog:20260910-2200-the-orchestrator-verifies-outcomes-not-provenance"
  - "PR #41 — closed as superseded rather than merged because provenance was never asserted"
  - "the tracked_by/fixed_by constraint locked by open-pr-repair and not applied to its own output"
---
## Scope

Close the two gaps the orchestrator put in the record itself. Both are contract, not code, and both were found only after `main` had moved.

- **Provenance, not just outcome.** Sixteen collections verified that the behaviour landed — greps,
  line numbers, a green aggregate — and not once that the author's commit did. For six PRs it did not
  matter because their Peasants merged. For **#41** it did: a Peasant reported *"landed"* meaning
  *reimplemented*, the author's commit never became an ancestor, GitHub could not close it as merged,
  and by the time anyone noticed the region had been rewritten `+68/-157` so a late merge would have
  reintroduced the pre-library shape. The choice between merging and reimplementing is legitimate;
  making it silently is not.
- **A backlog whose status lags the code is worse than no status.** `finish-the-class` closed ten
  tickets, merged as PR #47, and every one still read `open` afterwards because closing them was
  nobody's `done_when`. The next run triages from that file and re-plans merged work — this run
  nearly did.
- Say plainly *why*: neither gap cost correctness, both cost **truth about state**, which is the one
  thing the record exists to hold.

## Out of scope

- Any bin. This is prose.
- `references/peasant-comms.md` — `fc5` owns the clocks and it is not in this wave.
- `skills/threadmill/SKILL.md` and `references/safe-protocol.md` — `fc6` settled them.
- Building a tool that enforces either rule; state the contract, and let a later run gate it.

## Expected coordination

`cb5` is propagating the branch model into the remaining skill documents and `cb4` holds
`bin-architecture.md` — thread wording where the dispatch side and the record side must agree.
