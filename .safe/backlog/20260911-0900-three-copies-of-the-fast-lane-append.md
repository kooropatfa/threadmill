---
id: 20260911-0900-three-copies-of-the-fast-lane-append
title: "The fast-lane append (`- <text> (hash: <h>)` + its FNV-1a) now lives in three bins — extract bin/lib/fast-lane.mjs"
status: fixed
fixed_by: "cs13"
type: task
priority: low
created: 2026-09-11T09:00:00Z
updated: 2026-09-11T13:28:18Z
origin: "run:clear-the-shelf · cs9 (one-nudge-per-crossing) added the third copy on purpose rather than reach into two files it does not own"
cites: ["backlog:20260711-0200-defer-auto-nudge", "backlog:20260812-0100-finisher-deferred-consolidation"]
---
id: bk-three-copies-of-the-fast-lane-append
slug: three-copies-of-the-fast-lane-append
scope: The Threadmill->Peasant fast lane is ONE wire — append `- <text> (hash: <h>)` to
  <beats_dir>/inbox-<id>.md, h = FNV-1a(`${id}:${text}:${nowISO()}`) as 8 hex, acked by
  `safe-beat.mjs <id> "<step>" --ack <h>`. It is hand-written three times: safe-write.mjs
  (lineHash + fastLaneDeliver, the --broadcast-save fan), threadmill-panel.mjs (fnv1a +
  panelFastLaneDeliver, chat + save baton) and, since cs9, panel-metrics.mjs (fnv1a +
  fastLaneDeliver, the context-fill auto-nudge). All three are textually equivalent today and each
  carries a "kept in lockstep" comment — which is the drift the consolidation ticket exists to end.
  Make bin/lib/fast-lane.mjs (inert by the S99 contract: a pure `fastLaneLine(id, text, now)` that
  returns {line, hash}, plus the one append) and adopt it at all three sites.
owns:
  - skills/threadmill/bin/lib/fast-lane.mjs   (new)
  - skills/threadmill/bin/safe-write.mjs      (lineHash / fastLaneDeliver only)
  - skills/threadmill/bin/threadmill-panel.mjs (fnv1a / panelFastLaneDeliver only)
  - skills/threadmill/bin/panel-metrics.mjs   (fnv1a / fastLaneDeliver only)
  - skills/threadmill/bin/safe-selftest.mjs   (one suffixed case)
done_when: The three bins import the line shape + hash from bin/lib/fast-lane.mjs, no bin under
  skills/threadmill/bin defines its own FNV-1a for the fast lane (a selftest case asserts it with
  `rg -a`-safe reads — threadmill-panel.mjs has carried a raw NUL byte, 20260911-0730), and
  safe-selftest (S29, S111-cs9) + panel-selftest (the baton line) stay green.
out_of_scope:
  - Changing the line shape, the hash recipe or the ack mechanics (Peasants parse and ack the shape as-is).
  - The inbox READ side (panel inboxForAgent, the agent's own poll).
  - Deduplicating the three writers' different reasons (chat, save baton, auto-nudge) — only the wire is shared.

## Proposed fix

`bin/lib/fast-lane.mjs` exporting `fastLaneHash(s)` (the FNV-1a above, byte-identical) and
`appendFastLane(dir, id, text, { now = nowISO, io = fs } = {})` returning `{ok, target, hash}` /
`{ok:false, target, error}` and never throwing (the panel-metrics contract, which is the strictest of
the three). Each site keeps its own caller-specific behaviour (safe-write returns the bare hash or
null; the panel refuses `broadcast`). Pin it with a case that reads the three bins with `fs` and
asserts none of them contains `0x811c9dc5` any more.

## Resolution — cs13, run clear-the-shelf (2026-09-11T13:28:18Z)

Fixed by `cs13` (`cfda7bd` lib, `30f130f` safe-write, `994cb4c` panel, `d6b5b76` panel-metrics), collected at `f788597`, pinned by `S119-cs13` (red with the hash constant in four files). `bin/lib/fast-lane.mjs` is the one definition of the line shape and its FNV-1a; the hash stays byte-identical to the recipe acks on disk already reference — pinned by published test vectors plus two non-ASCII lines.
