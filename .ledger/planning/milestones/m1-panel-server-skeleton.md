---
id: m1
slug: panel-server-skeleton
owns:
  - skills/traktor/bin/traktor-panel.mjs
depends_on: []
done_when: "node skills/traktor/bin/traktor-panel.mjs --port <p> serves the shell at /, streams a heartbeat over /api/stream (SSE), a second launch on a busy port prints the existing URL instead of starting a second server, /api/ledger returns a list of runs discovered on the machine (each with repo + agent rows; empty list when none), every declared /api/* route returns valid JSON, and it exits cleanly on SIGINT."
---

## Scope
I own the panel's HTTP+SSE server process as a MACHINE SINGLETON and the conventions every other slice plugs into. I bind localhost (default 127.0.0.1:4317, --port); when the port is busy I do NOT start a second server — I detect one is already running and just print the URL (the next client joins the existing one). I serve the shell + named assets from the sibling panel/ dir, and define the COMPLETE /api/* route table (shelling out to existing bins for data). Discovery is an AGGREGATOR: I scan the beats dir /tmp/claude/ledger/*/ (each slug = a repo with a run) plus each .ledger/, returning a list of {repo, ledger_path, beats_dir, run.json} behind a pluggable resolver (reserved for future remote/shared-repo). I broadcast SSE and tail beats/confer for ALL runs, and tolerate missing .ledger/beats with empty-but-valid responses. I own no UI and no YAML engine.

## Route table (the acceptance set — declare ALL up front so no tab ever edits this bin)
- `GET /` — the shell (served from panel/index.html)
- `GET /api/stream` — SSE; heartbeat + beat/confer events for all runs
- `GET /api/ledger` — multi-run snapshot: `[{repo, run, rows[]}]` (rows include beacon.metrics when present)
- `GET /api/confer/list` — active confers across runs
- `GET /api/confer/transcript?id=<id>` — confer .md transcript on demand
- `GET /api/config/get?path=<p>` / `POST /api/config/set {path,value}` — wraps panel-config.mjs CLI
- `GET /api/comments` / `POST /api/comments` — comment store read/write (durable on disk)
- `POST /api/messages/send {to,topic,message}` — wraps ledger-write --send/--reply --on-behalf-of user
- `GET /api/plan` — plan + decisions read (incl. confer verdict + confer-id link)
- `POST /api/compact {id}` — send the agent a `compact-when-ready` signal (wraps ledger-write --send <id> --topic compact)

## Out of scope
- The visual design, palette, tab markup, or any client-side rendering (m2 owns the shell/runtime; m4–m7 own served tab modules).
- The comment-preserving YAML reader/writer implementation (m3 owns it; I only shell out to its CLI for the config routes).
- Reimplementing ledger-table.mjs / confer.mjs / ledger-write.mjs logic — I shell out to the existing bins per run.
- Remote / multi-machine aggregation via a shared GIT repo (the resolver is pluggable for it, but MVP scans only the local machine — /tmp/claude/ledger/*).
- Producing token-usage / compaction metrics; I only pass through beacon.metrics if already present (m8 produces it).

## Expected coordination
None (Wave 1 root). I publish the /api/* route table, the multi-run /api/ledger shape (a list of {repo, run, rows[]}), the SSE event shape, and the served-asset path layout; downstream milestones open threads against me to confirm those contracts.
