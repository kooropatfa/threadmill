---
id: 20260916-2340-the-chat-sidebar-starves-when-the-machine-has-many-runs
title: "The panel's chat sidebar renders zero targets: `buildSidebar()` re-issues `/api/safe/run` into a detached wrapper before the previous 16s call resolves, and the cache only fills on resolution"
status: open
tracked_by: "unassigned"
type: defect
priority: medium
created: 2026-09-16T23:40:00Z
updated: 2026-09-16T23:40:00Z
origin: "run:traktor-zero · tz9, diagnosed live in headless Chrome while verifying the read-state migration"
cites:
  - "backlog:20260911-1356-spawns-and-reads-the-run-added-to-hot-paths — the same class: cost added to a path nobody measured"
---

## The defect, observed in a real browser

While verifying an unrelated migration, `tz9` drove the live panel in headless Chrome and found the
chat sidebar rendering **zero target rows**. The run header expanded correctly
(`aria-expanded="true"`, `.chat-run-targets` present) with **0 children**.

Diagnosed and reproducible:

- `/api/safe/run?key=…` takes **16.2 s in-browser** on a machine with **315 discovered runs**.
- The SSE-driven `buildSidebar()` rebuilds the sidebar and re-issues that fetch into a **fresh,
  detached `targetsWrap`** before the previous call resolves.
- `runTargetsCache` is populated only **on** resolution, so the render that is actually attached to
  the document is starved indefinitely.

On a machine with few runs the fetch returns before the next rebuild and nothing looks wrong. The
defect scales in with the number of records on disk — which grows monotonically, and which nothing
prunes.

## Why it is filed rather than fixed in place

It lives in `chat.js`, which `tz9` owns, but it is outside that milestone's scope and `tz9` did not
touch it. Filed with the evidence rather than folded into an unrelated lane.

## The second thing this cost

It made a verification **vacuous**. `tz9` could not confirm the on-screen unread dot, because zero
`.chat-target-new` elements were present — but zero `.chat-target` rows were present either. Nought
of nought. The lane reported that as non-evidence rather than as a pass, which is the correct call,
but the milestone's on-screen criterion is unverifiable while this bug stands.

## Fix sketch (decide in the lane)

- A render must not be able to start a fetch whose result lands in a wrapper that is already
  detached; either cancel superseded renders or key the result to the wrapper it was issued for.
- Populate the cache with the in-flight promise, not only with its resolution, so a rebuild joins the
  existing request instead of starting a new one.
- 16.2 s for one endpoint is its own question — see `20260911-1356`. A sidebar that cannot render
  until every run on the machine is scanned has the wrong dependency.
