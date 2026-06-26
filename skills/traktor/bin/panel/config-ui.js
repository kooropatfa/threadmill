// =================================================================================================
// config-ui.js — the Traktor Control Panel CONFIG TAB (milestone m5).
//
// A SCHEMA-DRIVEN form over the WHOLE field.yml. Nothing here is hard-coded per-knob: I fetch the
// config schema from m1's /api/config/schema, fetch each knob's current value, and render the right
// control PER TYPE. Add a knob to the schema (m3) and it appears here automatically — correct control,
// correct group, correct BASIC/ADVANCED placement, with NO change to this file.
//
// TWO-LEVEL UX
//   • BASIC   — the `basic:true` knobs (the most-changed ones), shown first, grouped by `group`.
//   • ADVANCED — everything else, behind a progressive-disclosure "Show advanced" toggle; each
//                group is a <details> section, collapsed by default.
//
// NO SAVE BUTTON. Every control persists ON CHANGE:
//   • text / number / duration / map sub-fields → debounced ~400ms after the last keystroke,
//   • toggle / enum / chip add-remove → immediately,
//   each via POST /api/config/set {path,value}. On the ack we flash a subtle "saved ✓" on the
//   control's row; a failed set shows an inline error and KEEPS the user's value (never reverts).
//
// CONTRACTS I consume (resolved m1/m2/m3):
//   m2 runtime : window.panel.mount('config', renderFn) ; window.panel.fetchJSON(path, opts)
//   m1 routes  : GET  /api/config/schema      → { knobs:[{path,type,default,enum?,min?,max?,help,group,reader,basic}] }
//                GET  /api/config/get?path=<p> → { path, value }   (value already typed / JSON-parsed)
//                POST /api/config/set {path,value} → { ok, code, stdout, stderr }
//                                                   ok:true  → stdout is the JSON of the new value
//                                                   ok:false → stderr carries the reason (e.g. EPERM)
//   m2 CSS     : .text .select .range .toggle[aria-checked] .chips/.chip .kv/.kv-row/.kv-k/.kv-v
//                .field .field-label .field-hint .panel .panel2 .btn .badge .pill
//
// I own ONLY this served file (/config-ui.js). I never touch server code; a missing route surfaces
// as an inline error in the tab, not a crash.
// =================================================================================================

