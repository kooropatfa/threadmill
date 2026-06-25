# Handoff / Build Contract — Traktor Control Panel (Track B)

> **For a second agent.** This is a self-contained build contract: everything needed to build the
> Traktor Control Panel without the originating conversation. Read it top-to-bottom, then run the
> traktor skill (you are a single-agent Peasant; keep a handoff + the discipline). Build in a
> **dedicated worktree** off `main`, on a branch like `feat/traktor-control-panel`. Do NOT build on
> the `improve/traktor-confer` branch — that's Track A's.

## STATUS
- **Not started.** Track A (confer fixes + features + the config seam) runs in parallel on
  `improve/traktor-confer`. You depend on ONE thing from Track A: the **config schema** + the
  **`field-config.mjs`** helper (see "Dependency & seam"). You can start the server/UI scaffold
  immediately against the schema contract below and wire to the real helper when it lands (or build
  a thin stub matching the documented CLI and swap later).

## Goal (verbatim user intent — do not lose)
The user wants a **web Control Panel for Traktor**, opened locally in a browser, that:
1. **Renders the config visually** — knobs/dials (pokrętła), dropdowns, sliders — "like a Traktor
   control panel", modern and good-looking.
2. **No Save button** — changing a control persists immediately to `field.yml`.
3. **Live view of active Ledgers** — see what the bots are doing in real time: active Ledgers, the
   agents, and especially **the bots talking to each other live** (confer discussions streaming).
   "Podgląd wszystkiego" — a view of everything happening.
4. **Covers all of Traktor**, not just confer — the whole `field.yml` (all 51 knobs across
   workflow / project / notifications / multi_agent / multi_agent.confer / timeouts / quirks).
5. **Config stays YAML** (`field.yml`) — the single source of truth all bins read.
6. Persistence = **a lightweight local server** (a browser `file://` page can't write disk or watch
   the Ledger; the server is what makes "no Save" + "live" real).
7. **One deliverable:** config editing (whole `field.yml`) **and** the live Ledger view, together.

## Architecture (decided)
A single dependency-free Node bin — **`skills/traktor/bin/traktor-panel.mjs`** — that:
- binds **localhost only** (default `127.0.0.1:4317`, `--port` overridable), prints the URL;
- uses **only Node stdlib** (`node:http`, `node:fs`, `node:child_process`) — match the repo's
  zero-dependency convention (no express, no npm install);
- resolves repo root, `.ledger/`, and the beat tier the same way the other bins do — **reuse
  `beatsDir()`** (copied from `ledger-table.mjs`/`confer.mjs`: env `LEDGER_BEATS_DIR` →
  `/tmp/claude/ledger/<repo-basename>/`, Windows `%TEMP%\claude\…`);
- tolerates a missing `.ledger/` / missing beats (render "no active run"), like `ledger-table.mjs`.

Invoked via a tiny skill or a README "Control Panel" section: `node
~/.claude/skills/traktor/bin/traktor-panel.mjs` then open the printed `http://127.0.0.1:4317`.

### HTTP endpoints
| Method | Path | Returns / does |
|---|---|---|
| GET | `/` | the self-contained HTML+CSS+JS panel (inline; no external assets) |
| GET | `/api/config` | `{ config: <field.yml as JSON>, schema: <config schema> }` — via `field-config.mjs --dump --json` and `--schema` |
| PATCH | `/api/config` | body `{path, value}` → live write via `field-config.mjs --set <path> <value>`; re-read and return the new value. **No Save button**; the client debounces (~400ms) per control. |
| GET | `/api/ledger` | the active-Ledger snapshot. **Shell out to `ledger-table.mjs --json`** (it already emits `{generated, header, thresholds, beats_dir, rows[]}` — exactly the live-view data; do NOT re-implement its logic). |
| GET | `/api/ledger/stream` | **SSE** (`text/event-stream`). Tail the beat tier + confer transcripts and push events so the user watches in real time (see "Live view"). |

### Live view (the "watch the bots talk" requirement)
- **Agent status:** poll `/api/ledger` (or push via SSE) → render the status table from the `rows[]`
  shape `ledger-table.mjs --json` produces: `dot` (GREEN/YELLOW/RED), `id`, `task`, `status`,
  `pr`, `eta_*`, `beat_age_ms`, `commit_age_ms`, `exit`, `attn`, `blocked_on`, `step`, `branch`.
  Map `dot` to the palette (GREEN=`--ok`, YELLOW=`--warn`, RED=`--bad`).
