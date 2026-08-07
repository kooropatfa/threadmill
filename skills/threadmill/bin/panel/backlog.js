// =================================================================================================
// backlog.js — the Threadmill Control Panel BACKLOG tab (milestone rg4, §8.3 render half).
//
// The read-only window onto a run's durable backlog: `<SAFE>/backlog/*.md`, served by rg1's
// `GET /api/backlog?run=<key>`. Decision 1403 put it on its OWN top-level tab, next to Dashboard /
// Chat / Config / Confer / Plan Review — the backlog is a first-class safe citizen (§7.3), not a
// dashboard footnote.
//
// THE TICKET CONTRACT IS NOT MINE. Area F owns `references/backlog.md` (§7.3); rg1 froze the wire
// shape in thread `2026-08-06-2344-rg1-asks-rf2-backlog-format`:
//
//   • FILENAME  `YYYYMMDD-HHMM-slug.md` — the API sorts NEWEST-FIRST by that timestamp prefix
//     (files without a parseable prefix sort after it, by filename desc). The raw `file` rides
//     along so this tab can re-sort (the Newest/Oldest toggle does exactly that, client-side).
//   • FRONTMATTER passed through AS-IS — raw `key: value` strings, no YAML typing, NO key
//     whitelist. So this tab must render UNKNOWN KEYS HARMLESSLY: the five contract keys
//     (id/title/status/type/priority) get first-class treatment, `origin`/`cites`/`created`/
//     `updated` get a formatted line each, and every OTHER key the format grows later lands
//     verbatim in the ticket's "more" key/value list. Adding a key to the contract needs ZERO
//     change here.
//   • RESPONSE per ticket: {file, ticket_id, frontmatter:{…}, body_preview} — `[]` (200) when the
//     run has no backlog dir or an empty one; that is the EMPTY STATE, not an error.
//
// READ-ONLY, deliberately: no create / edit / resolve here. Backlog writes stay in `safe-write.mjs`
// and the agents — the panel never becomes a second writer to the safe.
//
// I own EXACTLY this served file (panel/backlog.js → /backlog.js) plus my slice of the shell
// (index.html tab + scene, app.js tab registration, the `.bk-*` block in styles.css). I never
// touch server code and never touch another tab's module.
//
//   m2 runtime I depend on (window.panel.*):
//     panel.mount('backlog', fn)   register my render root (fn(rootEl) renders into the mount)
//     panel.fetchJSON(path)        shared fetch → parsed JSON (throws a useful Error)
//
//   Routes I consume (both read-only GETs):
//     GET /api/runs                → [{key, repo, project, state, …}]  the run picker's source
//     GET /api/backlog?run=<key>   → [{file, ticket_id, frontmatter, body_preview}]
//
//   Deep link: `#backlog` selects the tab (app.js); `?backlog=<runKey>` preselects a run.
//
// RENDERING IS PURE + EXPORTED. Everything below the "pure render" banner is a function from data
// to an escaped HTML string — no DOM, no fetch, no globals. That is what makes this tab testable
// from Node (`import('.../backlog.js')` then feed it real `/api/backlog` JSON) instead of only by
// eyeball; the browser half is a thin fetch/wire shell around those same functions. Every value
// that reaches the page goes through esc() — ticket text is file content, i.e. untrusted input.
// =================================================================================================

// -------------------------------------------------------------------------------------------------
// pure render — no DOM, no network, no globals. Exported for Node-level assertions.
// -------------------------------------------------------------------------------------------------

// The five contract keys get first-class chrome; these get a formatted line; anything else falls
// through to the verbatim "more" list (forward-compat with whatever Area F adds later).
var HEADLINE_KEYS = ["id", "title", "status", "type", "priority"];
var DETAIL_KEYS = ["origin", "cites", "created", "updated"];

export function esc(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// The API hands back RAW frontmatter strings, so a quoted scalar arrives with its quotes still on
// (`origin: "run:… · spec §8.4"`). Strip one balanced layer for display only.
export function unquote(v) {
  var s = String(v == null ? "" : v).trim();
  if (s.length >= 2 && ((s[0] === '"' && s[s.length - 1] === '"') || (s[0] === "'" && s[s.length - 1] === "'"))) {
    return s.slice(1, -1);
  }
  return s;
}

// `cites: ["§8.4", "confer:…"]` is a raw string too. Parse a JSON-ish inline list into items; return
// null when it isn't one, so the caller can fall back to rendering the raw scalar.
export function parseList(v) {
  var s = String(v == null ? "" : v).trim();
  if (s[0] !== "[" || s[s.length - 1] !== "]") return null;
  try {
    var arr = JSON.parse(s);
    if (Array.isArray(arr)) return arr.map(function (x) { return String(x); });
  } catch (e) { /* not JSON — fall through */ }
  var inner = s.slice(1, -1).trim();
  if (!inner) return [];
  return inner.split(",").map(function (x) { return unquote(x); }).filter(Boolean);
}

// `20260711-0200-defer-auto-nudge` → `2026-07-11 02:00`. Returns "" for a ticket whose filename
// carries no parseable prefix (allowed by the contract — those sort last and show no timestamp).
export function ticketTime(ticket) {
  var src = String((ticket && (ticket.file || ticket.ticket_id)) || "");
  var m = src.match(/^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})/);
  if (!m) return "";
  return m[1] + "-" + m[2] + "-" + m[3] + " " + m[4] + ":" + m[5];
}

