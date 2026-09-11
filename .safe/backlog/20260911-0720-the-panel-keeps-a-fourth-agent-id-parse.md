---
id: 20260911-0720-the-panel-keeps-a-fourth-agent-id-parse
title: "The panel's classifyOwnershipMirror keeps a fourth copy of the .agent-session.md identity parse — adopt bin/lib/session-id.mjs"
status: fixed
tracked_by: "cs12 (assigned at wave-3 dispatch — no wave-3 member owned the panel; cs9 does not)"
fixed_by: "cs12"
type: task
priority: low
created: 2026-09-11T07:40:00Z
updated: 2026-09-11T09:23:06Z
origin: "run:clear-the-shelf · found by cs8's S105-cs8 audit — the copy the wave-0 triage missed (20260911-0730 is why it was invisible)"
cites: ["backlog:20260812-0100-finisher-deferred-consolidation", "backlog:20260911-0730-a-raw-nul-byte-hides-the-panel-from-every-grep", "decision:1001"]
---
id: bk-the-panel-keeps-a-fourth-agent-id-parse
slug: the-panel-keeps-a-fourth-agent-id-parse
scope: cs8 (run clear-the-shelf) made `bin/lib/session-id.mjs` — `sessionAgentId(dir)` — the ONE
  definition of the `.agent-session.md` identity parse, adopted by safe-write (the sender),
  scr-audit (the audited agent) and lib/ownership (rule 5). The panel's in-process mirror of the 1001
  predicates still hand-writes the same regex at threadmill-panel.mjs:1381, inside a
  try/readFileSync in `classifyOwnershipMirror`. Today it is textually identical to the lib, so
  NOTHING behaves differently yet — this is the drift the consolidation ticket exists to prevent,
  left in the one file cs8 does not own.
owns:
  - skills/threadmill/bin/threadmill-panel.mjs
  - skills/threadmill/bin/safe-selftest.mjs   (only S105-cs8's EXEMPT row)
done_when: threadmill-panel.mjs resolves the session id via `sessionAgentId` from bin/lib/session-id.mjs,
  S105-cs8's EXEMPT row for the panel is deleted, and safe-selftest + panel-selftest stay green.
out_of_scope:
  - The rest of classifyOwnershipMirror's re-derivation of decision 1001 (item 6 of 20260812-0100).
  - The raw NUL byte in the same file (20260911-0730) — though fixing it first makes this one greppable.
  - Changing what the parse accepts (bare key and `- agent-id:` list item both; null when absent).

## Repro

Read the file with anything that does not do binary detection — `git grep -n 'agent-id' --
skills/threadmill/bin/threadmill-panel.mjs`, `rg -a`, or Node's `fs` — and line 1381 carries the
parse. Plain `rg`/`grep` will NOT show it (20260911-0730).

## Proposed fix

Import `sessionAgentId` from `./lib/session-id.mjs` and replace the try/readFileSync/match block with
`sessionId = sessionAgentId(run.worktree);` — the lib returns null for a missing file and for a file
without the line, the same two cases the try/catch covers today. The lib is inert at import
(safe-selftest S99 asserts every bin/lib module imports silently), so the panel's standalone start is
unaffected. Then delete the panel row from S105-cs8's `EXEMPT` map: that scenario asserts an
exempted file STILL carries the parse, so it turns red the moment this lands — by design, so the
exemption cannot outlive its reason.

## Resolution — cs12, run clear-the-shelf (2026-09-11T09:23:06Z)

Fixed by `cs12` (`8f13641`), collected at `db86954`. `classifyOwnershipMirror` imports `bin/lib/session-id.mjs`, and **`S105-cs8`'s written panel exemption was removed in the same commit** — cs8 wrote it to fail once the panel adopted the lib, and it did (red-before with the row removed first: `Found: lib/session-id.mjs, threadmill-panel.mjs`). With this, the `.agent-session.md` identity parse has ONE definition across the skill — cs8's consolidation (`20260812-0100`) is complete in fact, not only in the files grep could see.