- **Confer live-stream (the headline):** the bots' discussion lives off-git at
  `<beats_dir>/confer/<confer-id>.md` (human transcript, append-only) and `.jsonl` (one turn per
  line: `{ts,from,next,convergence,resolved,unresolved,prose?,attention}`). The SSE endpoint
  `fs.watch`-es that dir and streams new `.jsonl` turns + transcript appends; the UI renders a
  chat-like pane: each turn = speaker (`from`) · convergence chip · resolved/open badges · prose.
  A `from:"judge"` line with `attention` = a verdict banner (CONSENSUS/LOOPING/ESCALATE).
- List active confers from `<beats_dir>/confer/*.jsonl`; let the user pick one to watch.

## Config contract (the seam with Track A — read/write ONLY through the helper)
**Never hand-serialize YAML.** All config access goes through `skills/traktor/bin/field-config.mjs`
(built by Track A), which is **comment-preserving** (surgical line edits, not re-serialize):
- `node field-config.mjs --dump --json` → the whole `field.yml` as a JSON object.
- `node field-config.mjs --schema` → the **config schema** (the UI renders FROM this, not hardcoded
  fields). Each knob: `{ path, type, default, enum?, min?, max?, help, group, reader }`.
  - `type` ∈ `string | number | boolean | enum | duration | array | map`.
  - `path` is the dotted YAML path (e.g. `multi_agent.confer.loop_window`).
  - `group` is the section for UI grouping; `reader` is `bin|agent` (informational badge).
- `node field-config.mjs --get <path>` / `--set <path> <value>` → read/write one knob.
  `--set` preserves comments and key order.

**Render the UI from the schema** so a knob added tomorrow appears automatically: `number`/
`duration` → slider+number; `boolean` → toggle; `enum` → dropdown; `string` → text; `array` →
chips; `map` (e.g. `adapters`, `quirks`) → key/value editor.

### Dependency & seam (if Track A's helper isn't merged yet)
If `field-config.mjs`/`--schema` don't exist when you start: scaffold the server + UI against the
documented CLI above (stub the two calls with a fixture schema + a regex `--set`), and swap to the
real helper once Track A lands it. The schema shape above is the firm contract.

## UI / visual style
Inherit the existing demo palette (from `docs/system-demo.html`) so it feels like Traktor:
```
--bg:#0e1116  --panel:#161b22  --panel2:#1c2230  --line:#2b3444
--ink:#e6edf3 --dim:#9aa7b8  --traktor:#f4a259 --peasant:#5fb0e6 --sub:#8b7fd6
--ok:#5ad19a  --warn:#f0c54a  --bad:#f06d6d  --human:#e879c4 --brain:#2bb6a6
```
Modern, dark, glassmorphic panels, pill tabs (`.tab.on` = traktor-orange). Two top-level tabs:
**Config** (schema-driven form, grouped by section) and **Ledger** (status table + confer
live-stream pane). No Save button anywhere; show a subtle "saved ✓" flash per control on PATCH ack.

## Constraints / out of scope
- localhost bind only; **no auth, no remote/multi-user hosting** (out of scope).
- dependency-free Node (no npm packages); self-contained HTML (inline CSS/JS, no CDN).
- Do **not** change confer logic or any other bin; do **not** migrate YAML to another format.
- Tolerate missing `.ledger/`/beats; never crash on an absent run.

## Verification
1. `node skills/traktor/bin/traktor-panel.mjs` → prints `http://127.0.0.1:4317`; open it.
2. Config tab renders all field.yml sections from the schema; flip a toggle / drag a slider →
   `field.yml` updates immediately AND **comments/order are preserved** (diff the file).
3. Start a confer (Track A's confer, or a manual one) → the Ledger tab's live-stream shows turns
   appearing in real time; the status table shows the agent dots.
4. Kill the run → panel shows "no active run" without crashing.
5. Add a throwaway knob to the schema → it appears in the Config tab with no UI code change.

## First action
Run the traktor skill, create a dedicated worktree off `main` (`feat/traktor-control-panel`),
write your own handoff, then build `traktor-panel.mjs` + the served page per this contract.
