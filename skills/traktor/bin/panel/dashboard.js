// =================================================================================================
// dashboard.js — the Traktor Control Panel DASHBOARD tab (milestone m4). The live HEART.
//
// I render every Traktor run discovered on this machine, GROUPED BY run (a section per {repo, run};
// its agents listed beneath). Per agent: a status dot (GREEN→ok / YELLOW→warn / RED→bad), id,
// milestone, task, current step, which confer it sits in (if any), PR, ETA, clock ages, blocked-on,
// attention — plus a context-fill bar when beacon.metrics.context_fill is present.
//
// THE HEADLINE — the compact mechanism (NON-RED throughout, per the contract):
//   • context_fill ≥ 0.75 (and < 0.95) → a blinking .baton "⚠ wymuś compact" beside that agent;
//     clicking it POSTs /api/compact {id, repo} and flashes a "sygnał wysłany ✓" ack.
//   • context_fill ≥ 0.95 → a blinking .banner-attention for that agent carrying the continuation
//     command (traktor continue / traktor resume) prominently + a "naciśnij tu" button that ALSO
//     POSTs /api/compact. The banner explains the handoff: the agent dumps to the Ledger + writes a
//     handoff + compacts, then the user runs that command to continue on the next agent.
//
// I attach to m2's runtime ONLY through the public window.panel.* API and consume m1's routes:
//   • window.panel.mount('dashboard', renderFn)      — register my render root.
//   • window.panel.on('beat'|'heartbeat'|'confer')   — live SSE; returns an unsubscribe fn.
//   • window.panel.fetchJSON('/api/ledger')           — multi-run snapshot [{repo, run, rows[]}].
//   • window.panel.fetchJSON('/api/confer/list')      — active confers [{repo, confer_id, participants[]}].
//   • window.panel.fetchJSON('/api/compact', {method,body}) — send a compact signal {id, repo}.
//
// I own ONLY this served file. I touch no server code, no other tab, no shared CSS — I reuse m2's
// class vocabulary (.panel .st/.stt .baton .banner-attention .btn .pill .badge, the table idiom).
// I never throw on missing fields, and I render a calm empty state when there are no runs.
// =================================================================================================