// Title fallback: the slug after the timestamp prefix, de-hyphenated — never a blank row.
export function ticketTitle(ticket) {
  var fm = (ticket && ticket.frontmatter) || {};
  var t = unquote(fm.title);
  if (t) return t;
  var id = String((ticket && ticket.ticket_id) || "");
  var slug = id.replace(/^\d{8}-\d{4}-/, "").replace(/-/g, " ");
  return slug || id || "(untitled ticket)";
}

// One status/type/priority chip. An absent key renders as a dim em-dash so the three slots always
// line up across rows (a missing status must READ as missing, not silently vanish).
function chip(kind, raw) {
  var v = unquote(raw);
  var shown = v || "—";
  return '<span class="bk-chip bk-' + kind + '" data-v="' + esc(v.toLowerCase()) + '" title="' +
    esc(kind + ": " + (v || "not set")) + '">' + esc(shown) + "</span>";
}

export function ticketHTML(ticket) {
  var fm = (ticket && ticket.frontmatter) || {};
  var id = unquote(fm.id) || String((ticket && ticket.ticket_id) || "");
  var when = ticketTime(ticket);

  var detail = "";
  DETAIL_KEYS.forEach(function (k) {
    var raw = fm[k];
    if (raw == null || String(raw).trim() === "") return;
    var list = parseList(raw);
    var body = list
      ? list.map(function (x) { return '<span class="bk-cite">' + esc(unquote(x)) + "</span>"; }).join("")
      : esc(unquote(raw));
    detail += '<div class="bk-detail"><span class="bk-k">' + esc(k) + '</span><span class="bk-v">' + body + "</span></div>";
  });

  // Forward-compat: EVERY frontmatter key this tab doesn't know about, verbatim. This is the clause
  // that lets Area F evolve the contract with no panel change.
  var extra = "";
  Object.keys(fm).forEach(function (k) {
    if (HEADLINE_KEYS.indexOf(k) !== -1 || DETAIL_KEYS.indexOf(k) !== -1) return;
    extra += '<div class="bk-detail bk-x"><span class="bk-k">' + esc(k) + '</span><span class="bk-v">' +
      esc(unquote(fm[k])) + "</span></div>";
  });

  var preview = String((ticket && ticket.body_preview) || "").trim();

  return '<article class="bk-ticket" data-status="' + esc(unquote(fm.status).toLowerCase()) +
    '" data-priority="' + esc(unquote(fm.priority).toLowerCase()) + '" data-id="' + esc(id) + '">' +
      '<header class="bk-head">' +
        '<span class="pill bk-id">' + esc(id) + "</span>" +
        (when ? '<time class="bk-when">' + esc(when) + "</time>" : "") +
        '<span class="bk-chips">' + chip("status", fm.status) + chip("type", fm.type) + chip("priority", fm.priority) + "</span>" +
      "</header>" +
      '<h3 class="bk-title">' + esc(ticketTitle(ticket)) + "</h3>" +
      (detail || extra ? '<div class="bk-details">' + detail + extra + "</div>" : "") +
      (preview ? '<p class="bk-preview">' + esc(preview) + "</p>" : "") +
    "</article>";
}

// The clean empty state — the dir is missing OR empty (the API answers `[]` for both, and that is
// NOT an error). `filtered` distinguishes "this run has no tickets" from "your filter hid them all".
export function emptyHTML(opts) {
  var o = opts || {};
  if (o.filtered) {
    return '<div class="bk-empty" data-kind="filtered">' +
      '<p class="bk-empty-title">No ticket matches that filter</p>' +
      '<p class="bk-empty-note">' + esc(o.count || 0) + " ticket(s) in this run's backlog — clear the search to see them.</p>" +
      "</div>";
  }
  return '<div class="bk-empty" data-kind="empty">' +
    '<p class="bk-empty-title">Backlog is empty</p>' +
    '<p class="bk-empty-note">Nothing deferred here yet' + (o.run ? " for <b>" + esc(o.run) + "</b>" : "") +
      ". Tickets live in <span class=\"pill\">&lt;SAFE&gt;/backlog/*.md</span> and are written by the agents " +
      "(<span class=\"pill\">safe-write.mjs</span>), never from this panel — this view is read-only.</p>" +
    "</div>";
}

