# Audit — comms + context-fill surface (Area G, 2026-07-11)

Read-only audit against worktree /Users/m/projects/threadmill-worktrees/comprehensive-repair.
Everything below is code-verified by reading; nothing was executed — runtime claims are marked
UNVERIFIED.

## Works end-to-end today (per the code)

- **Chat READ**: `GET /api/threads?run=` + `GET /api/thread?run=&id=` parse `.safe/threads/*.md`
  frontmatter + `## <from> @ <ts>` sections — `bin/threadmill-panel.mjs:1354-1428`.
- **Chat SEND, Layer 1**: `POST /api/messages/send` → `sendThread()` delegates to
  `safe-write --send` with `AGENT_ID=user`, `SAFE_BEATS_DIR` forwarded (fast-lane inbox +
  committed thread) — `bin/threadmill-panel.mjs:1753-1771`; `safe-write.mjs:631` (fastLaneDeliver).
- **Live render**: SSE hub watches live runs' `threads/` dirs; `thread-update` emitted per new
  section using section-COUNT tracking (rewrite-safe) — `bin/threadmill-panel.mjs:2451-2482,
  2510-2560`; consumed at `bin/panel/chat.js:679` (live bubble append), composer at `chat.js:568-590`.
- **Fill plumbing**: `safe-beat.mjs:148-156` fires `panel-metrics --report --id <id>` on EVERY
  beat (f5); `--report-fill` is a no-op alias (`safe-beat.mjs:68`). `panel-metrics.mjs` appends
  `<beats>/<id>.metrics.jsonl` + merges `beacon.metrics` (`panel-metrics.mjs:277-298`).
- **Fill render**: dashboard baton at ≥0.75 / banner at ≥0.95 (`bin/panel/dashboard.js:69-70`),
  sparkline + meter from `GET /api/agent/beats` (`bin/threadmill-panel.mjs:2180-2202`). The route
  is id-generic (works for `traktor` too) — but nothing calls it for the orchestrator.
- **Save baton delivery**: `/api/compact` per-peasant thread + fleet `--broadcast-save`
  (`bin/threadmill-panel.mjs:1815-1898`).

## Broken / missing (the §8 + §2-panel delta)

1. **`ledgerWorktreeExists` probes ONLY `<repo>-worktrees/_ledger`, never `_safe`**
   (`bin/threadmill-panel.mjs:1707`; the record-dir read-both at :1701-1702 does not fix the
   worktree BASENAME). A `_safe`-model run falls through to Layer-2 `directWriteThread`
   (:1717-1751): the thread is written UNCOMMITTED into `run.safe_path` and **no fast-lane
   inbox line is delivered** — the peasant's ≤60s inbox glance (peasant-comms.md:49-51) never
   fires; only its fold-cadence thread triage might see it, and only if it reads the same dir.
2. **Fill values are all zero in practice**: with no `--fill` and no `CONTEXT_FILL` /
   `CONTEXT_TOKENS_USED`+`CONTEXT_WINDOW` env, `estimateFill` returns `{fill: 0, estimated: true}`
   (`panel-metrics.mjs:207-213`); the every-beat auto-report passes no `--fill`
   (`safe-beat.mjs:153-155`). Result: series grow but stay flat at 0 — thresholds NEVER fire, and
   the dashboard renders a confident "0%" instead of "unknown". UNVERIFIED: whether any harness
   in current use exposes the env pair.
3. **No orchestrator fill path**: peasant-comms.md:232 has the Threadmill append its wakeup beat
   to `traktor.jsonl` but does not say VIA `safe-beat.mjs` (which would auto-fire the metrics
   report for id=traktor); no dashboard surface renders orchestrator fill (agent rows come from
   `agents/*.json`; traktor has none). Spec §8.2 requires "Peasants AND the orchestrator".
4. **Stale `--report-fill` instructions** (§8.2 purge): `references/peasant-comms.md:54-58`
   still instructs passing the flag; `docs/demo/2026-06-27-traktor-full-demo-prompt.md:58,106`;
   selftest S61 name/comment (`bin/safe-selftest.mjs:997-1003` — Area B's file, thread not edit).
5. **No backlog surface** (§8.3): no `/api/backlog` route (route table
   `bin/threadmill-panel.mjs:2593-2618`), no panel module; only an incidental comment (:1822).
   `.safe/backlog/` did not exist yet in this run when audited.
6. **No INHERITED classification in the panel** (§2 panel-side): discovery re-keys `_safe`
   records to feature worktrees (`bin/threadmill-panel.mjs:368-394`) and `resolveBase` reads
   `run.json.base_branch` (:543-595), but no route compares base_branch to the record worktree's
   checked-out branch, and `computeRunsList` counts (:1091-1108) include ghost agents.
7. **No HTTP-level chat e2e test**: `safe-selftest.mjs` touches the panel only via
   `--print-runs` (:1028, :1636).
8. **Panel restart requirement**: static assets are read from disk per request
   (`threadmill-panel.mjs:692-711`) but the SERVER code is loaded at process start, and user
   installs are file-COPIES (`docs/handoffs/2026-07-01-confer-plan-panel.md:34`) — every
   server-side milestone must restart the panel to verify.

## Structural note driving the milestone split

`bin/threadmill-panel.mjs` and `bin/panel/dashboard.js` are single files; owns globs cannot split
one file. Therefore: ALL server-route work → rg1; ALL dashboard-render work → rg2; docs/reporting
contract → rg3; the backlog UI is a self-contained NEW tab module → rg4. This matches the server's
own architecture note ("defines the COMPLETE /api/* route table up front so no downstream tab
ever edits this bin", `threadmill-panel.mjs:12`).