(function () {
  "use strict";

  // ----------------------------------------------------------------------------------------------
  // Thresholds (the contract's headline numbers). 75% → baton; 95% → banner.
  // ----------------------------------------------------------------------------------------------
  var BATON_AT = 0.75;
  var BANNER_AT = 0.95;
  var REFRESH_DEBOUNCE_MS = 500; // coalesce SSE beats into at most one re-fetch per ~500ms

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
  function clear(node) { while (node && node.firstChild) node.removeChild(node.firstChild); }

  // ----------------------------------------------------------------------------------------------
  // Formatters — mirror ledger-table.mjs EXACTLY so the dashboard reads like the CLI table.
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

  // Map ledger-table's dot band (GREEN|YELLOW|RED) to m2's status-dot classes.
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

  // Defensive read of beacon.metrics — produced by m8 (panel-metrics.mjs), absent today. Accept a
  // few plausible shapes so we light up the moment metrics arrive, without ever assuming presence.
  function metricsOf(row) {
    if (!row || typeof row !== "object") return null;
    if (row.beacon && row.beacon.metrics && typeof row.beacon.metrics === "object") return row.beacon.metrics;
    if (row.metrics && typeof row.metrics === "object") return row.metrics;
    return null;
  }
  function contextFillOf(row) {
    var m = metricsOf(row);
    if (!m) return null;
    var v = m.context_fill;
    if (typeof v !== "number" || !isFinite(v)) return null;
    // tolerate a 0..100 percentage as well as a 0..1 fraction
    if (v > 1) v = v / 100;
    return Math.max(0, Math.min(1, v));
  }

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
  // The compact POST — shared by the 75% baton and the 95% banner button. Flashes an ack on the
  // triggering button; never throws into the render loop.
  // ----------------------------------------------------------------------------------------------
  function sendCompact(id, repo, btn) {
    if (!id) return;
    var original = btn ? btn.textContent : null;
    if (btn) { btn.disabled = true; btn.textContent = "wysyłam…"; }
    panel.fetchJSON("/api/compact", { method: "POST", body: { id: id, repo: repo } }).then(function () {
      if (btn) { btn.textContent = "sygnał wysłany ✓"; btn.classList.add("sent"); }
    }, function (err) {
      if (btn) { btn.disabled = false; btn.textContent = "błąd — spróbuj ponownie"; }
      if (window.console) console.error("[dashboard] /api/compact failed:", err && err.message || err);
    });
  }

  // ----------------------------------------------------------------------------------------------
  // The continuation command shown in the 95% banner. The agent compacts; the user then runs this
  // to pick the run back up. We surface both spellings the run uses (continue / resume).
  // ----------------------------------------------------------------------------------------------
  function continuationCommand(repo) {
    return "traktor resume" + (repo ? "   #  (lub: traktor continue) — run: " + repo : "   (lub: traktor continue)");
  }

  // ----------------------------------------------------------------------------------------------
  // RENDER — pure: takes the ledger snapshot + confer list, rebuilds the root. Cheap enough to
  // re-run on every (debounced) beat; no diffing needed for ≤ a few hundred rows.
  // ----------------------------------------------------------------------------------------------
  function buildAgentRow(repo, row, confers) {
    row = row || {};
    var dot = row.dot || "idle";
    var dc = dotClass(dot);
    var confer = conferFor(repo, row.id, confers);
    var fill = contextFillOf(row);

    // — cell: status dot + id + milestone —
    var idCell = el("td", null, [
      el("span", { class: "agent-id" }, [
        el("span", { class: "st " + dc, title: "dot: " + dot }),
        el("b", { text: row.id || "—" }),
      ]),
      row.milestone ? el("div", { class: "muted agent-ms", text: row.milestone }) : null,
    ]);

    // — cell: status text + task + current step + confer membership —
    var stepLine = row.step
      ? el("div", { class: "muted agent-step", title: row.step_since ? "since " + row.step_since : "" },
          ["step: ", el("span", { class: "ink", text: String(row.step) })])
      : null;
    var conferLine = confer
      ? el("div", { class: "agent-confer" }, [el("span", { class: "tag s", text: "confer" }), " " + confer])
      : null;
    var taskCell = el("td", null, [
      el("span", { class: "stt " + dc, text: (row.status || "—") + " · " + dotLabel(dot) }),
      el("div", { class: "agent-task", title: row.task || "", text: row.task || "—" }),
      stepLine,
      conferLine,
    ]);

    // — cell: PR / blocked-on / attention badges —
    var meta = [];
    if (row.pr) meta.push(el("a", { class: "pill", href: "#", title: "PR #" + row.pr, text: "PR #" + row.pr }));
    if (row.blocked_on) meta.push(el("span", { class: "badge", title: "blocked on", text: "⛔ " + row.blocked_on }));
    if (row.help) meta.push(el("span", { class: "badge", text: "needs help" }));
    if (row.attn) meta.push(el("span", { class: "badge", title: "attention", text: "⚑ " + row.attn }));
    if (row.exit != null && row.exit !== 0) meta.push(el("span", { class: "pill", text: "exit " + row.exit }));
    var metaCell = el("td", null, [meta.length ? el("div", { class: "agent-meta" }, meta) : el("span", { class: "faint", text: "—" })]);

    // — cell: ETA + clocks (beat / commit / heartbeat ages, worktree size, diff) —
    var clocksCell = el("td", { class: "agent-clocks" }, [
      el("div", null, ["eta ", el("span", { class: "mono", text: fmtUntil(row.eta_ms) + "/" + fmtUntil(row.eta_step) })]),
      el("div", { class: "muted" }, [
        "beat ", el("span", { class: "mono", text: fmtAge(row.beat_age_ms) }),
        " · commit ", el("span", { class: "mono", text: fmtAge(row.commit_age_ms) }),
        " · hb ", el("span", { class: "mono", text: fmtAge(row.heartbeat_age_ms) }),
      ]),
      el("div", { class: "faint" }, [
        "wt ", el("span", { class: "mono", text: fmtSize(row.wt_bytes) }),
        " · diff ", el("span", { class: "mono", text: row.diff_lines == null ? "—" : String(row.diff_lines) }),
      ]),
    ]);

    // — cell: context-fill bar + the 75% compact baton (only when metrics present) —
    var ctxKids = [];
    if (fill != null) {
      var sev = fill >= BANNER_AT ? "crit" : (fill >= BATON_AT ? "warn" : "ok");
      ctxKids.push(el("div", { class: "ctxbar", title: "context fill " + fmtPct(fill), dataset: { sev: sev } }, [
        el("div", { class: "ctxbar-fill", style: "width:" + Math.round(fill * 100) + "%" }),
        el("span", { class: "ctxbar-pct", text: fmtPct(fill) }),
      ]));
      // 75% (and < 95%) → the blinking non-red baton beside the agent.
      if (fill >= BATON_AT && fill < BANNER_AT) {
        var baton = el("button", { class: "baton", type: "button", title: "wyślij sygnał compact do " + row.id }, ["⚠ wymuś compact"]);
        baton.addEventListener("click", function () { sendCompact(row.id, repo, baton); });
        ctxKids.push(baton);
      }
    } else {
      ctxKids.push(el("span", { class: "faint", title: "no beacon.metrics yet (m8)", text: "—" }));
    }
    var ctxCell = el("td", { class: "agent-ctx" }, ctxKids);

    var tr = el("tr", { class: dot === "RED" ? "row-stale" : null, dataset: { agent: row.id || "" } },
      [idCell, taskCell, metaCell, clocksCell, ctxCell]);
    return tr;
  }

  // The ≥95% banner for an agent — rendered ABOVE its run's table, blinking & non-red, with the
  // continuation command and a "naciśnij tu" button that POSTs /api/compact.
  function buildBanner(repo, row) {
    var cmd = continuationCommand(repo);
    var btn = el("button", { class: "baton", type: "button", title: "wyślij sygnał compact + handoff" }, ["naciśnij tu"]);
    btn.addEventListener("click", function () { sendCompact(row.id, repo, btn); });
    return el("div", { class: "banner-attention", role: "alert", dataset: { agent: row.id || "" } }, [
      el("div", { class: "banner-body" }, [
        el("div", null, [
          el("b", { text: row.id || "agent" }),
          " kontekst " + fmtPct(contextFillOf(row)) + " — czas na compact. ",
          "Po naciśnięciu agent zrzuci stan do Ledgera + zapisze handoff + zrobi compact; potem uruchom:",
        ]),
        el("code", { class: "banner-cmd pill", text: cmd }),
      ]),
      btn,
    ]);
  }

  function buildRunSection(group, confers) {
    var repo = group.repo || "—";
    var run = group.run || {};
    var rows = Array.isArray(group.rows) ? group.rows : [];

    // Sort agents: RED (stale/attention) first, then YELLOW, then GREEN; stable-ish by id within.
    var bandOrder = { RED: 0, YELLOW: 1, GREEN: 2 };
    rows = rows.slice().sort(function (a, b) {
      var ba = bandOrder[a && a.dot] != null ? bandOrder[a.dot] : 3;
      var bb = bandOrder[b && b.dot] != null ? bandOrder[b.dot] : 3;
      if (ba !== bb) return ba - bb;
      return String(a && a.id || "").localeCompare(String(b && b.id || ""));
    });

    // Per-band counts for the run header chip.
    var counts = rows.reduce(function (acc, r) { var d = (r && r.dot) || "idle"; acc[d] = (acc[d] || 0) + 1; return acc; }, {});
    var header = el("div", { class: "run-head" }, [
      el("div", { class: "run-title" }, [
        el("span", { class: "tag t", text: "run" }),
        el("b", { class: "run-repo", text: repo }),
      ]),
      el("div", { class: "run-sub muted", text: (run.header || run.beats_dir || "") }),
      el("div", { class: "run-counts" }, [
        counts.GREEN ? el("span", { class: "cnt cnt-ok", title: "live", text: "● " + counts.GREEN }) : null,
        counts.YELLOW ? el("span", { class: "cnt cnt-warn", title: "lagging", text: "● " + counts.YELLOW }) : null,
        counts.RED ? el("span", { class: "cnt cnt-bad", title: "stale", text: "● " + counts.RED }) : null,
        el("span", { class: "muted", text: rows.length + (rows.length === 1 ? " agent" : " agents") }),
      ]),
    ]);

    var section = el("section", { class: "panel run", dataset: { repo: repo } }, [header]);

    if (!rows.length) {
      section.appendChild(el("p", { class: "muted run-empty", text: "no agents in this run's Ledger yet." }));
      return section;
    }

    // ≥95% banners hoisted above the table (highest-fill first).
    var banners = rows
      .map(function (r) { return { r: r, fill: contextFillOf(r) }; })
      .filter(function (x) { return x.fill != null && x.fill >= BANNER_AT; })
      .sort(function (a, b) { return b.fill - a.fill; });
    banners.forEach(function (x) { section.appendChild(buildBanner(repo, x.r)); });

    var thead = el("thead", null, [el("tr", null, [
      el("th", { text: "agent" }),
      el("th", { text: "status · task · step · confer" }),
      el("th", { text: "pr / blocked / attn" }),
      el("th", { text: "eta · clocks" }),
      el("th", { text: "context" }),
    ])]);
    var tbody = el("tbody", null, rows.map(function (r) { return buildAgentRow(repo, r, confers); }));
    section.appendChild(el("div", { class: "run-table-wrap" }, [el("table", { class: "run-table" }, [thead, tbody])]));
    return section;
  }

  function emptyState() {
    return el("div", { class: "panel dash-empty" }, [
      el("p", { class: "ph-title", text: "Brak aktywnych runów" }),
      el("p", { class: "muted", text: "No active Traktor runs discovered on this machine. " +
        "When a run starts beating, its agents appear here live." }),
      el("span", { class: "pill", text: "scanning /tmp/claude/ledger/*" }),
    ]);
  }

  function buildScene(ledger, confers) {
    var root = el("div", { class: "dash" });
    var groups = Array.isArray(ledger) ? ledger : [];
    // Surface runs that actually have agents first; an all-empty machine → the calm empty state.
    var nonEmpty = groups.filter(function (g) { return g && Array.isArray(g.rows) && g.rows.length; });
    var ordered = nonEmpty.concat(groups.filter(function (g) { return !(g && Array.isArray(g.rows) && g.rows.length); }));

    if (!nonEmpty.length) {
      root.appendChild(emptyState());
      // Still list discovered-but-empty runs quietly, so the operator sees they exist.
      groups.forEach(function (g) { root.appendChild(buildRunSection(g, confers)); });
      return root;
    }
    ordered.forEach(function (g) { root.appendChild(buildRunSection(g, confers)); });
    return root;
  }

  // ----------------------------------------------------------------------------------------------
  // Scoped styles for the dashboard-only idioms (context bar, run header, layout). Everything
  // load-bearing (.st .stt .baton .banner-attention .btn .pill .badge .tag) comes from m2's
  // styles.css; this only adds dashboard-local layout + the context-fill bar, scoped under .dash.
  // ----------------------------------------------------------------------------------------------
  function injectStyles() {
    if (document.getElementById("dashboard-css")) return;
    var css =
      ".dash .run{padding:14px 16px}" +
      ".dash .run-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:8px 14px;margin:0 0 10px}" +
      ".dash .run-title{display:inline-flex;align-items:center;gap:8px}" +
      ".dash .run-repo{font-size:15px}" +
      ".dash .run-sub{font-family:ui-monospace,monospace;font-size:11.5px;flex:1 1 200px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
      ".dash .run-counts{display:inline-flex;align-items:center;gap:10px;font-size:12px}" +
      ".dash .cnt{font-family:ui-monospace,monospace;font-weight:600}" +
      ".dash .cnt-ok{color:var(--ok)} .dash .cnt-warn{color:var(--warn)} .dash .cnt-bad{color:var(--bad)}" +
      ".dash .run-table-wrap{overflow-x:auto}" +
      ".dash .run-table{margin-top:2px}" +
      ".dash .run-table td{vertical-align:top}" +
      ".dash .agent-id{display:inline-flex;align-items:center;gap:8px}" +
      ".dash .agent-ms{font-size:11px;margin-top:3px}" +
      ".dash .agent-task{max-width:42ch;margin-top:3px;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}" +
      ".dash .agent-step,.dash .agent-confer{font-size:11.5px;margin-top:3px}" +
      ".dash .agent-confer .tag{margin-right:4px}" +
      ".dash .agent-meta{display:flex;flex-wrap:wrap;gap:5px}" +
      ".dash .agent-clocks{font-size:11.5px;white-space:nowrap} .dash .agent-clocks .mono{font-family:ui-monospace,monospace;color:var(--ink)}" +
      ".dash .row-stale td{opacity:.82}" +
      // context-fill bar
      ".dash .agent-ctx{min-width:150px}" +
      ".dash .ctxbar{position:relative;height:16px;border-radius:8px;background:#0b0e13;border:1px solid var(--line);overflow:hidden;min-width:120px}" +
      ".dash .ctxbar-fill{position:absolute;inset:0 auto 0 0;height:100%;width:0;border-radius:8px 0 0 8px;transition:width .4s ease;background:var(--ok)}" +
      ".dash .ctxbar[data-sev='warn'] .ctxbar-fill{background:linear-gradient(90deg,var(--warn),var(--traktor))}" +
      ".dash .ctxbar[data-sev='crit'] .ctxbar-fill{background:linear-gradient(90deg,var(--traktor),var(--warn))}" +
      ".dash .ctxbar-pct{position:absolute;right:7px;top:50%;transform:translateY(-50%);font-family:ui-monospace,monospace;font-size:10.5px;font-weight:700;color:var(--ink);text-shadow:0 1px 2px rgba(0,0,0,.6)}" +
      ".dash .agent-ctx .baton{margin-top:8px;padding:6px 12px;font-size:12px}" +
      // 95% banner internals
      ".dash .banner-attention .banner-body{display:flex;flex-direction:column;gap:7px;min-width:0}" +
      ".dash .banner-cmd{align-self:flex-start;font-size:12.5px;font-weight:700;color:var(--traktor);background:#0b0e13;border-color:var(--traktor)}" +
      ".dash .baton.sent{animation:none;filter:none;opacity:.9;cursor:default}" +
      // empty state
      ".dash .dash-empty{text-align:center;padding:30px 22px}" +
      ".dash .dash-empty .ph-title{font-weight:600;color:var(--ink);margin:0 0 6px}" +
      ".dash .run-empty{margin:6px 0 0}";
    var style = el("style", { id: "dashboard-css", html: css });
    document.head.appendChild(style);
  }

  // ----------------------------------------------------------------------------------------------
  // Live wiring — initial fetch, then re-fetch on (debounced) SSE beats. Confers re-fetched
  // alongside so confer membership stays current. Resilient: a failed fetch keeps the last good
  // view and shows a small inline notice rather than blanking the tab.
  // ----------------------------------------------------------------------------------------------
  var rootEl = null;     // my mount root (set by mount())
  var lastLedger = null; // last good snapshot (kept on transient fetch failure)
  var lastConfers = [];
  var refreshTimer = null;
  var inFlight = false;

  function render() {
    if (!rootEl) return;
    clear(rootEl);
    try {
      rootEl.appendChild(buildScene(lastLedger || [], lastConfers || []));
    } catch (e) {
      if (window.console) console.error("[dashboard] render threw:", e);
      rootEl.appendChild(el("div", { class: "panel", text: "dashboard render error (see console)" }));
    }
  }

  function refresh() {
    if (inFlight) return;
    inFlight = true;
    // Fetch ledger + confers together; tolerate either failing independently.
    Promise.all([
      panel.fetchJSON("/api/ledger").catch(function (e) {
        if (window.console) console.warn("[dashboard] /api/ledger failed:", e && e.message || e);
        return lastLedger; // keep last good
      }),
      panel.fetchJSON("/api/confer/list").catch(function () { return lastConfers; }),
    ]).then(function (out) {
      inFlight = false;
      if (Array.isArray(out[0])) lastLedger = out[0];
      if (Array.isArray(out[1])) lastConfers = out[1];
      render();
    }, function () { inFlight = false; });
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
      rootEl.appendChild(el("div", { class: "panel muted", text: "Ładowanie runów…" }));
      refresh();
    });

    // Live: every beat (a new agent beat line) → debounced re-fetch + re-render. Confer events and
    // heartbeats also nudge a (cheap, debounced) refresh so membership/clocks stay fresh.
    panel.on("beat", scheduleRefresh);
    panel.on("confer", scheduleRefresh);
    // Heartbeats are frequent (~3s); use them only to keep age columns ticking, still debounced.
    panel.on("heartbeat", scheduleRefresh);
  }

  var panel = window.panel; // local alias; resolved again in start() defensively
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { panel = window.panel; start(); });
  } else {
    start();
  }
})();
