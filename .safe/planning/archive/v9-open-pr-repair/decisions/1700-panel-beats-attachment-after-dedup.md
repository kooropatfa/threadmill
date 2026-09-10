---
id: 1700-panel-beats-attachment-after-dedup
area: panel
raised_by: plan-panel
created: 2026-09-09T01:00:00Z
status: confirmed
recommended: attach-to-every-row
chosen: attach-to-every-row
confirmed_by: user (batch review 2026-09-09, by recommendation)
confirmed_at: 2026-09-09T00:00:00Z
affects_milestones: [pn1-coord-record-dedup-and-run-identity]
artifact: .safe/planning/areas/panel/artifacts/run-identity-probe.md
cites: ["§3.3", "§7.5"]
options:
  - key: attach-to-every-row
    label: honour run.json local_beats_dir first, else attach the repo-keyed shared beat dir to EVERY safe row of that repo
    tradeoff: matches the precedence every other reader already uses (safe-table.mjs:130, safe-beat.mjs:79, safe-run.mjs:58, safe-write.mjs:427) and is the only option under which a live run of a multi-run repo reads live; cost is that when two runs share one tier (no local_beats_dir) an agent-id present in both is credited to both — a beat-tier limitation the panel cannot fix from the read side (decision 1704), and strictly better than one row live and N-1 falsely dead; recommended
  - key: first-match-plus-unattached-badge
    label: leave the first-match-wins attachment and render "beats unattached" on the losers
    tradeoff: honest and tiny, but the rows stay dead-looking, still fall out of needs-you/SSE/metrics, and still invite POST /api/runs/archive — which deletes the shared beat tier the live run is writing
  - key: defer
    label: ship #39 as-is; treat the liveness half as backlog
    tradeoff: #39 alone converts an invisible run into a visibly dead one (verified: row 2 reads state dead, working 0, with a beat as fresh as row 1's); a dead row is acted on, an absent row is merely missed
---
## Decision
After #39 un-collapses the rows, how does the beat tier attach to the N rows of one repo?

## Why this matters now
Verified hermetically against #39's own bin: two coordination records of one repo yield two rows, and
the second reads `state: "dead"`, `counts.working: 0`, `counts.dead: 1` — while its peasant's beat is
exactly as fresh as the surviving row's. The cause is one line, `threadmill-panel.mjs:495`:
`runs.find((r) => r.origin === "safe" && r.repo === slug && !r.beats_dir)` — first match wins, and
`seenSlugs` offers each slug exactly once, so rows 2..N keep `beats_dir: null`. A null `beats_dir` is
load-bearing: no beat credit (`:1252`, `:1090` — statuses tally *dead*), no `needs_you` (`:1419`), no
SSE watch or tail (`:2812`, `:2843`), no confer list (`:1741`), no metrics (`:2472`), no inbox
(`:2555`). The panel is also the only reader in the toolchain that never reads
`run.json.local_beats_dir` — zero occurrences in `threadmill-panel.mjs`, `panel-metrics.mjs` and
`panel-selftest.mjs`, against 4 bins that honour it. So the fix and the alignment are the same edit.

## Recommendation & assumption (planning proceeds under this)
`attach-to-every-row`. pn1 is scoped under it, and its regression asserts **both** rows read
`state: "active"` with `working: 1` off the shared tier — an assertion that goes red the moment
first-match-wins comes back.
