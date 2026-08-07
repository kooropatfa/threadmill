// =================================================================================================
// app.js — the Traktor Control Panel CLIENT RUNTIME (milestone m2).
//
// This is the firm contract the four feature tabs (m4 dashboard, m5 config, m6 comments, m7 confer)
// attach to. I own:
//   • the tab chrome (pill-tab switching via classList.toggle('on', …) over .tab / .scene),
//   • the SINGLE EventSource to m1's /api/stream, parsed and fanned out to subscribers,
//   • a shared fetch helper,
//   • the live connection indicator,
//   • and a "module not built yet" placeholder in every mount until its feature module attaches.
//
// PUBLIC API (window.panel.*) — m4–m7 depend on EXACTLY these:
//   panel.mount(name, render)   register a tab. `name` ∈ dashboard|config|confer|comments.
//                               `render` is either an Element (used as-is) or a fn(rootEl) that
//                               renders into the (cleared) mount root. Returns the mount root el.
//   panel.on(type, cb)          subscribe to an SSE event type (beat|confer|heartbeat|hello).
//                               cb receives the parsed `data` object. Returns an unsubscribe fn.
//   panel.fetchJSON(path, opts) shared fetch → parsed JSON; throws an Error with a useful message
//                               on network failure or non-2xx (message includes status + body).
//   panel.showTab(name)         programmatic tab switch (m6 deep-links to confer via this).
//   panel.sse                   the live EventSource (tabs can read .readyState: 0/1/2).
//
// I render NO tab content and I never touch server code. All assets are flat under panel/ (m1's
// convention), so this file is loaded as /app.js and the feature modules as /dashboard.js etc.
// =================================================================================================