export function errorHTML(message) {
  return '<div class="bk-empty" data-kind="error">' +
    '<p class="bk-empty-title">Backlog unavailable</p>' +
    '<p class="bk-empty-note">' + esc(message || "unknown error") + "</p>" +
    "</div>";
}

// The list body: already newest-first from the API; `oldest` reverses it client-side (the `file`
// field is the sort key the API used, so reversing its order is exactly oldest-first).
export function ticketsHTML(tickets, opts) {
  var o = opts || {};
  var list = Array.isArray(tickets) ? tickets.slice() : [];
  var total = list.length;
  if (o.order === "oldest") list.reverse();
  if (o.query) {
    var q = String(o.query).toLowerCase();
    list = list.filter(function (t) { return ticketHaystack(t).indexOf(q) !== -1; });
  }
  if (!list.length) return emptyHTML({ run: o.run, filtered: total > 0, count: total });
  return '<div class="bk-list">' + list.map(ticketHTML).join("") + "</div>";
}

// Everything a ticket is searchable by: its id, its body preview, and every frontmatter value
// (key names included, so `priority` finds the ones that HAVE a priority).
export function ticketHaystack(ticket) {
  var fm = (ticket && ticket.frontmatter) || {};
  var parts = [String((ticket && ticket.ticket_id) || ""), String((ticket && ticket.body_preview) || "")];
  Object.keys(fm).forEach(function (k) { parts.push(k, String(fm[k])); });
  return parts.join("  ").toLowerCase();
}

// The one-line count summary above the list.
export function summaryHTML(tickets, opts) {
  var o = opts || {};
  var list = Array.isArray(tickets) ? tickets : [];
  var open = list.filter(function (t) { return unquote((t.frontmatter || {}).status).toLowerCase() === "open"; }).length;
  if (!list.length) return '<span class="bk-count">no tickets</span>';
  return '<span class="bk-count"><b>' + list.length + "</b> ticket" + (list.length === 1 ? "" : "s") +
    (open ? ' · <b>' + open + "</b> open" : "") + "</span>" +
    (o.run ? ' <span class="pill bk-runkey">' + esc(o.run) + "</span>" : "");
}

