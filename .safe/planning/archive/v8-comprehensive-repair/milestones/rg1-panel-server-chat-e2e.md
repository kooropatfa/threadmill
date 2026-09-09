---
id: rg1
slug: panel-server-chat-e2e
owns:
  - skills/threadmill/bin/threadmill-panel.mjs
  - skills/threadmill/bin/panel/chat.js
  - skills/threadmill/bin/panel-selftest.mjs
depends_on: []
done_when: `node skills/threadmill/bin/panel-selftest.mjs` SELF-HOSTS the worktree's threadmill-panel.mjs on an ephemeral `--port` (NEVER 4317 — the machine singleton there serves MAIN-checkout code and exits 0 on EADDRINUSE, silently testing stale code) and exits 0 against a fixture run, proving end-to-end: POST /api/messages/send under the `_safe` worktree model produces a committed safe-branch thread AND an inbox-<id>.md fast-lane line; a simulated agent `--reply` arrives as a `thread-update` SSE event; GET /api/backlog lists a fixture ticket sorted by filename timestamp prefix; /api/runs rows carry `inherited: true` for a fixture record whose run.json base_branch mismatches its worktree's branch; and the safe-named route alias exists (`GET /api/safe/run` serving what `/api/ledger/run` serves today — the legacy route stays as a compat alias on rd2a's allowlist; rg2 consumes the safe-named one).
cites:
  - "§8.1 — user↔Peasant chat from the dashboard, audit + fix e2e"
  - "§8.3 — backlog list served to the dashboard (API half)"
  - "§2 — panel-side inherited filter (server classification half)"
  - "§10.3 — milestones carry cites; e2e test as evidence"
  - "decision:1001"
  - "decision:1402"
---

## Scope

Own every server-side repair the §8/§2-panel delta needs, in the one file that holds the route
table. Fix the chat send path: probe the `_safe` coordination-worktree basename (today only
`_ledger`, threadmill-panel.mjs:1707) and give the Layer-2 fallback fast-lane inbox delivery
plus a loud degraded-mode signal. Add read-only `GET /api/backlog` (list `.safe/backlog/*.md`,
frontmatter passthrough, timestamp-prefix sort). Mark discovered run records OWNED/INHERITED per
Area B's classifier, exposing `inherited` + honest counts on `/api/runs`. Add the safe-named
alias `GET /api/safe/run` next to the legacy `/api/ledger/run` (compat alias — kept, allowlisted
by rd2a; new client code uses the safe name). Prove chat send →
durable thread + inbox → agent reply → live SSE render with a new HTTP-level e2e selftest.

## Out of scope

- Any rendering: dashboard alerts/badges (rg2), the backlog tab UI (rg4), chat.js visual redesign
  (only e2e-blocking chat.js fixes are in scope here).
- §8.4 auto-nudge — DEFERRED per decision 1405; Area F writes the backlog ticket.
- The ownership classifier's own implementation in bootstrap/resume (Area B owns it; this
  milestone only APPLIES the agreed rules read-only at the panel boundary).
- Editing `safe-write.mjs` / `safe-selftest.mjs` (Area B's files) — needed changes go via thread.
- Backlog ticket format definition (Area F, §7.3) — the API passes frontmatter through as-is.

## Expected coordination

- **Area B (safe-bins)**: consume the locked ownership-classifier rules from decision 1001 (the
  SINGLE normative source — including the edge rulings: detached HEAD, realpath comparison,
  unreadable run.json, sanitized archive names) adapted for an outside observer — thread
  `classifier-rules` to confirm the panel variant before implementing; the panel NEVER archives
  (render-layer ghosts only, per consensus).
- **Area F (safe-architecture)**: thread `backlog-format` to confirm filename
  `YYYYMMDD-HHMM-slug.md` + frontmatter keys before freezing the API's sort/parse assumptions.
- **Area C (dispatch-contract)**: chat e2e liveness depends on dispatch exporting
  `SAFE_BEATS_DIR` + setting `status: working` (the known peasant-visibility fix,
  docs/handoffs/2026-07-01-confer-plan-panel.md:37) — confirm via thread `beats-dir-dispatch`.
- rg2 and rg4 depend on this milestone's routes; the SSE hub watches only LIVE runs'
  threads dirs (threadmill-panel.mjs:2517-2530) — the e2e fixture must plant a fresh beat.
- **Panel is a runtime file-copy**: restart the panel server after edits before any verification.
