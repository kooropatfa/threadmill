---
id: 20260911-1352-the-panels-ownership-mirror-re-derives-1001-when-the-classifier-fails
title: "threadmill-panel's classifyOwnershipMirror still re-derives decision 1001 in ~55 lines — 20260812-0100's item 6, deferred there and closed with that ticket unfixed"
status: open
tracked_by: "unassigned"
type: defect
priority: low
created: 2026-09-11T13:51:00Z
updated: 2026-09-11T13:51:00Z
origin: "run:clear-the-shelf · cs14 /simplify (altitude agent); item 6 of backlog 20260812-0100"
cites: ["backlog:20260812-0100-finisher-deferred-consolidation", "backlog:20260911-0720-the-panel-keeps-a-fourth-agent-id-parse"]
---
id: bk-the-panels-ownership-mirror-re-derives-1001
slug: the-panels-ownership-mirror-re-derives-1001-when-the-classifier-fails
scope: When the real classifier call fails, the panel falls back to classifyOwnershipMirror, a
  hand re-derivation of decision 1001 under a module header saying nobody may re-derive it.
  20260812-0100 listed it as item 6 ("has already diverged and only fires when the bin fails — i.e.
  exactly when nobody is watching") and DEFERRED it; cs8 then closed 0100 for items 1-4 and cs12's
  0720 replaced one regex inside the mirror (the identity parse) — so the mirror itself is now
  tracked by no ticket.
owns:
  - skills/threadmill/bin/threadmill-panel.mjs (classifyOwnershipMirror and its caller)
done_when: The panel's degraded path no longer classifies by its own rules — it either answers a
  flagged-degraded `unclassified` verdict (the UI saying so) or asks lib/ownership.mjs directly — and
  panel-selftest covers the degraded path.
out_of_scope:
  - Decision 1001's rules.
  - The panel's non-degraded path (it already asks the classifier).
  - The identity parse (settled by 0720).

## Repro

`rg -n "function classifyOwnershipMirror" skills/threadmill/bin/threadmill-panel.mjs` — ~55 lines of
rules beside a header forbidding exactly that.

## Proposed fix

On classifier failure, return `{ verdict: "unclassified", degraded: true, why }` and delete the
re-derivation — which is a behaviour change on the degraded path, so a decision for the panel's
owner. The smaller alternative: import `classify` from lib/ownership.mjs (inert, cannot fail the way
a spawned bin can) and drop the fallback entirely.