// -------------------------------------------------------------------------------------------------
// browser half — the thin fetch/wire shell around the pure functions above. Skipped entirely
// outside a browser (that is what makes the Node import safe).
// -------------------------------------------------------------------------------------------------
(function () {
  "use strict";

  if (typeof window === "undefined" || typeof document === "undefined") return; // Node import — pure half only
  if (!window.panel || typeof window.panel.mount !== "function") {
    if (window.console && console.warn) console.warn("[backlog] window.panel not ready — backlog tab inert");
    return;
  }
  var panel = window.panel;

  var state = {
    runs: [],        // /api/runs light list
    run: null,       // selected run key
    tickets: [],     // /api/backlog for the selected run
    order: "newest", // newest | oldest
    query: "",
    loading: false,
    error: null,
  };
  var root = null;

  function runKeyOf(g) { return (g && (g.key || g.repo)) || ""; }
  function runLabel(g) {
    var key = runKeyOf(g);
    var repo = (g && (g.project || g.repo)) || key;
    return repo === key ? key : repo + " — " + key;
  }

  // ?backlog=<runKey> preselects a run (the deep link; #backlog alone just selects the tab).
  function deepLinkRun() {
    try {
      var q = new URLSearchParams(location.search).get("backlog");
      if (q) return q;
      var m = (location.hash || "").match(/^#backlog:(.+)$/);
      return m ? decodeURIComponent(m[1]) : null;
    } catch (e) { return null; }
  }

  function shellHTML() {
    var opts = state.runs.map(function (g) {
      var k = runKeyOf(g);
      return '<option value="' + esc(k) + '"' + (k === state.run ? " selected" : "") + ">" + esc(runLabel(g)) + "</option>";
    }).join("");
    return '' +
      '<section class="panel bk">' +
        '<header class="bk-bar">' +
          '<div class="bk-bar-l">' +
            '<h2 class="bk-h">Backlog</h2>' +
            '<p class="bk-sub">Deferred work parked in the safe — read-only (§7.3 / §8.3).</p>' +
          "</div>" +
          '<div class="bk-bar-r">' +
            (state.runs.length
              ? '<label class="bk-ctl"><span class="field-label">Run</span>' +
                '<select class="select bk-run" id="bk-run">' + opts + "</select></label>"
              : "") +
            '<label class="bk-ctl"><span class="field-label">Search</span>' +
            '<input class="text bk-q" id="bk-q" type="search" placeholder="id, title, status, any key…" value="' + esc(state.query) + '"></label>' +
            '<label class="bk-ctl"><span class="field-label">Order</span>' +
            '<select class="select bk-order" id="bk-order">' +
              '<option value="newest"' + (state.order === "newest" ? " selected" : "") + ">Newest first</option>" +
              '<option value="oldest"' + (state.order === "oldest" ? " selected" : "") + ">Oldest first</option>" +
            "</select></label>" +
            '<button class="btn ghost bk-refresh" id="bk-refresh" type="button">Refresh</button>' +
          "</div>" +
        "</header>" +
        '<div class="bk-summary" id="bk-summary"></div>' +
        '<div class="bk-body" id="bk-body"></div>' +
      "</section>";
  }

  function paintBody() {
    var body = document.getElementById("bk-body");
    var sum = document.getElementById("bk-summary");
    if (!body) return;
    if (state.loading) {
      body.innerHTML = '<div class="bk-empty" data-kind="loading"><p class="bk-empty-title">Loading backlog…</p></div>';
      if (sum) sum.innerHTML = "";
      return;
    }
    if (state.error) {
      body.innerHTML = errorHTML(state.error);
      if (sum) sum.innerHTML = "";
      return;
    }
    body.innerHTML = ticketsHTML(state.tickets, { order: state.order, query: state.query, run: state.run });
    if (sum) sum.innerHTML = summaryHTML(state.tickets, { run: state.run });
  }

  function render(el) {
    root = el || root;
    if (!root) return;
    root.innerHTML = shellHTML();
    wire();
    paintBody();
  }

  function wire() {
    var runSel = document.getElementById("bk-run");
    if (runSel) runSel.addEventListener("change", function () { state.run = runSel.value; loadTickets(); });
    var q = document.getElementById("bk-q");
    if (q) q.addEventListener("input", function () { state.query = q.value; paintBody(); });
    var ord = document.getElementById("bk-order");
    if (ord) ord.addEventListener("change", function () { state.order = ord.value; paintBody(); });
    var ref = document.getElementById("bk-refresh");
    if (ref) ref.addEventListener("click", function () { loadRuns(true); });
  }

  function loadTickets() {
    state.loading = true; state.error = null;
    paintBody();
    var path = "/api/backlog" + (state.run ? "?run=" + encodeURIComponent(state.run) : "");
    return panel.fetchJSON(path).then(function (out) {
      state.loading = false;
      state.tickets = Array.isArray(out) ? out : [];
      paintBody();
    }, function (err) {
      state.loading = false;
      state.tickets = [];
      state.error = (err && err.message) || String(err);
      paintBody();
    });
  }

  // The run picker's source. Selection order: an explicit deep link → the still-valid current
  // selection → the first ACTIVE run → the first run at all.
  function loadRuns(keepSelection) {
    return panel.fetchJSON("/api/runs").then(function (out) {
      state.runs = Array.isArray(out) ? out : [];
      var keys = state.runs.map(runKeyOf);
      var want = (keepSelection && state.run) || deepLinkRun() || state.run;
      if (!want || keys.indexOf(want) === -1) {
        var active = state.runs.filter(function (g) { return g && g.state === "active"; })[0];
        want = runKeyOf(active || state.runs[0]) || null;
      }
      state.run = want;
      render();
      return loadTickets();
    }, function (err) {
      // No run list is not fatal: /api/backlog with no ?run still serves the server's default run.
      state.runs = [];
      render();
      if (window.console && console.info) console.info("[backlog] /api/runs unavailable —", (err && err.message) || err);
      return loadTickets();
    });
  }

  panel.mount("backlog", function (el) {
    root = el;
    render(el);
    loadRuns();
  });

  // Re-fetch when the operator comes back to the tab (tickets are written by agents out-of-band;
  // there is no backlog SSE event, and polling a git-backed dir on a timer is not worth the heat).
  var tabBtn = document.getElementById("tab-backlog");
  if (tabBtn) tabBtn.addEventListener("click", function () { if (root) loadTickets(); });

  // Small introspection handle for debugging from the console (never load-bearing).
  panel.backlog = { state: state, reload: function () { return loadRuns(true); } };
})();