(function () {
  "use strict";

  // The tabs this shell knows about. `scene` is the mount element id; the data-tab / data-scene
  // attributes in index.html mirror these names. `chat` (m-b1) is the command-center: one place to
  // talk to every traktor/peasant across all discovered runs.
  // `backlog` (rg4) is the read-only §8.3 view of the safe's `<SAFE>/backlog/*.md` tickets — its own
  // top-level tab per decision 1403.
  var TAB_NAMES = ["dashboard", "chat", "config", "confer", "comments", "backlog"];
  var DEFAULT_TAB = "dashboard";

  // Per-mount registration state: has a feature module attached, and is the placeholder showing.
  var mounted = Object.create(null); // name -> true once a module has called mount()

  // SSE subscribers: type -> Set<cb>.
  var listeners = Object.create(null);

  // -----------------------------------------------------------------------------------------------
  // DOM helpers
  // -----------------------------------------------------------------------------------------------
  function tabEls() { return Array.prototype.slice.call(document.querySelectorAll(".tab")); }
  function sceneEls() { return Array.prototype.slice.call(document.querySelectorAll(".scene")); }
  function mountEl(name) { return document.getElementById("mount-" + name); }

  // The placeholder shown in a mount whose feature module hasn't attached yet. Kept tiny + on-brand.
  function placeholderHTML(name) {
    return (
      '<div class="placeholder">' +
      '<p class="ph-title">' + cap(name) + " — module not built yet</p>" +
      '<p class="ph-note">The shell is live; this tab\'s feature module hasn\'t loaded.</p>' +
      '<span class="pill">' + featureFile(name) + "</span>" +
      "</div>"
    );
  }
  function featureFile(name) {
    // The flat asset each feature module ships as (purely informational, shown in the placeholder).
    return ({ dashboard: "/dashboard.js", config: "/config-ui.js", confer: "/confer.js", comments: "/comments.js", backlog: "/backlog.js" })[name] || ("/" + name + ".js");
  }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  // Fill any mount that has no attached module with its placeholder (idempotent).
  function ensurePlaceholders() {
    TAB_NAMES.forEach(function (name) {
      var el = mountEl(name);
      if (el && !mounted[name] && !el.firstChild) el.innerHTML = placeholderHTML(name);
    });
  }

  // -----------------------------------------------------------------------------------------------
  // Tab switching — mirrors the demo's show(id): toggle .on across .tab and .scene by name.
  // -----------------------------------------------------------------------------------------------
  function showTab(name) {
    if (TAB_NAMES.indexOf(name) === -1) return; // ignore unknown names
    tabEls().forEach(function (t) { t.classList.toggle("on", t.dataset.tab === name); });
    sceneEls().forEach(function (s) { s.classList.toggle("on", s.dataset.scene === name); });
    // reflect selected state for assistive tech
    tabEls().forEach(function (t) { t.setAttribute("aria-selected", String(t.dataset.tab === name)); });
    try { history.replaceState(null, "", "#" + name); } catch (e) { /* file:// etc. — ignore */ }
  }

  function wireTabs() {
    tabEls().forEach(function (t) {
      t.setAttribute("role", "tab");
      t.addEventListener("click", function () { showTab(t.dataset.tab); });
    });
  }

  // -----------------------------------------------------------------------------------------------
  // mount(name, render) — a feature module registers its render root here.
  // -----------------------------------------------------------------------------------------------
  function mount(name, render) {
    var el = mountEl(name);
    if (!el) { console.warn("[panel] mount: no mount element for '" + name + "'"); return null; }
    el.innerHTML = "";           // clear the placeholder
    mounted[name] = true;
    if (render && render.nodeType === 1) {
      el.appendChild(render);    // module handed us an Element
    } else if (typeof render === "function") {
      try { render(el); } catch (e) { console.error("[panel] mount('" + name + "') render threw:", e); }
    }
    return el;
  }

  // -----------------------------------------------------------------------------------------------
  // on(type, cb) — subscribe to a parsed SSE event. Returns an unsubscribe fn.
  // -----------------------------------------------------------------------------------------------
  function on(type, cb) {
    if (typeof cb !== "function") throw new Error("panel.on(type, cb): cb must be a function");
    (listeners[type] || (listeners[type] = new Set())).add(cb);
    return function off() { if (listeners[type]) listeners[type].delete(cb); };
  }
  function dispatch(type, data) {
    var set = listeners[type];
    if (!set) return;
    set.forEach(function (cb) {
      try { cb(data); } catch (e) { console.error("[panel] listener for '" + type + "' threw:", e); }
    });
  }

  // -----------------------------------------------------------------------------------------------
  // fetchJSON(path, opts) — shared fetch helper. Throws a useful Error on failure.
  // -----------------------------------------------------------------------------------------------
  function fetchJSON(path, opts) {
    opts = opts || {};
    // Auto-JSON-encode a plain-object body and set the content-type, unless caller already did.
    if (opts.body && typeof opts.body !== "string" && !(opts.body instanceof FormData)) {
      opts = Object.assign({}, opts, {
        body: JSON.stringify(opts.body),
        headers: Object.assign({ "Content-Type": "application/json" }, opts.headers || {}),
      });
    }
    return fetch(path, opts).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        if (text) { try { data = JSON.parse(text); } catch (e) { data = text; } }
        if (!res.ok) {
          var detail = (data && data.error) ? data.error : (typeof data === "string" ? data.slice(0, 200) : "");
          throw new Error("fetchJSON " + path + " → " + res.status + (detail ? " (" + detail + ")" : ""));
        }
        return data;
      });
    }, function (netErr) {
      throw new Error("fetchJSON " + path + " → network error (" + (netErr && netErr.message || netErr) + ")");
    });
  }

  // -----------------------------------------------------------------------------------------------
  // The SINGLE EventSource to /api/stream. Parses hello | heartbeat | beat | confer and fans them
  // out to subscribers. Updates the connection indicator. Lets the browser auto-reconnect.
  // -----------------------------------------------------------------------------------------------
  var sse = null;
  var SSE_TYPES = ["hello", "heartbeat", "beat", "confer", "thread-update", "attention"];

  function setConn(state, label) {
    var box = document.getElementById("conn");
    if (box) box.setAttribute("data-state", state);
    var lab = document.getElementById("conn-label");
    if (lab) lab.textContent = label;
  }

  function connectSSE() {
    if (typeof EventSource === "undefined") { setConn("closed", "SSE unsupported"); return; }
    setConn("connecting", "connecting…");
    sse = new EventSource("/api/stream");
    panel.sse = sse; // keep the public handle pointing at the live source

    sse.addEventListener("open", function () { setConn("open", "live"); });
    sse.addEventListener("error", function () {
      // EventSource auto-reconnects; reflect the transient state without tearing anything down.
      setConn(sse && sse.readyState === 1 ? "open" : "connecting", sse && sse.readyState === 1 ? "live" : "reconnecting…");
    });

    SSE_TYPES.forEach(function (type) {
      sse.addEventListener(type, function (ev) {
        var data = null;
        try { data = ev.data ? JSON.parse(ev.data) : null; } catch (e) { data = ev.data; }
        if (type === "hello") setConn("open", "live");
        dispatch(type, data);
      });
    });
  }

  // -----------------------------------------------------------------------------------------------
  // Header stat chips — the global counter cluster in the Mission-Control header is MY chrome. They
  // now count RUNS BY LIFECYCLE STATE, read from the CHEAP /api/runs light list (one header per run,
  // NO ledger-table spawn) — the SAME source + semantics the dashboard's own counter uses, so the two
  // headers agree (this kills the old "100 LIVE vs 9 active" contradiction). The chips:
  //
  //   #stat-runs  = number of runs            (the array length)
  //   #stat-live  → ACTIVE runs               (state==="active": has a working/blocked agent)
  //   #stat-warn  → COMPLETED runs            (state==="completed": all agents done/merged)
  //   #stat-dead  → DEAD runs                 (state==="dead": abandoned / stale / nobody working)
  //
  // (The chip element IDs keep their historical names; the index.html labels are relabeled to
  // active/completed/dead.) CRITICAL: we no longer touch /api/ledger — that deprecated full-snapshot
  // route spawned one ledger-table CHILD PROCESS PER RUN on every header refresh (22 spawns/3s = the
  // panel's worst heat source). /api/runs is a cheap fs-read list. Throttled to HEADER_REFRESH_MS with
  // a trailing call; any failure → real zeros (not the em-dash, which reads as "broken").
  // -----------------------------------------------------------------------------------------------
  var HEADER_REFRESH_MS = 3000; // header counters refetch at most this often (dashboard owns its own poll)
  var headerLastFetch = 0;      // ts of the last /api/runs fetch we kicked off for the header
  var headerTimer = null;       // pending trailing-refresh timer (debounce/throttle tail)
  var headerInFlight = false;   // a fetch is currently outstanding — coalesce concurrent triggers

  function setStat(id, n) {
    var el = document.getElementById(id);
    if (!el) return;
    var val = (typeof n === "number" && Number.isFinite(n)) ? n : 0;
    el.textContent = String(val);
    // Dim the chip when its counter is zero (matches the markup's data-zero styling hook), and brighten
    // it the moment it has a real count. The chip — colored dot + mono numeral + label — already reads
    // as a counter; we only flip the zero/non-zero emphasis via the existing class hooks.
    var chip = el.closest ? el.closest(".stat") : el.parentNode;
    if (chip && chip.setAttribute) chip.setAttribute("data-zero", val === 0 ? "1" : "0");
  }

  // Fold the /api/runs light list into the four header counts: total runs + runs by state. Null-
  // tolerant. One source of truth with the dashboard's own counter (both read /api/runs state).
  function computeHeaderCounts(runsList) {
    var runs = 0, active = 0, completed = 0, dead = 0;
    if (Array.isArray(runsList)) {
      runs = runsList.length;
      runsList.forEach(function (g) {
        if (!g || typeof g !== "object") return;
        var s = g.state;
        if (s === "active") active++;
        else if (s === "completed") completed++;
        else dead++; // "dead" or anything unexpected → dead bucket
      });
    }
    return { runs: runs, active: active, completed: completed, dead: dead };
  }

  function writeHeaderCounts(c) {
    setStat("stat-runs", c.runs);
    setStat("stat-live", c.active);     // chip relabeled "active" in index.html
    setStat("stat-warn", c.completed);  // chip relabeled "completed"
    setStat("stat-dead", c.dead);
  }

  // Fetch the CHEAP /api/runs list and repaint the header chips (NO ledger-table spawn — see the note
  // above). Any failure → real zeros (never a fabricated dash).
  function fetchHeaderCounts() {
    headerLastFetch = Date.now();
    headerInFlight = true;
    fetchJSON("/api/runs").then(function (runsList) {
      headerInFlight = false;
      writeHeaderCounts(computeHeaderCounts(runsList));
    }, function (err) {
      headerInFlight = false;
      if (window.console && console.info) console.info("[panel] header counters: /api/runs fetch failed —", err && err.message || err);
      writeHeaderCounts({ runs: 0, active: 0, completed: 0, dead: 0 });
    });
  }

  // Throttled refresh: fire immediately if we're past the window, else schedule one trailing call so a
  // burst of beats collapses into a single refetch and the LATEST beat is always reflected.
  function refreshHeaderCounts() {
    var since = Date.now() - headerLastFetch;
    if (!headerInFlight && since >= HEADER_REFRESH_MS) { fetchHeaderCounts(); return; }
    if (headerTimer) return; // a trailing refresh is already queued
    var wait = Math.max(0, HEADER_REFRESH_MS - since);
    headerTimer = setTimeout(function () { headerTimer = null; refreshHeaderCounts(); }, wait);
  }

  // Wire the header counters into the SSE stream: refresh on every beat/heartbeat/hello (throttled),
  // and paint once on boot so the chips never sit on their em-dash placeholders.
  function wireHeaderCounts() {
    on("beat", refreshHeaderCounts);
    on("heartbeat", refreshHeaderCounts);
    on("hello", refreshHeaderCounts);
    fetchHeaderCounts(); // initial paint (independent of the throttle window)
  }

  // -----------------------------------------------------------------------------------------------
  // Feature-module loader. The four feature tabs are optional flat assets; we load them HERE,
  // from inside the runtime, only AFTER window.panel has been assigned — so a fast-loading module
  // can never call panel.mount() before the runtime exists (the race the old inline-in-index.html
  // loader had). Each module is non-fatal: a 404 (not built yet) is swallowed and the mount keeps
  // its "module not built yet" placeholder, so the shell stays fully functional standalone.
  //
  // Ordering: we set s.async = false on each dynamically-created module script. Per the HTML spec,
  // dynamically-inserted scripts with async=false execute in insertion order, after the currently
  // running script — so window.panel (assigned synchronously below, before this runs) is always in
  // place first, and the modules run in the order listed. A missing module does not stall the rest.
  var FEATURE_MODULES = ["/dashboard.js", "/chat.js", "/config-ui.js", "/confer.js", "/comments.js", "/backlog.js"];
  function loadFeatureModules() {
    if (!window.panel) return; // guard: never load features before the runtime is published
    FEATURE_MODULES.forEach(function (src) {
      var s = document.createElement("script");
      s.type = "module";
      s.async = false;          // preserve insertion order; couple to the deferred-script queue
      s.src = src;
      s.onerror = function () {
        // Module not built yet (or failed to load) — non-fatal. The shell stays usable and the
        // mount keeps its placeholder.
        if (window.console && console.info) console.info("[panel] feature module not present yet:", src);
      };
      document.body.appendChild(s);
    });
  }

  // -----------------------------------------------------------------------------------------------
  // Boot
  // -----------------------------------------------------------------------------------------------
  var panel = {
    mount: mount,
    on: on,
    fetchJSON: fetchJSON,
    showTab: showTab,
    sse: null,           // set once connectSSE() runs
    // small introspection helpers (not load-bearing, handy for tabs/debug)
    tabs: TAB_NAMES.slice(),
    isMounted: function (name) { return !!mounted[name]; },
  };
  window.panel = panel;

  function boot() {
    wireTabs();
    ensurePlaceholders();
    // Honour a deep link (#confer) if present and valid, else default to Dashboard.
    var hash = (location.hash || "").replace(/^#/, "");
    showTab(TAB_NAMES.indexOf(hash) !== -1 ? hash : DEFAULT_TAB);
    connectSSE();
    wireHeaderCounts(); // drive the header stat chips off /api/runs (initial paint + throttled on SSE)
    // window.panel is already published (assigned at module top level, before boot runs), the tab
    // chrome is wired and placeholders are in — now it is safe to load the optional feature modules.
    loadFeatureModules();
    // Re-assert placeholders after a tick so any feature module that attaches synchronously wins,
    // and any mount still empty gets its filler.
    setTimeout(ensurePlaceholders, 0);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
