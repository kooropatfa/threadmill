// =================================================================================================
// dashboard.js — the Threadmill Control Panel DASHBOARD tab (milestone m4 · v2 "Command Center"). THE HEART.
//
// This is the mission-control COCKPIT the operator stares at. I render every Threadmill run discovered on
// this machine as a frosted "command card" (.panel.run): a header whose STAR is the PROJECT (the real
// repo name — familyhub/hooper-api/ejajowanie — prominent + peasant-blue, distinct from the branch,
// the worktree and the agent count), a sub-line carrying the ⎇ branch chip + a small dim worktree
// basename (once) + "· N agents" + the live/lagging/stale glowing-dot counters, the run's aggregate
// CONTEXT PRESSURE gauge and a per-run COLLAPSE toggle, and beneath it (when expanded) a dense, glowing
// grid of its agents. Collapsing a run hides only the grid; the header (project + branch + status dots
// + counters) stays. Default: active runs EXPANDED, archived/beats-only runs COLLAPSED; the choice is
// in-memory (keyed by the run KEY) and SURVIVES the SSE re-render, like ack-survival.
//
// Per agent: a glowing status dot (GREEN→live / YELLOW→lagging / RED→stale, NON-RED warn pulse), id,
// milestone, task, current step, which confer it sits in (if any), PR, ETA, clock ages, blocked-on,
// attention — plus a refined glow-fill CONTEXT METER when beacon.metrics.context_fill is present AND a
// per-agent TIME-SERIES SPARKLINE of its context_fill history rising into that same cell.
//
// THE HEADLINE — the compact mechanism (NON-RED throughout, per the contract):
//   • context_fill ≥ 0.75 (and < 0.95) → a blinking .baton "⚠ force compact" beside that agent;
//     clicking it POSTs /api/compact {id, repo} and flashes a "signal sent ✓" ack.
//   • context_fill ≥ 0.95 → a blinking .banner-attention for that agent carrying the continuation
//     command (threadmill continue / threadmill resume) prominently + a "compact now" button that ALSO
//     POSTs /api/compact. The banner explains the handoff: the agent dumps to the safe + writes a
//     handoff + compacts, then the user runs that command to continue on the next agent.
//
// ACK SURVIVAL: a compact ack ("signal sent ✓") must NOT be wiped by the next beat's re-render.
//   I keep an `acked` Set (keyed repo\x00id). On a successful POST I record the id; after EVERY
//   rebuild I re-apply the acked state to that agent's baton/banner button, so the ack persists across
//   the live re-render storm. (Belt-and-braces: the beat→refresh path is also debounced ~500ms.)
//
// FAZA-2 — TIME-SERIES SPARKLINES (this phase): each context cell wraps the single-value glow-fill
//   meter in `.ctx-wrap` next to an inline-SVG `.ctx-spark` sparkline of that agent's context_fill
//   over time. The series comes from a NEW endpoint, GET /api/agent/beats?repo&id → {series:[{ts,
//   context_fill,…}]}. The drawing is zero-dep inline SVG: an area + line, coloured by HEIGHT via a
//   vertical green→yellow→orange gradient (so the curve naturally reddens as it climbs past 75/95%),
//   a glowing latest-point dot, subtle vertical "compact" ticks wherever the fill DROPS sharply
//   (>0.3 between consecutive points → a reset happened), and a hover tooltip per point ({time,fill%}).
//   The single-value meter STAYS as the compact "current" readout beneath the curve.
//
//   FETCH DISCIPLINE (no refetch storms): I cache each agent's series keyed repo\x00id. A render
//   schedules `ensureSeries` for each agent, which fetches ONCE on first sight and thereafter only
//   when that agent actually BEAT (a beat marks its key dirty) AND its cache is older than a TTL.
//   The SSE beat path does NOT fetch every agent on every beat — it just flags the beating agent.
//   A resolved fetch patches ONLY that agent's `.ctx-spark` in place (it does not trigger a render),
//   so the curve updates without rebuilding the grid. Empty/failed series → no chart, meter only,
//   never throws.
//
// I attach to m2's runtime ONLY through the public window.panel.* API and consume m1's routes:
//   • window.panel.mount('dashboard', renderFn)      — register my render root.
//   • window.panel.on('beat'|'heartbeat'|'confer')   — live SSE; returns an unsubscribe fn.
//   • window.panel.fetchJSON('/api/runs')             — the light run list (one header per run).
//   • window.panel.fetchJSON('/api/safe/run?key=')    — ONE run's full rows (the lazy detail).
//   • window.panel.fetchJSON('/api/confer/list')      — active confers [{repo, confer_id, participants[]}].
//   • window.panel.fetchJSON('/api/agent/beats?repo&id') — per-agent context_fill series {id,repo,series[]}.
//   • window.panel.fetchJSON('/api/compact', {method,body}) — send a compact signal {id, repo}.
//
// I own ONLY this served file. I touch no server code, no other tab, no shared CSS — I reuse m2's
// class vocabulary (.panel .st/.stt .baton .banner-attention .btn .pill .badge .tag, the table idiom,
// the --ok/--warn/--bad/--brand + --chart-* + --glow-* palette vars). I never throw on missing
// fields, and I render a calm, powerful empty state when there are no runs.
// =================================================================================================