(function () {
  "use strict";

  // Bail loudly-but-safely if the runtime isn't present (e.g. file:// without the shell).
  if (!window.panel || typeof window.panel.mount !== "function") {
    console.error("[config] window.panel runtime not found — cannot mount.");
    return;
  }
  var panel = window.panel;

  // The group display order. The schema groups happen to arrive in this order, but we pin it so the
  // layout is deterministic even if the schema reorders. Unknown groups (a future addition) fall to
  // the end, alphabetically, automatically.
  var GROUP_ORDER = [
    "meta", "workflow", "project", "stack", "database", "secrets",
    "notifications", "multi_agent", "timeouts", "confer", "quirks",
  ];
  // Friendly group titles (cosmetic only — anything missing falls back to a humanized key).
  var GROUP_TITLES = {
    meta: "Meta", workflow: "Workflow", project: "Project", stack: "Stack",
    database: "Database", secrets: "Secrets", notifications: "Notifications",
    multi_agent: "Multi-agent", timeouts: "Timeouts", confer: "Confer", quirks: "Quirks",
  };

  var SAVE_DEBOUNCE_MS = 400;

  // -----------------------------------------------------------------------------------------------
  // tiny DOM helpers
  // -----------------------------------------------------------------------------------------------
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v == null) return;
        if (k === "class") node.className = v;
        else if (k === "text") node.textContent = v;
        else if (k === "html") node.innerHTML = v;
        else if (k.slice(0, 2) === "on" && typeof v === "function") node.addEventListener(k.slice(2), v);
        else if (k === "dataset") Object.keys(v).forEach(function (d) { node.dataset[d] = v[d]; });
        else node.setAttribute(k, v);
      });
    }
    appendChildren(node, children);
    return node;
  }
  function appendChildren(node, children) {
    if (children == null) return;
    if (!Array.isArray(children)) children = [children];
    children.forEach(function (c) {
      if (c == null || c === false) return;
      node.appendChild(typeof c === "string" || typeof c === "number" ? document.createTextNode(String(c)) : c);
    });
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function humanize(s) {
    return String(s || "").replace(/[._]/g, " ").replace(/\b\w/g, function (m) { return m.toUpperCase(); });
  }
  // The short knob label: the last dotted segment, humanized (the full path lives in a .pill beside it).
  function knobLabel(path) {
    var last = String(path).split(".").pop();
    return humanize(last);
  }

  // -----------------------------------------------------------------------------------------------
  // SAVE: POST /api/config/set, with a per-control debounce + a "saved ✓" / inline-error flash.
  // The `fieldEl` is the .field row; we hang status onto its .field-status child. We NEVER mutate
  // the control's value on failure — the user keeps what they typed and can retry by editing.
  // -----------------------------------------------------------------------------------------------
  var debounceTimers = Object.create(null);

  function persist(path, value, fieldEl, opts) {
    opts = opts || {};
    var run = function () {
      setStatus(fieldEl, "saving", "saving…");
      panel.fetchJSON("/api/config/set", { method: "POST", body: { path: path, value: value } })
        .then(function (res) {
          // m1 returns { ok, code, stdout, stderr }. ok:false means the CLI refused/failed the write.
          if (res && res.ok === false) {
            var why = (res.stderr || res.stdout || "write failed").split("\n")[0];
            setStatus(fieldEl, "error", "not saved — " + why);
            return;
          }
          setStatus(fieldEl, "saved", "saved ✓");
          if (typeof opts.onSaved === "function") {
            // Reflect the server's canonical value (stdout is the JSON of what landed) when useful.
            var landed = value;
            if (res && typeof res.stdout === "string" && res.stdout.length) {
              try { landed = JSON.parse(res.stdout); } catch (e) { /* keep our value */ }
            }
            try { opts.onSaved(landed); } catch (e) { /* cosmetic only */ }
          }
        })
        .catch(function (err) {
          setStatus(fieldEl, "error", "not saved — " + (err && err.message ? err.message : "error"));
        });
    };
    if (opts.immediate) {
      if (debounceTimers[path]) { clearTimeout(debounceTimers[path]); delete debounceTimers[path]; }
      run();
    } else {
      if (debounceTimers[path]) clearTimeout(debounceTimers[path]);
      debounceTimers[path] = setTimeout(function () { delete debounceTimers[path]; run(); }, SAVE_DEBOUNCE_MS);
    }
  }

  // The status pill lives at the right edge of every field's label row. States: idle/saving/saved/error.
  function setStatus(fieldEl, state, text) {
    if (!fieldEl) return;
    var s = fieldEl.querySelector(".field-status");
    if (!s) return;
    s.dataset.state = state;
    s.textContent = text || "";
    // "saved ✓" auto-fades back to idle so the row doesn't stay decorated.
    if (state === "saved") {
      if (s._fade) clearTimeout(s._fade);
      s._fade = setTimeout(function () {
        if (s.dataset.state === "saved") { s.dataset.state = "idle"; s.textContent = ""; }
      }, 1600);
    }
  }

  // -----------------------------------------------------------------------------------------------
  // Per-type control factories. Each returns the control element(s) to drop into the .field body and
  // wires its own persist-on-change. `value` is the CURRENT value (already typed). `knob` is the
  // schema entry. `field` is the wrapping .field row (for status flashes).
  // -----------------------------------------------------------------------------------------------

  // boolean → toggle button (aria-checked), persists immediately.
  function ctlBoolean(knob, value, field) {
    var on = value === true || value === "true";
    var btn = el("button", {
      type: "button", class: "toggle", role: "switch",
      "aria-checked": String(on), "aria-label": knob.path,
    }, el("span", { class: "toggle-knob" }));
    btn.addEventListener("click", function () {
      on = !(btn.getAttribute("aria-checked") === "true");
      btn.setAttribute("aria-checked", String(on));
      persist(knob.path, on, field, { immediate: true });
    });
    return btn;
  }

  // enum → native <select>, persists immediately.
  function ctlEnum(knob, value, field) {
    var opts = (knob.enum || []).map(function (o) {
      return el("option", { value: o, selected: String(o) === String(value) ? "" : null }, o);
    });
    // If the current value isn't in the enum (legacy field), surface it so we don't silently drop it.
    if (value != null && (knob.enum || []).map(String).indexOf(String(value)) === -1) {
      opts.unshift(el("option", { value: String(value), selected: "" }, String(value) + " (current)"));
    }
    var sel = el("select", { class: "select", "aria-label": knob.path }, opts);
    sel.addEventListener("change", function () {
      persist(knob.path, sel.value, field, { immediate: true });
    });
    return sel;
  }

  // string → text input, debounced persist on input.
  function ctlString(knob, value, field) {
    var input = el("input", {
      type: "text", class: "text", "aria-label": knob.path,
      value: value == null ? "" : String(value),
      placeholder: knob.default == null ? "(unset)" : String(knob.default),
    });
    input.addEventListener("input", function () {
      // Empty string → null so "clear the field" round-trips as an unset, matching the YAML default.
      var v = input.value === "" ? null : input.value;
      persist(knob.path, v, field);
    });
    return input;
  }

  // number → slider + synced number input WHEN the schema gives bounds (min & max); otherwise a plain
  // number input (a slider with no bounds is meaningless). Both halves stay in sync; both debounce.
  function ctlNumber(knob, value, field) {
    var hasBounds = knob.min != null && knob.max != null;
    var num = el("input", {
      type: "number", class: "text num", "aria-label": knob.path,
      value: value == null ? "" : String(value),
      min: knob.min != null ? String(knob.min) : null,
      max: knob.max != null ? String(knob.max) : null,
      step: numberStep(knob),
      placeholder: knob.default == null ? "(unset)" : String(knob.default),
    });
    var commit = function (raw) {
      var v = raw === "" ? null : Number(raw);
      if (v != null && Number.isNaN(v)) return; // ignore an intermediate non-number
      persist(knob.path, v, field);
    };
    if (!hasBounds) {
      num.addEventListener("input", function () { commit(num.value); });
      return num;
    }
    // If a stored (legacy) value lies outside [min,max], WIDEN the slider's bounds to include it so the
    // slider faithfully shows the stored value and a later drag won't clamp to a tighter bound than what
    // is actually stored. The number input keeps the schema's min/max so it still flags out-of-range.
    var lo = Number(knob.min), hi = Number(knob.max);
    if (value != null && typeof value === "number" && !Number.isNaN(value)) {
      if (value < lo) lo = value;
      if (value > hi) hi = value;
    }
    var range = el("input", {
      type: "range", class: "range", "aria-label": knob.path + " (slider)",
      min: String(lo), max: String(hi), step: numberStep(knob),
      value: value == null ? String(knob.min) : String(value),
    });
    range.addEventListener("input", function () { num.value = range.value; commit(range.value); });
    num.addEventListener("input", function () {
      if (num.value !== "") range.value = num.value;
      commit(num.value);
    });
    return el("div", { class: "range-row" }, [range, num]);
  }
  function numberStep(knob) {
    // A fractional default/min/max (e.g. loop_similarity 0..1) → fine step; integers → 1.
    var probe = [knob.default, knob.min, knob.max].filter(function (x) { return typeof x === "number"; });
    var fractional = probe.some(function (x) { return Math.floor(x) !== x; });
    return fractional ? "0.05" : "1";
  }

  // duration → text input (values are unit-suffixed strings like "30m", "900s"); debounced persist.
  // We don't slider durations: there's no numeric min/max in the schema and units vary (s/m), so a
  // free text box is the faithful editor. A hint shows the format.
  function ctlDuration(knob, value, field) {
    var input = el("input", {
      type: "text", class: "text dur", "aria-label": knob.path,
      value: value == null ? "" : String(value),
      placeholder: knob.default == null ? "e.g. 30m" : String(knob.default),
    });
    input.addEventListener("input", function () {
      var v = input.value === "" ? null : input.value;
      persist(knob.path, v, field);
    });
    return input;
  }

  // array → chips editor. Add via the input (Enter / blur on non-empty), remove via each chip's ×.
  // The whole array is persisted (immediately) on every add/remove so the YAML stays a clean list.
  function ctlArray(knob, value, field) {
    var items = Array.isArray(value) ? value.slice() : (value == null ? [] : [value]);
    var chips = el("div", { class: "chips" });
    var addInput = el("input", {
      type: "text", class: "text chip-add", placeholder: "add…", "aria-label": knob.path + " add item",
    });

    function commit() { persist(knob.path, items.slice(), field, { immediate: true }); }
    function renderChips() {
      clear(chips);
      items.forEach(function (item, i) {
        var x = el("button", { type: "button", class: "chip-x", title: "remove", "aria-label": "remove " + item }, "×");
        x.addEventListener("click", function () { items.splice(i, 1); renderChips(); commit(); });
        chips.appendChild(el("span", { class: "chip" }, [String(item), x]));
      });
      chips.appendChild(addInput);
    }
    function addFromInput() {
      var v = addInput.value.trim();
      if (!v) return;
      items.push(v); addInput.value = ""; renderChips(); commit(); addInput.focus();
    }
    addInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); addFromInput(); }
    });
    addInput.addEventListener("blur", addFromInput);
    renderChips();
    return chips;
  }

  // map → key/value editor. Two flavours, chosen by the knob path:
  //   • adapters (multi_agent.confer.adapters): value is a SUB-FORM object
  //       {cmd, positional_prompt?, manual_only?, args?[], brief?} — edited as a JSON textarea per
  //       entry (compact, lossless, and future-proof against new adapter fields).
  //   • everything else (quirks): value is a plain string — edited inline as a .kv-v text input.
  // Add a row with the +Add button; remove with each row's ×. The whole map persists (immediately)
  // on every structural change and on a debounce while typing a value.
  function ctlMap(knob, value, field) {
    var isAdapters = /(^|\.)adapters$/.test(knob.path);
    var map = (value && typeof value === "object" && !Array.isArray(value)) ? shallowClone(value) : {};
    var rows = el("div", { class: "kv" });

    function commit(immediate) { persist(knob.path, shallowClone(map), field, { immediate: immediate !== false }); }

    function valueControl(getKey) {
      var key = getKey(); // for build-time labels / initial value only
      if (isAdapters) {
        // Sub-form as JSON. Pretty-print the object so it's editable; parse on input (debounced).
        var ta = el("textarea", {
          class: "text kv-json", rows: "4",
          "aria-label": knob.path + "." + key + " (JSON)",
          placeholder: '{"cmd": "…", "positional_prompt": true}',
        });
        ta.value = safeStringify(map[key]);
        ta.addEventListener("input", function () {
          var k = getKey(); // current key at edit time — survives a rename without a re-render
          var parsed = tryParseJSON(ta.value);
          if (parsed.ok) {
            ta.classList.remove("invalid");
            map[k] = parsed.value;
            commit(false); // debounce while editing JSON
          } else {
            ta.classList.add("invalid");
            setStatus(field, "error", "invalid JSON for “" + k + "” — not saved");
          }
        });
        return ta;
      }
      var input = el("input", { type: "text", class: "kv-v", value: map[key] == null ? "" : String(map[key]), "aria-label": knob.path + "." + key });
      input.addEventListener("input", function () { var k = getKey(); map[k] = input.value; commit(false); });
      return input;
    }

    function makeRow(key) {
      var keyInput = el("input", { type: "text", class: "kv-k", value: key, "aria-label": knob.path + " key" });
      // lastKey is the single source of truth for this row's current key; the value control reads it
      // live via the getter so a rename rebinds its writes to the new key with no re-render.
      var lastKey = key;
      var valCtl = valueControl(function () { return lastKey; });
      var x = el("button", { type: "button", class: "chip-x kv-x", title: "remove", "aria-label": "remove " + key }, "×");
      var row = el("div", { class: "kv-row" }, [keyInput, valCtl, x]);
      // Renaming a key: move the value under the new key, drop the old. Persist on change (blur/enter).
      keyInput.addEventListener("change", function () {
        var nk = keyInput.value.trim();
        if (!nk || nk === lastKey) { keyInput.value = lastKey; return; }
        if (Object.prototype.hasOwnProperty.call(map, nk)) { keyInput.value = lastKey; return; } // no clobber
        map[nk] = map[lastKey]; delete map[lastKey]; lastKey = nk; commit(true);
      });
      x.addEventListener("click", function () { delete map[lastKey]; rows.removeChild(row); commit(true); });
      return row;
    }

    function renderRows() {
      clear(rows);
      Object.keys(map).forEach(function (key) { rows.appendChild(makeRow(key)); });
    }

    var addBtn = el("button", { type: "button", class: "btn ghost kv-add" }, isAdapters ? "+ adapter" : "+ entry");
    addBtn.addEventListener("click", function () {
      // Find a free placeholder key, seed an empty value of the right shape, render + persist.
      var base = isAdapters ? "adapter" : "key";
      var k = base, n = 1;
      while (Object.prototype.hasOwnProperty.call(map, k)) { k = base + "-" + (++n); }
      map[k] = isAdapters ? { cmd: "" } : "";
      rows.appendChild(makeRow(k));
      commit(true);
    });

    renderRows();
    return el("div", { class: "map-editor" }, [rows, addBtn]);
  }

  // -----------------------------------------------------------------------------------------------
  // Build one .field row for a knob: label + path pill + reader badge + status, then the control,
  // then the help hint. Dispatches to the right control factory by knob.type.
  // -----------------------------------------------------------------------------------------------
  function buildField(knob, value) {
    var field = el("div", { class: "field", dataset: { path: knob.path, type: knob.type } });

    var labelRow = el("div", { class: "field-head" }, [
      el("label", { class: "field-label" }, knobLabel(knob.path)),
      el("span", { class: "pill knob-path" }, knob.path),
      el("span", { class: "badge reader-badge", title: knob.reader === "bin" ? "read by a bin/CLI" : "read by an agent" }, knob.reader || ""),
      el("span", { class: "field-status", dataset: { state: "idle" } }, ""),
    ]);
    field.appendChild(labelRow);

    var control;
    switch (knob.type) {
      case "boolean": control = ctlBoolean(knob, value, field); break;
      case "enum": control = ctlEnum(knob, value, field); break;
      case "number": control = ctlNumber(knob, value, field); break;
      case "duration": control = ctlDuration(knob, value, field); break;
      case "array": control = ctlArray(knob, value, field); break;
      case "map": control = ctlMap(knob, value, field); break;
      case "string": /* falls through */
      default: control = ctlString(knob, value, field); break;
    }
    field.appendChild(el("div", { class: "field-ctl" }, control));

    if (knob.help) field.appendChild(el("p", { class: "field-hint" }, knob.help));
    return field;
  }

  // Order the groups: pinned GROUP_ORDER first, then any unknown groups alphabetically.
  function orderedGroups(groups) {
    var present = Object.keys(groups);
    var ranked = present.slice().sort(function (a, b) {
      var ia = GROUP_ORDER.indexOf(a), ib = GROUP_ORDER.indexOf(b);
      if (ia === -1 && ib === -1) return a < b ? -1 : a > b ? 1 : 0;
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
    return ranked;
  }

  // Render a set of knobs (already split BASIC vs ADVANCED) grouped by `group`. `collapsible` makes
  // each group a collapsed <details> (used for ADVANCED); BASIC groups render as plain open panels.
  function renderGroups(knobs, valueOf, collapsible) {
    var byGroup = Object.create(null);
    knobs.forEach(function (k) { (byGroup[k.group] || (byGroup[k.group] = [])).push(k); });

    var frag = document.createDocumentFragment();
    orderedGroups(byGroup).forEach(function (g) {
      var title = GROUP_TITLES[g] || humanize(g);
      var fields = byGroup[g].map(function (k) { return buildField(k, valueOf(k)); });
      var count = el("span", { class: "group-count" }, byGroup[g].length + (byGroup[g].length === 1 ? " setting" : " settings"));

      if (collapsible) {
        var details = el("details", { class: "panel group group-adv" }, [
          el("summary", { class: "group-summary" }, [el("span", { class: "group-title" }, title), count]),
          el("div", { class: "group-body" }, fields),
        ]);
        frag.appendChild(details);
      } else {
        frag.appendChild(el("section", { class: "panel group group-basic" }, [
          el("div", { class: "group-header" }, [el("span", { class: "group-title" }, title), count]),
          el("div", { class: "group-body" }, fields),
        ]));
      }
    });
    return frag;
  }

  // -----------------------------------------------------------------------------------------------
  // The tab render fn: fetch schema → fetch every knob's value → build the BASIC/ADVANCED layout.
  // -----------------------------------------------------------------------------------------------
  function render(root) {
    clear(root);
    var status = el("p", { class: "muted cfg-loading" }, "Loading configuration…");
    root.appendChild(status);

    panel.fetchJSON("/api/config/schema")
      .then(function (schema) {
        var knobs = (schema && Array.isArray(schema.knobs)) ? schema.knobs : [];
        if (!knobs.length) {
          clear(root);
          root.appendChild(el("div", { class: "panel" }, el("p", { class: "muted" }, "The config schema is empty (no knobs).")));
          return;
        }
        // Fetch current values per path in parallel; fall back to schema default if a get fails.
        var values = Object.create(null);
        var gets = knobs.map(function (k) {
          return panel.fetchJSON("/api/config/get?path=" + encodeURIComponent(k.path))
            .then(function (r) { values[k.path] = (r && "value" in r) ? r.value : k.default; })
            .catch(function () { values[k.path] = k.default; });
        });
        return Promise.all(gets).then(function () { paint(root, knobs, values); });
      })
      .catch(function (err) {
        clear(root);
        root.appendChild(el("div", { class: "panel" }, [
          el("p", { class: "field-status", dataset: { state: "error" } }, "Couldn't load the config schema."),
          el("p", { class: "muted" }, String(err && err.message ? err.message : err)),
          el("p", { class: "field-hint" }, "Is the panel server running and is panel-config.mjs built? Routes: /api/config/schema, /api/config/get, /api/config/set."),
        ]));
      });
  }

  function paint(root, knobs, values) {
    clear(root);
    injectStyleOnce();

    var valueOf = function (k) { return (k.path in values) ? values[k.path] : k.default; };
    var basic = knobs.filter(function (k) { return k.basic === true; });
    var advanced = knobs.filter(function (k) { return k.basic !== true; });

    // Intro / legend.
    root.appendChild(el("div", { class: "cfg-intro" }, [
      el("p", { class: "muted" }, [
        "Editing ", el("code", { class: "pill" }, "field.yml"),
        " live — every change saves on its own (no Save button). Comments and key order in the file are preserved.",
      ]),
    ]));

    // BASIC section.
    root.appendChild(el("div", { class: "cfg-section-head" }, [
      el("span", { class: "cfg-section-title" }, "Basic"),
      el("span", { class: "muted cfg-section-note" }, basic.length + " most-changed settings"),
    ]));
    if (basic.length) {
      root.appendChild(renderGroups(basic, valueOf, false));
    } else {
      root.appendChild(el("div", { class: "panel" }, el("p", { class: "muted" }, "No basic settings in this schema.")));
    }

    // ADVANCED section — hidden behind a toggle, collapsed groups within.
    var advWrap = el("div", { class: "cfg-advanced", hidden: "" });
    var advToggle = el("button", { type: "button", class: "btn ghost adv-toggle", "aria-expanded": "false" },
      "Show advanced (" + advanced.length + ")");
    advToggle.addEventListener("click", function () {
      var open = advWrap.hasAttribute("hidden");
      if (open) { advWrap.removeAttribute("hidden"); advToggle.textContent = "Hide advanced (" + advanced.length + ")"; advToggle.setAttribute("aria-expanded", "true"); }
      else { advWrap.setAttribute("hidden", ""); advToggle.textContent = "Show advanced (" + advanced.length + ")"; advToggle.setAttribute("aria-expanded", "false"); }
    });
    root.appendChild(el("div", { class: "cfg-section-head cfg-section-head-adv" }, [
      el("span", { class: "cfg-section-title" }, "Advanced"),
      advToggle,
    ]));
    advWrap.appendChild(renderGroups(advanced, valueOf, true));
    root.appendChild(advWrap);
  }

  // -----------------------------------------------------------------------------------------------
  // small util
  // -----------------------------------------------------------------------------------------------
  function shallowClone(o) { var c = {}; Object.keys(o).forEach(function (k) { c[k] = o[k]; }); return c; }
  function safeStringify(v) { try { return JSON.stringify(v == null ? {} : v, null, 2); } catch (e) { return "{}"; } }
  function tryParseJSON(s) {
    if (s.trim() === "") return { ok: true, value: {} };
    try { return { ok: true, value: JSON.parse(s) }; } catch (e) { return { ok: false }; }
  }

  // -----------------------------------------------------------------------------------------------
  // A small block of layout-only CSS (m2's stylesheet owns all the control vocabulary; this is just
  // the config-tab arrangement — section heads, group panels, field rows, status flash). Injected
  // once, scoped under #mount-config so it can't bleed into other tabs.
  // -----------------------------------------------------------------------------------------------
  var styleInjected = false;
  function injectStyleOnce() {
    if (styleInjected) return;
    styleInjected = true;
    var css = [
      "#mount-config .cfg-intro{margin:0 0 16px}",
      "#mount-config .cfg-section-head{display:flex;align-items:baseline;gap:12px;margin:22px 0 10px}",
      "#mount-config .cfg-section-head:first-of-type{margin-top:6px}",
      "#mount-config .cfg-section-title{font-size:13px;font-weight:700;letter-spacing:.5px;text-transform:uppercase;color:var(--traktor)}",
      "#mount-config .cfg-section-head-adv .cfg-section-title{color:var(--peasant)}",
      "#mount-config .cfg-section-note{font-size:12px}",
      "#mount-config .adv-toggle{margin-left:auto}",
      "#mount-config .group{padding:0;overflow:hidden}",
      "#mount-config .group-header,#mount-config .group-summary{display:flex;align-items:baseline;gap:10px;padding:13px 18px;border-bottom:1px solid var(--line)}",
      "#mount-config .group-summary{cursor:pointer;list-style:none;user-select:none}",
      "#mount-config .group-summary::-webkit-details-marker{display:none}",
      "#mount-config .group-summary::before{content:'\\25B8';color:var(--faint);font-size:11px;transition:.15s;display:inline-block}",
      "#mount-config details[open] .group-summary::before{transform:rotate(90deg)}",
      "#mount-config .group-adv:not([open]) .group-header,#mount-config .group-adv:not([open]) .group-summary{border-bottom:0}",
      "#mount-config .group-title{font-weight:600;font-size:14px;color:var(--ink)}",
      "#mount-config .group-count{font-size:11.5px;color:var(--faint);font-family:ui-monospace,monospace}",
      "#mount-config .group-body{padding:16px 18px;display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:18px 22px}",
      "#mount-config .field{margin:0}",
      "#mount-config .field-head{display:flex;align-items:center;flex-wrap:wrap;gap:7px;margin:0 0 7px}",
      "#mount-config .field-head .field-label{margin:0}",
      "#mount-config .knob-path{font-size:10.5px;padding:1px 6px}",
      "#mount-config .reader-badge{font-size:9.5px;text-transform:uppercase;letter-spacing:.5px;padding:2px 7px}",
      "#mount-config .field-status{margin-left:auto;font-size:11px;font-family:ui-monospace,monospace;min-height:14px;transition:.15s;opacity:0}",
      "#mount-config .field-status[data-state='saving']{color:var(--dim);opacity:1}",
      "#mount-config .field-status[data-state='saved']{color:var(--ok);opacity:1}",
      "#mount-config .field-status[data-state='error']{color:var(--warn);opacity:1}",
      "#mount-config .field-ctl{display:block}",
      "#mount-config .range-row{display:flex;align-items:center;gap:12px}",
      "#mount-config .range-row .range{flex:1 1 auto}",
      "#mount-config .range-row .num{flex:0 0 88px;width:88px;text-align:right}",
      "#mount-config input.num{width:100%}",
      "#mount-config .chips .chip-add{flex:1 1 90px;min-width:90px;width:auto;font-size:12px;padding:4px 9px}",
      "#mount-config .map-editor .kv-add{margin-top:8px;font-size:12px;padding:5px 11px}",
      "#mount-config .kv-row{align-items:start}",
      "#mount-config .kv-json{font-family:ui-monospace,monospace;font-size:12px;min-height:60px}",
      "#mount-config .kv-json.invalid{border-color:var(--warn);box-shadow:0 0 0 3px rgba(240,197,74,.14)}",
      "#mount-config .kv-x{align-self:center}",
      "@media(max-width:560px){#mount-config .group-body{grid-template-columns:1fr}}",
    ].join("\n");
    document.head.appendChild(el("style", { id: "cfg-ui-style" }, css));
  }

  // -----------------------------------------------------------------------------------------------
  // Attach to the runtime. mount() clears the placeholder and calls render(rootEl).
  // -----------------------------------------------------------------------------------------------
  panel.mount("config", render);
})();
