---
id: 20260918-0245-the-agent-status-enum-is-load-bearing-and-enforced-by-nothing
title: "`field-yml-schema.md`'s agent-status enum is declared load-bearing in both directions and enforced by NOTHING — and two of its values have no writer anywhere"
status: open
tracked_by: "unassigned"
type: defect
priority: medium
created: 2026-09-18T02:45:00Z
updated: 2026-09-18T02:45:00Z
origin: "run:traktor-zero · tz14, which corrected the document and could not write the artifact that would keep it correct"
cites:
  - "milestone:tz14 — fixed the omission; owns no code, so could not fix the cause"
  - "milestone:tz11 — the lane whose live code a reviewer called dead on the strength of the stale enum"
---

## Two defects, one root

**1. The enum is prose pretending to be a contract.** `references/field-yml-schema.md` documents the
agent-status values and is declared load-bearing in both directions — writers must use them, readers
must handle them. Nothing enforces it. The failure it caused is exactly the kind prose cannot prevent:
the enum omitted `blocked`, the live record carries `"status": "blocked"`, `threadmill-panel.mjs:1227`
reads it, and **a reviewer used the omission to argue that tz11's park-detection branch was dead
code.** The code was right and the document was wrong, and the document won the argument.

tz14 corrected the omission. It could not fix the cause: that lane owns no code.

**The durable artifact** is a selftest asserting the documented enum equals the set
`threadmill-panel`'s `scanAgents` recognises — so the next omission fails a gate instead of misleading
a reader. Until that exists, the same defect returns the next time a status is added.

**2. Two documented statuses have no writer anywhere.**

- **`dispatched`** exists only inside `ADVANCEABLE`. The dispatch stamp writes `working`.
- **`pr_open`** is counted as **LIVE by the panel**, and nothing anywhere stamps it.

tz14 documented both as **suspect rather than as contract**, and deliberately did NOT prune them —
pruning a value the panel reads as live is how this entry became wrong in the first place. That
restraint is correct and the decision is still owed:

> Wire the writer, or drop it from the panel's live branch.

Note the consequence of leaving it: **an agent that should be reporting `pr_open` and is not is
invisible as a distinct state.** It is not that the status is unused — it is that the state it names
cannot currently be observed.

## Why this is filed rather than fixed in-run

The document is corrected. What remains is code — a selftest and a writer decision — in files no live
lane owns. It is a genuine follow-up, not a defect this run introduced.

## tz11 — the watcher is already correct, and it fails SAFE. This narrows the ticket.

Checked against the park-detection work rather than assumed. `fleet-watch.mjs` names six values and
nothing else: `done`/`merged`/`abandoned` (terminal, never judged), `waiting_for_human` and
`blocked` (the park test), `idle` (skipped as never dispatched). **Everything else — including
`working`, `waiting_for_agent`, `blocked_on_lock`, `broadcasting_help`, and the two writerless values —
falls through to `judged` by default.**

That default is the safe direction, and it is worth stating as a property rather than an accident:
**an unrecognised status leaves the member a liveness question.** A new value, or a misspelled one,
can never silently exempt a member from being watched; the only way out is to appear in one of the two
explicit lists.

Two consequences that shrink this ticket:

- **`pr_open` needs no watcher change.** The panel counting it LIVE and the watcher judging it AGREE,
  which is the answer you want: a member with a PR open is still a member whose death matters.
- **If `dispatched` or `pr_open` acquire writers later, `fleet-watch.mjs` needs no edit.** The
  writer decision above is therefore about the panel and the schema, not about liveness.

So the remaining work is exactly the selftest, and tz11 supplies the sharpest argument for it: the
unenforced enum is **precisely** how a reviewer came to argue its live `blocked` branch was dead code.
It read the schema, saw no `blocked`, and concluded the branch could not run. It runs — tz8 and tz9
carry that value, with the free-text `blocked_on` the code reads. **A selftest pinning the documented
enum to what `scanAgents` actually reads would have settled that in one line instead of costing a
round of review.**
