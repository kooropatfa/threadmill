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

  // The four tabs this shell knows about. `scene` is the mount element id; the data-tab / data-scene
  // attributes in index.html mirror these names.
  var TAB_NAMES = ["dashboard", "config", "confer", "comments"];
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
    return ({ dashboard: "/dashboard.js", config: "/config-ui.js", confer: "/confer.js", comments: "/comments.js" })[name] || ("/" + name + ".js");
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
  var SSE_TYPES = ["hello", "heartbeat", "beat", "confer"];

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
  var FEATURE_MODULES = ["/dashboard.js", "/config-ui.js", "/confer.js", "/comments.js"];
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