(function () {
  "use strict";

  // ==============================================================================================
  // >>> PURE-CORE BEGIN — rg2 (§8.2 fill alerts · §2 ghost filter).
  //
  // Everything between these two markers is PURE: no DOM, no fetch, no STR, no module state. It is
  // the whole DECISION layer of the fill/ghost feature — thresholds, the unknown-fill rule (1404),
  // the "/clear now" vs "/t-scr now" rule (1401), the run-level alert model, the orchestrator's
  // latest fill, and the inherited split (1402). The DOM builders below only FORMAT what these
  // return, so the behaviour can be asserted from Node without emulating a browser: fetch
  // /panel/dashboard.js over HTTP, slice between the two markers, and `new Function(src + …)()`.
  // Keep it that way — if you need a string or a node in here, you are in the wrong region.
  //
  // Vocabulary the pure core returns (never user-facing text — the DOM layer maps tokens to STR):
  //   sev        : "ok" | "warn" | "crit" | null
  //   rec token  : "scr" (deliver /t-scr now) | "clear" (a bare /clear is safe) | null
  // ==============================================================================================

  // Thresholds (the contract's headline numbers). 75% → baton; 95% → banner.
  var BATON_AT = 0.75;
  var BANNER_AT = 0.95;

  // Severity band for the context meter / sparkline seam (drives the chart-var colouring).
  function ctxSev(fill) {
    if (fill == null) return null;
    return fill >= BANNER_AT ? "crit" : (fill >= BATON_AT ? "warn" : "ok");
  }

  // Defensive read of beacon.metrics — produced by panel-metrics.mjs. Accept a few plausible shapes
  // so we light up the moment metrics arrive, without ever assuming presence.
  function metricsOf(row) {
    if (!row || typeof row !== "object") return null;
    if (row.beacon && row.beacon.metrics && typeof row.beacon.metrics === "object") return row.beacon.metrics;
    if (row.metrics && typeof row.metrics === "object") return row.metrics;
    return null;
  }

  // DECISION 1404 — UNKNOWN fill. The every-beat auto-report ships `{context_fill: 0, estimated:
  // true}` whenever the agent had no real --fill to pass (panel-metrics.mjs). That zero is NOT
  // "0% full" — it is "we don't know", and rendering it as 0% is confidently wrong. So an ESTIMATED
  // zero is unknown, and so is any absent/non-finite value. A real 0 (estimated falsy) is honoured.
  function fillIsUnknown(m) {
    if (!m || typeof m !== "object") return true;
    var v = m.context_fill;
    if (typeof v !== "number" || !isFinite(v)) return true;
    return v === 0 && m.estimated === true;
  }

  // The agent's context fill as a 0..1 fraction, or null when UNKNOWN (see fillIsUnknown).
  function contextFillOf(row) {
    var m = metricsOf(row);
    if (fillIsUnknown(m)) return null;
    var v = m.context_fill;
    // tolerate a 0..100 percentage as well as a 0..1 fraction
    if (v > 1) v = v / 100;
    return Math.max(0, Math.min(1, v));
  }

  // DECISION 1401-A — is a BARE `/clear` safe for this agent right now? Only when the panel can SEE
  // a fresh resume record: `agents/<id>.json` carries a non-empty `resume.next_step`, AND that
  // record is at least as new as the agent's latest MATERIAL beat. "Material" = a beat that reports
  // work (a step, a command, or an attention flag); a bare liveness heartbeat is not new work, so it
  // must not invalidate a save the agent just wrote. Anything we cannot see → false, which yields
  // the always-safe "/t-scr now". This is deliberately a CHEAP approximation of Area A's scr-audit
  // (it never claims completeness — it only ever downgrades to the safe recommendation).
  // `detail` is the /api/agent/detail body: {agent_json, beats:[…]}.
  function resumeIsFresh(detail) {
    if (!detail || typeof detail !== "object") return false;
    var ag = detail.agent_json;
    var r = ag && ag.resume;
    if (!r || typeof r !== "object") return false;
    var next = r.next_step;
    if (typeof next !== "string" || !next.trim()) return false;
    var updated = r.updated != null ? Date.parse(String(r.updated)) : NaN;
    if (!isFinite(updated)) return false;
    var beats = Array.isArray(detail.beats) ? detail.beats : [];
    var newest = null;
    for (var i = 0; i < beats.length; i++) {
      var b = beats[i];
      if (!b || b.ts == null) continue;
      if (!(b.step || b.last_cmd || b.attention)) continue; // heartbeat-only → not new work
      var t = Date.parse(String(b.ts));
      if (isFinite(t) && (newest === null || t > newest)) newest = t;
    }
    if (newest === null) return true;   // a saved record and nothing material since → /clear is safe
    return updated >= newest;
  }

  // DECISION 1401-A — the recommendation TOKEN for one agent. Below 75% there is nothing to
  // recommend. At ≥95% we ALWAYS lead with /t-scr (never gamble a bare /clear at the cliff edge),
  // exactly as 1401-A specifies. Between 75% and 95% a visible fresh resume record earns "/clear".
  function recommendFor(fill, resumeFresh) {
    if (fill == null || fill < BATON_AT) return null;
    if (fill >= BANNER_AT) return "scr";
    return resumeFresh === true ? "clear" : "scr";
  }

  // The RUN-LEVEL fill alert model: every agent of the run at/over 75%, highest fill first, each with
  // its severity + recommendation token. `freshFn(id)` answers "does this agent have a fresh resume
  // record?" (true/false/null-unknown) — the caller feeds it from the cached /api/agent/detail.
  // `fillFn(row)` resolves one row's fill (the caller feeds it the row-or-series resolver; it
  // defaults to the row-only read so this stays callable with one argument).
  // Returns null when no agent crossed the threshold (→ no alert node at all).
  function fillAlertModel(rows, freshFn, fillFn) {
    var list = Array.isArray(rows) ? rows : [];
    var readFill = typeof fillFn === "function" ? fillFn : contextFillOf;
    var hits = [];
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (!r || r.id == null) continue;
      var fill = readFill(r);
      if (fill == null || fill < BATON_AT) continue;
      var fresh = typeof freshFn === "function" ? freshFn(r.id) : null;
      hits.push({ id: String(r.id), fill: fill, sev: ctxSev(fill), rec: recommendFor(fill, fresh === true) });
    }
    if (!hits.length) return null;
    hits.sort(function (a, b) { return b.fill - a.fill || a.id.localeCompare(b.id); });
    var crit = hits.some(function (h) { return h.sev === "crit"; });
    return { sev: crit ? "crit" : "warn", agents: hits };
  }

  // The ORCHESTRATOR's own fill: the newest usable point of its metrics series (the same
  // <id>.metrics.jsonl the per-agent sparkline reads, for id `threadmill`/`traktor`). Walks the
  // series NEWEST-first and takes the first point that is not UNKNOWN under 1404 — so a tail of
  // estimated zeros never masks the last real reading. Null when the series carries no real value.
  function latestFill(series) {
    var pts = Array.isArray(series) ? series : [];
    for (var i = pts.length - 1; i >= 0; i--) {
      var f = contextFillOf({ metrics: pts[i] });
      if (f != null) return f;
    }
    return null;
  }

  // A raw metrics series → the ascending {ts, fill} points a sparkline plots. The SAME 1404 rule as
  // latestFill, applied per point: an UNKNOWN point (an estimated zero, or no finite fill) is dropped,
  // never drawn as 0% — plotted, a trailing estimated zero would put the glowing "now" dot at 0%,
  // colour the curve "ok" and tick a fake compact where the agent was really at 96%.
  function normalizeSeries(raw) {
    var pts = [];
    (Array.isArray(raw) ? raw : []).forEach(function (p) {
      var f = contextFillOf({ metrics: p });
      if (f != null) pts.push({ ts: p.ts != null ? String(p.ts) : null, fill: f });
    });
    return pts;
  }

  // THE SECTION-LEVEL ROLLUP (cs7; backlog 20260812-0200). The run-level alert rides a run HEADER so
  // it survives that run being collapsed — but a run in a COLLAPSED SECTION has no header on screen
  // at all, and Completed + Dead start collapsed. A ≥95% agent in a stopped run therefore raised
  // nothing anywhere, which is the exact case worth seeing: a run usually goes quiet BECAUSE its
  // agent is drowning in context, and the save is still worth taking (the handoff is what survives).
  // So the same signal rolls one level up: given each run's alert model, the section head carries the
  // worst severity and how many runs and agents are behind it. Null when nothing crossed 75%.
  function sectionFillRollup(models) {
    var list = (Array.isArray(models) ? models : []).filter(function (m) { return m && Array.isArray(m.agents) && m.agents.length; });
    if (!list.length) return null;
    var agents = 0, crit = false, top = null;
    list.forEach(function (m) {
      agents += m.agents.length;
      if (m.sev === "crit") crit = true;
      m.agents.forEach(function (a) { if (!top || a.fill > top.fill) top = a; });
    });
    return { sev: crit ? "crit" : "warn", runs: list.length, agents: agents, top: top };
  }

  // DECISION 1402-A — the ghost split. Inherited records are NEVER hidden; they are separated so the
  // live counts stop counting them and the render layer can badge + demote them into a dimmed group.
  function splitInherited(list) {
    var live = [], ghosts = [];
    (Array.isArray(list) ? list : []).forEach(function (g) { (g && g.inherited ? ghosts : live).push(g); });
    return { live: live, ghosts: ghosts };
  }
  function liveCount(list) { return splitInherited(list).live.length; }


  // ==============================================================================================
  // pn2 — DECISION 1701 (the row discriminator) + DECISION 1703 (degradation must be loud).
  //
  // After #39 two coordination records of ONE repo produce TWO rows that agree on project, repo,
  // branch, worktree and origin — `key` is the only difference, and `key` is a sha256 prefix that
  // names nothing a human recognises (§8.2-8). pn1 ships the two fields that DO tell them apart:
  // `run_id` (what the run calls itself in run.json — the name a human already reads in every
  // handoff) and `record_path` (the dir the record actually lives in — always present and always
  // distinct on an origin:"safe" row). This region turns those into the card's LABEL, and turns
  // pn1's {degraded, warning} pair into a visible marker. The DOM layer below only FORMATS what
  // these return.
  //
  // These functions return DERIVED DATA (a value taken from the payload, shortened) plus tokens —
  // never user-facing copy, which still lives entirely in STR. That is what keeps the region
  // assertable from bare Node with no DOM.
  //
  // Vocabulary:
  //   identity kind : "run-id" | "record-path" | "key"
  //   marker scope  : "ownership" (the /api/runs row) | "detail" (the /api/safe/run payload)
  // ==============================================================================================

  // The last `n` segments of a record path. EVERY real coordination worktree is named `_safe`
  // (safe-write.mjs defaults to it), so the basename alone discriminates nothing — the parent is the
  // part that differs. Two segments is the smallest slice that carries it. Marked with a leading
  // ellipsis when it is a slice, so a shortened label never reads as an absolute path.
  function recordPathLabel(p, n) {
    var s = String(p == null ? "" : p).replace(/[\\/]+$/, "");
    if (!s) return "";
    var segs = s.split(/[\\/]+/).filter(Boolean);
    var want = n > 0 ? n : 2;
    if (segs.length <= want) return s;
    return "…/" + segs.slice(segs.length - want).join("/");
  }

  // ONE row's identity, in decision 1701's preference order: the run's own `run_id`, else its
  // `record_path`, else the `key` prefix — a beats-only row has NO record, so the key is all it has
  // (1701 rejected the key as THE answer; it is still better than nothing as the last resort).
  // Null only when the row carries none of the three.
  function runIdentityOf(row) {
    if (!row || typeof row !== "object") return null;
    var rid = typeof row.run_id === "string" ? row.run_id.trim() : "";
    var rp = typeof row.record_path === "string" ? row.record_path.trim() : "";
    if (rid) return { kind: "run-id", text: rid, path: rp || null };
    if (rp) return { kind: "record-path", text: recordPathLabel(rp, 2), path: rp };
    var k = typeof row.key === "string" ? row.key.trim() : "";
    if (k) return { kind: "key", text: k.slice(0, 12), path: null };
    return null;
  }

  // Do two rows wear the SAME FACE? The card renders project + branch + worktree; when those three
  // agree, the two cards are indistinguishable to a human — exactly §8.2-8's state after #39. Two
  // runs of one repo on DIFFERENT branches or worktrees already read as distinct (m2's sub-line), so
  // they must not grow a label for a case they do not have.
  function sameRunFace(a, b) {
    if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
    var ka = a.key == null ? null : String(a.key), kb = b.key == null ? null : String(b.key);
    if (ka !== null && kb !== null && ka === kb) return false; // the same run, not a twin
    function f(r, k) { return String(r[k] == null ? "" : r[k]); }
    return f(a, "project") === f(b, "project") && f(a, "repo") === f(b, "repo")
      && f(a, "branch") === f(b, "branch") && f(a, "worktree") === f(b, "worktree");
  }

  // The LABEL one run card renders, or NULL when it renders none. Null is the answer in two cases,
  // both deliberate: the row is the only one wearing its face (a single-run repo must look EXACTLY
  // as it does today — no new noise for a case it does not have), or the row carries no identity at
  // all. When a twin exists, every twin is labelled; and if two twins' SHORT record-path labels
  // collide, they widen to the full path rather than lying about being distinct.
  function identityLabelFor(row, rows) {
    var id = runIdentityOf(row);
    if (!id) return null;
    var list = Array.isArray(rows) ? rows : [];
    var twins = [];
    for (var i = 0; i < list.length; i++) {
      if (list[i] === row) continue;
      if (sameRunFace(row, list[i])) twins.push(list[i]);
    }
    if (!twins.length) return null;
    if (id.kind === "record-path") {
      for (var j = 0; j < twins.length; j++) {
        var t = runIdentityOf(twins[j]);
        if (t && t.kind === "record-path" && t.text === id.text && t.path !== id.path) {
          return { kind: id.kind, text: id.path, path: id.path, twins: twins.length };
        }
      }
    }
    return { kind: id.kind, text: id.text, path: id.path, twins: twins.length };
  }

  // DECISION 1703 — a degraded answer that looks identical to a real one is not evidence (§4.5), so
  // the row has to SAY SO. pn1 ships the same {degraded, warning} pair the Layer-2 degraded send
  // already uses; note the deliberate asymmetry in where it rides — ON the ownership object for the
  // /api/runs row, TOP-LEVEL on the /api/safe/run detail (which also names `rows_source`, the
  // derivation that actually answered). Both return NULL on a healthy payload, so the marker can go
  // red and can go quiet — a marker that is always on is no more evidence than one that is missing.
  function ownershipDegradedOf(row) {
    var o = row && typeof row === "object" ? row.ownership : null;
    if (!o || typeof o !== "object" || o.degraded !== true) return null;
    return { scope: "ownership", warning: typeof o.warning === "string" && o.warning ? o.warning : null,
      rows_source: null };
  }
  function detailDegradedOf(detail) {
    if (!detail || typeof detail !== "object" || detail.degraded !== true) return null;
    return { scope: "detail", warning: typeof detail.warning === "string" && detail.warning ? detail.warning : null,
      rows_source: typeof detail.rows_source === "string" && detail.rows_source ? detail.rows_source : null };
  }

  // <<< PURE-CORE END
  // ==============================================================================================

  var REFRESH_DEBOUNCE_MS = 500; // coalesce SSE beats into at most one re-fetch per ~500ms
  var ACTIVE_WINDOW_MS = 20000;  // m-opt-3: "recently active" = a beat within this window → heartbeats refetch
  var IDLE_REFRESH_MS = 30000;   // m-opt-3: when quiet, a heartbeat refetches at most this often (age columns)
  var lastBeatAt = 0;            // ms of the last real agent beat (drives the adaptive heartbeat backoff)
  var lastHeartbeatRefresh = 0;  // ms of the last heartbeat-driven refetch

  // Sparkline / per-agent series tuning (Faza-2). All in one place.
  var SERIES_LIMIT = 80;       // request at most this many points (the endpoint returns the last N)
  var SERIES_TTL_MS = 8000;    // a beating agent's series is refetched at most this often
  var RUN_DETAIL_TTL_MS = 6000; // m-flk-2: an expanded run's detail (/api/safe/run) is refetched at
                                // most this often, so loaded agents stay put between beats (no flicker)

  // rg2 §8.2 — the ORCHESTRATOR's own fill meter on the run row. Its series is the SAME
  // <id>.metrics.jsonl the per-agent sparkline reads, for the orchestrator's beat id. The id is being
  // renamed traktor→threadmill run-wide, so we READ BOTH: `threadmill` first, `traktor` as the
  // back-compat fallback, and we remember which one answered per run so we only probe once.
  var ORCH_IDS = ["threadmill", "traktor"];
  var ORCH_TTL_MS = 15000;      // the orchestrator's meter refreshes at most this often, per run
  // rg2 decision 1401 — the resume-freshness probe behind the "/clear now" vs "/t-scr now" wording.
  // It runs ONLY for agents already at/over 75% (a handful at most), is cached per agent, and backs
  // off hard on failure so a broken /api/agent/detail can never turn the render loop into a storm.
  var DETAIL_RETRY_MS = 30000;  // after a FAILED detail fetch, wait this long before probing again
  var DETAIL_TTL_MS = 20000;    // an at-risk agent's resume-freshness is re-probed at most this often
  var COMPACT_DROP = 0.30;     // a fall ≥ this between consecutive points = a compact happened
  var SPARK_W = 150;           // SVG viewBox width  (unitless; the SVG scales to its CSS box)
  var SPARK_H = 30;            // SVG viewBox height
  var SPARK_PAD = 2.5;         // inner padding so the line/dot don't clip at the edges

  // m-v5-2 run-lifecycle SECTIONS. /api/runs gives each run a FINAL state; we group runs under three
  // collapsible sections by it. Active starts EXPANDED (the live cockpit), Completed + Dead start
  // COLLAPSED. Cleanup (clear-all + per-run 🗑) is a two-click confirm — never a native confirm(),
  // which a host can block — and clears ONLY the ephemeral /tmp beats (the .safe/git is untouched).
  var sectionOpen = { active: true, completed: false, dead: false }; // in-memory, session-scoped
  var legendOpen = false;       // in-memory: is the status Legend expanded? (default collapsed)

  // Per-run COLLAPSE state (m4 header upgrade). `collapsedRuns` holds the run KEYs (g.key) whose agent
  // table is hidden — header-only. Held in module scope so it SURVIVES the SSE re-render storm (the
  // scene is rebuilt every beat, but this Set is not): every rebuild re-reads it, mirroring ack-
  // survival. `collapseSeeded` tracks which run keys we've already applied the DEFAULT to (active →
  // EXPANDED, archived/beats-only → COLLAPSED), so a one-time default never fights the operator's later
  // manual toggle on the same run.
  var collapsedRuns = Object.create(null); // runKey -> true when that run's table is collapsed
  var collapseSeeded = Object.create(null); // runKey -> true once the default was applied

  // m-ui-2: per-DEAD-run selection for "clear selected". A dead run is checked when its key maps to
  // true here. We SEED it from the server's dead_class — "safe" runs (work merged, or continued by a
  // live run on the same branch) start CHECKED; "attention" runs (abandoned mid-work, continued
  // nowhere) start UNCHECKED so the operator must consciously tick them. deadSeeded guards the
  // one-time seed so it never fights a later manual toggle, and survives the SSE rebuild like the
  // collapse state. Clearing only ever removes /tmp beats — the .safe/git/worktree is untouched, so
  // even a ticked "attention" run stays resurrectable via /threadmill-resume.
  var deadSelected = Object.create(null); // runKey -> true when this dead run is ticked for clearing
  var deadSeeded = Object.create(null);   // runKey -> true once the dead_class default was applied

  // m-ux-resume: which stopped runs have their Resume command box OPEN. Module-scoped so it SURVIVES
  // the SSE rebuild (the whole scene is rebuilt on every beat) — otherwise a box the operator opened to
  // copy the command would snap shut within ~500ms when any live run beats.
  var resumeOpen = Object.create(null);   // runKey -> true when the resume command box is expanded

  // ----------------------------------------------------------------------------------------------
  // STR — the single source of truth for EVERY user-facing string in this dashboard (labels, titles,
  // aria-labels, placeholders, button text, status text, toasts, confirms, table headers, the legend
  // copy). All English. Nothing visible should be a bare literal elsewhere in the file; route it
  // through STR so the cockpit speaks one language from one place. Functions here build the few
  // strings that splice in runtime values (continuation command, the "…ago" age phrasing, the 95%
  // banner sentence, tallies). Glyphs (✓ ⚠ ↻ ▸ ▾ ⛔ ⚑ ▲ 🗑) stay in the literals on purpose.
  // ----------------------------------------------------------------------------------------------
  var STR = {
    // boot / loading
    loading: "Loading runs…",

    // sparkline tooltip — the latest point's "now" prefix (was a stray bare literal; English here).
    sparkNow: "now ",

    // compact baton / banner / acks
    batonForceCompact: "🔒 save to safe",
    batonTitle: function (id) { return "Deliver /threadmill-scr to " + id + ": save a resume-ready handoff to the safe → /clear → resume (lossless). Use it as context fills."; },
    signalSending: "sending…",
    signalSent: "signal sent ✓",
    signalError: "error — try again",
    bannerBtn: "🔒 save to safe",
    bannerBtnTitle: "deliver /threadmill-scr — the agent saves a resume-ready handoff to the safe, then /clear, then resumes",
    bannerCtx: " context ",
    // the rest of the 95% banner sentence (after the agent id + fill %). Matches the baton + the
    // delivered /threadmill-scr command: save→/clear→resume (NOT a model /compact).
    bannerSentence: " — time to save to the safe. Once pressed, the agent writes a resume-ready handoff to the safe, then /clear, then resumes from next_step; or run:",

    // run section
    runEmpty: "This run has no Peasants in the safe yet.",
    runAgentSingular: " peasant",
    runAgentPlural: " peasants",
    // the PROJECT is the run's primary identity (familyhub / hooper-api / ejajowanie — the real repo),
    // shown prominent + peasant-blue, distinct from the branch/worktree and the agent count.
    runProjectTitle: "project (repo)",
    // run identity sub-line (branch · worktree) — labels each card by its REAL identity, so two runs
    // of one repo on different branches/worktrees read as distinct. Degrades when fields are null.
    runBranchTitle: "git branch",
    runWorktreeKey: "wt",
    runWorktreeTitle: function (wt) { return "worktree: " + wt; },
    runBeatsOnlyTip: "legacy beats-only run — no .safe/ on disk (no branch/worktree)",
    // pn2 / decision 1701 — the RUN LABEL. After #39 two coordination records of one repo render
    // an IDENTICAL project · branch · worktree face, so the card carries the run's own name too:
    // `run_id` from run.json, else the `record_path` the record actually lives in, else (a legacy
    // beats-only row has no record at all) its key prefix. Shown ONLY when a twin exists — a repo
    // with one run keeps exactly the header it has today.
    runIdKey: "run",
    runRecordKey: "rec",
    runKeyKey: "key",
    runIdTitle: function (text, path) {
      return "run_id — what this run calls itself in run.json: " + text + "."
        + (path ? " Its coordination record lives at " + path + "." : "")
        + " Another run of this repo shares the same project, branch and worktree, so this name is what tells the two apart — and it is what to pass when targeting THIS run (?repo=" + text + ").";
    },
    runRecordTitle: function (path) {
      return "record_path — the directory this run's coordination record actually lives in: " + path
        + ". This run's run.json carries no run_id, so the record's own path is its name. Another run of this repo shares the same project, branch and worktree, so without this the two rows are indistinguishable.";
    },
    runKeyLabelTitle: function (key) {
      return "This row has NO coordination record on disk (a legacy beats-only run), so neither run_id nor record_path exists for it — its stable key prefix (" + key + ") is all that separates it from the other run of this repo.";
    },
    // pn2 / decision 1703 — a degraded answer that looks identical to a real one is not evidence.
    // Both markers are pn1's {degraded, warning} pair; they render only when a fallback ACTUALLY
    // fired, so a quiet card is a real claim and not just an absent field.
    degradedBadge: "degraded",
    degradedOwnershipTitle: function (warning) {
      return "DEGRADED ownership verdict — the OWNED/INHERITED classification on this card did NOT come from the shared safe-ownership classifier. The panel's local mirror answered instead, and the mirror can drift from it."
        + (warning ? " Server reason: " + warning + "." : "")
        + " Treat owned/inherited here as unconfirmed.";
    },
    degradedDetailLead: "degraded — these rows did not come from safe-table",
    degradedDetailSource: function (src) { return "rows: " + (src || "unknown"); },
    degradedDetailTitle: function (warning, src) {
      return "DEGRADED run detail — the Peasant rows below came from "
        + (src === "agent-files" ? "the thinner agents/*.json derivation"
          : src === "none" ? "nowhere: safe-table could not answer and there is no record to fall back to"
          : "a fallback derivation")
        + ", not from safe-table."
        + (warning ? " Server reason: " + warning + "." : "")
        + " So anything missing below may be missing because the row source could not run — not because this run has no agents.";
    },
    // per-run collapse toggle
    runCollapseTitle: "collapse this run (hide its peasants)",
    runExpandTitle: "expand this run (show its peasants)",
    runCollapseAria: function (project) { return "collapse run " + project; },
    runExpandAria: function (project) { return "expand run " + project; },
    // decision 1404: an UNKNOWN fill is "no data" — never a confident 0%. This covers both "no
    // metrics at all" and the auto-report's `{context_fill: 0, estimated: true}` placeholder.
    ctxNone: "no data",
    ctxNoneTitle: "No context-fill reading for this Peasant. The every-beat report ships an ESTIMATED zero when the agent passed no real --fill, and an estimated zero is unknown — not 0%. A real value appears as soon as the agent reports one (safe-beat --report-fill).",

    // rg2 §8.2 — the RUN-LEVEL context-fill alert (display-only; the baton/banner stay the delivery
    // path). It names every Peasant of this run at/over 75% and carries decision 1401's
    // "/clear now" vs "/t-scr now" recommendation per Peasant.
    fillAlertWarn: "⚠ context filling",
    fillAlertCrit: "▲ context critical",
    fillAlertLead: function (n) { return n === 1 ? "1 peasant at or over 75%" : n + " peasants at or over 75%"; },
    fillAlertTitle: "Run-level context-fill alert. Display-only — deliver the save with the baton on the Peasant's row (or run the shown command yourself).",
    // the two recommendation commands (decision 1401). The token→string mapping lives here so the
    // pure core stays text-free.
    recScr: "/t-scr now",
    recClear: "/clear now",
    recScrTitle: "Recommended: /threadmill-scr — save a resume-ready handoff to the safe, THEN /clear, then resume. Always safe. This is the default whenever the panel cannot see a fresh resume record, and always at ≥95%.",
    recClearTitle: "A bare /clear is safe here: this Peasant already has a resume-ready record (agents/<id>.json resume.next_step) newer than its last material beat, so clearing loses nothing. Approximation — when in doubt run /t-scr.",
    // decision 1404 again: while fills are estimated the alert says so plainly.
    // cs7 — the SECTION-level rollup, for a collapsed section (Completed + Dead start collapsed, so a
    // >=95% agent in a stopped run had nowhere to show at all). Deliberately terse: it is a pointer
    // into the section, not the alert — open the section and the run-level alert says who and what.
    secFillAlert: function (r) {
      return (r.sev === "crit" ? "\u25b2 " : "\u26a0 ") + (r.top ? r.top.id + " " + fmtPct(r.top.fill) : "")
        + (r.agents > 1 ? " +" + (r.agents - 1) : "");
    },
    secFillAlertTitle: function (r) {
      return (r.sev === "crit" ? "CRITICAL: " : "") + r.agents + (r.agents === 1 ? " peasant" : " peasants")
        + " at or over 75% context in " + r.runs + (r.runs === 1 ? " run" : " runs")
        + " inside this collapsed section. Open it to see who, and the recommended command per Peasant. "
        + "A stopped run is exactly where this matters: the run usually went quiet BECAUSE its agent filled up, "
        + "and the save (/t-scr) is still worth taking — the handoff is what survives.";
    },
    fillAlertEstimated: "estimated",
    fillAlertEstimatedTitle: "These readings come from whatever the agents reported. Until agents pass a real --fill (see peasant-comms.md), a series can be flat/estimated and the thresholds only fire on real values.",

    // rg2 §8.2 — the ORCHESTRATOR's own context fill, surfaced on the run row beside the Peasant
    // counters (its series is <orchestrator-id>.metrics.jsonl in the same beats dir).
    orchFillKey: "threadmill",
    orchFillTitle: function (pct) { return "The ORCHESTRATOR's own context fill" + (pct ? " — " + pct : "") + ". When the Threadmill itself fills up, the whole run stalls: save it with /t-scr before it does."; },
    orchFillNone: "no data",
    orchFillNoneTitle: "No orchestrator context-fill series for this run yet (no <orchestrator>.metrics.jsonl in its beats dir). An estimated zero counts as no data, not 0%.",

    // decision 1402-A — INHERITED (ghost) records: badge + demote, NEVER hide.
    inheritedBadge: "inherited",
    inheritedTitle: function (reason) {
      return "Inherited record — this safe record was committed by ANOTHER project's run and travelled here with the code (a fork/template clone), so it is not a run of this checkout." +
        (reason ? " Why: " + reason + "." : "") +
        " It is excluded from the live run counts and from needs-you, and it never gets beat credit. It stays visible on purpose: it means this repo's bootstrap-side archival hasn't run yet. The panel is read-only — it never archives.";
    },
    inheritedGroupLead: function (n) { return n === 1 ? "1 inherited record (not a run of this checkout)" : n + " inherited records (not runs of this checkout)"; },
    inheritedChip: function (n) { return n + " inherited"; },
    inheritedChipTitle: "Inherited (ghost) records discovered on this machine — badged and demoted per decision 1402, and NOT counted as live runs.",

    // table headers (clearer, unambiguous) + per-th explanations
    thAgent: "Peasant",
    thAgentTip: "The Peasant: its status dot, id and milestone.",
    thStatus: "Status · Task · Step · Confer",
    thStatusTip: "Status = the Peasant's reported state and live/lagging/stale band. Task = what it's building. Step = its current step. Confer = which cross-model discussion it's currently in (if any).",
    thMeta: "PR / Blocked / Attn",
    thMetaTip: "PR = open pull request. Blocked = what it's blocked on. Attn = an attention flag the Peasant raised.",
    thClocks: "ETA · Clocks",
    thClocksTip: "ETA = estimated time to milestone / current step. Clocks = ages of the last beat, last commit and last heartbeat (plus worktree size and diff size).",
    thContext: "Context",
    thContextTip: "Context = the Peasant's context-window fill %, with a sparkline of its history. At 75% a save baton appears; at 95% a save-now banner.",

    // empty state
    emptyIdle: "No active Threadmill runs detected on this machine. " +
      "When a run starts beating, its peasants will appear here live.",
    emptyTitleIdle: "Cockpit on standby",
    emptyScanning: "scanning /tmp/claude/safe/*",

    // run-lifecycle SECTIONS (m-v5-2) — Active / Completed / Dead, each from /api/runs' per-run state.
    secActiveTitle: "Active",
    secCompletedTitle: "Completed",
    secDeadTitle: "Dead",
    secCount: function (n) { return "(" + n + ")"; },
    secActiveHint: " — has a working peasant",
    secCompletedHint: " — all peasants done / merged",
    secDeadHint: " — abandoned / mixed (clocks stale)",
    secActiveEmpty: "No active runs.",
    secCompletedEmpty: "No completed runs.",
    secDeadEmpty: "No dead runs.",
    // the per-run STATE badge on each run header
    // Variant A: RUN-level words are Active / Done / Stopped (no collision with the agent-level dots,
    // which are working/done/idle/stale). The internal state keys stay active|completed|dead (server
    // contract) — only the DISPLAY label changes. "Stopped" reads truer + calmer than "dead" for a run.
    stateActive: "active",
    stateCompleted: "done",
    stateDead: "stopped",
    stateActiveTitle: "Active — a Peasant is working in this run right now.",
    stateCompletedTitle: "Done — every Peasant in this run finished (done / merged).",
    stateDeadTitle: "Stopped — no longer running (crashed, slept, hit a usage limit, or was abandoned). The work is safe in git; resume it any time with /threadmill-resume.",
    // header counter (the dashboard renders its OWN per-run section counts here)
    headerRuns: function (n) { return n + (n === 1 ? " RUN" : " RUNS"); },

    // m-res-3 resource monitoring
    healthTitle: "Machine load + this dashboard's own cost (panel rss/cpu; 'idle' = backend asleep, no client)",
    runResTitle: "This run's resources: CPU% + memory (from one shared ps snapshot) + disk (worktree size)",

    // lazy detail (per run, fetched on expand)
    runDetailLoading: "Loading peasants…",
    runDetailError: "Couldn't load this run's peasants — try expanding again.",

    // cleanup — clear-all (per section) + per-run 🗑. Clears the EPHEMERAL /tmp beats only; never the
    // durable .safe/git. Two-click confirm (no native confirm(), which a host can block).
    archiveClearing: "clearing…",
    archiveFreed: function (size) { return "freed " + size; },
    archiveNothing: "nothing to clear",
    archiveDone: "done",
    clearAllCompleted: "Clear all completed",
    clearAllArmed: function (n) { return "click again to clear " + n + " ✓"; },
    clearAllCompletedTitle: function (n) { return "clear the ephemeral /tmp beats of all " + n + " completed run" + (n === 1 ? "" : "s") + " (finished — safe to clear; .safe/git untouched)"; },
    archiveDelRest: "🗑 clear",
    archiveDelArmed: "click again ✓",
    archiveDelTitle: "clear this run's ephemeral /tmp beats (the .safe/git is left untouched)",

    // m-ui-2: dead-run safety. "Clear all dead" never fires in one click and never clears more than the
    // operator ticked — it clears only the SELECTED runs (safe ones pre-ticked, attention ones not).
    clearSelectedDead: "Clear selected",
    clearSelectedDeadNone: "Select runs to clear",
    clearSelectedArmed: function (n) { return "click again to clear " + n + " ✓"; },
    clearSelectedDeadTitle: function (n) { return n ? ("clear the ephemeral /tmp beats of the " + n + " ticked run" + (n === 1 ? "" : "s") + " — the .safe / git / worktree is untouched, so each stays resurrectable with /threadmill-resume") : "tick the runs you want to clear first — safe runs are pre-ticked, the ones needing attention are not"; },
    deadSelectAll: "select all",
    deadSelectSafe: "only safe",
    deadSelectNone: "none",
    // the safe / needs-attention chip on each dead run header
    deadSafe: "safe to clear",
    deadAttention: "needs attention",
    deadSafeTitleMerged: "Safe to clear — this run finished (its agents reached done / merged), so the work landed in git. Clearing removes only the /tmp beats.",
    deadSafeTitleContinued: "Safe to clear — a live run on the same branch/worktree is carrying this work forward; this is just an old trace. Clearing removes only the /tmp beats.",
    deadAttentionTitle: "Needs attention — this run stopped mid-work and isn't continued by any live run, so it may hold uncommitted work. It's NOT ticked by default. The work is still in its git worktree and resumable with /threadmill-resume; clearing here only removes the /tmp beats, never the worktree.",
    deadSelectTitle: function (project) { return "tick to clear this run (" + project + ") when you click 'Clear selected'"; },
    // a one-line "why is this run dead, and is its work safe?" tooltip on the dead run's title
    deadWhyTitle: function (reason) {
      var why = reason === "finished" ? "Its work finished (done / merged) — nothing to lose."
        : reason === "continued" ? "A live run on the same branch continues it."
        : reason === "waiting" ? "It stopped but its last beat asks for you — see what it needs."
        : "It stopped mid-work and isn't continued anywhere — may hold uncommitted work.";
      return "Stopped run. " + why + " The work lives in git/the worktree and is resumable with /threadmill-resume; clearing only removes the ephemeral /tmp beats.";
    },
    // m-ux-needsyou-ui: a run (live OR dead) whose last beat asks for the human. A calm-but-noticeable
    // flag; the reason rides the tooltip. Clicking it opens the Peasant's drill-in drawer.
    needsYou: "⚑ needs you",
    needsYouTitle: function (reason) {
      return "This run needs you" + (reason ? ": " + reason : "") + ". Click to see what stopped it (last step, command, what it's blocked on) and open a chat with the Peasant.";
    },
    drawerOpenChat: "Open chat with this Peasant →",
    // m-ux-resume: revive a stopped run from where it died (show the command — no auto-launch).
    resumeBtn: "↻ Resume",
    resumeBtnTitle: "Show the command to resume this stopped run from where it died — nothing is lost, the work is in git/the worktree.",
    resumeHint: "Run this in a terminal to continue from where it died — nothing is lost (the work is in git):",
    runCountsTitle: function (c) {
      return (c.working || 0) + " working · " + (c.done || 0) + " done · " + (c.dead || 0) + " dead · " + (c.total || 0) + " total";
    },

    // legend — Variant A: two clearly-separated levels, no shared word.
    legendToggle: "Legend",
    legendTitle: "What the cockpit shows",
    // RUN level (the three sections): Active / Done / Stopped.
    legendStatesLead: "A RUN (a whole worktree / branch):",
    legendStateActive: "Active",
    legendStateActiveDesc: "a Peasant is working right now.",
    legendStateCompleted: "Done",
    legendStateCompletedDesc: "every Peasant finished (done / merged).",
    legendStateDead: "Stopped",
    legendStateDeadDesc: "no longer running — crashed, slept, hit a limit, or abandoned. Work is safe in git; resumable.",
    // AGENT level (a row's dot): working / idle / stale.
    legendBandsLead: "AN AGENT (a row's dot):",
    legendBandLiveTip: "green = working: beating recently, healthy.",
    legendBandLive: "working",
    legendBandLiveDesc: "beating recently — green dot.",
    legendBandLagTip: "yellow = idle: slow / late beats, not yet stale.",
    legendBandLag: "idle / slow",
    legendBandLagDesc: "late beats — yellow dot.",
    legendBandDeadTip: "amber pulse = stale: stopped beating; pulses amber, NOT red, by design.",
    legendBandDead: "stale",
    legendBandDeadDesc: "stopped beating — pulses amber, not red, by design.",
    legendTermsLead: "Columns:",
    legendStep: "Step",
    legendStepDesc: "the agent's current step in its task.",
    legendConfer: "Confer",
    legendConferDesc: "which cross-model discussion the agent is in (if any).",
    legendContext: "Context",
    legendContextDesc: "context-window fill %; baton at 75%, banner at 95%.",
    legendEta: "ETA",
    legendEtaDesc: "estimated time to milestone / current step.",

    // m6 · agent drill-in DRAWER — a right-side slide-in detail view for one peasant. All English,
    // all routed here. Splices that fold in a runtime value (age, exit, counts) are functions.
    drawerAria: "agent detail",
    drawerClose: "Close",
    drawerCloseTitle: "close (Esc)",
    drawerRowHint: "open detail",                  // the row's cursor/title affordance
    drawerLoading: "Loading agent detail…",
    drawerUnavailable: "Detail unavailable — showing what the cockpit knows.",
    drawerStatusDot: function (dot) { return "status: " + dotLabel(dot); },
    // section headings
    drawerSecContext: "Context fill — history",
    drawerSecCmd: "Last command",
    drawerSecState: "Current state",
    drawerSecSpec: "Spec",
    drawerSecThreads: "Threads",
    drawerSecInbox: "Inbox",
    drawerSecPlace: "Worktree / branch",
    drawerSecRaw: "Raw agent JSON",
    // current-state field labels
    drawerStatus: "status",
    drawerTask: "task",
    drawerStep: "step",
    drawerBlocked: "blocked on",
    drawerAttn: "attention",
    drawerMilestone: "milestone",
    // spec field labels (from agent_json)
    drawerScope: "scope",
    drawerOwns: "owns",
    drawerDepends: "depends on",
    drawerDoneWhen: "done when",
    drawerResume: "resume → next step",
    drawerPR: "PR",
    // small bits
    drawerNoCmd: "no command recorded yet",
    drawerExitOk: function (c) { return "exit " + c; },
    drawerNone: "—",
    drawerNoSpark: "not enough history to chart yet",
    drawerNoThreads: "no threads name this agent.",
    drawerNoInbox: "inbox empty.",
    drawerThreadOpen: "open",
    drawerAgo: function (ageTxt) { return ageTxt + " ago"; },
    drawerPrPrefix: "PR #",
    drawerRawShow: "show raw JSON",
    drawerRawHide: "hide raw JSON",
  };

  // The continuation command shown in the 95% banner (English; surfaces both spellings).
  function continuationCommand(repo) {
    return "/threadmill-resume" + (repo ? "   #  run: " + repo : "");
  }
  // m-ux-resume: the exact copyable command to revive a stopped run from where it died — cd into its
  // worktree, start claude, then /threadmill-resume (reads the safe + branch/worktree). Nothing is lost
  // (work is in git). Degrades to a plain /threadmill-resume line when worktree/branch are unknown.
  function resumeCommand(worktree, branch) {
    if (worktree) return "cd " + worktree + " && claude\n# then: /threadmill-resume" + (branch ? "   (branch " + branch + ")" : "");
    return "/threadmill-resume" + (branch ? "   # branch " + branch : "");
  }

  // ----------------------------------------------------------------------------------------------
  // Tiny DOM helpers — no framework, no deps (matching the rest of the panel).
  // ----------------------------------------------------------------------------------------------
  function el(tag, attrs, kids) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v == null || v === false) return;
        if (k === "class") node.className = v;
        else if (k === "text") node.textContent = v;
        else if (k === "html") node.innerHTML = v;
        else if (k.slice(0, 2) === "on" && typeof v === "function") node.addEventListener(k.slice(2), v);
        else if (k === "dataset") Object.keys(v).forEach(function (dk) { node.dataset[dk] = v[dk]; });
        else node.setAttribute(k, String(v));
      });
    }
    (kids || []).forEach(function (c) {
      if (c == null || c === false) return;
      node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return node;
  }
  function svgEl(tag, attrs, kids) {
    var node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { if (attrs[k] != null) node.setAttribute(k, String(attrs[k])); });
    (kids || []).forEach(function (c) { if (c) node.appendChild(c); });
    return node;
  }
  function clear(node) { while (node && node.firstChild) node.removeChild(node.firstChild); }

  // ----------------------------------------------------------------------------------------------
  // Formatters — mirror safe-table.mjs EXACTLY so the dashboard reads like the CLI table.
  //   *_age_ms fields are numeric durations (ms).  eta_ms / eta_step / step_since are ISO strings.
  // Everything is null-tolerant: a missing field renders as "—", never an exception.
  // ----------------------------------------------------------------------------------------------
  function fmtAge(ms) {
    if (ms == null || !isFinite(ms)) return "—";
    var s = Math.max(0, Math.floor(ms / 1000));
    if (s < 60) return s + "s";
    if (s < 3600) return Math.floor(s / 60) + "m";
    if (s < 86400) return Math.floor(s / 3600) + "h";
    return Math.floor(s / 86400) + "d";
  }
  function fmtUntil(iso) {
    var t = Date.parse(iso || "");
    if (!isFinite(t)) return "—";
    var d = t - Date.now();
    return (d < 0 ? "-" : "") + fmtAge(Math.abs(d));
  }
  function fmtSize(b) {
    if (b == null || !isFinite(b)) return "—";
    if (b < 1024) return b + "B";
    if (b < 1048576) return Math.round(b / 1024) + "K";
    if (b < 1073741824) return (b / 1048576).toFixed(b < 10485760 ? 1 : 0) + "M";
    return (b / 1073741824).toFixed(1) + "G";
  }
  function fmtPct(frac) {
    if (frac == null || !isFinite(frac)) return "—";
    return Math.round(frac * 100) + "%";
  }

  // Map safe-table's dot band (GREEN|YELLOW|RED) to m2's status-dot classes.
  //   GREEN → work (ok/green) · YELLOW → wait (warn/yellow) · RED → need (bad/red, pulsing).
  function dotClass(dot) {
    if (dot === "GREEN") return "work";
    if (dot === "YELLOW") return "wait";
    if (dot === "RED") return "need";
    return "idle";
  }
  function dotLabel(dot) {
    return ({ GREEN: "live", YELLOW: "lagging", RED: "stale", done: "done" })[dot] || "idle";
  }
  // ctxSev / metricsOf / contextFillOf now live in the PURE-CORE region at the top of this file
  // (they are decision logic, not formatting) — see ">>> PURE-CORE BEGIN".

  // ----------------------------------------------------------------------------------------------
  // Confer correlation — the row has no confer field, so we cross-reference /api/confer/list:
  // an agent is "in" a confer when its id appears in that confer's participants, same repo.
  // ----------------------------------------------------------------------------------------------
  function conferFor(repo, id, confers) {
    if (!Array.isArray(confers)) return null;
    for (var i = 0; i < confers.length; i++) {
      var c = confers[i];
      if (!c || c.repo !== repo) continue;
      var parts = Array.isArray(c.participants) ? c.participants : [];
      if (parts.indexOf(id) !== -1) return c.confer_id || null;
    }
    return null;
  }

  // ----------------------------------------------------------------------------------------------
  // ACK SURVIVAL — the compact-signal acknowledgement must outlive the next beat's full rebuild.
  // We key an agent by the run's stable `key` (m1's sha256-of-worktree-path) + id, remember which
  // ones have a sent signal, and re-apply that state to the freshly-built baton/banner button after
  // every render. `ackKey()` is the single source. Keying by the RUN KEY (not repo basename) means a
  // same-repo run on another branch/worktree never shares an ack with this one.
  // ----------------------------------------------------------------------------------------------
  var acked = Object.create(null); // "runKey\x00id" -> true once a compact signal landed
  function ackKey(runKey, id) { return String(runKey == null ? "" : runKey) + "\x00" + String(id == null ? "" : id); }

  // Paint a button into its "signal sent ✓" rest state (idempotent; used live + on re-apply).
  function markSent(btn) {
    if (!btn) return;
    btn.disabled = true;
    btn.textContent = STR.signalSent;
    btn.classList.add("sent");
    btn.setAttribute("aria-disabled", "true");
  }

  // The compact POST — shared by the 75% baton and the 95% banner button. We send the run's stable
  // `key` as the `repo` field: m1's pickRun is key-first (it resolves an exact run key BEFORE a repo
  // basename), so passing the key targets THIS run's worktree precisely — a same-repo run on another
  // branch never gets the signal by mistake. We also pass an explicit `key` for forward-safety (the
  // server ignores unknown body fields today). Records the ack (keyed runKey+id) so it survives
  // re-renders, flashes the triggering button, and never throws into the render loop.
  function sendCompact(id, key, btn) {
    if (!id) return;
    if (btn) { btn.disabled = true; btn.textContent = STR.signalSending; }
    panel.fetchJSON("/api/compact", { method: "POST", body: { id: id, repo: key, key: key } }).then(function () {
      acked[ackKey(key, id)] = true; // <- remembered across every future rebuild
      markSent(btn);
    }, function (err) {
      if (btn) { btn.disabled = false; btn.textContent = STR.signalError; }
      if (window.console) console.error("[dashboard] /api/compact failed:", err && err.message || err);
    });
  }

  // ==============================================================================================
  // PER-AGENT CONTEXT_FILL SERIES — the data behind the sparklines.
  //
  // We keep one cache entry per agent, keyed runKey\x00id (same key idiom as acks), holding the last
  // series we fetched + when. `seriesDirty` flags agents that have beaten since their last fetch, so
  // the SSE beat path can mark "this agent moved" WITHOUT itself fetching — the actual refetch is
  // gated on both dirtiness AND the TTL, and is kicked from the (debounced) render via ensureSeries.
  // A resolved fetch repaints ONLY that agent's live `.ctx-spark` node in place — it never triggers a
  // full re-render, so fetches can't cause render storms. Empty/failed → cached as [] (meter-only).
  // Keying by the run KEY (not repo basename) keeps two same-repo runs' series from colliding.
  // ==============================================================================================
  var seriesCache = Object.create(null); // "runKey\x00id" -> { series:[...], at:ms, loading:bool, ok:bool }
  var seriesDirty = Object.create(null);  // "runKey\x00id" -> true when the agent beat since last fetch

  function seriesKey(runKey, id) { return ackKey(runKey, id); } // identical keying to acks

  // Note that an agent beat (called from the SSE beat handler). Cheap: just flips the dirty bit so the
  // next render's ensureSeries knows this agent's series may have grown. Never fetches here. `runKey`
  // is the run's stable key (or null on a beats-only/legacy beat — see the SSE handler's resolution).
  function markAgentBeat(runKey, id) {
    if (id == null) return;
    seriesDirty[seriesKey(runKey, id)] = true;
  }

  // Resolve a beat's (repo basename, agent id) to the stable run KEY(s) the render keys series by, by
  // cross-referencing the last safe snapshot. The SSE beat carries only the repo basename, but the
  // series cache is keyed by g.key — so we flag the dirty bit under the matching run's KEY, not the
  // basename. A repo basename can map to several runs (two worktrees of one repo); flag every run that
  // both matches the basename AND actually lists this agent id, so the right card's curve refreshes.
  // If nothing matches yet (snapshot not in, or a fresh run), fall back to flagging under the basename
  // so the dirty bit isn't lost — the next render reconciles once the snapshot includes the run.
  function runKeysForBeat(repo, id) {
    var keys = [];
    var groups = Array.isArray(lastSnapshot) ? lastSnapshot : [];
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      if (!g || g.repo !== repo) continue;
      var rows = Array.isArray(g.rows) ? g.rows : [];
      var has = rows.some(function (r) { return r && String(r.id) === String(id); });
      if (has && g.key) keys.push(g.key);
    }
    return keys.length ? keys : [repo]; // fallback: basename (never silently drop the beat)
  }

  // Ensure we have a (fresh-enough) series for this agent, fetching at most once per TTL and only when
  // first-seen or freshly-dirtied. On success, repaint the agent's live sparkline in place. The fetch
  // is fire-and-forget and fully guarded — it can never throw into the render loop. `runKey` is the
  // run's stable key; we send it as the `repo` query param because /api/agent/beats resolves via the
  // same key-first pickRun, so the series comes from THIS run's worktree (not a same-repo sibling).
  function ensureSeries(runKey, id) {
    if (id == null) return;
    var key = seriesKey(runKey, id);
    var ent = seriesCache[key];
    var now = Date.now();
    if (ent && ent.loading) return;                         // a fetch is already in flight
    var firstSight = !ent;
    var stale = ent && (now - ent.at) > SERIES_TTL_MS && seriesDirty[key];
    if (!firstSight && !stale) return;                      // fresh + un-dirtied → nothing to do

    if (!ent) ent = seriesCache[key] = { series: [], at: 0, loading: false, ok: false };
    ent.loading = true;
    delete seriesDirty[key]; // consume the dirty flag now; a beat mid-flight will re-flag it

    var qs = "/api/agent/beats?repo=" + encodeURIComponent(runKey == null ? "" : runKey) +
             "&id=" + encodeURIComponent(id) + "&limit=" + SERIES_LIMIT;
    panel.fetchJSON(qs).then(function (out) {
      ent.loading = false;
      ent.at = Date.now();
      ent.ok = true;
      // rg2: the series is now the SOURCE of an agent's fill (see agentFillOf), so a landing series
      // can change what must be on screen — a meter appearing, a baton/banner crossing a threshold,
      // the run-level alert naming a new agent. Repaint the curve always; escalate to a full render
      // ONLY when the derived fill changed BAND (or appeared/disappeared), which is exactly when the
      // DOM shape moves. render() is signature-guarded, so an unchanged shape still takes the cheap
      // patch path — a correctness escalation, not a render storm.
      var before = latestFill(ent.series);
      ent.series = (out && Array.isArray(out.series)) ? out.series : [];
      var after = latestFill(ent.series);
      repaintSpark(runKey, id); // patch just this agent's curve, no render
      if (ctxSev(before) !== ctxSev(after)) render();
    }, function (err) {
      ent.loading = false;
      ent.at = Date.now(); // back off — don't hammer a failing endpoint every render
      ent.ok = false;
      if (window.console) console.warn("[dashboard] /api/agent/beats failed for " + id + ":", err && err.message || err);
      // leave ent.series as-is (last good, or []) → the meter still shows; no chart is drawn.
    });
  }

  // normalizeSeries (raw series → plottable {ts, fill} points) lives in PURE-CORE: it applies 1404.

  // Severity of a fill value → the data-sev the .sparkline CSS keys its stroke/area colour on.
  function sevOf(fill) { return ctxSev(fill) || "ok"; }

  // ----------------------------------------------------------------------------------------------
  // DRAW — build the inline-SVG sparkline content for a series into a given <svg.ctx-spark>. Zero
  // deps. x = point index across [PAD, W-PAD]; y = fill mapped so 1.0 is at the top. We paint, in z
  // order: a baseline area fill, a vertical green→yellow→orange gradient-stroked line (so the curve
  // reddens as it climbs), compact-drop ticks, then per-point hit targets (transparent, with a
  // <title> tooltip), and finally the glowing latest-point dot. The <svg>'s data-sev (driven by the
  // LATEST fill) tints the area + provides a sensible fallback stroke where the gradient isn't honoured.
  // ----------------------------------------------------------------------------------------------
  function drawSparkline(svg, rawSeries) {
    clear(svg);
    var pts = normalizeSeries(rawSeries);
    // 0 or 1 points → nothing meaningful to plot; collapse the seam (CSS hides an :empty svg).
    if (pts.length < 2) { svg.removeAttribute("data-sev"); return false; }

    var W = SPARK_W, H = SPARK_H, PAD = SPARK_PAD;
    var n = pts.length;
    var innerW = W - PAD * 2;
    var innerH = H - PAD * 2;
    var latest = pts[n - 1].fill;
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.setAttribute("data-sev", sevOf(latest));

    function xAt(i) { return PAD + (n === 1 ? innerW / 2 : (i / (n - 1)) * innerW); }
    function yAt(f) { return PAD + (1 - f) * innerH; } // fill 1.0 → top, 0.0 → bottom

    // Build the line path + the area path (line, then down to the baseline and back).
    var line = "";
    for (var i = 0; i < n; i++) line += (i ? "L" : "M") + xAt(i).toFixed(2) + " " + yAt(pts[i].fill).toFixed(2) + " ";
    var baseY = (H - PAD).toFixed(2);
    var area = "M" + xAt(0).toFixed(2) + " " + baseY + " " +
               line.replace(/^M/, "L") +
               "L" + xAt(n - 1).toFixed(2) + " " + baseY + " Z";

    // A per-svg unique gradient id (the vertical height→colour ramp). 95% is the very top band.
    var gid = "spk-" + (svg.__sparkGid || (svg.__sparkGid = "g" + Math.random().toString(36).slice(2, 9)));
    var defs = svgEl("defs", null, [
      svgEl("linearGradient", { id: gid, x1: "0", y1: "0", x2: "0", y2: "1" }, [
        svgEl("stop", { offset: "0", "stop-color": "var(--brand)" }),            // very top (≥95%) → orange/brand
        svgEl("stop", { offset: String(1 - BANNER_AT), "stop-color": "var(--chart-warn)" }), // 95% line → warn
        svgEl("stop", { offset: String(1 - BATON_AT), "stop-color": "var(--chart-warn)" }),  // 75% line → warn
        svgEl("stop", { offset: "1", "stop-color": "var(--chart-ok)" }),           // bottom (low) → green
      ]),
    ]);
    svg.appendChild(defs);

    // Severity guide-lines at 75% and 95% so the operator reads the curve against the contract bands.
    var grid = svgEl("g", { class: "spark-guides", "aria-hidden": "true" }, [
      svgEl("line", { class: "spark-grid", x1: PAD, y1: yAt(BATON_AT).toFixed(2), x2: W - PAD, y2: yAt(BATON_AT).toFixed(2) }),
      svgEl("line", { class: "spark-grid", x1: PAD, y1: yAt(BANNER_AT).toFixed(2), x2: W - PAD, y2: yAt(BANNER_AT).toFixed(2) }),
    ]);
    svg.appendChild(grid);

    svg.appendChild(svgEl("path", { class: "spark-area", d: area }));
    svg.appendChild(svgEl("path", { class: "spark-line", d: line.trim(), style: "stroke:url(#" + gid + ")" }));

    // Compact markers — wherever the fill drops sharply (a reset). Tick at the post-drop x.
    for (var j = 1; j < n; j++) {
      var drop = pts[j - 1].fill - pts[j].fill;
      if (drop >= COMPACT_DROP) {
        var cx = xAt(j).toFixed(2);
        svg.appendChild(svgEl("line", {
          class: "spark-compact", x1: cx, y1: PAD - 1, x2: cx, y2: H - PAD + 1,
        }, [svgEl("title", null, [document.createTextNode("compact · " + fmtPct(pts[j - 1].fill) + " → " + fmtPct(pts[j].fill))])]));
      }
    }

    // Per-point hover hit-targets (wide, transparent) carrying a {time, fill%} tooltip via <title>.
    for (var k = 0; k < n; k++) {
      var hx = xAt(k), hy = yAt(pts[k].fill);
      var tip = (pts[k].ts ? fmtClock(pts[k].ts) + " · " : "") + fmtPct(pts[k].fill);
      svg.appendChild(svgEl("circle", { class: "spark-hit", cx: hx.toFixed(2), cy: hy.toFixed(2), r: 5 },
        [svgEl("title", null, [document.createTextNode(tip)])]));
    }

    // The glowing latest-point dot (drawn last so it sits on top), with its own tooltip.
    var lx = xAt(n - 1), ly = yAt(latest);
    svg.appendChild(svgEl("circle", { class: "spark-dot", cx: lx.toFixed(2), cy: ly.toFixed(2), r: 2.4 },
      [svgEl("title", null, [document.createTextNode(
        (pts[n - 1].ts ? fmtClock(pts[n - 1].ts) + " · " : "") + STR.sparkNow + fmtPct(latest))])]));
    return true;
  }

  // Repaint the live `.ctx-spark` for one agent from its cached series, in place (no render). Finds
  // the agent's row by its [data-agent] marker within the run scoped by its stable [data-run] KEY
  // (not the repo basename — so a same-repo sibling run's identically-id'd agent isn't matched).
  // Tolerant of a missing node (the agent may have scrolled out / been re-rendered) — no-ops then.
  function repaintSpark(runKey, id) {
    if (!rootEl || id == null) return;
    var ent = seriesCache[seriesKey(runKey, id)];
    var sel = '.run[data-run="' + cssAttr(runKey) + '"] tr[data-agent="' + cssAttr(id) + '"] .ctx-spark';
    var svg;
    try { svg = rootEl.querySelector(sel); } catch (e) { svg = null; }
    if (svg) drawSparkline(svg, ent ? ent.series : []);
    // If the drawer is showing this same agent, repaint its (larger) context-history sparkline too.
    if (drawerState.open && String(drawerState.runKey) === String(runKey) && String(drawerState.id) === String(id)) {
      renderDrawer();
    }
  }

  // ==============================================================================================
  // rg2 §8.2 — THE ORCHESTRATOR'S OWN FILL (the run-row meter).
  //
  // The Threadmill itself has a context window, and when IT fills the whole run stalls — so the run
  // row carries the orchestrator's fill beside the Peasant counters. Its series is the SAME
  // <id>.metrics.jsonl the per-agent sparklines read, via the already-id-generic
  // GET /api/agent/beats?repo=<runKey>&id=<orchestrator-id>. No server change is needed (and none is
  // mine to make): only the id differs.
  //
  // READ-BOTH: the orchestrator's beat id is being renamed traktor→threadmill run-wide, so we probe
  // `threadmill` first and fall back to `traktor`, remembering per run WHICH id answered so the probe
  // costs one request per run per TTL from then on. One entry per RUN (not per agent), fetched only
  // for runs actually on screen, TTL-throttled, and hard-guarded — it can never throw into render.
  // ==============================================================================================
  var orchCache = Object.create(null); // runKey -> { fill:0..1|null, id:<which id answered>|null, at:ms, loading, ok }

  // ----------------------------------------------------------------------------------------------
  // rg2 — WHERE AN AGENT'S FILL ACTUALLY COMES FROM.
  //
  // `contextFillOf(row)` reads beacon.metrics off the row — but safe-table's rows carry NO metrics
  // field at all (safe-table.mjs:217-232), so that read is null for every real agent and the 75/95
  // baton/banner has been inert since it shipped. The value that DOES exist is the per-agent metrics
  // SERIES the sparkline already fetches: <beats_dir>/<id>.metrics.jsonl via /api/agent/beats. So the
  // fill is resolved row-FIRST (a future server that folds metrics into the row wins immediately),
  // then from the newest real point of that agent's cached series. Unknown-under-1404 points are
  // skipped by latestFill, so a tail of estimated zeros never masks the last real reading.
  //
  // Consequence for the callers: the series must be fetched even when the row shows no fill (the
  // old code only fetched it once a fill was already known — a deadlock that kept the cell empty
  // forever). ctxCellKids now kicks ensureSeries unconditionally.
  // ----------------------------------------------------------------------------------------------
  function agentFillOf(runKey, row) {
    var f = contextFillOf(row);
    if (f != null) return f;
    if (!row || row.id == null) return null;
    var ent = seriesCache[seriesKey(runKey, row.id)];
    return latestFill(ent && ent.series);
  }

  function orchEntry(runKey) { return orchCache[String(runKey)] || null; }

  // The orchestrator's current fill for a run, or null when unknown ("no data" per decision 1404).
  function orchFillOf(runKey) {
    var ent = orchEntry(runKey);
    return ent ? ent.fill : null;
  }

  // Fetch (at most once per ORCH_TTL_MS per run) the orchestrator's series, trying the ids in order
  // until one yields a real (non-unknown) value. On land, patch just this run's meter in place — no
  // render, so this can never cause a render storm.
  function ensureOrchFill(runKey) {
    if (runKey == null) return;
    var key = String(runKey);
    var ent = orchCache[key];
    var now = Date.now();
    if (ent && ent.loading) return;
    if (ent && (now - ent.at) < ORCH_TTL_MS) return;
    if (!ent) ent = orchCache[key] = { fill: null, id: null, at: 0, loading: false, ok: false };
    ent.loading = true;

    // Probe the remembered id first (it answered last time), then the rest in ORCH_IDS order.
    var ids = ent.id ? [ent.id].concat(ORCH_IDS.filter(function (x) { return x !== ent.id; })) : ORCH_IDS.slice();

    function attempt(i) {
      if (i >= ids.length) {                    // no id carried a real value → honest "no data"
        ent.loading = false; ent.at = Date.now(); ent.ok = true; ent.fill = null; ent.id = null;
        patchOrchMeter(runKey);
        return;
      }
      var id = ids[i];
      var qs = "/api/agent/beats?repo=" + encodeURIComponent(key) +
               "&id=" + encodeURIComponent(id) + "&limit=" + SERIES_LIMIT;
      panel.fetchJSON(qs).then(function (out) {
        var fill = latestFill(out && out.series);
        if (fill == null) return attempt(i + 1);  // this id has no real reading → try the next
        ent.loading = false; ent.at = Date.now(); ent.ok = true; ent.fill = fill; ent.id = id;
        patchOrchMeter(runKey);
      }, function (err) {
        if (window.console) console.warn("[dashboard] /api/agent/beats failed for orchestrator " + id + ":", err && err.message || err);
        attempt(i + 1);
      });
    }
    attempt(0);
  }

  // ==============================================================================================
  // rg2 decision 1401 — RESUME-FRESHNESS PROBE (the "/clear now" vs "/t-scr now" wording).
  //
  // The rule itself is pure (resumeIsFresh, in PURE-CORE); this is only its plumbing. It reuses the
  // drawer's /api/agent/detail cache — the very same route, the very same cache entries — so an
  // agent whose drawer the operator already opened costs nothing extra. It runs ONLY for agents the
  // alert already names (≥75%), so the fan-out is a handful of requests at most, and it backs off
  // hard on failure (DETAIL_RETRY_MS) so a 500ing route can never turn render into a fetch storm.
  //
  // UNKNOWN IS SAFE: while the probe is in flight (or after it failed) resumeFreshFor returns null,
  // which recommendFor treats exactly like "not fresh" → the always-safe "/t-scr now". The wording
  // can only ever be UPGRADED to "/clear now" by positive evidence.
  // ==============================================================================================
  function resumeFreshFor(runKey, id) {
    var ent = detailCache[detailKey(runKey, id)];
    if (!ent || !ent.ok || !ent.detail) return null;   // unknown → the safe recommendation
    return resumeIsFresh(ent.detail);
  }

  // Probe one at-risk agent's detail, TTL-throttled and failure-backed-off. On land, re-render ONLY
  // if the recommendation actually changed (render() is signature-driven, so an unchanged model is a
  // no-op anyway — but skipping the call keeps the beat path quiet).
  function ensureResumeFreshness(runKey, id) {
    if (id == null) return;
    var k = detailKey(runKey, id);
    var ent = detailCache[k];
    var now = Date.now();
    if (ent && ent.loading) return;
    if (ent && ent.ok && (now - (ent.at || 0)) < DETAIL_TTL_MS) return;   // fresh enough
    if (ent && !ent.ok && (now - (ent.at || 0)) < DETAIL_RETRY_MS) return; // failed recently → back off
    var before = resumeFreshFor(runKey, id);
    fetchDetail(runKey, id, true, function () {
      if (resumeFreshFor(runKey, id) !== before) render();
    });
  }

  // Escape a value for safe use inside a CSS attribute-selector string ([x="..."]). Vanilla; avoids
  // CSS.escape (not universal) and just backslash-escapes the few chars that matter in our ids/repos.
  function cssAttr(v) { return String(v == null ? "" : v).replace(/["\\]/g, "\\$&"); }

  // A short wall-clock label for tooltips. ISO-ish ts → HH:MM:SS; anything else → as-is (truncated).
  function fmtClock(ts) {
    var t = Date.parse(ts);
    if (isFinite(t)) {
      var d = new Date(t);
      var p = function (x) { return (x < 10 ? "0" : "") + x; };
      return p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
    }
    var s = String(ts);
    return s.length > 12 ? s.slice(0, 12) : s;
  }

  // ----------------------------------------------------------------------------------------------
  // The refined CONTEXT METER — a glow-fill bar whose colour is driven by severity (ok→warn→bad via
  // the chart vars), now crowned by a TIME-SERIES sparkline of the agent's context_fill history.
  //
  // The `.ctx-spark` <svg> is painted SYNCHRONOUSLY here from the agent's cached series (so a re-render
  // doesn't lose the curve and doesn't refetch). If the cache is empty/cold the svg stays :empty and
  // CSS collapses it — the meter alone reads as the "current" value. The async ensureSeries (kicked
  // from buildAgentRow) fills/refreshes the cache and repaints this same node in place when data lands.
  // ----------------------------------------------------------------------------------------------
  function buildContextMeter(runKey, id, fill) {
    var sev = ctxSev(fill);
    var pct = Math.round(fill * 100);

    var spark = svgEl("svg", {
      class: "sparkline ctx-spark",
      preserveAspectRatio: "none", "aria-hidden": "true",
      "data-agent": id == null ? "" : id,
    }, []);
    // Paint from cache synchronously (no fetch). Cold cache → :empty → collapsed by CSS.
    var ent = seriesCache[seriesKey(runKey, id)];
    if (ent && ent.series && ent.series.length) drawSparkline(spark, ent.series);

    var meter = el("div", { class: "ctx-meter", title: "context fill " + fmtPct(fill), dataset: { sev: sev } }, [
      el("div", { class: "ctx-fill", style: "width:" + pct + "%" }, [el("span", { class: "ctx-sheen" })]),
      el("span", { class: "ctx-pct mono", text: fmtPct(fill) }),
    ]);

    return el("div", { class: "ctx-wrap" }, [spark, meter]);
  }

  // ----------------------------------------------------------------------------------------------
  // RENDER — pure: takes the safe snapshot + confer list, rebuilds the root. Cheap enough to
  // re-run on every (debounced) beat; ack state is re-applied afterwards so it never flashes away.
  // ----------------------------------------------------------------------------------------------
  // `runKey` is the run's stable key (m1's sha256-of-worktree-path) used for ack/series keying + the
  // compact target; `repo` is the basename, used only for confer correlation (the confer list is
  // keyed by repo basename). Threading both keeps a same-repo sibling run from sharing acks/series.
  // The five cells of an agent row are built by these per-cell child-builders. They are the SINGLE
  // source for a cell's contents — buildAgentRow assembles them into a fresh <tr>, and patchAgentRow
  // (the per-beat path) calls the SAME builders to regenerate ONLY the cells whose value changed,
  // mutating the existing <td> in place rather than replacing the row node. Keeping them factored this
  // way is what lets a beat update a row without flicker while guaranteeing identical markup.

  // — c-id: status dot + peasant icon + id + milestone —
  function idCellKids(row, dc, dot) {
    return [
      el("span", { class: "agent-id" }, [
        el("span", { class: "st " + dc, title: "dot: " + dot }),
        el("i", { class: "peasant-ic", "aria-hidden": "true" }),
        el("b", { text: row.id || "—" }),
      ]),
      row.milestone ? el("div", { class: "faint agent-ms mono", text: row.milestone }) : null,
    ];
  }

  // — c-task: status text + task + current step + confer membership —
  function taskCellKids(row, dc, dot, confer) {
    var stepLine = row.step
      ? el("div", { class: "muted agent-step", title: row.step_since ? "since " + row.step_since : "" },
          [el("span", { class: "k", text: "step" }), el("span", { class: "ink", text: String(row.step) })])
      : null;
    var conferLine = confer
      ? el("div", { class: "agent-confer" }, [el("span", { class: "tag s", text: "confer" }), el("span", { class: "mono", text: confer })])
      : null;
    return [
      el("span", { class: "stt " + dc, text: (row.status || "—") + " · " + dotLabel(dot) }),
      el("div", { class: "agent-task", title: row.task || "", text: row.task || "—" }),
      stepLine,
      conferLine,
    ];
  }

  // — c-meta: PR / blocked-on / attention badges —
  function metaCellKids(row) {
    var meta = [];
    if (row.pr) meta.push(el("a", { class: "pill", href: "#", title: "PR #" + row.pr, text: "PR #" + row.pr }));
    if (row.blocked_on) meta.push(el("span", { class: "badge bad-edge", title: "blocked on", text: "⛔ " + row.blocked_on }));
    if (row.help) meta.push(el("span", { class: "badge warn-edge", text: "needs help" }));
    if (row.attn) meta.push(el("span", { class: "badge warn-edge", title: "attention", text: "⚑ " + row.attn }));
    if (row.exit != null && row.exit !== 0) meta.push(el("span", { class: "pill exit-pill", text: "exit " + row.exit }));
    return [meta.length ? el("div", { class: "agent-meta" }, meta) : el("span", { class: "faint", text: "—" })];
  }

  // — c-clocks: ETA + clocks (beat / commit / heartbeat ages, worktree size, diff) —
  function clocksCellKids(row) {
    return [
      el("div", null, [el("span", { class: "k", text: "eta" }), el("span", { class: "mono", text: fmtUntil(row.eta_ms) + "/" + fmtUntil(row.eta_step) })]),
      el("div", { class: "muted clock-line" }, [
        el("span", { class: "k", text: "beat" }), el("span", { class: "mono", text: fmtAge(row.beat_age_ms) }),
        el("span", { class: "dot-sep" }), el("span", { class: "k", text: "cmt" }), el("span", { class: "mono", text: fmtAge(row.commit_age_ms) }),
        el("span", { class: "dot-sep" }), el("span", { class: "k", text: "hb" }), el("span", { class: "mono", text: fmtAge(row.heartbeat_age_ms) }),
      ]),
      el("div", { class: "faint clock-line" }, [
        el("span", { class: "k", text: "wt" }), el("span", { class: "mono", text: fmtSize(row.wt_bytes) }),
        el("span", { class: "dot-sep" }), el("span", { class: "k", text: "diff" }), el("span", { class: "mono", text: row.diff_lines == null ? "—" : String(row.diff_lines) }),
      ]),
    ];
  }

  // — c-ctx: refined context meter + sparkline + the 75% compact baton (only when metrics present) —
  // Builds the cell's children AND kicks the (cached/throttled) series fetch. The baton's compact key
  // (data-compact) is preserved across rebuilds so reapplyAcks re-marks a "signal sent ✓" baton.
  function ctxCellKids(runKey, row, fill) {
    var ctxKids = [];
    // Kick a (cached/throttled) fetch of this agent's series FIRST and unconditionally: the series is
    // where the fill actually comes from (see agentFillOf), so gating the fetch on an already-known
    // fill — as this did — meant the cell could never light up at all.
    ensureSeries(runKey, row.id);
    if (fill != null) {
      ctxKids.push(buildContextMeter(runKey, row.id, fill));
      // m-ctx-baton: the SAVE-TO-SAFE baton beside the fill chart — yellow at ≥75%, red alarm at ≥95%.
      // Clicking delivers /threadmill-scr to the agent (save→/clear→resume), one path, the command.
      if (fill >= BATON_AT) {
        var batonCrit = fill >= BANNER_AT;
        var baton = el("button", {
          class: "baton" + (batonCrit ? " baton-crit" : ""), type: "button", title: STR.batonTitle(row.id),
          dataset: { compact: ackKey(runKey, row.id) },
        }, [STR.batonForceCompact]);
        // stopPropagation so clicking the baton delivers the command WITHOUT opening the drawer.
        baton.addEventListener("click", function (e) { e.stopPropagation(); sendCompact(row.id, runKey, baton); });
        ctxKids.push(baton);
      }
    } else {
      ctxKids.push(el("span", { class: "faint ctx-none", title: STR.ctxNoneTitle, text: STR.ctxNone }));
    }
    return ctxKids;
  }

  function buildAgentRow(runKey, repo, row, confers) {
    row = row || {};
    var dot = row.dot || "idle";
    var dc = dotClass(dot);
    var confer = conferFor(repo, row.id, confers);
    var fill = agentFillOf(runKey, row);

    var idCell = el("td", { class: "c-id" }, idCellKids(row, dc, dot));
    var taskCell = el("td", { class: "c-task" }, taskCellKids(row, dc, dot, confer));
    var metaCell = el("td", { class: "c-meta" }, metaCellKids(row));
    var clocksCell = el("td", { class: "agent-clocks c-clocks" }, clocksCellKids(row));
    var ctxCell = el("td", { class: "agent-ctx c-ctx" }, ctxCellKids(runKey, row, fill));

    var tr = el("tr", {
      class: "agent-row" + (dot === "RED" ? " row-stale" : ""),
      dataset: { agent: row.id || "" },
      tabindex: "0", role: "button", title: STR.drawerRowHint, "aria-label": (row.id || "agent") + " — " + STR.drawerRowHint,
    }, [idCell, taskCell, metaCell, clocksCell, ctxCell]);
    // Click the row → open the drill-in drawer (baton/banner buttons stopPropagation, so they don't).
    tr.addEventListener("click", function () { openDrawer(runKey, repo, row.id); });
    tr.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openDrawer(runKey, repo, row.id); }
    });
    return tr;
  }

  // PATCH ONE EXISTING agent <tr> in place from a fresh row snapshot — the heart of the no-flicker
  // refresh. We mutate ONLY the cells whose rendered value actually changed, leaving every other node
  // (and the row itself, its focus, its drawer-open handler) untouched:
  //   • c-id      — status dot CLASS (.st.work/.wait/.need…) + the milestone line, when they differ;
  //   • c-task    — the .stt status/band text+class, the task text/title, the step + confer lines;
  //   • c-meta    — the PR/blocked/help/attn/exit badge cluster (rebuilt only if the set changed);
  //   • c-clocks  — the eta + beat/cmt/hb + wt/diff readouts (these tick every beat — always refreshed);
  //   • c-ctx     — the meter sev/fill/%, the baton's presence; the sparkline is repainted by its own
  //                 in-place path (repaintSpark) so it is NOT rebuilt here. The baton's data-compact ack
  //                 key is identical across rebuilds, so reapplyAcks keeps a "signal sent ✓" alive.
  // Each cell is compared by a cheap content signature; if unchanged we skip it entirely (the common
  // case is only the clocks ticking), so the DOM churn per beat is minimal. Returns nothing; never throws.
  function patchAgentRow(tr, runKey, repo, row, confers) {
    if (!tr) return;
    row = row || {};
    var dot = row.dot || "idle";
    var dc = dotClass(dot);
    var confer = conferFor(repo, row.id, confers);
    var fill = agentFillOf(runKey, row);

    // row-level: the .row-stale shoulder follows the RED band.
    var wantStale = dot === "RED";
    if (tr.classList.contains("row-stale") !== wantStale) tr.classList.toggle("row-stale", wantStale);

    // c-id — only touch the status dot class + milestone (id never changes for a given [data-agent]).
    var idCell = tr.querySelector(".c-id");
    if (idCell) {
      var stDot = idCell.querySelector(".st");
      if (stDot && stDot.className !== "st " + dc) { stDot.className = "st " + dc; stDot.title = "dot: " + dot; }
      var msEl = idCell.querySelector(".agent-ms");
      var msText = row.milestone || "";
      if (msText) {
        if (!msEl) idCell.appendChild(el("div", { class: "faint agent-ms mono", text: msText }));
        else if (msEl.textContent !== msText) msEl.textContent = msText;
      } else if (msEl) { msEl.parentNode.removeChild(msEl); }
    }

    // c-task — replace contents only when the composed text/class signature changed.
    var taskCell = tr.querySelector(".c-task");
    if (taskCell) {
      var taskSig = dc + "\x1f" + (row.status || "—") + "\x1f" + (row.task || "—") + "\x1f" +
        (row.step != null ? String(row.step) : "") + "\x1f" + (confer || "");
      if (taskCell.__sig !== taskSig) { replaceChildren(taskCell, taskCellKids(row, dc, dot, confer)); taskCell.__sig = taskSig; }
    }

    // c-meta — rebuild the badge cluster only when the set of badges changed.
    var metaCell = tr.querySelector(".c-meta");
    if (metaCell) {
      var metaSig = [row.pr || "", row.blocked_on || "", row.help ? "1" : "", row.attn || "",
        (row.exit != null && row.exit !== 0) ? String(row.exit) : ""].join("\x1f");
      if (metaCell.__sig !== metaSig) { replaceChildren(metaCell, metaCellKids(row)); metaCell.__sig = metaSig; }
    }

    // c-clocks — the live clocks; refresh whenever any age/size/diff readout changed (usually every beat).
    var clocksCell = tr.querySelector(".c-clocks");
    if (clocksCell) {
      var clkSig = [fmtUntil(row.eta_ms), fmtUntil(row.eta_step), fmtAge(row.beat_age_ms),
        fmtAge(row.commit_age_ms), fmtAge(row.heartbeat_age_ms), fmtSize(row.wt_bytes),
        row.diff_lines == null ? "—" : String(row.diff_lines)].join("\x1f");
      if (clocksCell.__sig !== clkSig) { replaceChildren(clocksCell, clocksCellKids(row)); clocksCell.__sig = clkSig; }
    }

    // c-ctx — update the meter (sev + fill width + %) + baton presence in place; the sparkline is left
    // for repaintSpark. We patch the meter's DOM rather than rebuild it, so its width transition is kept;
    // the baton is only rebuilt when it appears/disappears across the 75% / 95% bands.
    var ctxCell = tr.querySelector(".c-ctx");
    if (ctxCell) patchCtxCell(ctxCell, runKey, row, fill);
  }

  // Patch the context cell in place. The meter bar (.ctx-meter) is MUTATED (its data-sev, the fill
  // width + the % text) so its CSS width transition survives — never rebuilt on a beat. The sparkline
  // <svg.ctx-spark> is left alone here (repaintSpark owns it). The 75% baton / 95%-band emptiness is
  // reconciled: add the baton when crossing into [75%,95%), remove it when leaving. The "no metrics"
  // placeholder ↔ meter transition (metrics arriving / vanishing) rebuilds the cell once.
  function patchCtxCell(ctxCell, runKey, row, fill) {
    var hasMeterNow = !!ctxCell.querySelector(".ctx-wrap");
    var wantMeter = fill != null;
    if (wantMeter !== hasMeterNow) { // metrics just arrived or vanished → one structural rebuild of THIS cell
      replaceChildren(ctxCell, ctxCellKids(runKey, row, fill));
      return;
    }
    if (!wantMeter) return; // still no metrics → nothing to patch

    // Mutate the meter bar in place (keeps the width transition; no flicker).
    var sev = ctxSev(fill);
    var meter = ctxCell.querySelector(".ctx-meter");
    if (meter) {
      if (meter.dataset.sev !== sev) meter.dataset.sev = sev;
      meter.title = "context fill " + fmtPct(fill);
      var bar = meter.querySelector(".ctx-fill");
      var pctStr = Math.round(fill * 100) + "%";
      if (bar && bar.style.width !== pctStr) bar.style.width = pctStr;
      var pctEl = meter.querySelector(".ctx-pct");
      var pctTxt = fmtPct(fill);
      if (pctEl && pctEl.textContent !== pctTxt) pctEl.textContent = pctTxt;
    }

    // Reconcile the 75% baton (present only in [75%,95%)). repaintSpark keeps the sparkline current.
    var wantBaton = fill >= BATON_AT && fill < BANNER_AT;
    var baton = ctxCell.querySelector(".baton");
    if (wantBaton && !baton) {
      var b = el("button", {
        class: "baton", type: "button", title: STR.batonTitle(row.id),
        dataset: { compact: ackKey(runKey, row.id) },
      }, [STR.batonForceCompact]);
      b.addEventListener("click", function (e) { e.stopPropagation(); sendCompact(row.id, runKey, b); });
      if (acked[ackKey(runKey, row.id)]) markSent(b); // survive: a previously-acked baton stays sent
      ctxCell.appendChild(b);
    } else if (!wantBaton && baton) {
      baton.parentNode.removeChild(baton);
    }
    repaintSpark(runKey, row.id); // patch just this agent's curve from cache (no fetch, no rebuild)
  }

  // Replace a node's children with a fresh kid list (filtering nulls), without touching the node
  // itself. The shared in-place primitive used by the cell patchers above and the header patcher.
  function replaceChildren(node, kids) {
    if (!node) return;
    clear(node);
    (kids || []).forEach(function (c) {
      if (c == null || c === false) return;
      node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
  }

  // The ≥95% banner for an agent — rendered ABOVE its run's table, blinking & non-red, with the
  // continuation command and a "compact now" button that POSTs /api/compact. `runKey` is the compact
  // target + ack key (the stable run key); `repo` is the human-readable name in the continuation hint.
  function buildBanner(runKey, repo, row) {
    var cmd = continuationCommand(repo);
    var btn = el("button", {
      class: "baton", type: "button", title: STR.bannerBtnTitle,
      dataset: { compact: ackKey(runKey, row.id) },
    }, [STR.bannerBtn]);
    btn.addEventListener("click", function () { sendCompact(row.id, runKey, btn); });
    return el("div", { class: "banner-attention", role: "alert", dataset: { agent: row.id || "" } }, [
      el("span", { class: "banner-icon", "aria-hidden": "true", text: "▲" }),
      el("div", { class: "banner-body" }, [
        el("div", { class: "banner-lead" }, [
          el("b", { text: row.id || "agent" }),
          el("span", { text: STR.bannerCtx }),
          el("span", { class: "mono banner-fill", text: fmtPct(agentFillOf(runKey, row)) }),
          el("span", { text: STR.bannerSentence }),
        ]),
        el("code", { class: "banner-cmd pill", text: cmd }),
      ]),
      btn,
    ]);
  }

  // ==============================================================================================
  // rg2 §8.2 — THE RUN-LEVEL CONTEXT-FILL ALERT.
  //
  // The per-agent baton (≥75%) and banner (≥95%) live INSIDE a run's table, so they are invisible
  // while the run is collapsed — and a run whose Threadmill is about to lose its context is exactly
  // the run you must see without expanding anything. So this alert rides the run HEADER: one line
  // per run, naming every Peasant at/over 75%, each with its fill and decision 1401's recommendation.
  //
  // DISPLAY-ONLY, by decision 1405: it does not deliver anything (§8.4's auto-nudge is deferred —
  // backlog 20260711-0200-defer-auto-nudge.md). The existing baton stays the one delivery path; this
  // only tells the operator WHAT to run and WHERE.
  //
  // It DOES fetch a run's rows when it has none — once per run, see runAlertModel. That is a change
  // from the original lazy rule ("read the cache, never fetch"), and backlog 20260812-0200 is why:
  // under that rule the alert could only fire for a run somebody had already expanded, which is the
  // one situation where it adds nothing. An alarm that requires you to open the thing first is not
  // an alarm. What it costs is one request per discovered run for the life of the session.
  // ==============================================================================================

  // The model for one run's alert, or null.
  //
  // IT FETCHES ITS OWN ROWS, ONCE (cs7; backlog 20260812-0200). This used to read `runDetailCache`
  // and give up when it was cold, on the lazy model's stated rule: read the cache, never fetch.
  // The consequence was that the alert could only ever fire for a run somebody
  // had already expanded: a Peasant at 96% in a run whose detail was never fetched raised NOTHING,
  // and Completed/Dead runs start collapsed, so that was most of them. An alert you have to go
  // looking for is not an alert. The light `/api/runs` list carries no agent ids, so there is no
  // cheaper source for "which agents, at what fill" than the run's own rows.
  // The cost is bounded and one-shot: `fetchRunDetail` is first-sight/in-flight guarded and this
  // kick is `!ent` only, so it is ONE request per discovered run for the life of the session — the
  // lazy model's per-run cost paid once, rather than never. It lands via render() like any other
  // detail fetch, and `:fa` is already in the structure signature, so the alert appears by itself.
  function runAlertModel(runKey) {
    var ent = runDetailCache[runKey];
    var detail = ent && ent.detail ? ent.detail : null;
    if (!detail || !Array.isArray(detail.rows)) {
      if (!ent) fetchRunDetail(runKey);   // first sight only: a failed fetch is not retried from here
      return null;
    }
    // The alert must work on a COLLAPSED run (that is its whole point), and a collapsed run renders no
    // agent rows — so nothing else would ever fetch its agents' series. Kick them here; ensureSeries is
    // first-sight/TTL-guarded, so this is one request per agent per window, not per render.
    detail.rows.forEach(function (r) { if (r && r.id != null) ensureSeries(runKey, r.id); });
    var model = fillAlertModel(
      detail.rows,
      function (id) { return resumeFreshFor(runKey, id); },
      function (row) { return agentFillOf(runKey, row); }
    );
    if (model) model.agents.forEach(function (a) { ensureResumeFreshness(runKey, a.id); });
    return model;
  }

  // A compact signature of the alert so structureSig can decide rebuild-vs-patch: the severity plus
  // each named agent and its recommendation. The FILL NUMBERS are deliberately absent — they ride
  // the patch path (a fill ticking 0.81→0.83 must not rebuild the header).
  function alertSig(model) {
    if (!model) return "-";
    return model.sev + "[" + model.agents.map(function (a) { return a.id + ":" + (a.rec || "-"); }).join(",") + "]";
  }

  // One "<id> 84% → /t-scr now" chip. `data-agent` keys it for the patch path.
  function alertAgentChip(a) {
    var recText = a.rec === "clear" ? STR.recClear : STR.recScr;
    var recTitle = a.rec === "clear" ? STR.recClearTitle : STR.recScrTitle;
    return el("span", { class: "fa-agent", dataset: { agent: a.id, sev: a.sev } }, [
      el("b", { class: "fa-id", text: a.id }),
      el("span", { class: "fa-pct mono", text: fmtPct(a.fill) }),
      el("span", { class: "fa-arrow", "aria-hidden": "true", text: "→" }),
      el("code", { class: "fa-rec pill", title: recTitle, text: recText }),
    ]);
  }

  function buildFillAlert(model) {
    if (!model) return null;
    var crit = model.sev === "crit";
    return el("div", {
      class: "run-fill-alert", role: "status", title: STR.fillAlertTitle, dataset: { sev: model.sev },
    }, [
      el("span", { class: "fa-lead" }, [
        el("span", { class: "fa-icon", "aria-hidden": "true", text: crit ? "▲" : "⚠" }),
        el("b", { class: "fa-title", text: crit ? STR.fillAlertCrit : STR.fillAlertWarn }),
        el("span", { class: "faint fa-count", text: STR.fillAlertLead(model.agents.length) }),
        // decision 1404: say plainly that these readings are only as good as what agents report.
        el("span", { class: "faint fa-est", title: STR.fillAlertEstimatedTitle, text: STR.fillAlertEstimated }),
      ]),
      el("div", { class: "fa-agents" }, model.agents.map(alertAgentChip)),
    ]);
  }

  // Patch an existing alert's per-agent fill percentages in place (the ids + recommendations are in
  // the structure signature, so if THOSE changed we were rebuilt instead and never get here).
  function patchFillAlert(runKey, model) {
    var sec;
    try { sec = rootEl.querySelector('.run[data-run="' + cssAttr(runKey) + '"] .run-fill-alert'); } catch (e) { sec = null; }
    if (!sec || !model) return;
    if (sec.dataset.sev !== model.sev) sec.dataset.sev = model.sev;
    model.agents.forEach(function (a) {
      var chip;
      try { chip = sec.querySelector('.fa-agent[data-agent="' + cssAttr(a.id) + '"]'); } catch (e) { chip = null; }
      if (!chip) return;
      if (chip.dataset.sev !== a.sev) chip.dataset.sev = a.sev;
      var pct = chip.querySelector(".fa-pct"), txt = fmtPct(a.fill);
      if (pct && pct.textContent !== txt) pct.textContent = txt;
    });
  }

  // ----------------------------------------------------------------------------------------------
  // rg2 §8.2 — the ORCHESTRATOR fill meter that rides the run's identity sub-line, right beside the
  // Peasant counters. Same visual language as the per-agent meter (.ctx-meter + severity colouring)
  // so it needs no new palette, with an explicit "threadmill" key so it never reads as a Peasant.
  // A null fill renders "no data" (decision 1404) — never 0%.
  // ----------------------------------------------------------------------------------------------
  function buildOrchMeter(runKey, fill) {
    var kids = [
      el("span", { class: "of-k mono", text: STR.orchFillKey }),
    ];
    if (fill == null) {
      kids.push(el("span", { class: "faint of-none", title: STR.orchFillNoneTitle, text: STR.orchFillNone }));
    } else {
      kids.push(el("div", { class: "ctx-meter of-meter", dataset: { sev: ctxSev(fill) } }, [
        el("div", { class: "ctx-fill", style: "width:" + Math.round(fill * 100) + "%" }, [el("span", { class: "ctx-sheen" })]),
        el("span", { class: "ctx-pct mono", text: fmtPct(fill) }),
      ]));
    }
    return el("div", {
      class: "run-orch-fill", title: STR.orchFillTitle(fill == null ? "" : fmtPct(fill)),
      dataset: { run: runKey, sev: fill == null ? "none" : ctxSev(fill) },
    }, kids);
  }

  // Patch the orchestrator meter in place when its series lands / moves. Only the WIDTH + text change
  // here; a none→value transition flips a data attribute the signature watches, so that path rebuilds.
  function patchOrchMeter(runKey) {
    if (!rootEl) return;
    var fill = orchFillOf(runKey);
    var node;
    try { node = rootEl.querySelector('.run-orch-fill[data-run="' + cssAttr(runKey) + '"]'); } catch (e) { node = null; }
    if (!node) return;
    var sev = fill == null ? "none" : ctxSev(fill);
    if (node.dataset.sev !== sev) {
      // Presence/severity changed → the DOM SHAPE must change, which only renderStructure can do.
      // The signature carries ":of<sev>", so a render() here re-enters on the structural path.
      // RE-ENTRANCY GUARD: patchData also calls this, and patchData runs INSIDE render() — calling
      // render() from there would recurse. Inside a render the signature has already decided (and
      // matches, or we would not be on the patch path), so we simply return and let it stand.
      if (!inRender) render();
      return;
    }
    var meter = node.querySelector(".of-meter");
    if (!meter || fill == null) return;
    var bar = meter.querySelector(".ctx-fill");
    if (bar) bar.style.width = Math.round(fill * 100) + "%";
    var pct = meter.querySelector(".ctx-pct"), txt = fmtPct(fill);
    if (pct && pct.textContent !== txt) pct.textContent = txt;
    var title = STR.orchFillTitle(txt);
    if (node.title !== title) node.title = title;
  }

  // Sort a run's agent rows: RED (stale/attention) first, then YELLOW, then GREEN; by id within a band.
  // SHARED by the structural builder, the patch path and the structural signature — so a band change
  // that does NOT change the row ORDER stays on the light patch path (no rebuild, no flicker), while a
  // change that DOES reorder is correctly classed as structural (the signature folds in this order).
  var BAND_ORDER = { RED: 0, YELLOW: 1, GREEN: 2 };
  function sortRows(raw) {
    var rows = Array.isArray(raw) ? raw.slice() : [];
    rows.sort(function (a, b) {
      var ba = BAND_ORDER[a && a.dot] != null ? BAND_ORDER[a.dot] : 3;
      var bb = BAND_ORDER[b && b.dot] != null ? BAND_ORDER[b.dot] : 3;
      if (ba !== bb) return ba - bb;
      return String(a && a.id || "").localeCompare(String(b && b.id || ""));
    });
    return rows;
  }

  // The basename of a worktree path (last path segment), for the run-card sub-line. Null-tolerant.
  function worktreeBase(wt) {
    if (!wt) return null;
    var s = String(wt).replace(/[\\/]+$/, "");
    var i = Math.max(s.lastIndexOf("/"), s.lastIndexOf("\\"));
    return i >= 0 ? s.slice(i + 1) : s;
  }

  // Apply the per-run collapse DEFAULT exactly once per run key, keyed on the run's lifecycle STATE:
  // ACTIVE runs start EXPANDED; COMPLETED + DEAD runs start COLLAPSED (lazy — their agents load only
  // if the operator expands them). After this one-time seed the operator's manual toggle owns the
  // state (we never re-seed a key we've already seen), and `collapsedRuns` itself is module-scoped so
  // it survives every SSE rebuild. `state` is the /api/runs run state; omit it for a pure READ (used
  // by the live refresh to decide which open runs to re-fetch — it must not seed).
  function runCollapsed(runKey, state) {
    if (state != null && !collapseSeeded[runKey]) {
      collapseSeeded[runKey] = true;
      if (state !== "active") collapsedRuns[runKey] = true; // completed/dead default collapsed
    }
    return !!collapsedRuns[runKey];
  }

  // m-ui-2: is this DEAD run ticked for clearing? Pure READ — the one-time seed (safe → pre-ticked)
  // happens in buildScene where the run list arrives, alongside the prune; here we only reflect it.
  function deadChecked(runKey) { return !!deadSelected[runKey]; }

  // The per-run STATE badge (active / completed / dead), built from the /api/runs run state.
  function stateBadge(state) {
    var map = {
      active: { cls: "state-active", glyph: "●", text: STR.stateActive, title: STR.stateActiveTitle },
      completed: { cls: "state-completed", glyph: "✓", text: STR.stateCompleted, title: STR.stateCompletedTitle },
      dead: { cls: "state-dead", glyph: "✕", text: STR.stateDead, title: STR.stateDeadTitle },
    };
    var s = map[state] || map.dead;
    return el("span", { class: "state-badge " + s.cls, title: s.title }, [
      el("span", { class: "sb-glyph", "aria-hidden": "true", text: s.glyph }),
      el("span", { class: "sb-text", text: s.text }),
    ]);
  }

  // m-flk-3: a SKELETON table shown while a run's detail is loading on first expand. Same column shape
  // and row height as the real table (so the swap is in place, no reflow), with `n` shimmer rows
  // pre-allocated to the run's known agent count. The shimmer + the swap both honor prefers-reduced-
  // motion (the CSS kill-switch flattens them). Bounded to a sane max so a huge run can't over-allocate.
  function buildSkeletonTable(n) {
    var count = Math.max(1, Math.min(n || 3, 40));
    var rows = [];
    for (var i = 0; i < count; i++) {
      rows.push(el("tr", { class: "agent-row sk-row", "aria-hidden": "true" }, [
        el("td", { class: "c-id" }, [el("span", { class: "sk-bar sk-bar-id" })]),
        el("td", { class: "c-task" }, [el("span", { class: "sk-bar sk-bar-wide" }), el("span", { class: "sk-bar sk-bar-mid" })]),
        el("td", { class: "c-meta" }, [el("span", { class: "sk-bar sk-bar-sm" })]),
        el("td", { class: "c-clocks" }, [el("span", { class: "sk-bar sk-bar-mid" })]),
        el("td", { class: "c-ctx" }, [el("span", { class: "sk-bar sk-bar-meter" })]),
      ]));
    }
    return el("div", { class: "run-table-wrap run-skeleton" }, [
      el("table", { class: "run-table" }, [el("tbody", null, rows)]),
    ]);
  }

  // ==============================================================================================
  // >>> RUN-IDENTITY-DOM BEGIN — pn2 (decision 1701 · decision 1703).
  //
  // The two SMALL DOM builders that turn the pure models above into header nodes. They are delimited
  // for the same reason PURE-CORE is: everything they decide (which key prefix, which tooltip, which
  // value, which data-* handle) is assertable from bare Node — slice this region out of the served
  // /dashboard.js and evaluate it with `el` and `STR` INJECTED as doubles:
  //
  //   new Function("el", "STR", region + "; return {buildRunIdChip, buildDegradedNote};")(elStub, strStub)
  //
  // So keep this region's only free names `el` and `STR`. Nothing else from the module may leak in.
  // ==============================================================================================

  // decision 1701 — THE IDENTITY CHIP, rendered beside the project name. `kind` picks the key and
  // the tooltip; the VALUE is rendered verbatim, exactly as pn1 ships it (pn2 never hashes, infers
  // or reconstructs a run's identity in the browser). Callers pass identityLabelFor's model, which
  // is null whenever this card has no twin — so a single-run repo grows no chip at all.
  function buildRunIdChip(label) {
    var key = label.kind === "run-id" ? STR.runIdKey : label.kind === "record-path" ? STR.runRecordKey : STR.runKeyKey;
    var title = label.kind === "run-id" ? STR.runIdTitle(label.text, label.path)
      : label.kind === "record-path" ? STR.runRecordTitle(label.path)
      : STR.runKeyLabelTitle(label.text);
    return el("span", { class: "run-idchip mono", title: title, dataset: { kind: label.kind } }, [
      el("span", { class: "ric-k", text: key + ":" }),
      el("span", { class: "ric-v", text: label.text }),
    ]);
  }

  // decision 1703 — the run-detail degradation note, hoisted above the agent table so the rows are
  // never read as safe-table's answer when they are not. Names the derivation that actually
  // answered (rows_source) and carries the server's own reason in the tooltip.
  function buildDegradedNote(marker) {
    return el("p", {
      class: "run-degraded-note",
      title: STR.degradedDetailTitle(marker.warning, marker.rows_source),
      dataset: { scope: marker.scope, rowsSource: marker.rows_source || "unknown" },
    }, [
      el("span", { class: "rdn-glyph", "aria-hidden": "true", text: "⚠" }),
      el("span", { class: "rdn-lead", text: STR.degradedDetailLead }),
      el("span", { class: "rdn-src mono", text: STR.degradedDetailSource(marker.rows_source) }),
    ]);
  }

  // <<< RUN-IDENTITY-DOM END
  // ==============================================================================================

  // Build ONE run card from its LIGHT /api/runs header (NO agent rows). The header (project + branch +
  // worktree + per-run counts + state badge + collapse toggle) renders INSTANTLY. The agent TABLE is
  // LAZY: it appears only when the run is expanded, and only once /api/safe/run?key= has landed in
  // runDetailCache (we kick that fetch on expand). Collapsing keeps the cache (a re-expand is instant).
  function buildRunSection(group, confers) {
    var repo = group.repo || "—";
    var runKey = group.key || repo; // m1's stable sha256-of-worktree key; degrade to repo if absent
    // PROJECT is the run's primary identity (the real repo: familyhub/hooper-api/ejajowanie), distinct
    // from branch + worktree. Degrade gracefully when null (beats-only/legacy) → fall back to the slug.
    var project = group.project || repo;
    var branch = group.branch || null;
    var worktree = group.worktree || null;
    var wtBase = worktreeBase(worktree);
    var beatsOnly = group.origin === "beats-only";
    var state = group.state || "dead";
    // decision 1402-A: an INHERITED (ghost) record — a safe record committed by ANOTHER project's run
    // that travelled here with the code. Badge + demote, never hide.
    var inherited = !!group.inherited;
    // decision 1701 — the RUN LABEL for this card, or null when it needs none. The comparison set is
    // the WHOLE /api/runs list (`lastRuns`), never this section's slice: two records of one repo can
    // easily sit in different state sections (one active, one dead), and that pair is precisely the
    // one a human must not confuse — an indistinguishable dead twin is what invites the archive.
    var idLabel = identityLabelFor(group, Array.isArray(lastRuns) && lastRuns.length ? lastRuns : [group]);
    // decision 1703 — did this card's OWNED/INHERITED verdict come from the panel's mirror after the
    // shared classifier failed? Null on a healthy verdict (the marker can go quiet as well as red).
    var ownDeg = ownershipDegradedOf(group);
    // The /api/runs status tally — {working, done, dead, total}. This is the per-run truth (no rows).
    var counts = group.counts || { working: 0, done: 0, dead: 0, total: 0 };
    var total = counts.total || 0;

    function cnt(klass, n, title) {
      return el("span", { class: "cnt " + klass, title: title, dataset: { zero: n ? "0" : "1" } }, [
        el("span", { class: "cnt-dot" }),
        el("span", { class: "cnt-n mono", text: String(n || 0) }),
      ]);
    }

    // The run-identity SUB-LINE bits: the branch as a chip (⎇), the worktree basename small+dim+ONCE
    // (prefixed "wt:"), then "· N agents". So two runs of one repo on different branches/worktrees read
    // as DISTINCT, and the worktree is no longer duplicated/redundant. A beats-only/legacy run (null
    // branch + null worktree) degrades: no chips, and we keep the repo slug as a faint hint.
    var subBits = [];
    if (branch) subBits.push(el("span", { class: "run-branch", title: STR.runBranchTitle }, [
      el("span", { class: "rb-glyph mono", "aria-hidden": "true", text: "⎇" }),
      el("span", { class: "rb-name mono", text: branch }),
    ]));
    if (wtBase) subBits.push(el("span", { class: "run-worktree mono", title: STR.runWorktreeTitle(worktree) }, [
      el("span", { class: "wt-k", text: STR.runWorktreeKey + ":" }),
      el("span", { class: "wt-name", text: wtBase }),
    ]));
    // worktree-less legacy/beats-only run with no chips → a faint repo hint, so the card still carries
    // SOME identity (preserving m2's behaviour) without ever leaving the sub-line blank.
    if (!subBits.length) {
      subBits.push(el("span", {
        class: "run-legacy-hint faint mono", title: beatsOnly ? STR.runBeatsOnlyTip : repo, text: repo,
      }));
    }
    // "· N agents" rides the sub-line, kept visually quiet so it never competes with the project.
    subBits.push(el("span", { class: "run-agents mono" }, [
      el("span", { class: "ag-sep", "aria-hidden": "true", text: "·" }),
      el("span", { text: total + (total === 1 ? STR.runAgentSingular : STR.runAgentPlural) }),
    ]));
    // The PER-RUN status counters live on the sub-line too, so a COLLAPSED run still reads working/
    // done/dead at a glance — straight from /api/runs (no agent rows fetched).
    subBits.push(el("div", { class: "run-counts", title: STR.runCountsTitle(counts) }, [
      cnt("cnt-ok", counts.working, "working"),
      cnt("cnt-merged", counts.done, "done / merged"),
      cnt("cnt-bad", counts.dead, "dead"),
    ]));
    // m-res-3: per-run resource line (cpu / rss / disk) — filled by patchRunResources from the slow
    // /api/resources poll. Starts as "—"; never blocks the header render.
    subBits.push(el("span", { class: "run-res mono", title: STR.runResTitle, text: "—" }));
    // rg2 §8.2: the ORCHESTRATOR's own fill, right beside the Peasant counters — because a full
    // Threadmill stalls the whole run. Kicked lazily (TTL-throttled, one request per run) and
    // patched in place when it lands. A ghost record has no orchestrator of ours to meter.
    if (!inherited) {
      ensureOrchFill(runKey);
      subBits.push(buildOrchMeter(runKey, orchFillOf(runKey)));
    }

    // The COLLAPSE toggle — a real button on the right of the title line. Collapsed = header only;
    // expanded = the full table. Default seeded by run STATE (active expanded; completed/dead collapsed);
    // after that the operator owns it, and the choice survives the SSE rebuild (module-scoped Set).
    var collapsed = runCollapsed(runKey, state);
    var toggle = el("button", {
      class: "run-collapse", type: "button",
      "aria-expanded": collapsed ? "false" : "true",
      title: collapsed ? STR.runExpandTitle : STR.runCollapseTitle,
      "aria-label": (collapsed ? STR.runExpandAria : STR.runCollapseAria)(project),
    }, [el("span", { class: "rc-caret", "aria-hidden": "true", text: collapsed ? "▸" : "▾" })]);
    toggle.addEventListener("click", function (e) {
      // The toggle sits in the run header (NOT a row) — but stopPropagation anyway so it can never
      // bubble into a row drill-in or any future header handler.
      e.stopPropagation();
      var nowCollapsed;
      if (collapsedRuns[runKey]) { delete collapsedRuns[runKey]; nowCollapsed = false; }
      else { collapsedRuns[runKey] = true; nowCollapsed = true; }
      if (!nowCollapsed) fetchRunDetail(runKey); // LAZY: pull this run's agents only now, on expand
      render(); // re-render from cache; the module-scoped Set keeps the choice across this rebuild
    });

    // A per-run 🗑 clear (two-click): clears just THIS run's ephemeral /tmp beats. Archive is BASENAME-
    // based (see archiveRepos) → pass the repo slug, never the key. Offered ONLY on COMPLETED + DEAD
    // runs (finished / abandoned — safe to clear); an ACTIVE run still has a working agent, so clearing
    // its beats mid-run would be disruptive — we never offer it there. The section clear-all batches it.
    var del = null;
    if (state !== "active") {
      del = confirmButton(STR.archiveDelRest, STR.archiveDelArmed, "arch-del baton run-del", function (btn) {
        archiveRepos([repo], btn);
      });
      del.title = STR.archiveDelTitle;
      del.addEventListener("click", function (e) { e.stopPropagation(); }); // never bubble to header/row
    }

    // m-ui-2: a DEAD run carries a safe/attention chip + a selection checkbox feeding "Clear selected".
    var deadChip = null, deadCheck = null;
    if (state === "dead") {
      var dclass = group.dead_class || "attention";
      var dreason = group.dead_reason || "abandoned";
      var chipText = dclass === "safe" ? STR.deadSafe : STR.deadAttention;
      var chipTitle = dclass === "safe"
        ? (dreason === "finished" ? STR.deadSafeTitleMerged : STR.deadSafeTitleContinued)
        : STR.deadAttentionTitle;
      deadChip = el("span", { class: "dead-chip dead-" + dclass, title: chipTitle, text: chipText });

      var checked = deadChecked(runKey);
      var box = el("input", { type: "checkbox", class: "dead-cb-input" });
      box.checked = checked;
      box.title = STR.deadSelectTitle(project);
      box.addEventListener("click", function (e) { e.stopPropagation(); }); // never bubble to header/row
      box.addEventListener("change", function () {
        // The /tmp beats dir is shared by repo basename, so all same-slug dead runs clear together —
        // toggle them as a GROUP so what's ticked matches what clears (no surprise sibling wipe).
        var on = box.checked;
        (Array.isArray(lastRuns) ? lastRuns : []).forEach(function (g) {
          if ((g.state || "dead") !== "dead" || g.repo !== repo) return;
          var gk = g.key || g.repo;
          if (on) deadSelected[gk] = true; else delete deadSelected[gk];
        });
        if (on) deadSelected[runKey] = true; else delete deadSelected[runKey];
        render(); // refresh the section's "Clear selected (N)" count
      });
      deadCheck = el("label", { class: "dead-cb", title: STR.deadSelectTitle(project) }, [box]);
      deadCheck.addEventListener("click", function (e) { e.stopPropagation(); });
    }

    var titleKids = [
      el("span", { class: "tag t", text: "run" }),
      // the PROJECT — prominent, peasant-blue, the star of the header (distinct from "N agents").
      el("b", { class: "run-project", title: state === "dead" ? STR.deadWhyTitle(group.dead_reason || "abandoned") : STR.runProjectTitle, text: project }),
    ];
    // decision 1701 — the discriminator rides RIGHT BESIDE the project name, before the state badge,
    // because that is where the eye lands when two cards of one repo stack: "threadfix run:alpha"
    // vs "threadfix run:beta" reads as two runs; "threadfix" twice does not.
    if (idLabel) titleKids.push(buildRunIdChip(idLabel));
    titleKids.push(stateBadge(state));
    if (deadChip) titleKids.push(deadChip);
    // decision 1703 — the ownership verdict on THIS row came from the mirror, not the shared
    // classifier. Badged next to the verdict it qualifies, never hidden in a tooltip alone.
    if (ownDeg) titleKids.push(el("span", {
      class: "badge degraded-badge", title: STR.degradedOwnershipTitle(ownDeg.warning), text: STR.degradedBadge,
    }));

    // decision 1402-A — the INHERITED badge. The row stays fully visible ON PURPOSE: a ghost means
    // this repo's bootstrap-side archival hasn't run, and hiding it would silently disappear a
    // mis-classified real run (the exact failure class §2's live incident came from, inverted). The
    // classifier's own reason rides the tooltip so a wrong verdict is diagnosable from the UI.
    if (inherited) {
      titleKids.push(el("span", {
        class: "badge inherited-badge",
        title: STR.inheritedTitle(group.ownership && group.ownership.reason),
        text: STR.inheritedBadge,
      }));
    }

    // m-ux-needsyou-ui: the ⚑ "needs you" flag — on ANY run (live or dead) whose server-side
    // needs_you is set. Clicking opens the drill-in drawer on the run's first Peasant when its detail
    // is already cached; otherwise it EXPANDS the run (kicking the lazy detail fetch) so its Peasant
    // rows appear and the operator can drill into the one that stopped. (openDrawer needs a real id —
    // it early-returns on null — so we never call it with a null id.)
    // decision 1402-A: a ghost is excluded from needs-you. The server already suppresses it; this is
    // the render half of "ghosts die in both places" — a mis-flagged ghost still can't nag the user.
    if (group.needs_you && !inherited) {
      var nyChip = el("button", {
        class: "needs-you-chip", type: "button",
        title: STR.needsYouTitle(group.needs_you_reason || ""), text: STR.needsYou,
      });
      nyChip.addEventListener("click", function (e) {
        e.stopPropagation();
        var ent = runDetailCache[runKey];
        var firstId = ent && ent.detail && Array.isArray(ent.detail.rows) && ent.detail.rows[0] ? ent.detail.rows[0].id : null;
        if (firstId != null) { openDrawer(runKey, repo, firstId); return; }
        // detail not loaded yet → expand the run (shows its Peasants, kicks the fetch) instead of a no-op
        delete collapsedRuns[runKey];
        fetchRunDetail(runKey);
        render();
      });
      titleKids.push(nyChip);
    }

    // m-ux-resume: a stopped run gets a Resume affordance that reveals the exact copyable command to
    // revive it from where it died (show-the-command; no auto-launch this pass). Toggles an inline box.
    var resumeBtn = null, resumeBox = null;
    if (state === "dead") {
      var rOpen = !!resumeOpen[runKey]; // module-scoped → survives the SSE rebuild
      resumeBox = el("div", { class: "run-resume-box", style: "display:" + (rOpen ? "block" : "none") }, [
        el("p", { class: "faint run-resume-hint", text: STR.resumeHint }),
        el("pre", { class: "run-resume-cmd mono", text: resumeCommand(worktree, branch) }),
      ]);
      resumeBtn = el("button", { class: "run-resume-btn baton", type: "button", title: STR.resumeBtnTitle, text: STR.resumeBtn });
      resumeBtn.addEventListener("click", function (e) {
        e.stopPropagation();
        if (resumeOpen[runKey]) { delete resumeOpen[runKey]; resumeBox.style.display = "none"; }
        else { resumeOpen[runKey] = true; resumeBox.style.display = "block"; }
      });
    }

    var header = el("div", { class: "run-head" }, [
      el("div", { class: "run-title" }, titleKids),
      el("div", { class: "run-sub run-identity" }, subBits),
      el("div", { class: "run-instruments" }, [deadCheck, resumeBtn, del, toggle]),
    ]);
    if (resumeBox) header.appendChild(resumeBox);

    // rg2 §8.2: the run-level fill alert rides the HEADER, so it is visible even while the run is
    // collapsed. A ghost record's stale rows must never raise a live alarm (1402: no beat credit, no
    // needs-you — and no fill alert either), so it is computed for owned runs only.
    var alert = inherited ? null : buildFillAlert(runAlertModel(runKey));
    if (alert) header.appendChild(alert);

    // The section is keyed by the stable run KEY (data-run) — repaintSpark + any future per-run
    // selector target this so a same-repo sibling never collides. data-repo stays alongside for
    // human/debug reference (the archive path still resolves runs by repo basename, not this attr).
    var section = el("section", {
      class: "panel run" + (collapsed ? " collapsed" : "") + (inherited ? " run-inherited" : ""),
      dataset: {
        run: runKey, repo: repo, collapsed: collapsed ? "1" : "0", state: state,
        inherited: inherited ? "1" : "0", // decision 1402: the dimming hook + a stable test handle
        // pn2: the same idea for 1701/1703 — a stable handle for the identity label and the degraded
        // ownership marker, so both are assertable from the DOM without scraping text.
        identity: idLabel ? idLabel.text : "",
        identityKind: idLabel ? idLabel.kind : "",
        degraded: ownDeg ? "1" : "0",
      },
    }, [header]);

    // COLLAPSED → header only (the per-run counts in the sub-line already convey the run's shape).
    if (collapsed) return section;

    // EXPANDED → the agent table, fetched lazily from runDetailCache (kicked on expand / by refresh).
    var body = el("div", { class: "run-body" });
    var ent = runDetailCache[runKey];
    var detail = ent && ent.detail ? ent.detail : null;

    if (!detail) {
      // m-flk-3: first-time expand with nothing cached yet → kick the fetch and render a SKELETON table
      // pre-allocated to the run's known agent count (from /api/runs, fallback 3). It reserves the real
      // height so when rows land there is NO layout shift / reflow — the skeleton morphs into the table
      // in place. On a genuine fetch error we fall back to the quiet error line.
      if (!ent) fetchRunDetail(runKey);
      var failed = ent && !ent.loading && !ent.ok;
      if (failed) {
        body.appendChild(el("p", { class: "muted run-detail-note", text: STR.runDetailError }));
      } else {
        body.appendChild(buildSkeletonTable(total > 0 ? total : 3));
      }
      section.appendChild(body);
      return section;
    }

    // decision 1703 — BEFORE anything derived from these rows: if they came from the thinner
    // agents/*.json fallback (or from nowhere), say so above the table. This sits ahead of the
    // empty-table branch on purpose: "no rows" and "the row source could not run" must never look
    // the same, and the empty case is exactly where they otherwise would.
    var detDeg = detailDegradedOf(detail);
    if (detDeg) body.appendChild(buildDegradedNote(detDeg));

    // Sort agents: RED (stale/attention) first, then YELLOW, then GREEN; stable-ish by id within.
    var rows = sortRows(detail.rows);

    if (!rows.length) {
      body.appendChild(el("p", { class: "muted run-empty", text: STR.runEmpty }));
      section.appendChild(body);
      return section;
    }

    // m-flk-1: NO "loading…" note over an already-loaded table. The last-good rows stay visible during
    // any refetch (ent.detail is preserved), so showing a re-loading line here only adds the per-beat
    // flicker the user reported. A refetch is silent; rows simply patch in place when fresh data lands.

    // ≥95% banners hoisted above the table (highest-fill first).
    var banners = rows
      .map(function (r) { return { r: r, fill: agentFillOf(runKey, r) }; })
      .filter(function (x) { return x.fill != null && x.fill >= BANNER_AT; })
      .sort(function (a, b) { return b.fill - a.fill; });
    banners.forEach(function (x) { body.appendChild(buildBanner(runKey, repo, x.r)); });

    var thead = el("thead", null, [el("tr", null, [
      el("th", { text: STR.thAgent, title: STR.thAgentTip, "aria-label": STR.thAgentTip }),
      el("th", { text: STR.thStatus, title: STR.thStatusTip, "aria-label": STR.thStatusTip }),
      el("th", { text: STR.thMeta, title: STR.thMetaTip, "aria-label": STR.thMetaTip }),
      el("th", { text: STR.thClocks, title: STR.thClocksTip, "aria-label": STR.thClocksTip }),
      el("th", { text: STR.thContext, title: STR.thContextTip, "aria-label": STR.thContextTip }),
    ])]);
    var tbody = el("tbody", null, rows.map(function (r) { return buildAgentRow(runKey, repo, r, confers); }));
    body.appendChild(el("div", { class: "run-table-wrap" }, [el("table", { class: "run-table" }, [thead, tbody])]));
    section.appendChild(body);
    return section;
  }

  // A calm but powerful empty state — the cockpit at rest, scanning for runs. Shown only when NO runs
  // at all are discovered on the machine (the three state sections render their own per-section empty
  // lines when a section happens to be empty but others have runs).
  function emptyState() {
    return el("div", { class: "panel dash-empty" }, [
      el("div", { class: "empty-orb", "aria-hidden": "true" }),
      el("p", { class: "ph-title", text: STR.emptyTitleIdle }),
      el("p", { class: "muted empty-lead", text: STR.emptyIdle }),
      el("span", { class: "pill", text: STR.emptyScanning }),
    ]);
  }

  // ==============================================================================================
  // m-v5-2 — RUN-LIFECYCLE STATE classification + the manual cleanup (clear stale beats) action.
  // /api/runs gives each run a FINAL `state` ("active" | "completed" | "dead"): active = a working/
  // blocked agent; completed = all agents done/merged; dead = abandoned (stale) or mixed with nobody
  // working. We group runs under three collapsible sections by that state — no per-row age filter
  // (the fast /api/runs list carries no beat age; the section split is the organising principle now).
  // ==============================================================================================

  function runState(g) { return (g && g.state) || "dead"; }

  // ----------------------------------------------------------------------------------------------
  // Archive (clear) a set of runs by repo BASENAME. POSTs /api/runs/archive; on success drops each
  // cleared run's lazy detail cache + refetches /api/runs so the freed runs reflect immediately, and
  // surfaces freed bytes in an ack on the triggering button. Never throws.
  //
  // IDENTIFIER DECISION: the archive route is BASENAME-based, NOT key-based — it deletes the ephemeral
  // beats dir at /tmp/claude/safe/<slug>/, where <slug> is the repo basename (the beats dir's own
  // name). Sending the run KEY would compute /tmp/claude/safe/<hash>/, which doesn't exist → "beats
  // dir not found". So unlike compact (key-first pickRun), archive MUST send the repo BASENAME. We pass
  // `repos` = the basenames (g.repo) the caller hands us, never g.key. This clears ONLY the ephemeral
  // /tmp beats — the route guards the durable .safe/git, which is never touched.
  // ----------------------------------------------------------------------------------------------
  function archiveRepos(repos, btn, onDone) {
    var list = (repos || []).filter(Boolean);
    if (!list.length) { if (onDone) onDone(); return; }
    var body = list.length === 1 ? { repo: list[0] } : { repos: list };
    if (btn) { btn.disabled = true; btn.dataset.busy = "1"; btn.textContent = STR.archiveClearing; }
    panel.fetchJSON("/api/runs/archive", { method: "POST", body: body }).then(function (out) {
      var archived = (out && Array.isArray(out.archived)) ? out.archived : [];
      var errors = (out && Array.isArray(out.errors)) ? out.errors : [];
      var freed = archived.reduce(function (s, a) { return s + (a && isFinite(a.freed_bytes) ? a.freed_bytes : 0); }, 0);
      if (btn) {
        btn.dataset.busy = "";
        if (archived.length) {
          btn.classList.add("sent");
          btn.textContent = STR.archiveFreed(fmtSize(freed));
        } else {
          btn.disabled = false;
          btn.textContent = errors.length ? STR.archiveNothing : STR.archiveDone;
        }
      }
      if (window.console && errors.length) console.warn("[dashboard] archive errors:", errors);
      // Drop the lazy detail cache of every run whose repo we just cleared, so a refetch doesn't
      // resurrect stale rows. Match by the cached detail's repo basename.
      Object.keys(runDetailCache).forEach(function (k) {
        var d = runDetailCache[k] && runDetailCache[k].detail;
        if (d && list.indexOf(d.repo) !== -1) delete runDetailCache[k];
      });
      if (onDone) onDone();
      // Refetch /api/runs so the cleared runs reflect immediately in the UI.
      refresh();
    }, function (err) {
      if (btn) { btn.dataset.busy = ""; btn.disabled = false; btn.textContent = STR.signalError; }
      if (window.console) console.error("[dashboard] /api/runs/archive failed:", err && err.message || err);
      if (onDone) onDone();
    });
  }

  // A two-click confirm button (no native confirm(), which a host can block). First click arms it
  // ("click again to confirm") for ~4s; a second click within that window fires `action`.
  // `restLabel` is the resting text; `armedLabel` the armed text. Returns the <button>.
  function confirmButton(restLabel, armedLabel, cls, action) {
    var armed = false, t = null;
    var btn = el("button", { class: cls, type: "button" }, [restLabel]);
    function disarm() { armed = false; btn.classList.remove("armed"); btn.textContent = restLabel; if (t) { clearTimeout(t); t = null; } }
    btn.addEventListener("click", function () {
      if (btn.disabled || btn.dataset.busy === "1") return;
      if (!armed) {
        armed = true;
        btn.classList.add("armed");
        btn.textContent = armedLabel;
        t = setTimeout(disarm, 4000);
        return;
      }
      disarm();
      action(btn);
    });
    return btn;
  }

  // ----------------------------------------------------------------------------------------------
  // A run-lifecycle STATE SECTION — one collapsible group ("Active" / "Completed" / "Dead") holding
  // the runs whose /api/runs state matches. The section header shows the COUNT; Completed + Dead also
  // carry a "Clear all …" two-click-confirm button that batch-clears every run's ephemeral /tmp beats
  // in that section (the durable .safe/git is never touched). The runs themselves render as the
  // normal lazy run cards (buildRunSection): collapsed in Completed/Dead, expanded in Active.
  //
  // `cfg.key` is "active"|"completed"|"dead"; `cfg.open` whether the section starts expanded;
  // `cfg.clearAll` whether to offer the batch clear-all button (Completed + Dead only).
  // ----------------------------------------------------------------------------------------------
  function buildStateSection(cfg, runs, confers) {
    // decision 1402-A — HONEST COUNTS. The section's "(n)" counts only records that are actually runs
    // of this checkout; inherited ghosts are counted separately in their own dim chip. They are still
    // rendered (never hidden) — just demoted into a dimmed group at the end of the section body, and
    // every ACTION (clear-all / clear-selected / collapse-all) still covers them, because clearing a
    // ghost's stale /tmp beats is exactly what you want to be able to do.
    var split = splitInherited(runs);
    var n = split.live.length;
    var ghosts = split.ghosts;
    var open = !!sectionOpen[cfg.key];

    // cs7 — THE ROLLUP. Computed for every section, rendered only while it is CLOSED: open, the
    // per-run alerts on the run headers say it better. Ghosts are excluded exactly as they are from
    // the run-level alert (1402: a ghost's stale rows never raise a live alarm). Calling
    // runAlertModel here is also what makes a closed section's runs fetch their rows at all — it is
    // the only caller a closed section has, and it is first-sight guarded inside.
    var rollup = sectionFillRollup(split.live.map(function (g) { return runAlertModel(g.key || g.repo); }));

    var caret = el("span", { class: "sec-caret", "aria-hidden": "true", text: open ? "▾" : "▸" });
    var toggle = el("button", {
      class: "sec-toggle", type: "button", "aria-expanded": open ? "true" : "false",
    }, [
      caret,
      el("span", { class: "sec-title sec-" + cfg.key, text: cfg.title }),
      el("span", { class: "sec-count mono", text: STR.secCount(n) }),
      ghosts.length ? el("span", {
        class: "faint sec-ghosts mono", title: STR.inheritedChipTitle, text: STR.inheritedChip(ghosts.length),
      }) : null,
      (!open && rollup) ? el("span", {
        class: "sec-fill-alert", dataset: { sev: rollup.sev },
        title: STR.secFillAlertTitle(rollup), text: STR.secFillAlert(rollup),
      }) : null,
      el("span", { class: "faint sec-hint", text: open ? "" : cfg.hint }),
    ]);
    toggle.addEventListener("click", function () { sectionOpen[cfg.key] = !sectionOpen[cfg.key]; render(); });

    var headKids = [toggle];
    // "collapse all / expand all" the RUNS within this section — collapses each run's Peasant table
    // (header-only) WITHOUT collapsing the section itself, so you keep seeing the run list. Shown only
    // when the section is open and has >1 run. Toggles based on whether any run is currently expanded.
    if (open && runs.length > 1) {
      var keys = runs.map(function (g) { return g.key || g.repo; });
      var anyExpanded = keys.some(function (k) { return !collapsedRuns[k]; });
      var collapseAll = el("button", { class: "sec-collapse-all", type: "button",
        title: anyExpanded ? "collapse all runs (hide their Peasants)" : "expand all runs",
        text: anyExpanded ? "▴ collapse all" : "▾ expand all" });
      collapseAll.addEventListener("click", function (e) {
        e.stopPropagation();
        keys.forEach(function (k) { if (anyExpanded) collapsedRuns[k] = true; else delete collapsedRuns[k]; });
        render();
      });
      headKids.push(collapseAll);
    }
    if (cfg.clearAll && runs.length) {
      var repos = runs.map(function (g) { return g.repo; }).filter(Boolean);
      var clearAll = confirmButton(
        cfg.clearAllRest, STR.clearAllArmed(runs.length), "sec-clear baton",
        function (btn) { archiveRepos(repos, btn); }
      );
      clearAll.title = cfg.clearAllTitle(runs.length);
      headKids.push(el("div", { class: "sec-actions" }, [clearAll]));
    } else if (cfg.selectClear && runs.length) {
      // m-ui-2: the DEAD section never clears in one blanket click. It clears ONLY the ticked runs
      // (safe pre-ticked, attention not), with quick-select helpers + a two-click confirm showing the
      // exact count.
      var selectedRuns = runs.filter(function (g) { return deadSelected[g.key || g.repo]; });
      var selN = selectedRuns.length;
      // SAFETY (code-review): the /tmp beats dir is keyed by repo BASENAME, so two dead runs of one
      // repo on different worktrees SHARE one beats dir — clearing it clears BOTH. So only hand a slug
      // to archiveRepos when EVERY on-screen dead run with that slug is ticked; a slug with an unticked
      // sibling is held back (the user would otherwise wipe a run they didn't select). Deduped.
      var tickedBySlug = {}, totalBySlug = {};
      runs.forEach(function (g) {
        if (!g.repo) return;
        totalBySlug[g.repo] = (totalBySlug[g.repo] || 0) + 1;
        if (deadSelected[g.key || g.repo]) tickedBySlug[g.repo] = (tickedBySlug[g.repo] || 0) + 1;
      });
      var selectedRepos = Object.keys(tickedBySlug).filter(function (slug) { return tickedBySlug[slug] === totalBySlug[slug]; });

      function quick(label, predicate) {
        var b = el("button", { class: "sec-quick", type: "button", text: label });
        b.addEventListener("click", function (e) {
          e.stopPropagation();
          runs.forEach(function (g) {
            var k = g.key || g.repo;
            if (predicate(g)) deadSelected[k] = true; else delete deadSelected[k];
          });
          render();
        });
        return b;
      }
      var quicks = el("div", { class: "sec-quicks" }, [
        el("span", { class: "faint sec-quick-lead", text: "tick:" }),
        quick(STR.deadSelectAll, function () { return true; }),
        quick(STR.deadSelectSafe, function (g) { return (g.dead_class || "attention") === "safe"; }),
        quick(STR.deadSelectNone, function () { return false; }),
      ]);

      var clearSel = confirmButton(
        (selN ? STR.clearSelectedDead + " (" + selN + ")" : STR.clearSelectedDeadNone),
        STR.clearSelectedArmed(selN), "sec-clear baton" + (selN ? "" : " is-disabled"),
        function (btn) {
          if (!selectedRepos.length) return;
          archiveRepos(selectedRepos, btn);
        }
      );
      clearSel.title = STR.clearSelectedDeadTitle(selN);
      if (!selN) clearSel.disabled = true;
      headKids.push(el("div", { class: "sec-actions sec-actions-dead" }, [quicks, clearSel]));
    }

    var section = el("section", {
      class: "panel state-section sec-" + cfg.key + (open ? " open" : ""),
      dataset: { count: String(n), ghosts: String(ghosts.length) },
    }, [el("div", { class: "sec-head" }, headKids)]);

    if (open) {
      var body = el("div", { class: "sec-body" });
      if (!n && !ghosts.length) body.appendChild(el("p", { class: "muted sec-empty", text: cfg.empty }));
      else split.live.forEach(function (g) { body.appendChild(buildRunSection(g, confers)); });
      // decision 1402-A: ghosts land LAST, inside their own dimmed group with a one-line explanation.
      // Visible, demoted, and clearly not part of the live picture.
      if (ghosts.length) {
        var gbody = el("div", { class: "run-ghosts" }, [
          el("p", { class: "faint ghosts-lead", title: STR.inheritedChipTitle, text: STR.inheritedGroupLead(ghosts.length) }),
        ]);
        ghosts.forEach(function (g) { gbody.appendChild(buildRunSection(g, confers)); });
        body.appendChild(gbody);
      }
      section.appendChild(body);
    }
    return section;
  }

  // ----------------------------------------------------------------------------------------------
  // The collapsible STATUS LEGEND — a small "Legend" toggle chip that, when expanded, explains the
  // three status bands (with swatches in the ACTUAL rendered colours) plus the Step/Confer/Context/
  // ETA columns. Default collapsed; state is in-memory (mirrors the archive toggle). IMPORTANT, per
  // the contract: dead candidates render as `.st.need` (amber/yellow pulse), NOT red — so the third
  // swatch reuses that exact class and the copy says so explicitly.
  // ----------------------------------------------------------------------------------------------
  function legendBand(stClass, name, desc, tip) {
    return el("div", { class: "lg-band", title: tip }, [
      el("span", { class: "st " + stClass, "aria-hidden": "true" }),
      el("b", { class: "lg-band-name", text: name }),
      el("span", { class: "muted lg-band-desc", text: desc }),
    ]);
  }
  function legendTerm(name, desc) {
    return el("div", { class: "lg-term" }, [
      el("b", { class: "lg-term-name", text: name }),
      el("span", { class: "muted lg-term-desc", text: desc }),
    ]);
  }
  function buildLegend() {
    var caret = el("span", { class: "lg-caret", "aria-hidden": "true", text: legendOpen ? "▾" : "▸" });
    var toggle = el("button", {
      class: "lg-toggle", type: "button", "aria-expanded": legendOpen ? "true" : "false",
    }, [
      caret,
      el("span", { class: "lg-title", text: STR.legendToggle }),
    ]);
    toggle.addEventListener("click", function () { legendOpen = !legendOpen; render(); });

    var section = el("section", { class: "panel legend" + (legendOpen ? " open" : "") }, [
      el("div", { class: "lg-head" }, [toggle]),
    ]);
    if (legendOpen) {
      section.appendChild(el("div", { class: "lg-body" }, [
        // RUN STATES — what the three sections mean (the user's explicit ask). Swatches in the actual
        // rendered state-badge glyphs/colours so the legend reads like the run headers.
        el("div", { class: "lg-states" }, [
          el("span", { class: "lg-states-lead faint", text: STR.legendStatesLead }),
          el("span", { class: "lg-state" }, [stateBadge("active"), el("span", { class: "muted lg-state-desc", text: STR.legendStateActiveDesc })]),
          el("span", { class: "lg-state" }, [stateBadge("completed"), el("span", { class: "muted lg-state-desc", text: STR.legendStateCompletedDesc })]),
          el("span", { class: "lg-state" }, [stateBadge("dead"), el("span", { class: "muted lg-state-desc", text: STR.legendStateDeadDesc })]),
        ]),
        el("div", { class: "lg-bands" }, [
          el("span", { class: "lg-states-lead faint", text: STR.legendBandsLead }),
          // dot bands — in the ACTUAL rendered .st classes (work=green, wait=yellow, need=amber-pulse).
          legendBand("work", STR.legendBandLive, STR.legendBandLiveDesc, STR.legendBandLiveTip),
          legendBand("wait", STR.legendBandLag, STR.legendBandLagDesc, STR.legendBandLagTip),
          legendBand("need", STR.legendBandDead, STR.legendBandDeadDesc, STR.legendBandDeadTip),
        ]),
        el("div", { class: "lg-terms" }, [
          el("span", { class: "lg-terms-lead faint", text: STR.legendTermsLead }),
          legendTerm(STR.legendStep, STR.legendStepDesc),
          legendTerm(STR.legendConfer, STR.legendConferDesc),
          legendTerm(STR.legendContext, STR.legendContextDesc),
          legendTerm(STR.legendEta, STR.legendEtaDesc),
        ]),
      ]));
    }
    return section;
  }

  // The PER-RUN header counter — N RUNS · ● A active · ✓ C completed · ✕ D dead — computed from the
  // /api/runs run STATES (NOT from agent dots, which is what made the old header miscount done as live).
  // The dashboard renders its OWN section counts; app.js owns the top shell chips (a cross-file
  // follow-up: those still count agent bands off /api/ledger and read wrong for the state model).
  function buildHeaderCounter(byState) {
    function chip(klass, glyph, n, label) {
      return el("span", { class: "hc-chip " + klass, dataset: { zero: n ? "0" : "1" } }, [
        el("span", { class: "hc-glyph", "aria-hidden": "true", text: glyph }),
        el("span", { class: "hc-n mono", text: String(n) }),
        el("span", { class: "hc-label", text: label }),
      ]);
    }
    // decision 1402-A — the headline numbers count RUNS OF THIS CHECKOUT. Inherited ghosts get their
    // own dim chip instead of inflating "N RUNS" and the three state counts (that inflation is exactly
    // what makes a forked repo look like it has runs it does not).
    var live = liveCounts(byState);
    var total = live.active + live.completed + live.dead;
    var ghosts = live.ghosts;
    return el("div", { class: "header-counter", role: "status", dataset: { ghosts: String(ghosts) } }, [
      el("span", { class: "hc-runs mono", text: STR.headerRuns(total) }),
      el("span", { class: "hc-sep", "aria-hidden": "true", text: "·" }),
      chip("hc-active", "●", live.active, STR.stateActive),
      chip("hc-completed", "✓", live.completed, STR.stateCompleted),
      chip("hc-dead", "✕", live.dead, STR.stateDead),
      ghosts ? el("span", {
        class: "hc-chip hc-inherited", title: STR.inheritedChipTitle, dataset: { zero: "0" },
      }, [
        el("span", { class: "hc-glyph", "aria-hidden": "true", text: "👻" }),
        el("span", { class: "hc-n mono", text: String(ghosts) }),
        el("span", { class: "hc-label", text: STR.inheritedBadge }),
      ]) : null,
    ]);
  }

  // The per-state LIVE counts (ghosts excluded) plus the ghost total — shared by the structural
  // builder and the patch path so both agree on what "a run" means.
  function liveCounts(byState) {
    var out = { active: 0, completed: 0, dead: 0, ghosts: 0 };
    ["active", "completed", "dead"].forEach(function (k) {
      var s = splitInherited(byState[k]);
      out[k] = s.live.length;
      out.ghosts += s.ghosts.length;
    });
    return out;
  }

  // ----------------------------------------------------------------------------------------------
  // m-res-3: the "cockpit health" widget — the user's window into resources of EVERYTHING that
  // matters: the machine (load%), the dashboard's OWN cost (panel-self rss/cpu + whether the hub is
  // active or idling cold), and a hint of per-run pressure. It lives in document.body (like the
  // drawer) so it survives the SSE re-render storm, and self-updates on its OWN slow poll (default 7s)
  // — and ONLY while the dashboard tab is visible, so it adds no heat in the background. It reads the
  // shared /api/resources cache (no per-widget sampling). resData is also stashed for per-run lines.
  // ----------------------------------------------------------------------------------------------
  var resData = null;          // last /api/resources snapshot (machine + panel_self + runs[])
  var healthEl = null;         // the body-mounted widget node
  var resTimer = null;         // the slow poll timer (only runs while visible)
  var RES_POLL_MS = 7000;

  // /simplify(reuse): use the module's existing null-tolerant, adaptive fmtSize (B/K/M/G) instead of a
  // second MB-only formatter — one place owns byte display, and "1.3G" reads better than "1331MB".

  function ensureHealthWidget() {
    if (healthEl) return healthEl;
    healthEl = el("div", { class: "cockpit-health", id: "cockpit-health", title: STR.healthTitle }, [
      el("span", { class: "ch-row ch-machine" }, [el("span", { class: "ch-k", text: "machine" }), el("span", { class: "ch-v mono", text: "—" })]),
      el("span", { class: "ch-row ch-panel" }, [el("span", { class: "ch-k", text: "panel" }), el("span", { class: "ch-v mono", text: "—" })]),
    ]);
    document.body.appendChild(healthEl);
    return healthEl;
  }

  // The cockpit-health widget is position:fixed bottom-right, body-mounted. Show it ONLY while the
  // Dashboard tab is active — otherwise it floats over Chat/Config/Confer content (it was overlapping
  // the chat composer / Send). The dashboard scene carries .on when active (app.js showTab toggles it).
  function syncHealthVisibility() {
    if (!healthEl) return;
    var scene = document.querySelector('.scene[data-scene="dashboard"]');
    var onDash = !!(scene && scene.classList.contains("on"));
    healthEl.style.display = onDash ? "flex" : "none";
  }

  function paintHealth() {
    if (!healthEl || !resData) return;
    syncHealthVisibility();
    var m = resData.machine || {}, ps = resData.panel_self || {};
    var loadStr = (m.load_pct != null ? m.load_pct + "% load" : "—") + (m.cores ? " · " + m.cores + " cores" : "");
    var sev = m.load_pct == null ? "" : (m.load_pct >= 90 ? "crit" : m.load_pct >= 60 ? "warn" : "ok");
    var mRow = healthEl.querySelector(".ch-machine");
    if (mRow) {
      mRow.querySelector(".ch-v").textContent = loadStr;
      mRow.dataset.sev = sev;
      // m-ui-3: plain-words explainer — load% above 100 confuses (it's not "over capacity"); it means
      // more than one core is busy. + the heaviest processes right now (from the ps snapshot the server
      // already took), so you can SEE what's eating the machine, not just a number.
      var cores = m.cores || 1;
      var busy = m.load_pct != null ? (m.load_pct / 100).toFixed(1) : "?";
      var tip = ">100% load = more than one core busy. " + (m.load_pct || 0) + "% ≈ " + busy + " of your " + cores + " cores in use" +
        (m.loadavg ? " (1/5/15-min avg: " + m.loadavg.one + " / " + m.loadavg.five + " / " + m.loadavg.fifteen + ")." : ".");
      if (Array.isArray(m.top_procs) && m.top_procs.length) {
        tip += "\nHeaviest now: " + m.top_procs.map(function (p) { return p.cmd + " " + p.cpu + "%"; }).join(" · ");
      }
      mRow.title = tip;
    }
    // the dashboard's OWN cost — and whether the backend is idling cold (hub_active=false) with no client
    var panelStr = fmtSize(ps.rss) + (ps.cpu_pct != null ? " · " + ps.cpu_pct + "% cpu" : "") +
      " · " + (ps.hub_active ? (ps.sse_clients + " live") : "idle") ;
    var pRow = healthEl.querySelector(".ch-panel");
    if (pRow) {
      pRow.querySelector(".ch-v").textContent = panelStr;
      pRow.title = "This dashboard's own footprint: memory (rss) · CPU% · live SSE clients (or 'idle' = the backend is asleep, no browser open — it does ~zero work then).";
    }
  }

  function pollResources() {
    panel.fetchJSON("/api/resources").then(function (snap) {
      resData = snap; ensureHealthWidget(); paintHealth();
      // per-run resource lines patch in place if their header is present (cheap; no rebuild)
      if (snap && Array.isArray(snap.runs)) snap.runs.forEach(patchRunResources);
    }, function () { /* keep last good; the widget just goes stale, never errors out */ });
  }

  var lastResPoll = 0;          // m-push-5: ts of the last actual /api/resources fetch (idle backoff)
  function startResPoll() {
    if (resTimer) return;
    pollResources(); lastResPoll = Date.now();
    // m-push-5: the timer still ticks at RES_POLL_MS, but the BODY is adaptive — poll every tick while a
    // run is recently active (fresh resources matter), else back off to IDLE_REFRESH_MS so an all-dead field
    // hits /api/resources at most ~every 30s. Combined with m-heat-4 (a dead-only field spawns no `ps`),
    // an idle panel does near-zero work. Still skipped entirely while the tab is hidden.
    resTimer = setInterval(function () {
      if (document.hidden) return;
      var now = Date.now();
      var recentlyActive = (now - lastBeatAt) < ACTIVE_WINDOW_MS;
      if (recentlyActive || (now - lastResPoll) >= IDLE_REFRESH_MS) { lastResPoll = now; pollResources(); }
    }, RES_POLL_MS);
  }

  // patch a run header's resource line (cpu/rss/disk) in place, if that run card is rendered.
  function patchRunResources(r) {
    if (!r || !rootEl) return;
    var sel, sec;
    try { sec = rootEl.querySelector('.run[data-run="' + cssAttr(r.key) + '"] .run-res'); } catch (e) { sec = null; }
    if (!sec) return;
    var bits = [];
    if (r.cpu_pct != null) bits.push(r.cpu_pct + "% cpu");
    if (r.rss != null && r.rss > 0) bits.push(fmtSize(r.rss));
    if (r.disk_bytes != null) bits.push(fmtSize(r.disk_bytes) + " disk");
    sec.textContent = bits.length ? bits.join(" · ") : "—";
  }

  function buildScene(runsList, confers) {
    var root = el("div", { class: "dash" });
    var runs = Array.isArray(runsList) ? runsList : [];

    // Group runs by their FINAL /api/runs state into the three sections.
    var byState = { active: [], completed: [], dead: [] };
    runs.forEach(function (g) {
      var s = runState(g);
      (byState[s] || byState.dead).push(g);
    });

    // m-ui-2: the whole dead-selection lifecycle lives HERE, where the run list arrives — SEED each
    // dead run's default tick once from its dead_class (safe → pre-ticked), then PRUNE selections for
    // runs that are no longer dead (cleared, resurrected, gone) so the "Clear selected (N)" count never
    // counts a run that isn't on screen. The per-row builder then just READS deadSelected.
    var deadKeys = {};
    byState.dead.forEach(function (g) {
      var k = g.key || g.repo;
      deadKeys[k] = true;
      if (!deadSeeded[k]) { deadSeeded[k] = true; if ((g.dead_class || "attention") === "safe") deadSelected[k] = true; }
    });
    // Prune BOTH the selection and the seed flag for keys no longer dead. Pruning deadSeeded matters:
    // a run that went dead→active→dead must RE-seed from its (possibly changed) dead_class on the second
    // death — without this, the permanent seed flag would leave a now-safe run un-pre-ticked.
    Object.keys(deadSelected).forEach(function (k) { if (!deadKeys[k]) delete deadSelected[k]; });
    Object.keys(deadSeeded).forEach(function (k) { if (!deadKeys[k]) delete deadSeeded[k]; });

    // The status Legend chip rides the very top of the scene (default collapsed), then the per-run
    // header counter (always present once any run is discovered).
    root.appendChild(buildLegend());
    if (runs.length) root.appendChild(buildHeaderCounter(byState));

    // Calm empty state when the machine is idle (no runs discovered at all).
    if (!runs.length) {
      root.appendChild(emptyState());
      return root;
    }

    // The three lifecycle sections, in order. Active expanded (live cockpit); Completed + Dead
    // collapsed with a "Clear all …" batch-cleanup button on their headers.
    root.appendChild(buildStateSection({
      key: "active", title: STR.secActiveTitle, hint: STR.secActiveHint, empty: STR.secActiveEmpty,
      clearAll: false,
    }, byState.active, confers));

    root.appendChild(buildStateSection({
      key: "completed", title: STR.secCompletedTitle, hint: STR.secCompletedHint, empty: STR.secCompletedEmpty,
      clearAll: true, clearAllRest: STR.clearAllCompleted, clearAllTitle: STR.clearAllCompletedTitle,
    }, byState.completed, confers));

    root.appendChild(buildStateSection({
      key: "dead", title: STR.secDeadTitle, hint: STR.secDeadHint, empty: STR.secDeadEmpty,
      selectClear: true, // m-ui-2: per-run checkboxes + "Clear selected", not a blanket "clear all"
    }, byState.dead, confers));

    return root;
  }

  // ==============================================================================================
  // m6 · AGENT DRILL-IN DRAWER — click an agent row → a right-side slide-in detail panel.
  //
  // THE BIG IDEA, and why it survives the SSE re-render storm: the cockpit grid (rootEl) is fully
  // rebuilt on every (debounced) beat. If the drawer lived inside that grid it would be destroyed on
  // each beat — closing itself and losing scroll. So the drawer (backdrop + panel) is built ONCE,
  // appended to document.body, and held in module state (drawerState). render() never touches it.
  // When the open agent's data changes we re-target by its (runKey,id): we re-derive its row fields
  // from the latest safe snapshot and repaint the relevant sections in place, preserving scroll.
  //
  // DATA: lazily GET /api/agent/detail?run=<key>&id=<id> on open, cached per (runKey,id). The beats
  // sparkline reuses the existing drawSparkline + the per-agent series cache (ensureSeries). If the
  // detail fetch fails/500s we degrade to row-derived fields + the beats chart + an honest note.
  //
  // CLOSE: Escape, backdrop click, or the × button. A click on a baton/banner button inside a row
  // must NOT open the drawer (those call stopPropagation in the row click handler).
  // ==============================================================================================
  var drawerState = {
    el: null,        // the built-once backdrop+panel root (in document.body), or null until first open
    body: null,      // the scrollable content host inside the panel (re-rendered on open/re-target)
    titleEl: null,   // header id node (swapped when opening another agent)
    open: false,
    runKey: null,    // the agent currently shown
    id: null,
    repo: null,
    keydownBound: false,
  };
  var detailCache = Object.create(null);  // "runKey\x00id" -> { detail, at, loading, ok }

  function detailKey(runKey, id) { return ackKey(runKey, id); }

  // Find the latest row object for (runKey,id) from the last safe snapshot — so a re-target after a
  // beat folds in fresh status/task/step/blocked/attention without needing another detail fetch.
  function rowFor(runKey, id) {
    var groups = Array.isArray(lastSnapshot) ? lastSnapshot : [];
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      if (!g) continue;
      var gk = g.key || g.repo;
      if (String(gk) !== String(runKey)) continue;
      var rows = Array.isArray(g.rows) ? g.rows : [];
      for (var j = 0; j < rows.length; j++) if (rows[j] && String(rows[j].id) === String(id)) return rows[j];
    }
    return null;
  }

  // Build (once) the backdrop + sliding panel and stash it in drawerState. Idempotent.
  function ensureDrawer() {
    if (drawerState.el) return;
    var closeBtn = el("button", {
      class: "dd-close", type: "button", title: STR.drawerCloseTitle, "aria-label": STR.drawerClose,
    }, ["✕"]);
    closeBtn.addEventListener("click", closeDrawer);

    drawerState.titleEl = el("span", { class: "dd-title" });
    var header = el("div", { class: "dd-head" }, [
      el("i", { class: "peasant-ic", "aria-hidden": "true" }),
      drawerState.titleEl,
      closeBtn,
    ]);
    drawerState.body = el("div", { class: "dd-body" });

    var panel = el("aside", {
      class: "dd-panel", role: "dialog", "aria-modal": "true", "aria-label": STR.drawerAria,
    }, [header, drawerState.body]);
    // A click inside the panel must not bubble to the backdrop (which closes the drawer).
    panel.addEventListener("click", function (e) { e.stopPropagation(); });

    var backdrop = el("div", { class: "dd-backdrop" }, [panel]);
    backdrop.addEventListener("click", closeDrawer); // click on the dim area → close

    drawerState.el = backdrop;
    document.body.appendChild(backdrop);

    if (!drawerState.keydownBound) {
      document.addEventListener("keydown", function (e) {
        if (drawerState.open && (e.key === "Escape" || e.key === "Esc")) { e.preventDefault(); closeDrawer(); }
      });
      drawerState.keydownBound = true;
    }
  }

  function closeDrawer() {
    if (!drawerState.el) return;
    drawerState.open = false;
    drawerState.el.classList.remove("open");
  }

  // Open the drawer for (runKey, repo, id). Swaps content if another agent was showing; lazily fetches
  // detail (cached per key+id) and kicks the beats series; renders immediately from cache/row so the
  // panel is never blank, then repaints when the detail lands.
  function openDrawer(runKey, repo, id) {
    if (id == null) return;
    ensureDrawer();
    drawerState.open = true;
    drawerState.runKey = runKey;
    drawerState.repo = repo;
    drawerState.id = id;
    drawerState.el.classList.add("open");
    drawerState.el.querySelector(".dd-panel").scrollTop = 0;

    // Header id (status dot folded in on render).
    clear(drawerState.titleEl);
    drawerState.titleEl.appendChild(el("b", { text: String(id) }));

    renderDrawer();          // paint from whatever we have right now (row + any cached detail/series)
    fetchDetail(runKey, id); // lazy, cached; repaints on land
    ensureSeries(runKey, id);// reuse the per-agent series cache for the big sparkline
  }

  // Lazy detail fetch, cached per (runKey,id). On success/failure we repaint IF this agent is still
  // the one on screen. Never throws into the UI.
  // rg2: `force` re-fetches an already-loaded entry (the resume-freshness probe refreshes on its own
  // TTL — a saved handoff must be able to CHANGE the recommendation without the operator reopening
  // the drawer), and `onLand` fires after the cache settles either way. Both are optional; the
  // drawer's original call site passes neither and behaves exactly as before.
  function fetchDetail(runKey, id, force, onLand) {
    var k = detailKey(runKey, id);
    var ent = detailCache[k];
    if (ent && (ent.loading || (ent.ok && !force))) { return; } // already loaded or loading → reuse cache
    ent = detailCache[k] = {
      detail: ent && ent.detail ? ent.detail : null, // keep last-good while a re-probe is in flight
      at: ent ? ent.at : 0, loading: true, ok: false,
    };
    var qs = "/api/agent/detail?run=" + encodeURIComponent(runKey == null ? "" : runKey) +
             "&id=" + encodeURIComponent(id);
    function settle() {
      if (drawerState.open && String(drawerState.runKey) === String(runKey) && String(drawerState.id) === String(id)) renderDrawer();
      if (typeof onLand === "function") { try { onLand(); } catch (e) { /* never throw into a fetch */ } }
    }
    panel.fetchJSON(qs).then(function (out) {
      ent.loading = false; ent.ok = !!(out && out.ok !== false); ent.at = Date.now();
      ent.detail = out || null;
      settle();
    }, function (err) {
      ent.loading = false; ent.ok = false; ent.at = Date.now();
      if (window.console) console.warn("[dashboard] /api/agent/detail failed for " + id + ":", err && err.message || err);
      settle();
    });
  }

  // ---- small section helpers -------------------------------------------------------------------
  function ddSection(title, kids) {
    var body = (kids || []).filter(Boolean);
    if (!body.length) return null;
    return el("section", { class: "dd-sec" }, [el("h3", { class: "dd-sec-h", text: title })].concat(body));
  }
  // A label : value row. `mono` renders the value in monospace; `cls` adds a class to the value.
  function ddKV(label, value, mono, cls) {
    var has = value != null && value !== "";
    return el("div", { class: "dd-kv" }, [
      el("span", { class: "dd-k", text: label }),
      el("span", { class: "dd-v" + (mono ? " mono" : "") + (cls ? " " + cls : ""), text: has ? String(value) : STR.drawerNone }),
    ]);
  }
  function ddList(label, arr) {
    if (!Array.isArray(arr) || !arr.length) return null;
    return el("div", { class: "dd-kv dd-kv-list" }, [
      el("span", { class: "dd-k", text: label }),
      el("div", { class: "dd-tags" }, arr.map(function (x) { return el("span", { class: "tag s mono", text: String(x) }); })),
    ]);
  }

  // The whole drawer content for the current agent. Pure: reads row (snapshot) + cached detail/series,
  // null-tolerant throughout. Re-rendered on open, on detail-land, and on re-target after a beat.
  function renderDrawer() {
    if (!drawerState.body) return;
    var runKey = drawerState.runKey, id = drawerState.id, repo = drawerState.repo;
    var body = drawerState.body;
    var prevScroll = body.scrollTop;
    clear(body);

    var row = rowFor(runKey, id) || {};
    var ent = detailCache[detailKey(runKey, id)];
    var detail = ent && ent.detail ? ent.detail : null;
    var aj = detail && detail.agent_json ? detail.agent_json : null;
    var loading = ent && ent.loading;
    var degraded = ent && !ent.loading && (!ent.ok || !detail);

    // Header status dot (rebuilt each render so a beat's band change shows).
    var dot = row.dot || (aj && aj.status ? null : "idle");
    clear(drawerState.titleEl);
    drawerState.titleEl.appendChild(el("span", { class: "st " + dotClass(dot || "idle"), title: STR.drawerStatusDot(dot || "idle") }));
    drawerState.titleEl.appendChild(el("b", { text: String(id) }));
    var ms = row.milestone || (aj && aj.milestone) || null;
    if (ms) drawerState.titleEl.appendChild(el("span", { class: "dd-ms mono faint", text: ms }));

    if (loading && !detail) body.appendChild(el("p", { class: "muted dd-note", text: STR.drawerLoading }));
    if (degraded) body.appendChild(el("p", { class: "dd-note dd-warn", text: STR.drawerUnavailable }));

    // m-ux-needsyou-ui: jump straight to the Chat tab pre-selected on THIS Peasant. We use the SAME
    // deep-link idiom confer already uses (location.hash = "#confer:<id>") — here "#chat:<runKey>:<id>"
    // — so the target rides the navigation itself (no side-channel, no staleness window) and chat.js
    // reads it on switch + hashchange. showTab does the actual tab switch.
    var openChatBtn = el("button", { class: "dd-open-chat btn", type: "button", text: STR.drawerOpenChat });
    openChatBtn.addEventListener("click", function () {
      // showTab FIRST — it does history.replaceState(null,"","#chat"), which would clobber a
      // parametrized hash if we set it before. Set the deep-link hash AFTER, so chat.js's hashchange
      // (and its on-mount read) see "#chat:<runKey>:<id>", not the bare "#chat" showTab leaves.
      if (window.panel && typeof window.panel.showTab === "function") window.panel.showTab("chat");
      try { location.hash = "chat:" + encodeURIComponent(runKey) + (id ? ":" + encodeURIComponent(id) : ""); } catch (e) { /* ignore */ }
    });
    body.appendChild(openChatBtn);

    // — Context-fill history: a larger sparkline via the SAME drawSparkline + series cache —
    var spark = svgEl("svg", { class: "sparkline dd-spark", preserveAspectRatio: "none", "aria-hidden": "true" }, []);
    var sEnt = seriesCache[seriesKey(runKey, id)];
    var drew = drawSparkline(spark, sEnt ? sEnt.series : []);
    body.appendChild(ddSection(STR.drawerSecContext, [
      drew ? spark : el("p", { class: "faint dd-empty-line", text: STR.drawerNoSpark }),
    ]));

    // — Last command + exit —
    var lc = detail && detail.last_cmd ? detail.last_cmd : null;
    if (lc && lc.cmd != null) {
      var exit = lc.exit;
      var exitCls = exit == null ? "" : (exit === 0 ? "dd-exit-ok" : "dd-exit-bad");
      body.appendChild(ddSection(STR.drawerSecCmd, [
        el("code", { class: "dd-cmd mono", text: String(lc.cmd) }),
        el("div", { class: "dd-cmd-meta" }, [
          exit != null ? el("span", { class: "dd-exit mono " + exitCls, text: STR.drawerExitOk(exit) }) : null,
          lc.ts ? el("span", { class: "faint mono dd-cmd-ts", text: fmtClock(lc.ts) }) : null,
        ]),
      ]));
    } else if (!loading) {
      body.appendChild(ddSection(STR.drawerSecCmd, [el("p", { class: "faint dd-empty-line", text: STR.drawerNoCmd })]));
    }

    // — Current state: status / task / step / blocked-on / attention (row first, agent_json fallback) —
    body.appendChild(ddSection(STR.drawerSecState, [
      ddKV(STR.drawerStatus, (row.status != null ? row.status : (aj && aj.status)) , false),
      ddKV(STR.drawerTask, (row.task != null ? row.task : (aj && aj.current_task)), false),
      ddKV(STR.drawerStep, row.step != null ? row.step : (aj && aj.beacon && aj.beacon.step), true),
      ddKV(STR.drawerBlocked, row.blocked_on != null ? row.blocked_on : (aj && aj.blocked_on), false, "dd-v-bad"),
      ddKV(STR.drawerAttn, row.attn != null ? row.attn : null, false, "dd-v-warn"),
    ]));

    // — Spec: scope / owns / depends_on / done_when / resume.next_step / PR (agent_json) —
    if (aj) {
      var resumeStep = aj.resume && (aj.resume.next_step || aj.resume.next || aj.resume.step) || null;
      var pr = (aj.pr != null ? aj.pr : (row.pr != null ? row.pr : null));
      body.appendChild(ddSection(STR.drawerSecSpec, [
        aj.scope ? ddKV(STR.drawerScope, aj.scope, false) : null,
        ddList(STR.drawerOwns, aj.owns),
        ddList(STR.drawerDepends, aj.depends_on),
        aj.done_when ? ddKV(STR.drawerDoneWhen, aj.done_when, false) : null,
        resumeStep ? ddKV(STR.drawerResume, resumeStep, false) : null,
        pr != null ? el("div", { class: "dd-kv" }, [
          el("span", { class: "dd-k", text: STR.drawerPR }),
          el("a", { class: "pill dd-pr", href: "#", text: STR.drawerPrPrefix + pr }),
        ]) : null,
      ]));
    }

    // — Threads + inbox —
    var threads = detail && Array.isArray(detail.threads) ? detail.threads : [];
    if (threads.length) {
      body.appendChild(ddSection(STR.drawerSecThreads, [el("div", { class: "dd-threads" }, threads.map(function (t) {
        var age = t && t.last_ts ? Date.parse(t.last_ts) : NaN;
        var ageTxt = isFinite(age) ? STR.drawerAgo(fmtAge(Date.now() - age)) : "";
        return el("div", { class: "dd-thread" }, [
          el("span", { class: "dd-thread-id mono", text: t.id || "—" }),
          t.subject ? el("span", { class: "dd-thread-subj", text: t.subject }) : null,
          t.status === "open" ? el("span", { class: "tag s dd-thread-open", text: STR.drawerThreadOpen }) : null,
          ageTxt ? el("span", { class: "faint mono dd-thread-age", text: ageTxt }) : null,
        ]);
      }))]));
    } else if (detail) {
      body.appendChild(ddSection(STR.drawerSecThreads, [el("p", { class: "faint dd-empty-line", text: STR.drawerNoThreads })]));
    }

    var inbox = detail && Array.isArray(detail.inbox) ? detail.inbox : [];
    if (inbox.length) {
      body.appendChild(ddSection(STR.drawerSecInbox, inbox.map(function (m) {
        return el("div", { class: "dd-inbox-item" }, [
          el("div", { class: "dd-inbox-head" }, [
            el("span", { class: "dd-inbox-file mono", text: m.file || "inbox" }),
            m.ts ? el("span", { class: "faint mono", text: fmtClock(m.ts) }) : null,
          ]),
          m.text ? el("pre", { class: "dd-inbox-text mono", text: String(m.text).slice(0, 4000) }) : null,
        ]);
      })));
    }

    // — Worktree / branch —
    var branch = (detail && detail.branch) || (aj && aj.branch) || null;
    var worktree = (detail && detail.worktree) || (aj && aj.worktree) || null;
    body.appendChild(ddSection(STR.drawerSecPlace, [
      ddKV("branch", branch, true),
      ddKV("worktree", worktree, true),
      ddKV("repo", (detail && detail.repo) || repo, true),
    ]));

    // — Raw agent JSON (collapsible) —
    if (aj) {
      var pre = el("pre", { class: "dd-raw mono", text: JSON.stringify(aj, null, 2) });
      var rawWrap = el("div", { class: "dd-raw-wrap" }, [pre]);
      rawWrap.style.display = "none";
      var rawBtn = el("button", { class: "dd-raw-toggle", type: "button", "aria-expanded": "false" }, [STR.drawerRawShow]);
      rawBtn.addEventListener("click", function () {
        var shown = rawWrap.style.display !== "none";
        rawWrap.style.display = shown ? "none" : "block";
        rawBtn.textContent = shown ? STR.drawerRawShow : STR.drawerRawHide;
        rawBtn.setAttribute("aria-expanded", shown ? "false" : "true");
      });
      body.appendChild(ddSection(STR.drawerSecRaw, [rawBtn, rawWrap]));
    }

    body.scrollTop = prevScroll; // preserve scroll across in-place repaints (beat re-target / detail land)
  }

  // After every cockpit render, if the drawer is open re-target it to the freshest snapshot data
  // (folds in a new band/task/step from the beat that triggered the render). Cheap; preserves scroll.
  function refreshDrawerIfOpen() {
    if (drawerState.open && drawerState.id != null) renderDrawer();
  }

  // Re-apply remembered compact-acks to the freshly-built buttons. Runs after EVERY render, so a
  // beat-driven rebuild can never wipe a "signal sent ✓" that the operator already triggered.
  function reapplyAcks(scope) {
    if (!scope) return;
    var btns = scope.querySelectorAll("[data-compact]");
    for (var i = 0; i < btns.length; i++) {
      if (acked[btns[i].getAttribute("data-compact")]) markSent(btns[i]);
    }
  }

  // ----------------------------------------------------------------------------------------------
  // Scoped styles — the dashboard-only COCKPIT polish, scoped under `.dash`. Everything load-bearing
  // (.panel .st .stt .baton .banner-attention .btn .pill .badge .tag .sparkline + the palette vars)
  // comes from m2's styles.css; this only adds the command-card layout, the counter cluster, the
  // context meter & pressure gauge, and the empty-state orb — all inheriting the shared palette.
  // ----------------------------------------------------------------------------------------------
  function injectStyles() {
    if (document.getElementById("dashboard-css")) return;
    var css =
      // command card --------------------------------------------------------------------------------
      ".dash{display:flex;flex-direction:column;gap:16px}" +
      ".dash .run{padding:0;overflow:hidden}" +
      ".dash .run-head{display:grid;grid-template-columns:1fr auto;grid-template-areas:'title instruments' 'sub instruments';" +
        "align-items:center;gap:5px 18px;padding:15px 18px 14px 20px;" +
        "background:linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,0));border-bottom:1px solid var(--glass-edge)}" +
      ".dash .run.collapsed .run-head{border-bottom:0}" +
      ".dash .run-title{grid-area:title;display:flex;flex-wrap:wrap;align-items:center;gap:7px 10px;min-width:0}" +
      // the PROJECT — the run's primary identity: prominent (larger + bold) + peasant-blue, so it
      // clearly reads as "the project" and never blends with the quiet "N agents" on the sub-line.
      ".dash .run-project{font-size:17px;font-weight:700;letter-spacing:-.3px;color:var(--peasant);" +
        "text-shadow:0 0 16px var(--glow-peasant);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}" +
      ".dash .run-agents{display:inline-flex;align-items:center;gap:5px;font-size:11px;color:var(--faint);flex:0 0 auto}" +
      ".dash .run-agents .ag-sep{opacity:.7}" +
      ".dash .run-sub{grid-area:sub;font-size:11px;min-width:0}" +
      // m-res-3 per-run resource line + the body-mounted cockpit-health widget --------------------
      ".dash .run-res{font-size:10.5px;color:var(--faint);flex:0 0 auto;letter-spacing:.2px}" +
      ".cockpit-health{position:fixed;right:14px;bottom:12px;z-index:40;display:flex;flex-direction:column;gap:3px;" +
        "padding:8px 11px;border-radius:10px;background:var(--glass-2,rgba(22,27,34,.92));border:1px solid var(--glass-edge,#2b3444);" +
        "backdrop-filter:blur(8px);box-shadow:0 6px 20px rgba(0,0,0,.4);font-size:10.5px;pointer-events:none;opacity:.86}" +
      ".cockpit-health .ch-row{display:flex;gap:8px;align-items:baseline;white-space:nowrap}" +
      ".cockpit-health .ch-k{color:var(--dim);text-transform:uppercase;letter-spacing:.08em;font-size:9px;min-width:48px}" +
      ".cockpit-health .ch-v{color:var(--ink)}" +
      ".cockpit-health .ch-machine[data-sev='warn'] .ch-v{color:var(--warn)}" +
      ".cockpit-health .ch-machine[data-sev='crit'] .ch-v{color:var(--bad)}" +
      "@media(prefers-reduced-motion:reduce){.cockpit-health{backdrop-filter:none}}" +
      // run-identity sub-line: branch chip + worktree (small/dim, ONCE) + agents + counters ----------
      ".dash .run-identity{display:flex;align-items:center;gap:10px 12px;flex-wrap:wrap;min-width:0}" +
      ".dash .run-branch{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:var(--r-pill);" +
        "background:var(--glass-3);border:1px solid var(--glass-edge);font-size:10.5px;color:var(--dim);flex:0 1 auto;max-width:40ch;overflow:hidden}" +
      ".dash .run-branch .rb-glyph{color:var(--peasant);font-size:11px;line-height:1;flex:0 0 auto}" +
      ".dash .run-branch .rb-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
      ".dash .run-worktree{display:inline-flex;align-items:baseline;gap:4px;font-size:10.5px;color:var(--faint);" +
        "min-width:0;overflow:hidden}" +
      ".dash .run-worktree .wt-k{font-family:var(--font-mono);font-size:9px;text-transform:uppercase;letter-spacing:.5px;opacity:.8;flex:0 0 auto}" +
      ".dash .run-worktree .wt-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
      ".dash .run-legacy-hint{font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;max-width:60ch}" +
      // pn2/1701 — the identity chip beside the project name. Mono (it is a NAME, not prose), framed
      // like the branch chip so the header keeps one vocabulary, and the value carries the peasant
      // accent so the eye separates two stacked cards on it. Ellipsised, never wrapping the header.
      ".dash .run-idchip{display:inline-flex;align-items:baseline;gap:5px;padding:2px 8px;border-radius:var(--r-pill);" +
        "background:var(--glass-3);border:1px solid var(--glass-edge);font-size:10.5px;flex:0 1 auto;min-width:0;max-width:46ch;overflow:hidden}" +
      ".dash .run-idchip .ric-k{font-size:9px;text-transform:uppercase;letter-spacing:.5px;color:var(--dim);opacity:.85;flex:0 0 auto}" +
      ".dash .run-idchip .ric-v{color:var(--peasant);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}" +
      // a path or a bare key is a weaker identity than the run's own name — same chip, quieter value.
      ".dash .run-idchip[data-kind='record-path'] .ric-v,.dash .run-idchip[data-kind='key'] .ric-v{color:var(--ink);font-weight:500;opacity:.9}" +
      ".dash .run-inherited .run-idchip .ric-v{color:var(--dim)}" +
      // pn2/1703 — the two degradation markers. Amber, never red: the answer may still be right, it
      // just did not come from the source it claims. Loud enough to read at a glance, calm enough not
      // to imitate a failure state.
      ".dash .degraded-badge{font-size:9.5px;text-transform:uppercase;letter-spacing:.09em;color:var(--warn);" +
        "border-color:var(--warn);opacity:.95}" +
      ".dash .run-degraded-note{display:flex;align-items:center;flex-wrap:wrap;gap:5px 10px;margin:0;" +
        "padding:8px 12px;font-size:11px;color:var(--warn);background:var(--glass-3);" +
        "border-bottom:1px solid var(--glass-edge)}" +
      ".dash .run-degraded-note .rdn-glyph{flex:0 0 auto}" +
      ".dash .run-degraded-note .rdn-src{font-size:10.5px;color:var(--dim);opacity:.9}" +
      // rg2 §8.2 — the ORCHESTRATOR fill meter on the run sub-line. Same visual language as the
      // per-agent meter (it reuses .ctx-meter/.ctx-fill/.ctx-pct + their severity colouring), just
      // shorter and prefixed with the orchestrator's name so it never reads as a Peasant's row.
      ".dash .run-orch-fill{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto;min-width:0}" +
      ".dash .run-orch-fill .of-k{font-size:9px;text-transform:uppercase;letter-spacing:.08em;color:var(--dim);opacity:.85}" +
      ".dash .run-orch-fill .of-meter{width:86px}" +
      ".dash .run-orch-fill .of-none{font-size:10.5px;font-style:italic;opacity:.75}" +
      // rg2 §8.2 — the RUN-LEVEL fill alert. Spans the full header width beneath the identity line,
      // non-red at warn (the contract's calm-amber rule) and only slightly hotter at crit. It carries
      // no animation at warn; at crit it breathes, reusing the shared keyframe.
      ".dash .run-fill-alert{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;" +
        "margin:9px 0 1px;padding:7px 11px;border-radius:10px;font-size:11.5px;" +
        "background:var(--glass-3);border:1px solid var(--glass-edge)}" +
      ".dash .run-fill-alert[data-sev='warn']{border-color:color-mix(in srgb,var(--warn) 45%,var(--glass-edge));" +
        "box-shadow:inset 0 0 0 1px rgba(240,197,74,.08)}" +
      ".dash .run-fill-alert[data-sev='crit']{border-color:color-mix(in srgb,var(--bad) 52%,var(--glass-edge));" +
        "box-shadow:inset 0 0 0 1px rgba(240,109,109,.10)}" +
      ".dash .run-fill-alert .fa-lead{display:inline-flex;align-items:baseline;gap:8px;flex:0 0 auto}" +
      ".dash .run-fill-alert .fa-icon{font-size:12px;line-height:1}" +
      ".dash .run-fill-alert[data-sev='warn'] .fa-icon,.dash .run-fill-alert[data-sev='warn'] .fa-title{color:var(--warn)}" +
      ".dash .run-fill-alert[data-sev='crit'] .fa-icon,.dash .run-fill-alert[data-sev='crit'] .fa-title{color:var(--bad)}" +
      ".dash .run-fill-alert[data-sev='crit'] .fa-icon{animation:breathe 2.2s ease-in-out infinite}" +
      ".dash .run-fill-alert .fa-count{font-size:10.5px}" +
      ".dash .run-fill-alert .fa-est{font-size:9px;text-transform:uppercase;letter-spacing:.08em;opacity:.7;" +
        "padding:1px 6px;border-radius:var(--r-pill);border:1px solid var(--glass-edge)}" +
      ".dash .run-fill-alert .fa-agents{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;min-width:0}" +
      ".dash .fa-agent{display:inline-flex;align-items:baseline;gap:5px;min-width:0}" +
      ".dash .fa-agent .fa-id{font-size:11.5px}" +
      ".dash .fa-agent .fa-pct{font-variant-numeric:tabular-nums;font-size:11px}" +
      ".dash .fa-agent[data-sev='warn'] .fa-pct{color:var(--warn)}" +
      ".dash .fa-agent[data-sev='crit'] .fa-pct{color:var(--bad)}" +
      ".dash .fa-agent .fa-arrow{opacity:.5;font-size:10px}" +
      ".dash .fa-agent .fa-rec{font-family:var(--font-mono);font-size:10.5px;padding:1px 8px;white-space:nowrap}" +
      "@media(prefers-reduced-motion:reduce){.dash .run-fill-alert .fa-icon{animation:none}}" +
      // rg2 decision 1402 — INHERITED (ghost) records: badged, dimmed, grouped last. NEVER hidden.
      ".dash .inherited-badge{font-size:9.5px;text-transform:uppercase;letter-spacing:.09em;opacity:.9}" +
      ".dash .run-inherited{opacity:.62;filter:saturate(.65)}" +
      ".dash .run-inherited:hover,.dash .run-inherited:focus-within{opacity:.92;filter:saturate(.9)}" +
      ".dash .run-inherited .run-project{color:var(--dim);text-shadow:none}" +
      ".dash .run-ghosts{display:flex;flex-direction:column;gap:10px;margin-top:14px;padding-top:12px;" +
        "border-top:1px dashed var(--glass-edge)}" +
      ".dash .ghosts-lead{margin:0;font-size:10.5px;letter-spacing:.02em}" +
      ".dash .sec-ghosts{font-size:10.5px;opacity:.8}" +
      ".dash .hc-inherited{opacity:.72}" +
      // header instruments: context-pressure gauge + the collapse toggle ----------------------------
      ".dash .run-instruments{grid-area:instruments;display:inline-flex;align-items:center;gap:14px;justify-self:end}" +
      ".dash .run-counts{display:inline-flex;align-items:center;gap:9px}" +
      ".dash .cnt{display:inline-flex;align-items:center;gap:6px;font-size:12px;transition:opacity .25s var(--ease)}" +
      ".dash .cnt[data-zero='1']{opacity:.34}" +
      ".dash .cnt-dot{width:8px;height:8px;border-radius:50%;flex:0 0 auto;background:var(--faint)}" +
      ".dash .cnt-n{font-weight:500;font-variant-numeric:tabular-nums;font-size:13px}" +
      ".dash .cnt-ok .cnt-dot{background:var(--ok);box-shadow:0 0 9px var(--glow-ok),0 0 0 3px rgba(90,209,154,.14)}" +
      ".dash .cnt-ok[data-zero='0'] .cnt-dot{animation:breathe 2.6s ease-in-out infinite}" +
      ".dash .cnt-ok .cnt-n{color:var(--ok)}" +
      ".dash .cnt-warn .cnt-dot{background:var(--warn);box-shadow:0 0 9px var(--glow-warn),0 0 0 3px rgba(240,197,74,.14)}" +
      ".dash .cnt-warn .cnt-n{color:var(--warn)}" +
      ".dash .cnt-bad .cnt-dot{background:var(--bad);box-shadow:0 0 9px var(--glow-bad),0 0 0 3px rgba(240,109,109,.14)}" +
      ".dash .cnt-bad[data-zero='0'] .cnt-dot{animation:pulse-cnt 1.5s infinite}" +
      ".dash .cnt-bad .cnt-n{color:var(--bad)}" +
      "@keyframes pulse-cnt{0%,100%{box-shadow:0 0 9px var(--glow-bad),0 0 0 3px rgba(240,109,109,.16)}50%{box-shadow:0 0 13px var(--glow-bad),0 0 0 6px rgba(240,109,109,.04)}}" +
      // per-run COLLAPSE toggle (a real button) + the collapsible run body ---------------------------
      ".dash .run-collapse{flex:0 0 auto;width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;" +
        "border-radius:8px;border:1px solid var(--glass-edge);background:var(--glass-2);color:var(--dim);cursor:pointer;" +
        "transition:color .15s var(--ease),border-color .15s var(--ease),background .15s var(--ease)}" +
      ".dash .run-collapse:hover{color:var(--ink);border-color:rgba(95,176,230,.45);background:var(--glass-3)}" +
      ".dash .run-collapse:focus-visible{outline:2px solid var(--peasant);outline-offset:2px}" +
      ".dash .rc-caret{font-size:11px;line-height:1;transition:transform .2s var(--ease)}" +
      ".dash .run-body{animation:run-expand .22s var(--ease)}" +
      "@keyframes run-expand{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:translateY(0)}}" +
      // banner inside the card ----------------------------------------------------------------------
      ".dash .banner-attention{margin:14px 18px 2px}" +
      ".dash .banner-icon{flex:0 0 auto;color:var(--brand);font-size:13px;line-height:1;text-shadow:0 0 10px rgba(244,162,89,.6)}" +
      ".dash .banner-body{display:flex;flex-direction:column;gap:7px;min-width:0}" +
      ".dash .banner-lead{line-height:1.5}" +
      ".dash .banner-fill{font-weight:600;color:var(--warn)}" +
      ".dash .banner-cmd{align-self:flex-start;font-size:12.5px;font-weight:600;color:var(--brand);" +
        "background:rgba(0,0,0,.4);border-color:var(--brand)}" +
      // the agent grid ------------------------------------------------------------------------------
      ".dash .run-table-wrap{overflow-x:auto}" +
      ".dash .run-table{font-size:12.5px}" +
      ".dash .run-table th{padding:9px 14px;background:rgba(255,255,255,.012)}" +
      ".dash .run-table td{vertical-align:top;padding:11px 14px}" +
      ".dash .run-table tbody tr{transition:background .15s var(--ease),box-shadow .15s var(--ease)}" +
      ".dash .run-table tbody tr:hover{background:rgba(255,255,255,.03)}" +
      ".dash .run-table tbody tr:hover .agent-id .st{filter:brightness(1.15)}" +
      // m-flk-3 smooth content transitions (cheap opacity/color only; the global
      // prefers-reduced-motion kill-switch flattens transition:none!important for all of these):
      ".dash .run-table td.c-id,.dash .run-table td.c-task,.dash .run-table td.c-meta,.dash .run-table td.c-clocks{transition:color .2s var(--ease)}" +
      ".dash .agent-id .st{transition:background .25s var(--ease),box-shadow .25s var(--ease),filter .15s var(--ease)}" +
      ".dash .stt{transition:color .2s var(--ease)}" +
      ".dash .agent-meta .badge,.dash .agent-meta .pill{transition:opacity .2s var(--ease),background .2s var(--ease),border-color .2s var(--ease)}" +
      // m-flk-3 skeleton table (same column/row geometry as the real table → in-place swap, no reflow):
      ".dash .run-skeleton{opacity:.65}" +
      ".dash .sk-row td{padding:11px 14px}" +
      ".dash .sk-bar{display:inline-block;height:11px;border-radius:6px;vertical-align:middle;" +
        "background:linear-gradient(90deg,rgba(255,255,255,.05),rgba(255,255,255,.11),rgba(255,255,255,.05));" +
        "background-size:200% 100%;animation:skshimmer 1.4s var(--ease) infinite}" +
      ".dash .sk-bar+.sk-bar{margin-top:6px}" +
      ".dash .sk-bar-id{width:84px}.dash .sk-bar-wide{width:78%}.dash .sk-bar-mid{width:54%}" +
      ".dash .sk-bar-sm{width:40px}.dash .sk-bar-meter{width:130px;height:16px;border-radius:999px}" +
      "@keyframes skshimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}" +
      ".dash .c-id{min-width:140px}" +
      ".dash .agent-id{display:inline-flex;align-items:center;gap:9px}" +
      ".dash .agent-id b{font-weight:600;letter-spacing:-.1px}" +
      ".dash .agent-ms{font-size:10.5px;margin-top:4px;padding-left:18px}" +
      ".dash .c-task{min-width:240px}" +
      ".dash .agent-task{max-width:46ch;margin-top:4px;color:var(--ink);line-height:1.45;" +
        "overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}" +
      ".dash .agent-step,.dash .agent-confer{font-size:11px;margin-top:5px;display:flex;align-items:center;gap:6px}" +
      ".dash .agent-step .ink{font-family:var(--font-mono)}" +
      ".dash .k{font-family:var(--font-mono);font-size:9.5px;text-transform:uppercase;letter-spacing:.6px;color:var(--faint)}" +
      ".dash .agent-meta{display:flex;flex-wrap:wrap;gap:6px}" +
      ".dash .badge.warn-edge{border-color:rgba(240,197,74,.4);color:var(--warn)}" +
      ".dash .badge.bad-edge{border-color:rgba(240,109,109,.4);color:var(--bad)}" +
      ".dash .exit-pill{color:var(--warn);border-color:rgba(240,197,74,.35)}" +
      ".dash .agent-clocks{font-size:11px;white-space:nowrap}" +
      ".dash .agent-clocks .mono{color:var(--ink);margin-left:5px;font-variant-numeric:tabular-nums}" +
      ".dash .clock-line{margin-top:4px;display:flex;align-items:center;gap:5px}" +
      ".dash .dot-sep{width:3px;height:3px;border-radius:50%;background:var(--faint);opacity:.6;margin:0 2px}" +
      ".dash .row-stale{box-shadow:inset 2px 0 0 var(--warn)}" +
      ".dash .row-stale td{opacity:.92}" +
      // the refined CONTEXT METER + the time-series sparkline ---------------------------------------
      ".dash .c-ctx{min-width:172px}" +
      ".dash .ctx-wrap{display:flex;flex-direction:column;gap:0}" +
      // the sparkline: collapsed (no series) until painted; expands once it carries geometry. The
      // shared .sparkline / .spark-line / .spark-area / .spark-dot look comes from styles.css; below
      // are only the dashboard-scoped extras (guides, compact ticks, hover hit-targets, sizing).
      ".dash .ctx-spark{height:0;margin:0;width:100%}" +
      ".dash .ctx-spark:not(:empty){height:30px;margin:0 0 6px;overflow:visible}" +
      ".dash .ctx-spark .spark-guides .spark-grid{stroke-dasharray:2 3;opacity:.5}" +
      // compact-drop marker — a subtle vertical tick where context_fill reset (a compact happened).
      ".dash .ctx-spark .spark-compact{stroke:var(--peasant);stroke-width:1;stroke-dasharray:1.5 2;opacity:.7;" +
        "filter:drop-shadow(0 0 3px var(--glow-peasant))}" +
      // hover hit-targets: invisible but capture the pointer so the per-point <title> tooltip shows.
      ".dash .ctx-spark .spark-hit{fill:transparent;stroke:none;cursor:crosshair}" +
      ".dash .ctx-spark .spark-hit:hover{fill:rgba(255,255,255,.10)}" +
      // latest-point dot glows by the curve's current severity (warn→brand as it climbs).
      ".dash .ctx-spark[data-sev='warn'] .spark-dot{fill:var(--warn);filter:drop-shadow(0 0 5px var(--glow-warn))}" +
      ".dash .ctx-spark[data-sev='crit'] .spark-dot{fill:var(--brand);filter:drop-shadow(0 0 6px var(--glow-brand))}" +
      ".dash .ctx-meter{position:relative;height:18px;border-radius:999px;background:rgba(0,0,0,.5);" +
        "border:1px solid var(--glass-edge);overflow:hidden;box-shadow:inset 0 1px 3px rgba(0,0,0,.5);min-width:130px}" +
      ".dash .ctx-fill{position:absolute;inset:1px auto 1px 1px;height:auto;width:0;border-radius:999px;" +
        "transition:width .5s var(--ease),background .4s var(--ease);" +
        "background:linear-gradient(90deg,var(--chart-ok),#7fe0b4);box-shadow:0 0 12px var(--glow-ok)}" +
      ".dash .ctx-meter[data-sev='warn'] .ctx-fill{background:linear-gradient(90deg,var(--chart-warn),#ffd86b);box-shadow:0 0 12px var(--glow-warn)}" +
      ".dash .ctx-meter[data-sev='crit'] .ctx-fill{background:linear-gradient(90deg,var(--chart-warn),var(--brand));box-shadow:0 0 16px var(--glow-brand)}" +
      ".dash .ctx-sheen{position:absolute;inset:0;border-radius:999px;" +
        "background:linear-gradient(180deg,rgba(255,255,255,.35),rgba(255,255,255,0) 55%)}" +
      ".dash .ctx-pct{position:absolute;right:9px;top:50%;transform:translateY(-50%);font-size:10px;font-weight:600;" +
        "color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.85);font-variant-numeric:tabular-nums}" +
      ".dash .c-ctx .baton{margin-top:9px;padding:7px 13px;font-size:12px}" +
      // m-ctx-baton: ≥95% → red alarm variant (the base .baton is yellow/non-red from styles.css).
      ".dash .baton.baton-crit{color:var(--bad);border-color:rgba(240,109,109,.55);" +
        "background:rgba(240,109,109,.14);box-shadow:0 0 14px -2px var(--glow-bad)}" +
      ".dash .ctx-none{font-size:11px;font-family:var(--font-mono)}" +
      ".dash .baton.sent{animation:none!important;filter:none;opacity:.85;cursor:default;" +
        "background:rgba(90,209,154,.16);border-color:rgba(90,209,154,.5);color:var(--ok)}" +
      // m-v5-2 · per-run STATE badge (active ● / completed ✓ / dead ✕) ------------------------------
      ".dash .state-badge{display:inline-flex;align-items:center;gap:5px;padding:2px 9px;border-radius:var(--r-pill);" +
        "font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.5px;border:1px solid transparent;flex:0 0 auto}" +
      ".dash .state-badge .sb-glyph{font-size:9px;line-height:1}" +
      ".dash .state-active{color:var(--ok);background:rgba(90,209,154,.12);border-color:rgba(90,209,154,.4)}" +
      ".dash .state-active .sb-glyph{filter:drop-shadow(0 0 5px var(--glow-ok))}" +
      ".dash .state-completed{color:var(--peasant);background:rgba(95,176,230,.12);border-color:rgba(95,176,230,.4)}" +
      ".dash .state-dead{color:var(--faint);background:rgba(255,255,255,.04);border-color:var(--glass-edge)}" +
      // per-run 🗑 clear button (lives in the run header instruments; reuses the .arch-del look) ------
      ".dash .run-del{font-size:10.5px;padding:5px 10px}" +
      // m-v5-2 · run-lifecycle STATE SECTIONS (Active / Completed / Dead) ----------------------------
      ".dash .state-section{padding:0;overflow:hidden;border-color:rgba(255,255,255,.07);" +
        "background:linear-gradient(180deg,rgba(255,255,255,.012),rgba(0,0,0,.06))}" +
      ".dash .sec-head{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:12px 18px}" +
      ".dash .sec-toggle{display:inline-flex;align-items:center;gap:9px;background:transparent;border:0;cursor:pointer;" +
        "color:var(--dim);font-family:var(--font-ui);font-size:13.5px;padding:4px 2px;flex:1 1 auto;min-width:0;text-align:left}" +
      ".dash .sec-toggle:hover{color:var(--ink)}" +
      ".dash .sec-caret{font-size:10px;color:var(--faint);width:11px;flex:0 0 auto;transition:transform .18s var(--ease)}" +
      ".dash .sec-title{font-weight:600;letter-spacing:-.1px}" +
      ".dash .sec-title.sec-active{color:var(--ok)}" +
      ".dash .sec-title.sec-completed{color:var(--peasant)}" +
      ".dash .sec-title.sec-dead{color:var(--dim)}" +
      ".dash .sec-count{font-size:12px;color:var(--faint);font-variant-numeric:tabular-nums}" +
      ".dash .sec-hint{font-size:11px}" +
      // cs7 — the section-level fill rollup chip (closed sections only). Same severity language as
      // the run-level alert so the eye reads one signal, not two: amber at >=75%, red past 95%.
      ".dash .sec-fill-alert{flex:0 0 auto;font-size:10.5px;font-family:var(--font-mono);padding:3px 9px;" +
        "border-radius:var(--r-pill);border:1px solid rgba(244,162,89,.45);color:var(--brand);" +
        "background:rgba(244,162,89,.12);white-space:nowrap}" +
      ".dash .sec-fill-alert[data-sev=\"crit\"]{border-color:rgba(230,109,109,.55);color:var(--bad);" +
        "background:rgba(230,109,109,.14);box-shadow:0 0 10px -3px rgba(230,109,109,.5)}" +
      ".dash .sec-actions{flex:0 0 auto}" +
      ".dash .sec-collapse-all{flex:0 0 auto;margin-left:auto;font-size:10.5px;padding:4px 10px;border-radius:var(--r-pill);cursor:pointer;" +
        "background:transparent;border:1px solid var(--glass-edge);color:var(--dim);font-family:var(--font-ui)}" +
      ".dash .sec-collapse-all:hover{color:var(--ink);border-color:rgba(95,176,230,.4)}" +
      ".dash .sec-body{display:flex;flex-direction:column;gap:14px;padding:4px 16px 16px;border-top:1px solid var(--glass-edge)}" +
      ".dash .sec-empty{margin:6px 4px;font-size:12.5px}" +
      // the dead section dims its run cards a touch so the eye reads it as the parking lane.
      ".dash .sec-dead .sec-body .run{opacity:.72;transition:opacity .16s var(--ease)}" +
      ".dash .sec-dead .sec-body .run:hover{opacity:1}" +
      // clear-all + per-run 🗑 (two-click confirm) — shared armed/sent styling -----------------------
      ".dash .sec-clear{font-size:11.5px;padding:6px 12px;animation:none!important;" +
        "background:var(--glass-2);border-color:var(--glass-edge);color:var(--dim)}" +
      ".dash .sec-clear:hover{color:var(--ink);border-color:rgba(244,162,89,.4)}" +
      ".dash .arch-del{font-size:10.5px;padding:4px 9px;animation:none!important;" +
        "background:var(--glass-2);border-color:var(--glass-edge);color:var(--dim)}" +
      ".dash .arch-del:hover{color:var(--ink);border-color:rgba(244,162,89,.4)}" +
      ".dash .sec-clear.armed,.dash .arch-del.armed{color:var(--brand);border-color:var(--brand);" +
        "background:rgba(244,162,89,.12);box-shadow:0 0 12px -2px var(--glow-brand)}" +
      ".dash .sec-clear.sent,.dash .arch-del.sent{animation:none!important;filter:none;cursor:default;opacity:.9;" +
        "background:rgba(90,209,154,.16);border-color:rgba(90,209,154,.5);color:var(--ok)}" +
      // m-ui-2 · dead-section select-clear: quick-select chips + the disabled-when-empty clear button.
      ".dash .sec-actions-dead{display:inline-flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:flex-end}" +
      ".dash .sec-quicks{display:inline-flex;align-items:center;gap:7px}" +
      ".dash .sec-quick-lead{font-size:10.5px;text-transform:uppercase;letter-spacing:.5px}" +
      ".dash .sec-quick{font-size:10.5px;padding:3px 8px;border-radius:var(--r-pill);cursor:pointer;" +
        "background:transparent;border:1px solid var(--glass-edge);color:var(--dim);font-family:var(--font-ui)}" +
      ".dash .sec-quick:hover{color:var(--ink);border-color:rgba(95,176,230,.4)}" +
      ".dash .sec-clear.is-disabled,.dash .sec-clear:disabled{opacity:.45;cursor:not-allowed;pointer-events:none}" +
      // the safe / needs-attention chip on a dead run header.
      ".dash .dead-chip{font-size:9.5px;text-transform:uppercase;letter-spacing:.4px;padding:2px 8px;border-radius:var(--r-pill);" +
        "border:1px solid transparent;white-space:nowrap;cursor:help}" +
      ".dash .dead-safe{color:var(--ok);background:rgba(90,209,154,.1);border-color:rgba(90,209,154,.34)}" +
      ".dash .dead-attention{color:var(--warn);background:rgba(240,197,74,.1);border-color:rgba(240,197,74,.38)}" +
      // m-ux-needsyou-ui: the ⚑ needs-you chip (any run) + the drawer's Open-chat button.
      ".dash .needs-you-chip{font-size:9.5px;text-transform:uppercase;letter-spacing:.4px;padding:2px 9px;border-radius:var(--r-pill);" +
        "cursor:pointer;white-space:nowrap;color:var(--warn);background:rgba(240,197,74,.12);border:1px solid rgba(240,197,74,.42);" +
        "font-family:var(--font-ui);transition:background .15s var(--ease),border-color .15s var(--ease)}" +
      ".dash .needs-you-chip:hover{background:rgba(240,197,74,.2);border-color:var(--warn);color:var(--ink)}" +
      ".dash .dd-open-chat{align-self:flex-start;margin:0 0 4px;font-size:12px;padding:6px 13px;" +
        "background:var(--peasant);color:#06121d;border:0;border-radius:8px;font-weight:600;cursor:pointer}" +
      ".dash .dd-open-chat:hover{filter:brightness(1.08)}" +
      // m-ux-resume: the stopped-run Resume button + its inline copyable command box.
      ".dash .run-resume-btn{font-size:10.5px;padding:4px 9px;animation:none!important;" +
        "background:var(--glass-2);border-color:var(--glass-edge);color:var(--peasant)}" +
      ".dash .run-resume-btn:hover{color:var(--ink);border-color:rgba(95,176,230,.45)}" +
      // span BOTH grid columns (it's a child of the .run-head named-area grid; without this it
      // auto-places into the 1fr title column only and renders at ~half width).
      ".dash .run-resume-box{grid-column:1/-1;margin:8px 0 4px;padding:10px 12px;border-radius:8px;" +
        "background:var(--glass-3);border:1px solid var(--glass-edge)}" +
      ".dash .run-resume-hint{margin:0 0 6px;font-size:11px}" +
      ".dash .run-resume-cmd{margin:0;font-size:12px;color:var(--ink);white-space:pre-wrap;word-break:break-all;" +
        "user-select:all;cursor:text}" +
      // the per-run selection checkbox (sits in run-instruments, left of 🗑).
      ".dash .dead-cb{display:inline-flex;align-items:center;cursor:pointer}" +
      ".dash .dead-cb-input{width:15px;height:15px;cursor:pointer;accent-color:var(--brand);margin:0}" +
      // m-v5-2 · per-run header COUNTER (N RUNS · ● A · ✓ C · ✕ D) -----------------------------------
      ".dash .header-counter{display:inline-flex;align-items:center;gap:11px;align-self:flex-start;padding:6px 13px;" +
        "border-radius:var(--r-pill);background:var(--glass-3);border:1px solid var(--glass-edge);box-shadow:var(--inner-hi)}" +
      ".dash .hc-runs{font-size:11px;font-weight:600;letter-spacing:.4px;color:var(--ink);font-variant-numeric:tabular-nums}" +
      ".dash .hc-sep{color:var(--faint);opacity:.6}" +
      ".dash .hc-chip{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;transition:opacity .25s var(--ease)}" +
      ".dash .hc-chip[data-zero='1']{opacity:.4}" +
      ".dash .hc-glyph{font-size:10px;line-height:1}" +
      ".dash .hc-n{font-weight:600;font-variant-numeric:tabular-nums}" +
      ".dash .hc-label{font-size:10px;text-transform:uppercase;letter-spacing:.5px;color:var(--faint)}" +
      ".dash .hc-active .hc-glyph,.dash .hc-active .hc-n{color:var(--ok)}" +
      ".dash .hc-completed .hc-glyph,.dash .hc-completed .hc-n{color:var(--peasant)}" +
      ".dash .hc-dead .hc-glyph,.dash .hc-dead .hc-n{color:var(--bad)}" +
      // per-run status counters: the 'done/merged' band reuses peasant-blue (distinct from live green)
      ".dash .cnt-merged .cnt-dot{background:var(--peasant);box-shadow:0 0 9px var(--glow-peasant),0 0 0 3px rgba(95,176,230,.14)}" +
      ".dash .cnt-merged .cnt-n{color:var(--peasant)}" +
      // lazy per-run detail loading / error note ----------------------------------------------------
      ".dash .run-detail-note{margin:0;padding:14px 20px;font-size:12px;font-family:var(--font-mono)}" +
      // status LEGEND (collapsible) -----------------------------------------------------------------
      ".dash .legend{padding:0;overflow:hidden;align-self:flex-start;border-color:rgba(255,255,255,.07);" +
        "background:linear-gradient(180deg,rgba(255,255,255,.014),rgba(0,0,0,.08))}" +
      ".dash .lg-head{display:flex;align-items:center;padding:9px 14px}" +
      ".dash .lg-toggle{display:inline-flex;align-items:center;gap:8px;background:transparent;border:0;cursor:pointer;" +
        "color:var(--dim);font-family:var(--font-ui);font-size:12.5px;padding:2px 2px}" +
      ".dash .lg-toggle:hover{color:var(--ink)}" +
      ".dash .lg-caret{font-size:10px;color:var(--faint);width:11px;flex:0 0 auto;transition:transform .18s var(--ease)}" +
      ".dash .lg-title{font-weight:600;letter-spacing:-.1px}" +
      ".dash .lg-body{display:flex;flex-direction:column;gap:12px;padding:4px 16px 15px;border-top:1px solid var(--glass-edge)}" +
      // run-state definitions (Active/Completed/Dead) — the badges + a one-line meaning each.
      ".dash .lg-states{display:flex;flex-wrap:wrap;align-items:center;gap:9px 18px}" +
      ".dash .lg-states-lead{font-family:var(--font-mono);font-size:9.5px;text-transform:uppercase;letter-spacing:.7px}" +
      ".dash .lg-state{display:inline-flex;align-items:center;gap:7px;font-size:12px}" +
      ".dash .lg-state-desc{font-size:11.5px}" +
      ".dash .lg-bands{display:flex;flex-wrap:wrap;gap:10px 22px}" +
      ".dash .lg-band{display:inline-flex;align-items:center;gap:8px;font-size:12px}" +
      ".dash .lg-band-name{font-weight:600;letter-spacing:-.1px}" +
      ".dash .lg-band-desc{font-size:11.5px}" +
      ".dash .lg-terms{display:flex;flex-wrap:wrap;align-items:baseline;gap:7px 18px}" +
      ".dash .lg-terms-lead{font-family:var(--font-mono);font-size:9.5px;text-transform:uppercase;letter-spacing:.7px}" +
      ".dash .lg-term{display:inline-flex;align-items:baseline;gap:6px;font-size:12px}" +
      ".dash .lg-term-name{font-weight:600}" +
      ".dash .lg-term-desc{font-size:11.5px}" +
      // clickable agent row (drill-in affordance) ---------------------------------------------------
      ".dash .agent-row{cursor:pointer}" +
      ".dash .agent-row:focus-visible{outline:none;box-shadow:inset 0 0 0 1px var(--peasant),inset 3px 0 0 var(--peasant)}" +
      ".dash .agent-row:hover .peasant-ic{filter:drop-shadow(0 0 8px var(--glow-peasant));opacity:1}" +
      ".dash .agent-id .peasant-ic{opacity:.82;transition:opacity .15s var(--ease),filter .15s var(--ease)}" +
      // m6 · AGENT DRILL-IN DRAWER (built once, lives in document.body, NOT scoped under .dash) ------
      ".dd-backdrop{position:fixed;inset:0;z-index:1200;background:rgba(6,9,14,.5);" +
        "-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);" +
        "opacity:0;visibility:hidden;transition:opacity .22s var(--ease),visibility .22s var(--ease)}" +
      ".dd-backdrop.open{opacity:1;visibility:visible}" +
      ".dd-panel{position:absolute;top:0;right:0;height:100%;width:min(560px,94vw);display:flex;flex-direction:column;" +
        "background:linear-gradient(180deg,rgba(20,25,35,.97),rgba(13,17,24,.98));border-left:1px solid var(--glass-edge);" +
        "box-shadow:-24px 0 60px -18px rgba(0,0,0,.7);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);" +
        "transform:translateX(100%);transition:transform .26s var(--ease);overflow:hidden}" +
      ".dd-backdrop.open .dd-panel{transform:translateX(0)}" +
      ".dd-head{display:flex;align-items:center;gap:10px;padding:16px 18px;flex:0 0 auto;" +
        "border-bottom:1px solid var(--glass-edge);background:linear-gradient(180deg,rgba(255,255,255,.04),rgba(255,255,255,0))}" +
      ".dd-head .peasant-ic{width:18px;height:18px}" +
      ".dd-title{display:inline-flex;align-items:center;gap:9px;min-width:0;flex:1 1 auto;font-size:15.5px}" +
      ".dd-title b{font-weight:600;letter-spacing:-.2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
      ".dd-title .st{flex:0 0 auto}" +
      ".dd-ms{font-size:11px;flex:0 0 auto}" +
      ".dd-close{flex:0 0 auto;width:30px;height:30px;border-radius:8px;border:1px solid var(--glass-edge);" +
        "background:var(--glass-2);color:var(--dim);cursor:pointer;font-size:14px;line-height:1;" +
        "transition:color .15s var(--ease),border-color .15s var(--ease),background .15s var(--ease)}" +
      ".dd-close:hover{color:var(--ink);border-color:rgba(244,162,89,.4);background:var(--glass-3)}" +
      ".dd-body{flex:1 1 auto;overflow-y:auto;overflow-x:hidden;padding:8px 18px 28px;display:flex;flex-direction:column;gap:4px}" +
      ".dd-note{margin:10px 0 4px;font-size:12.5px}" +
      ".dd-warn{color:var(--warn)}" +
      ".dd-sec{padding:14px 0 4px;border-top:1px solid rgba(255,255,255,.05)}" +
      ".dd-sec:first-of-type{border-top:0}" +
      ".dd-sec-h{margin:0 0 9px;font-family:var(--font-mono);font-size:9.5px;text-transform:uppercase;" +
        "letter-spacing:.8px;color:var(--faint);font-weight:600}" +
      ".dd-spark{height:64px!important;width:100%;overflow:visible}" +
      ".dd-spark .spark-grid{stroke-dasharray:2 3;opacity:.5}" +
      ".dd-empty-line{margin:0;font-size:12px;font-family:var(--font-mono)}" +
      ".dd-cmd{display:block;padding:9px 12px;border-radius:8px;background:rgba(0,0,0,.45);border:1px solid var(--glass-edge);" +
        "font-size:12px;line-height:1.5;word-break:break-all;white-space:pre-wrap;color:var(--ink)}" +
      ".dd-cmd-meta{display:flex;align-items:center;gap:12px;margin-top:7px;font-size:11px}" +
      ".dd-exit-ok{color:var(--ok)}" +
      ".dd-exit-bad{color:var(--bad)}" +
      ".dd-kv{display:flex;gap:10px;padding:5px 0;font-size:12.5px;align-items:baseline}" +
      ".dd-kv-list{align-items:flex-start}" +
      ".dd-k{flex:0 0 92px;font-family:var(--font-mono);font-size:9.5px;text-transform:uppercase;letter-spacing:.6px;" +
        "color:var(--faint);padding-top:1px}" +
      ".dd-v{flex:1 1 auto;min-width:0;color:var(--ink);line-height:1.5;word-break:break-word}" +
      ".dd-v-bad{color:var(--bad)}" +
      ".dd-v-warn{color:var(--warn)}" +
      ".dd-tags{flex:1 1 auto;display:flex;flex-wrap:wrap;gap:6px;min-width:0}" +
      ".dd-pr{align-self:flex-start}" +
      ".dd-threads{display:flex;flex-direction:column;gap:7px}" +
      ".dd-thread{display:flex;align-items:center;gap:9px;flex-wrap:wrap;font-size:12px;padding:7px 10px;" +
        "border-radius:8px;background:var(--glass-2);border:1px solid var(--glass-edge)}" +
      ".dd-thread-id{color:var(--peasant);flex:0 0 auto}" +
      ".dd-thread-subj{color:var(--ink);min-width:0;overflow:hidden;text-overflow:ellipsis}" +
      ".dd-thread-open{color:var(--ok);border-color:rgba(90,209,154,.4)}" +
      ".dd-thread-age{margin-left:auto;font-size:10.5px}" +
      ".dd-inbox-item{margin-bottom:9px;border-radius:8px;background:var(--glass-2);border:1px solid var(--glass-edge);overflow:hidden}" +
      ".dd-inbox-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px 11px;" +
        "font-size:11px;border-bottom:1px solid var(--glass-edge)}" +
      ".dd-inbox-file{color:var(--dim)}" +
      ".dd-inbox-text{margin:0;padding:9px 11px;font-size:11.5px;line-height:1.5;color:var(--dim);" +
        "white-space:pre-wrap;word-break:break-word;max-height:240px;overflow:auto}" +
      ".dd-raw-toggle{font-family:var(--font-ui);font-size:11.5px;color:var(--dim);background:var(--glass-2);" +
        "border:1px solid var(--glass-edge);border-radius:8px;padding:6px 11px;cursor:pointer;" +
        "transition:color .15s var(--ease),border-color .15s var(--ease)}" +
      ".dd-raw-toggle:hover{color:var(--ink);border-color:rgba(95,176,230,.4)}" +
      ".dd-raw-wrap{margin-top:9px}" +
      ".dd-raw{margin:0;padding:11px 12px;border-radius:8px;background:rgba(0,0,0,.5);border:1px solid var(--glass-edge);" +
        "font-size:11px;line-height:1.5;color:var(--dim);white-space:pre;overflow:auto;max-height:360px}" +
      "@media(prefers-reduced-motion:reduce){.dd-backdrop,.dd-panel{transition:none!important}}" +
      // empty state ---------------------------------------------------------------------------------
      ".dash .dash-empty{text-align:center;padding:46px 24px;display:flex;flex-direction:column;align-items:center;gap:10px}" +
      ".dash .empty-orb{width:64px;height:64px;border-radius:50%;margin-bottom:6px;" +
        "background:radial-gradient(circle at 50% 42%,rgba(244,162,89,.5),rgba(244,162,89,.06) 62%,transparent 72%);" +
        "box-shadow:0 0 50px -6px var(--glow-brand);animation:breathe 3.4s ease-in-out infinite}" +
      ".dash .dash-empty .ph-title{font-weight:600;color:var(--ink);font-size:17px;margin:0}" +
      ".dash .empty-lead{max-width:440px;margin:0;line-height:1.55}" +
      ".dash .run-empty{margin:0;padding:14px 20px}" +
      // m-opt-2: animate only what's VISIBLE. The infinite loops (breathe / pulse-cnt / skshimmer /
      // baton+banner pulses) burn CPU per stale agent at 60fps even in a backgrounded tab (box-shadow
      // blur is CPU-side) — a big heat source when the user keeps the panel open in an unfocused tab.
      // When the page is hidden we PAUSE every animation under .dash; on re-show they resume. Cheap,
      // zero-DOM, and orthogonal to prefers-reduced-motion (which kills them outright).
      ".dash.anim-idle *{animation-play-state:paused!important}" +
      // reduced motion: kill the dashboard-local animations too (styles.css covers shared ones) -----
      "@media(prefers-reduced-motion:reduce){.dash .empty-orb,.dash .cnt-dot,.dash .ctx-fill,.dash .run-body{animation:none!important}.dash *{transition:none!important}}";
    var style = el("style", { id: "dashboard-css", html: css });
    document.head.appendChild(style);
  }

  // ----------------------------------------------------------------------------------------------
  // Live wiring — initial fetch, then re-fetch on (debounced) SSE beats. Confers re-fetched
  // alongside so confer membership stays current. Resilient: a failed fetch keeps the last good
  // view and shows a small inline notice rather than blanking the tab.
  // ----------------------------------------------------------------------------------------------
  var rootEl = null;     // my mount root (set by mount())
  // m-v5-2 LAZY MODEL. `lastRuns` is the FAST /api/runs light list (one header/run, NO agent rows) —
  // the primary snapshot the cockpit renders headers + section counts from, INSTANTLY, on every beat.
  // `runDetailCache` holds ONE run's full rows (/api/safe/run?key=) fetched LAZILY when that run is
  // expanded, cached per run KEY (collapsing keeps the cache). `lastSnapshot` is now a DERIVED view —
  // synthesized from the detail cache — so the drawer / sparkline / beat-resolution code that reads
  // `lastSnapshot` keeps working unchanged (it only ever needs the EXPANDED runs' rows).
  var lastRuns = null;   // last good /api/runs light list (kept on transient fetch failure)
  var runDetailCache = Object.create(null); // runKey -> { detail, at, loading, ok }
  var lastSnapshot = null; // DERIVED: [{key, repo, rows[], …}] for runs whose detail is cached (rebuilt each render)
  var lastConfers = [];
  var refreshTimer = null;
  var inFlight = false;
  var refreshPending = false; // a beat arrived during an in-flight fetch → run one catch-up on settle

  // Rebuild the DERIVED `lastSnapshot` from the per-run detail cache: each EXPANDED-and-loaded run's
  // full detail (with rows[]) becomes one snapshot group. The drawer / sparkline / beat-resolution code
  // reads this — and it only ever needs the rows of runs the operator has actually opened. Runs whose
  // detail isn't cached simply aren't in the derived snapshot (their agents aren't on screen anyway).
  function rebuildDerivedSnapshot() {
    var groups = [];
    Object.keys(runDetailCache).forEach(function (k) {
      var ent = runDetailCache[k];
      if (ent && ent.detail && Array.isArray(ent.detail.rows)) groups.push(ent.detail);
    });
    lastSnapshot = groups;
  }

  // ----------------------------------------------------------------------------------------------
  // STRUCTURAL vs DATA render — the no-flicker split.
  //
  // The OLD render() cleared rootEl and re-appended a fresh buildScene() on EVERY beat → the whole DOM
  // tree was destroyed and recreated ~1×/sec → the cockpit shimmered, tore, and lost transient state.
  //
  // Now render() is a DISPATCHER. It computes a STRUCTURE SIGNATURE of the scene — everything that
  // determines the SHAPE of the DOM (which sections exist + their open state, the legend, the ordered
  // set of run keys per section, each run's collapsed/body kind, and for each expanded+loaded run the
  // ORDERED agent-id list + the set of ≥95% banners). If that signature is UNCHANGED since the last
  // paint, render() takes the light PATCH path (patchData): it walks the existing DOM by stable keys
  // ([data-run] / [data-agent]) and updates ONLY the cells whose value changed — the DOM stays stable,
  // nothing is destroyed, the drawer/scroll/focus survive. If the signature CHANGED (first paint, a run
  // added/removed, a section toggled, a run expanded/collapsed, rows reordered, a banner appeared) it
  // takes the structural path (renderStructure) — the only time a subtree is rebuilt. This mirrors the
  // file's existing in-place idioms (repaintSpark patches one sparkline; reapplyAcks re-applies ack
  // state) — extended to the whole header + every agent row so a beat destroys nothing.
  // ----------------------------------------------------------------------------------------------
  var lastStructSig = null; // the structure signature of what is CURRENTLY in the DOM (null until first paint)

  // Group the runs by lifecycle state exactly as buildScene does — shared so the signature, the
  // structural builder and the patch path all agree on section membership + ordering.
  function groupByState(runs) {
    var byState = { active: [], completed: [], dead: [] };
    (Array.isArray(runs) ? runs : []).forEach(function (g) {
      var s = runState(g);
      (byState[s] || byState.dead).push(g);
    });
    return byState;
  }

  // Compute the STRUCTURE SIGNATURE — a compact string that changes IFF the DOM shape must change.
  // Captures: legend open, the no-runs empty state, and per section (in order) its open flag + each
  // run's key/state/collapsed flag + (for an expanded, loaded run) its body KIND and, when it's a
  // table, the ordered agent ids + which ids carry a ≥95% banner. Data values (counts, clocks, status
  // text, context fill, badges) are deliberately NOT in the signature — those ride the patch path.
  function structureSig(runs, confers) {
    var byState = groupByState(runs);
    var parts = ["lg:" + (legendOpen ? 1 : 0), "n:" + (Array.isArray(runs) ? runs.length : 0)];
    // m-ui-2: fold the dead-selection SET (which keys, not just how many) into the signature so any
    // tick — including a quick-select that swaps WHICH runs are selected without changing the count —
    // forces a structural rebuild (the only place the "Clear selected (N)" count + checkbox visuals +
    // the clear button's captured repo list repaint). The dead section is small and collapsed by
    // default, so this rebuild is cheap.
    var selKeys = byState.dead.map(function (g) { return g.key || g.repo; }).filter(function (k) { return deadSelected[k]; }).sort();
    parts.push("dsel:" + selKeys.join(","));
    ["active", "completed", "dead"].forEach(function (secKey) {
      var open = !!sectionOpen[secKey];
      var secSplit = splitInherited(byState[secKey]);
      // rg2/1402: live-vs-ghost counts BOTH shape the section head (the "(n)" and the ghost chip) and
      // the body ORDER (live first, ghosts last, in their own group), so both belong in the signature.
      parts.push("S:" + secKey + ":" + (open ? 1 : 0) + ":" + secSplit.live.length + ":g" + secSplit.ghosts.length);
      if (!open) {
        // cs7 — a closed section renders no run cards, but its HEAD carries the fill rollup, so that
        // has to be in the signature or the chip could never appear. Severity + counts + the worst
        // agent's id only: its PERCENTAGE is deliberately absent, like the run-level alert's, so a
        // fill ticking 0.81→0.83 inside a closed section never rebuilds the scene.
        var ru = sectionFillRollup(secSplit.live.map(function (g) { return runAlertModel(g.key || g.repo); }));
        parts.push("SF:" + secKey + ":" + (ru ? ru.sev + ":" + ru.runs + ":" + ru.agents + ":" + (ru.top ? ru.top.id : "-") : "-"));
        return;
      }
      secSplit.live.concat(secSplit.ghosts).forEach(function (g) {
        var runKey = g.key || g.repo || "—";
        var state = g.state || "dead";
        var collapsed = runCollapsed(runKey); // pure READ (no seed) — seeding happens in the builder
        var seg = "R:" + runKey + ":" + state + ":" + (collapsed ? "c" : "e");
        // rg2 — three header-level shapes that live OUTSIDE the collapsed check, because all three
        // render on a COLLAPSED run's header too:
        //   inh  — the INHERITED badge + dimming (1402): its presence adds/removes nodes.
        //   fa   — the run-level fill alert (§8.2): which agents it names + their RECOMMENDATION.
        //          The fill NUMBERS stay out (they ride patchFillAlert) so a ticking % never rebuilds.
        //   of   — the orchestrator meter's PRESENCE + severity band ("none" until its series lands).
        //          Its percentage likewise rides the patch path (patchOrchMeter).
        seg += ":inh" + (g.inherited ? 1 : 0);
        // pn2 — two more header-level shapes that render on a COLLAPSED card, so they belong here or
        // they could never appear/disappear without some unrelated change:
        //   id — the identity chip (1701): its PRESENCE depends on a twin existing, and its text on
        //        which field answered, so both a twin arriving and a run_id landing must rebuild.
        //   dg — the ownership degraded badge (1703): the classifier can start failing between two
        //        polls with nothing else about the run changing at all.
        var idl = identityLabelFor(g, runs);
        seg += ":id" + (idl ? idl.kind + "=" + idl.text : "0");
        seg += ":dg" + (ownershipDegradedOf(g) ? 1 : 0);
        if (!g.inherited) {
          seg += ":fa" + alertSig(runAlertModel(runKey));
          var oF = orchFillOf(runKey);
          seg += ":of" + (oF == null ? "none" : ctxSev(oF));
        }
        if (!collapsed) {
          // m-flk-1: a detail-LAND is a DATA event, not a structural one. The signature for an
          // expanded run encodes ONLY what changes the table's SHAPE: the ordered agent-id set + the
          // ≥95% banner-id set (these add/remove/reorder rows) — NOT the loading flag and NOT the
          // load→table transition. While detail is absent we mark `:open` (a skeleton table of the
          // expected height renders), and patchData materializes skeleton→table IN PLACE the moment
          // rows arrive, so the agents load once and stay put with zero section rebuild + zero reflow.
          var ent = runDetailCache[runKey];
          var detail = ent && ent.detail ? ent.detail : null;
          var rows = detail ? sortRows(detail.rows) : null;
          // 1703: the detail's degradation note is a node above the table — a refetch that flips it
          // changes the body's shape, so it is structural too.
          if (detail) seg += ":dgd" + (detail.degraded === true ? 1 : 0);
          if (!rows) {
            seg += ":open";                       // not yet loaded → skeleton; land is handled by patchData
          } else if (!rows.length) {
            seg += ":empty";
          } else {
            var ids = rows.map(function (r) { return String(r && r.id || ""); });
            var banners = rows.filter(function (r) {
              var f = agentFillOf(runKey, r); return f != null && f >= BANNER_AT;
            }).map(function (r) { return String(r.id); });
            seg += ":tbl[" + ids.join(",") + "]b[" + banners.join(",") + "]";
          }
        }
        parts.push(seg);
      });
    });
    return parts.join("|");
  }

  // The STRUCTURAL path — full (re)build of the scene. Used for the first paint and whenever the
  // structure signature changed. This is the ONLY place the tree is cleared + rebuilt. After it, ack
  // state is re-applied and the open drawer re-targets — both unchanged from before.
  function renderStructure() {
    clear(rootEl);
    rootEl.appendChild(buildScene(lastRuns || [], lastConfers || []));
    reapplyAcks(rootEl);      // <- ack survives every rebuild
    refreshDrawerIfOpen();    // <- the open drawer re-targets to the fresh snapshot (it lives in body, not rootEl)
  }

  // The DATA path — reconcile the EXISTING DOM in place from the fresh snapshot. No node is destroyed:
  // we patch each section's count, the header counter, each run header's counts/agents/state badge, and
  // every visible agent row's cells (via patchAgentRow). Called only when structureSig is unchanged, so
  // every [data-run]/[data-agent] node we look up is guaranteed to already exist.
  function patchData(runs, confers) {
    var byState = groupByState(runs);

    // header counter (N RUNS · ● A · ✓ C · ✕ D) + the three section counts — pure data, patched in place.
    patchHeaderCounter(byState);
    ["active", "completed", "dead"].forEach(function (secKey) {
      patchSectionCount(secKey, liveCount(byState[secKey])); // 1402: the "(n)" counts live runs only
      if (!sectionOpen[secKey]) return;
      byState[secKey].forEach(function (g) {
        var runKey = g.key || g.repo || "—";
        patchRunHeader(runKey, g);
        // rg2: the two header instruments that carry a moving NUMBER while their SHAPE is unchanged —
        // the orchestrator meter and the fill alert's percentages. Both render on a collapsed run too,
        // so they are patched BEFORE the collapsed early-return.
        if (!g.inherited) {
          patchOrchMeter(runKey);
          patchFillAlert(runKey, runAlertModel(runKey));
        }
        if (runCollapsed(runKey)) return; // collapsed → header only; the counts above already updated it
        var ent = runDetailCache[runKey];
        var detail = ent && ent.detail ? ent.detail : null;
        if (!detail) return; // loading/error note — structure unchanged, nothing to patch
        var rows = sortRows(detail.rows);
        var repo = g.repo || (detail && detail.repo) || runKey;
        rows.forEach(function (r) {
          if (!r || r.id == null) return;
          var sel = '.run[data-run="' + cssAttr(runKey) + '"] tr[data-agent="' + cssAttr(r.id) + '"]';
          var tr; try { tr = rootEl.querySelector(sel); } catch (e) { tr = null; }
          patchAgentRow(tr, runKey, repo, r, confers);
        });
      });
    });

    // The drawer reads the freshest snapshot too (it lives in document.body, not rootEl) — re-target
    // it in place exactly as the structural path does. reapplyAcks is unnecessary here (no node was
    // rebuilt that could drop an ack — patchCtxCell already re-marks a re-created baton).
    refreshDrawerIfOpen();
  }

  // Patch the header counter cluster (the N RUNS pill + the three ●/✓/✕ chips) in place from the
  // current per-state grouping. Mutates the numbers + data-zero; never rebuilds the node.
  function patchHeaderCounter(byState) {
    var hc = rootEl.querySelector(".header-counter");
    if (!hc) return;
    // decision 1402: ghosts are excluded here exactly as they are in the builder.
    var live = liveCounts(byState);
    var total = live.active + live.completed + live.dead;
    var runsEl = hc.querySelector(".hc-runs");
    if (runsEl) { var t = STR.headerRuns(total); if (runsEl.textContent !== t) runsEl.textContent = t; }
    [["hc-active", live.active], ["hc-completed", live.completed], ["hc-dead", live.dead], ["hc-inherited", live.ghosts]].forEach(function (pair) {
      var chip = hc.querySelector("." + pair[0]);
      if (!chip) return;
      var nEl = chip.querySelector(".hc-n"), nStr = String(pair[1]);
      if (nEl && nEl.textContent !== nStr) nEl.textContent = nStr;
      var zero = pair[1] ? "0" : "1";
      if (chip.dataset.zero !== zero) chip.dataset.zero = zero;
    });
    if (hc.dataset.ghosts !== String(live.ghosts)) hc.dataset.ghosts = String(live.ghosts);
  }

  // Patch one state section's "(n)" count in place (the run cards inside are patched per-run). `n` is
  // the LIVE count (decision 1402) — the ghost chip beside it is structural, so it never lands here.
  function patchSectionCount(secKey, n) {
    var sec = rootEl.querySelector(".state-section.sec-" + secKey);
    if (!sec) return;
    var cEl = sec.querySelector(".sec-count");
    var txt = STR.secCount(n);
    if (cEl && cEl.textContent !== txt) cEl.textContent = txt;
    if (sec.dataset.count !== String(n)) sec.dataset.count = String(n);
  }

  // Patch one run header's data-driven bits in place: the per-run counts (working/done/dead) + their
  // zero-dimming + the run-counts tooltip, the "· N agents" text, and the state badge text/title (the
  // state can only change here without a structural rebuild if the run stayed in the same section,
  // which the signature guarantees — a section move is a structural change). The collapse toggle,
  // project name, branch/worktree chips are stable for a given run key, so they're left untouched.
  function patchRunHeader(runKey, g) {
    var sec; try { sec = rootEl.querySelector('.run[data-run="' + cssAttr(runKey) + '"]'); } catch (e) { sec = null; }
    if (!sec) return;
    var counts = g.counts || { working: 0, done: 0, dead: 0, total: 0 };

    var countsWrap = sec.querySelector(".run-counts");
    if (countsWrap) {
      var title = STR.runCountsTitle(counts);
      if (countsWrap.title !== title) countsWrap.title = title;
      patchCnt(countsWrap.querySelector(".cnt-ok"), counts.working);
      patchCnt(countsWrap.querySelector(".cnt-merged"), counts.done);
      patchCnt(countsWrap.querySelector(".cnt-bad"), counts.dead);
    }

    var agentsEl = sec.querySelector(".run-agents span:not(.ag-sep)");
    if (agentsEl) {
      var total = counts.total || 0;
      var aTxt = total + (total === 1 ? STR.runAgentSingular : STR.runAgentPlural);
      if (agentsEl.textContent !== aTxt) agentsEl.textContent = aTxt;
    }

    var badge = sec.querySelector(".state-badge .sb-text");
    if (badge) { var state = g.state || "dead"; if (badge.textContent !== STR[stateBadgeStrKey(state)]) badge.textContent = STR[stateBadgeStrKey(state)]; }
  }
  function stateBadgeStrKey(state) { return state === "completed" ? "stateCompleted" : (state === "active" ? "stateActive" : "stateDead"); }
  function patchCnt(cntEl, n) {
    if (!cntEl) return;
    var nEl = cntEl.querySelector(".cnt-n"), nStr = String(n || 0);
    if (nEl && nEl.textContent !== nStr) nEl.textContent = nStr;
    var zero = n ? "0" : "1";
    if (cntEl.dataset.zero !== zero) cntEl.dataset.zero = zero;
  }

  // rg2 RE-ENTRANCY GUARD. The builders and patchers now kick data fetches (series, agent detail,
  // orchestrator series) whose LAND handlers call render() when the derived shape changed. Those
  // handlers are async and therefore safe — but patchOrchMeter is called BOTH from a land handler
  // (outside render) and from patchData (inside render), and only the first may re-enter. This flag
  // is the single source of "am I currently inside a render?".
  var inRender = false;

  // The render DISPATCHER (see the big comment above). Decides structural-vs-data by the signature and
  // is the single entry point everything calls — beats, the lazy detail land, the toggles, the boot.
  function render() {
    if (!rootEl) return;
    if (inRender) return;     // never recurse — an inner request is always already satisfied by the outer pass
    inRender = true;
    try { renderInner(); } finally { inRender = false; }
  }

  function renderInner() {
    rebuildDerivedSnapshot();   // keep the derived snapshot (drawer/sparkline source) in sync with the cache
    // Seed each run's per-run collapse DEFAULT (active→expanded, completed/dead→collapsed) ONCE, BEFORE
    // the signature is computed, so the first signature already reflects the seeded collapse state and
    // the structural builder agrees with it (no spurious extra rebuild on the second beat). Idempotent:
    // runCollapsed only seeds a key it hasn't seen, and the operator's later manual toggle still wins.
    (Array.isArray(lastRuns) ? lastRuns : []).forEach(function (g) { runCollapsed(g.key || g.repo || "—", g.state || "dead"); });
    try {
      var sig = structureSig(lastRuns || [], lastConfers || []);
      if (sig !== lastStructSig) {
        renderStructure();      // first paint OR a structural change → rebuild the affected scene
        lastStructSig = sig;
      } else {
        patchData(lastRuns || [], lastConfers || []); // the common beat path → reconcile in place, no rebuild
      }
    } catch (e) {
      if (window.console) console.error("[dashboard] render threw:", e);
      // On any failure fall back to a clean structural rebuild so the cockpit is never left half-patched.
      try {
        clear(rootEl);
        rootEl.appendChild(buildScene(lastRuns || [], lastConfers || []));
        reapplyAcks(rootEl);
        refreshDrawerIfOpen();
        lastStructSig = structureSig(lastRuns || [], lastConfers || []);
      } catch (e2) {
        clear(rootEl);
        rootEl.appendChild(el("div", { class: "panel", text: "dashboard render error (see console)" }));
        lastStructSig = null;
      }
    }
  }

  // FAST path: fetch the light /api/runs list + confers. NO agent rows up front (that's the perf win).
  // Headers + section counts render instantly; a run's agents load only when it's expanded (fetchRunDetail).
  function refresh() {
    if (inFlight) { refreshPending = true; return; } // remember the beat we can't serve right now
    inFlight = true;
    refreshPending = false;
    Promise.all([
      panel.fetchJSON("/api/runs").catch(function (e) {
        if (window.console) console.warn("[dashboard] /api/runs failed:", e && e.message || e);
        return lastRuns; // keep last good
      }),
      panel.fetchJSON("/api/confer/list").catch(function () { return lastConfers; }),
    ]).then(function (out) {
      inFlight = false;
      if (Array.isArray(out[0])) lastRuns = out[0];
      if (Array.isArray(out[1])) lastConfers = out[1];
      // m-flk-2: keep expanded runs live WITHOUT a refetch storm. Beats arrive ~1.5s; refetching every
      // open run on every beat is what made agents blink and reload one-by-one. Instead, only force a
      // refetch when this run's cached detail is older than RUN_DETAIL_TTL_MS — so a loaded table STAYS
      // loaded between TTL windows and simply patches in place. Un-expanded runs are never fetched.
      var nowTs = Date.now();
      Object.keys(runDetailCache).forEach(function (k) {
        var ent = runDetailCache[k];
        if (!ent || !ent.ok || ent.loading || runCollapsed(k)) return;
        if (nowTs - (ent.at || 0) >= RUN_DETAIL_TTL_MS) fetchRunDetail(k, true);
      });
      render();
      if (refreshPending) { refreshPending = false; scheduleRefresh(); } // catch up the dropped beat
    }, function () {
      inFlight = false;
      if (refreshPending) { refreshPending = false; scheduleRefresh(); } // catch up even after a hard failure
    });
  }

  // LAZY per-run detail fetch (/api/safe/run?key=) — ONE safe-table spawn, only when a run is
  // expanded. Cached per run KEY; `force` re-fetches an already-loaded run (used by the live refresh
  // for currently-open runs). On land it rebuilds the derived snapshot + re-renders so the table appears.
  function fetchRunDetail(runKey, force) {
    if (runKey == null) return;
    var ent = runDetailCache[runKey];
    if (ent && ent.loading) return;                 // a fetch is already in flight
    if (ent && ent.ok && !force) return;            // cached + not forced → reuse
    ent = runDetailCache[runKey] = {
      detail: ent && ent.detail ? ent.detail : null, // keep last-good rows visible during a re-fetch
      at: ent ? ent.at : 0, loading: true, ok: ent ? ent.ok : false,
    };
    var qs = "/api/safe/run?key=" + encodeURIComponent(runKey);
    panel.fetchJSON(qs).then(function (out) {
      ent.loading = false; ent.at = Date.now(); ent.ok = true;
      ent.detail = (out && Array.isArray(out.rows)) ? out : { key: runKey, rows: [] };
      render();
    }, function (err) {
      ent.loading = false; ent.at = Date.now();
      if (!ent.detail) ent.ok = false; // keep last-good rows (ent.ok stays true) if a re-fetch failed
      if (window.console) console.warn("[dashboard] /api/safe/run failed for " + runKey + ":", err && err.message || err);
      render();
    });
  }

  function scheduleRefresh() {
    if (refreshTimer) return; // already coalescing
    refreshTimer = setTimeout(function () { refreshTimer = null; refresh(); }, REFRESH_DEBOUNCE_MS);
  }

  // ----------------------------------------------------------------------------------------------
  // Mount + boot. The shell loads me as <script type=module>; I register synchronously so I win
  // over the runtime's placeholder, then kick off the first fetch and subscribe to live events.
  // ----------------------------------------------------------------------------------------------
  function start() {
    if (!window.panel || typeof window.panel.mount !== "function") {
      // The runtime should always be present first (index.html loads app.js before me); guard anyway.
      if (window.console) console.error("[dashboard] window.panel not ready — runtime missing");
      return;
    }
    injectStyles();

    panel.mount("dashboard", function (root) {
      rootEl = root;
      // First paint: a quiet loading line, replaced by the first fetch.
      clear(rootEl);
      rootEl.appendChild(el("div", { class: "panel muted", text: STR.loading }));
      refresh();
    });

    // m-opt-2: pause every .dash animation while the tab is hidden (the user keeps the panel open in a
    // background tab; those 60fps box-shadow pulses are pure wasted heat there). Toggle once, globally.
    function applyAnimIdle() {
      var dash = rootEl && rootEl.querySelector ? rootEl.querySelector(".dash") : null;
      if (dash) dash.classList.toggle("anim-idle", document.hidden);
    }
    document.addEventListener("visibilitychange", applyAnimIdle);

    // Hide the body-fixed cockpit-health widget the instant a non-Dashboard tab is clicked (it was
    // floating over Chat's composer). The poll's paintHealth also syncs it, but a click is immediate.
    (document.querySelectorAll(".tab") || []).forEach(function (t) {
      t.addEventListener("click", function () { setTimeout(syncHealthVisibility, 0); });
    });

    // m-res-3: the cockpit-health widget + its slow, visible-only /api/resources poll.
    startResPoll();

    // Live: every beat (a new agent beat line) → flag THAT agent's series dirty (so its sparkline
    // refreshes on the next render, throttled by TTL — not a fetch per beat), then a debounced
    // re-fetch + re-render. Confer events and heartbeats also nudge a (cheap, debounced) refresh so
    // membership/clocks stay fresh. The beat payload is {repo, file:"<id>.jsonl", ...beatLine}; we
    // take the agent id from the line's id, falling back to the filename stem. The beat carries only
    // the repo BASENAME, but series are keyed by the run KEY — so resolve the basename to the run
    // key(s) via the last snapshot and flag each (a basename can host two worktrees of one repo).
    panel.on("beat", function (data) {
      lastBeatAt = Date.now(); // m-opt-3: mark activity so heartbeats refetch fast while work happens
      try {
        var d = data || {};
        var id = d.id != null ? d.id : (d.file ? String(d.file).replace(/\.jsonl$/, "") : null);
        if (id != null) runKeysForBeat(d.repo, id).forEach(function (k) { markAgentBeat(k, id); });
      } catch (e) { /* never let a malformed beat break the live loop */ }
      scheduleRefresh();
    });
    panel.on("confer", scheduleRefresh);
    // m-push-4: an `attention` event (a peasant needs the human / hit a state) is high-priority —
    // refresh NOW so the ⚑ badge / 95% banner lights immediately, not after the debounce window.
    // It deliberately does NOT set lastBeatAt: attention is often a STALL signal (THREADMILL-STALE is
    // appended on every beat while a run is going stale, peasant-comms.md), and treating a stall as
    // "recent activity" would pin the resource poller in fast-cadence and fight the v8 idle backoff.
    // Real WORK is signalled by the `beat` handler above; that's what keeps the cadence fast.
    panel.on("attention", function () { scheduleRefresh(); });
    // m-opt-3: adaptive heartbeat refresh — fast while a run is actively beating, slow when quiet.
    // A beat sets `lastBeatAt`; a heartbeat triggers a full /api/runs refetch only if a beat landed
    // recently (active machine), otherwise it backs off to ~every 30s just to keep the age columns
    // roughly current. On a quiet machine this stops the per-heartbeat refetch that ran even when
    // nothing changed — less server work, less heat, with no loss of liveness while work is happening.
    panel.on("heartbeat", function () {
      var now = Date.now();
      var recentlyActive = (now - lastBeatAt) < ACTIVE_WINDOW_MS;
      if (recentlyActive || (now - lastHeartbeatRefresh) >= IDLE_REFRESH_MS) {
        lastHeartbeatRefresh = now;
        scheduleRefresh();
      }
    });
  }

  var panel = window.panel; // local alias; resolved again in start() defensively
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { panel = window.panel; start(); });
  } else {
    start();
  }
})();
