// =================================================================================================
// config-ui.js — the Threadmill Control Panel CONFIG TAB (milestone m5 · v2 "Command Center" reskin).
//
// A SCHEMA-DRIVEN form over the WHOLE field.yml. Nothing here is hard-coded per-knob: I fetch the
// config schema from m1's /api/config/schema, fetch the whole config in ONE /api/config/dump, read
// each knob's current value out of that dump by its dotted path, and render the right PREMIUM control
// PER TYPE. Add a knob to the schema (m3) and it appears here automatically — correct control, correct
// group, correct BASIC/ADVANCED placement, with NO change to this file.
//
// PREMIUM CONTROL MAPPING (v2 — no raw OS chrome anywhere):
//   • boolean                        → animated .toggle (glow track + knob)
//   • enum, ≤4 options               → SEGMENTED RADIO (custom glowing pill segments)
//   • enum, >4 options               → custom-styled select.select (dark, custom chevron)
//   • number with min&max (bounded)  → an SVG DIAL/KNOB (drag-to-rotate) + synced numeric readout
//   • number, unbounded              → refined number input (.text)
//   • duration                       → refined text input (.text) — unit-suffixed strings (30m/900s)
//   • string                         → refined .text input
//   • array                          → polished .chips editor
//   • map (adapters / quirks)        → polished .kv editor (adapters keeps its JSON sub-editor)
//
// TWO-LEVEL UX
//   • BASIC   — the `basic:true` knobs (the most-changed ones), shown first, grouped by `group`.
//   • ADVANCED — everything else, behind a progressive-disclosure disclosure; each group is a
//                <details> section, collapsed by default.
//
// NO SAVE BUTTON. Every control persists ON CHANGE:
//   • text / number / duration / dial / map sub-fields → debounced ~400ms after the last change,
//   • toggle / enum / dial-release / chip add-remove    → immediately,
//   each via POST /api/config/set {path,value}. On the ack we flash a subtle "saved ✓" on the
//   control's row; a failed set shows an inline error and KEEPS the user's value (never reverts).
//
// CONTRACTS I consume (resolved m1/m2/m3):
//   m2 runtime : window.panel.mount('config', renderFn) ; window.panel.fetchJSON(path, opts)
//   m1 routes  : GET  /api/config/schema      → { knobs:[{path,type,default,enum?,min?,max?,help,group,reader,basic}] }
//                GET  /api/config/dump         → the whole field.yml as one JSON object (current values)
//                GET  /api/config/get?path=<p> → { path, value }   (value already typed / JSON-parsed)
//                POST /api/config/set {path,value} → { ok, code, stdout, stderr }
//                                                   ok:true  → stdout is the JSON of the new value
//                                                   ok:false → stderr carries the reason (e.g. EPERM)
//   m2 CSS     : .text .select .range .toggle[aria-checked] .chips/.chip .kv/.kv-row/.kv-k/.kv-v
//                .field .field-label .field-hint .panel .panel2 .btn .badge .pill
//                PLUS premium .dial/.dial-track/.dial-fill/.knob-path/.dial-val/.dial-cap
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
    "notifications", "visibility", "models", "multi_agent", "timeouts", "confer", "brain", "quirks",
  ];
  // Friendly group titles (cosmetic only — anything missing falls back to a humanized key).
  var GROUP_TITLES = {
    meta: "Meta", workflow: "Workflow", project: "Project", stack: "Stack",
    database: "Database", secrets: "Secrets", notifications: "Notifications",
    multi_agent: "Multi-agent", timeouts: "Timeouts", confer: "Confer", quirks: "Quirks",
  };
  // A small per-group glyph (purely decorative; SVG-free, uses an inline mono mark in the header).
  var GROUP_ICON = {
    meta: "◈", workflow: "⤳", project: "◰", stack: "▤", database: "⛁", secrets: "🔒",
    notifications: "◐", multi_agent: "⧉", timeouts: "◷", confer: "❅", quirks: "✦",
  };

  // An enum with at most this many options renders as a segmented radio; more → a custom select.
  var SEGMENTED_MAX = 4;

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
  // SVG variant of el() — the dial is inline SVG, which needs the SVG namespace for every node.
  var SVGNS = "http://www.w3.org/2000/svg";
  function svg(tag, attrs, children) {
    var node = document.createElementNS(SVGNS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v == null) return;
        if (k === "class") node.setAttribute("class", v);
        else if (k === "text") node.textContent = v;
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
  // A compact, friendly label for an enum option value (e.g. "auto-after-local-green" → "Auto · After Local Green").
  function optionLabel(v) {
    if (v === "" || v == null) return "default";
    return String(v).replace(/[-_]/g, " ");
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
    // a brief "saved" glow on the whole field row, then a fade back to idle so it doesn't stay lit.
    if (state === "saved") {
      fieldEl.classList.add("just-saved");
      if (s._fade) clearTimeout(s._fade);
      s._fade = setTimeout(function () {
        if (s.dataset.state === "saved") { s.dataset.state = "idle"; s.textContent = ""; }
        fieldEl.classList.remove("just-saved");
      }, 1600);
    } else {
      fieldEl.classList.remove("just-saved");
    }
  }

  // -----------------------------------------------------------------------------------------------
  // Per-type control factories. Each returns the control element(s) to drop into the .field body and
  // wires its own persist-on-change. `value` is the CURRENT value (already typed). `knob` is the
  // schema entry. `field` is the wrapping .field row (for status flashes).
  // -----------------------------------------------------------------------------------------------

  // boolean → premium animated toggle (aria-checked), persists immediately. The state reads as a
  // word beside the switch so it's legible without colour alone.
  function ctlBoolean(knob, value, field) {
    var on = value === true || value === "true";
    var btn = el("button", {
      type: "button", class: "toggle", role: "switch",
      "aria-checked": String(on), "aria-label": knob.path,
    }, el("span", { class: "toggle-knob" }));
    var word = el("span", { class: "toggle-word", dataset: { on: String(on) } }, on ? "on" : "off");
    btn.addEventListener("click", function () {
      on = !(btn.getAttribute("aria-checked") === "true");
      btn.setAttribute("aria-checked", String(on));
      word.textContent = on ? "on" : "off";
      word.dataset.on = String(on);
      persist(knob.path, on, field, { immediate: true });
    });
    return el("div", { class: "toggle-wrap" }, [btn, word]);
  }

  // enum → SEGMENTED RADIO for small enums (custom glowing pill segments) OR a custom select for
  // larger ones. Both persist immediately. The segmented control is a radiogroup of buttons.
  function ctlEnum(knob, value, field) {
    var options = (knob.enum || []).slice();
    // Surface a current value that isn't in the enum (legacy field) so we never silently drop it.
    var cur = value == null ? null : String(value);
    var hasCur = cur != null && options.map(String).indexOf(cur) !== -1;
    if (cur != null && !hasCur) options.unshift(cur);

    if (options.length <= SEGMENTED_MAX) return segmentedRadio(knob, options, cur, field);
    return customSelect(knob, options, cur, value, field);
  }

  // The segmented radio control: a row of pill segments, the active one lit. Keyboard accessible
  // (arrow keys move the selection within the radiogroup).
  function segmentedRadio(knob, options, cur, field) {
    var group = el("div", { class: "segmented", role: "radiogroup", "aria-label": knob.path });
    var segs = [];
    function select(val, viaClick) {
      cur = String(val);
      segs.forEach(function (s) {
        var on = s.dataset.value === cur;
        s.setAttribute("aria-checked", String(on));
        s.tabIndex = on ? 0 : -1;
      });
      if (viaClick) persist(knob.path, val, field, { immediate: true });
    }
    options.forEach(function (opt) {
      var on = String(opt) === cur;
      var seg = el("button", {
        type: "button", class: "seg", role: "radio", dataset: { value: String(opt) },
        "aria-checked": String(on), tabindex: on ? "0" : "-1",
        title: String(opt) === "" ? "(model default)" : String(opt),
      }, optionLabel(opt));
      seg.addEventListener("click", function () { select(opt, true); });
      seg.addEventListener("keydown", function (e) {
        var i = options.indexOf(opt), n = options.length, j = i;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") j = (i + 1) % n;
        else if (e.key === "ArrowLeft" || e.key === "ArrowUp") j = (i - 1 + n) % n;
        else return;
        e.preventDefault();
        select(options[j], true);
        var target = segs[j]; if (target) target.focus();
      });
      segs.push(seg);
      group.appendChild(seg);
    });
    // Make sure exactly one segment is reachable by Tab even if `cur` matched nothing.
    if (!segs.some(function (s) { return s.getAttribute("aria-checked") === "true"; }) && segs[0]) {
      segs[0].tabIndex = 0;
    }
    return group;
  }

  // The custom-styled select (NOT a raw OS dropdown — styles.css restyles select.select to dark with
  // a custom chevron). Persists immediately on change.
  function customSelect(knob, options, cur, rawValue, field) {
    var opts = options.map(function (o) {
      return el("option", { value: String(o), selected: String(o) === cur ? "" : null }, optionLabel(o) || "(default)");
    });
    var sel = el("select", { class: "select", "aria-label": knob.path }, opts);
    sel.addEventListener("change", function () {
      persist(knob.path, sel.value, field, { immediate: true });
    });
    return el("div", { class: "select-wrap" }, sel);
  }

  // string → refined text input, debounced persist on input.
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

  // number → an SVG DIAL/KNOB when the schema gives bounds (min & max); otherwise a plain refined
  // number input (a dial with no bounds is meaningless). The dial keeps a synced numeric readout.
  function ctlNumber(knob, value, field) {
    var hasBounds = knob.min != null && knob.max != null;
    if (hasBounds) return ctlDial(knob, value, field);

    var num = el("input", {
      type: "number", class: "text num", "aria-label": knob.path,
      value: value == null ? "" : String(value),
      min: knob.min != null ? String(knob.min) : null,
      max: knob.max != null ? String(knob.max) : null,
      step: numberStep(knob),
      placeholder: knob.default == null ? "(unset)" : String(knob.default),
    });
    num.addEventListener("input", function () {
      var raw = num.value;
      var v = raw === "" ? null : Number(raw);
      if (v != null && Number.isNaN(v)) return; // ignore an intermediate non-number
      persist(knob.path, v, field);
    });
    return num;
  }

  // The DIAL — an inline-SVG knob for a bounded number. Drag (vertically OR around the dial) to turn;
  // wheel to nudge; click-drag anywhere on the dial body works. A synced numeric input shows/edits the
  // exact value. The brand-lit arc sweeps from min→value. Uses the .dial/.dial-track/.dial-fill/
  // .dial-val/.dial-cap classes from styles.css so it inherits the cockpit palette.
  function ctlDial(knob, value, field) {
    var lo = Number(knob.min), hi = Number(knob.max);
    var step = Number(numberStep(knob));
    var frac = step < 1;
    var cur = (value == null || Number.isNaN(Number(value))) ? clamp(Number(knob.default) || lo, lo, hi) : Number(value);
    cur = clamp(cur, lo, hi);

    // Geometry. A 270° sweep (the classic "gauge" gap at the bottom). R chosen so the SVG is ~104px.
    var SIZE = 104, CX = SIZE / 2, CY = SIZE / 2, R = 40, STROKE = 8;
    var START = 135, SWEEP = 270; // degrees: arc runs from 135° clockwise 270° (to 45° on the other side)
    var CIRC = 2 * Math.PI * R;
    var ARC_LEN = CIRC * (SWEEP / 360);

    // The track (full 270° arc) and the fill (min→value) share one path geometry via dasharray.
    var trackPath = svg("circle", {
      class: "dial-track", cx: CX, cy: CY, r: R, "stroke-width": STROKE,
      "stroke-dasharray": ARC_LEN + " " + CIRC, transform: "rotate(" + START + " " + CX + " " + CY + ")",
      "stroke-linecap": "round",
    });
    var fillPath = svg("circle", {
      class: "dial-fill", cx: CX, cy: CY, r: R, "stroke-width": STROKE,
      "stroke-dasharray": "0 " + CIRC, transform: "rotate(" + START + " " + CX + " " + CY + ")",
    });
    var thumb = svg("circle", { class: "dial-thumb", r: 5.5, cx: CX, cy: CY });
    var valText = svg("text", {
      class: "dial-val", x: CX, y: CY - 1, "text-anchor": "middle", "dominant-baseline": "middle",
      "font-size": frac ? "15" : "17",
    }, fmt(cur, frac));
    var capText = svg("text", {
      class: "dial-cap", x: CX, y: CY + 15, "text-anchor": "middle", "font-size": "8",
    }, lo + "–" + hi);

    var gauge = svg("svg", {
      class: "dial-svg", width: SIZE, height: SIZE, viewBox: "0 0 " + SIZE + " " + SIZE,
      role: "slider", "aria-label": knob.path, "aria-valuemin": String(lo),
      "aria-valuemax": String(hi), "aria-valuenow": String(cur), tabindex: "0",
    }, [trackPath, fillPath, thumb, valText, capText]);

    var num = el("input", {
      type: "number", class: "text num dial-num", "aria-label": knob.path + " (exact)",
      min: String(lo), max: String(hi), step: String(step), value: fmt(cur, frac),
    });

    function paint() {
      var t = (hi > lo) ? (cur - lo) / (hi - lo) : 0;
      fillPath.setAttribute("stroke-dasharray", (ARC_LEN * t) + " " + CIRC);
      // place the thumb at the value angle along the arc
      var ang = (START + SWEEP * t) * Math.PI / 180;
      thumb.setAttribute("cx", CX + R * Math.cos(ang));
      thumb.setAttribute("cy", CY + R * Math.sin(ang));
      valText.textContent = fmt(cur, frac);
      gauge.setAttribute("aria-valuenow", String(cur));
    }

    function setVal(v, persistNow) {
      v = clamp(roundStep(v, step, lo), lo, hi);
      if (v === cur && !persistNow) { paint(); return; }
      cur = v;
      num.value = fmt(cur, frac);
      paint();
      persist(knob.path, cur, field, persistNow ? { immediate: true } : undefined);
    }

    // ---- pointer interaction: map the pointer angle around the dial centre to a value -------------
    var dragging = false;
    function angleToValue(clientX, clientY) {
      var rect = gauge.getBoundingClientRect();
      var x = clientX - (rect.left + rect.width / 2);
      var y = clientY - (rect.top + rect.height / 2);
      var deg = Math.atan2(y, x) * 180 / Math.PI; // -180..180, 0 = east
      // Normalise into the arc's own frame: 0 at START, increasing clockwise.
      var rel = deg - START;
      while (rel < 0) rel += 360;
      while (rel >= 360) rel -= 360;
      // Outside the 270° sweep? Snap to whichever end is nearer (the bottom dead-zone).
      if (rel > SWEEP) { rel = (rel - SWEEP < (360 - rel)) ? SWEEP : 0; }
      var t = rel / SWEEP;
      return lo + t * (hi - lo);
    }
    function onMove(e) {
      if (!dragging) return;
      var p = e.touches ? e.touches[0] : e;
      setVal(angleToValue(p.clientX, p.clientY), false);
      e.preventDefault();
    }
    function onUp() {
      if (!dragging) return;
      dragging = false;
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onUp);
      gauge.classList.remove("dragging");
      persist(knob.path, cur, field, { immediate: true }); // commit the final value on release
    }
    function onDown(e) {
      dragging = true;
      gauge.classList.add("dragging");
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
      document.addEventListener("touchmove", onMove, { passive: false });
      document.addEventListener("touchend", onUp);
      var p = e.touches ? e.touches[0] : e;
      setVal(angleToValue(p.clientX, p.clientY), false);
      e.preventDefault();
    }
    gauge.addEventListener("mousedown", onDown);
    gauge.addEventListener("touchstart", onDown, { passive: false });

    // wheel to nudge by one step (debounced persist)
    gauge.addEventListener("wheel", function (e) {
      e.preventDefault();
      setVal(cur + (e.deltaY < 0 ? step : -step), false);
    }, { passive: false });

    // keyboard: arrows / page / home-end (debounced persist; release-style commit not needed)
    gauge.addEventListener("keydown", function (e) {
      var big = Math.max(step, (hi - lo) / 10);
      var next = cur;
      switch (e.key) {
        case "ArrowUp": case "ArrowRight": next = cur + step; break;
        case "ArrowDown": case "ArrowLeft": next = cur - step; break;
        case "PageUp": next = cur + big; break;
        case "PageDown": next = cur - big; break;
        case "Home": next = lo; break;
        case "End": next = hi; break;
        default: return;
      }
      e.preventDefault();
      setVal(next, false);
    });

    // the numeric readout edits the value too (debounced); blur/enter commits immediately.
    num.addEventListener("input", function () {
      if (num.value === "") return;
      var v = Number(num.value);
      if (Number.isNaN(v)) return;
      cur = clamp(v, lo, hi);
      paint();
      persist(knob.path, cur, field);
    });
    num.addEventListener("change", function () {
      var v = num.value === "" ? cur : Number(num.value);
      if (!Number.isNaN(v)) setVal(v, true);
    });

    paint();
    return el("div", { class: "dial-row" }, [
      el("span", { class: "dial" }, gauge),
      el("div", { class: "dial-aside" }, [num, el("span", { class: "dial-unit muted" }, frac ? "ratio" : "")]),
    ]);
  }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function roundStep(v, step, lo) {
    if (!step) return v;
    var n = Math.round((v - lo) / step) * step + lo;
    // kill float fuzz (0.30000000000000004) for fine steps
    return step < 1 ? Number(n.toFixed(4)) : n;
  }
  function fmt(v, frac) { return frac ? String(Number(v.toFixed(2))) : String(Math.round(v)); }

  function numberStep(knob) {
    // A fractional default/min/max (e.g. loop_similarity 0..1) → fine step; integers → 1.
    var probe = [knob.default, knob.min, knob.max].filter(function (x) { return typeof x === "number"; });
    var fractional = probe.some(function (x) { return Math.floor(x) !== x; });
    return fractional ? "0.05" : "1";
  }

  // duration → refined text input (values are unit-suffixed strings like "30m", "900s"); debounced.
  // We don't slider/dial durations: there's no numeric min/max in the schema and units vary (s/m), so
  // a faithful free text box is the editor. A hint shows the format.
  function ctlDuration(knob, value, field) {
    var input = el("input", {
      type: "text", class: "text dur", "aria-label": knob.path, inputmode: "text",
      value: value == null ? "" : String(value),
      placeholder: knob.default == null ? "e.g. 30m" : String(knob.default),
    });
    input.addEventListener("input", function () {
      var v = input.value === "" ? null : input.value;
      persist(knob.path, v, field);
    });
    return el("div", { class: "dur-wrap" }, [input, el("span", { class: "dur-tag mono" }, "s / m")]);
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
    addInput.addEventListener("blur", function (e) {
      if (e.relatedTarget && chips.contains(e.relatedTarget)) return;
      addFromInput();
    });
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
      if (!Object.keys(map).length) {
        rows.appendChild(el("p", { class: "kv-empty muted" }, isAdapters ? "No custom adapters." : "No notes yet."));
      }
    }

    var addBtn = el("button", { type: "button", class: "btn ghost kv-add" }, isAdapters ? "+ adapter" : "+ entry");
    addBtn.addEventListener("click", function () {
      // Find a free placeholder key, seed an empty value of the right shape, render + persist.
      var base = isAdapters ? "adapter" : "key";
      var k = base, n = 1;
      while (Object.prototype.hasOwnProperty.call(map, k)) { k = base + "-" + (++n); }
      map[k] = isAdapters ? { cmd: "" } : "";
      renderRows();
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
      el("span", { class: "badge reader-badge", dataset: { reader: knob.reader || "" }, title: knob.reader === "bin" ? "read by a bin/CLI" : "read by an agent" }, knob.reader || ""),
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
    field.appendChild(el("div", { class: "field-ctl", dataset: { type: knob.type } }, control));

    if (knob.help) field.appendChild(el("p", { class: "field-hint" }, knob.help));
    return field;
  }

  // map + dial + json fields want to span the full grid width (they're wide). Mark them so the CSS
  // grid can give them a full row.
  function isWideField(knob) {
    return knob.type === "map" || knob.type === "array";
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
      var fields = byGroup[g].map(function (k) {
        var f = buildField(k, valueOf(k));
        if (isWideField(k)) f.classList.add("field-wide");
        return f;
      });
      var n = byGroup[g].length;
      var count = el("span", { class: "group-count" }, n + (n === 1 ? " setting" : " settings"));
      var icon = el("span", { class: "group-icon", "aria-hidden": "true" }, GROUP_ICON[g] || "·");

      if (collapsible) {
        var details = el("details", { class: "panel group group-adv" }, [
          el("summary", { class: "group-summary" }, [icon, el("span", { class: "group-title" }, title), count]),
          el("div", { class: "group-body" }, fields),
        ]);
        frag.appendChild(details);
      } else {
        frag.appendChild(el("section", { class: "panel group group-basic" }, [
          el("div", { class: "group-header" }, [icon, el("span", { class: "group-title" }, title), count]),
          el("div", { class: "group-body" }, fields),
        ]));
      }
    });
    return frag;
  }

  // -----------------------------------------------------------------------------------------------
  // The tab render fn: fetch the schema AND the whole-config dump (TWO requests, in parallel) → read
  // each knob's current value out of the dump by its dotted path → build the BASIC/ADVANCED layout.
  //
  // We used to fire one GET /api/config/get?path=<knob> PER KNOB (~50 requests, each spawning
  // panel-config server-side and flooding the Network tab). Now the whole field.yml arrives in ONE
  // GET /api/config/dump and getByPath() resolves each knob locally — schema + dump = 2 requests total.
  // -----------------------------------------------------------------------------------------------
  function render(root) {
    clear(root);
    injectStyleOnce();
    var status = el("div", { class: "cfg-loading panel" }, [
      el("span", { class: "cfg-spinner", "aria-hidden": "true" }),
      el("span", { class: "muted" }, "Loading configuration…"),
    ]);
    root.appendChild(status);

    // Two requests, in parallel: the schema (knob definitions) and the whole-config dump (current
    // values). A dump failure is tolerated — we resolve it to null and every knob falls back to its
    // schema default below, so the tab still renders rather than dying on one bad request.
    Promise.all([
      panel.fetchJSON("/api/config/schema"),
      panel.fetchJSON("/api/config/dump").catch(function () { return null; }),
    ])
      .then(function (results) {
        var schema = results[0];
        var dump = results[1];
        var knobs = (schema && Array.isArray(schema.knobs)) ? schema.knobs : [];
        if (!knobs.length) {
          clear(root);
          root.appendChild(el("div", { class: "panel" }, el("p", { class: "muted" }, "The config schema is empty (no knobs).")));
          return;
        }
        // Resolve each knob's current value from the dumped config by its dotted path; fall back to
        // the schema default when the dump is absent or the path isn't present (e.g. an unset knob).
        var values = Object.create(null);
        knobs.forEach(function (k) {
          var v = getByPath(dump, k.path);
          values[k.path] = v === undefined ? k.default : v;
        });
        paint(root, knobs, values);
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
    root.appendChild(el("div", { class: "cfg-intro panel2" }, [
      el("div", { class: "cfg-intro-mark", "aria-hidden": "true" }, "⚙"),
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
  // Walk a dotted path ("multi_agent.confer.loop_window") into the dumped config object. Returns
  // undefined when any segment is missing / the parent isn't an object — the caller then falls back
  // to the schema default, exactly as the old per-knob get did on a miss.
  function getByPath(obj, path) {
    if (obj == null) return undefined;
    var segs = String(path).split(".");
    var cur = obj;
    for (var i = 0; i < segs.length; i++) {
      if (cur == null || typeof cur !== "object") return undefined;
      cur = cur[segs[i]];
    }
    return cur;
  }
  function safeStringify(v) { try { return JSON.stringify(v == null ? {} : v, null, 2); } catch (e) { return "{}"; } }
  function tryParseJSON(s) {
    if (s.trim() === "") return { ok: true, value: {} };
    try { return { ok: true, value: JSON.parse(s) }; } catch (e) { return { ok: false }; }
  }

  // -----------------------------------------------------------------------------------------------
  // Config-tab CSS. styles.css owns ALL the control vocabulary (.toggle/.select/.dial/.chips/.kv/…);
  // this block adds only config-tab arrangement + the few control-specific polish bits the premium
  // widgets here need (segmented radio, dial layout, toggle-word, saved-glow). Everything is scoped
  // under #mount-config so it can never bleed into other tabs.
  // -----------------------------------------------------------------------------------------------
  var styleInjected = false;
  function injectStyleOnce() {
    if (styleInjected) return;
    styleInjected = true;
    var css = [
      // ---- loading ----
      "#mount-config .cfg-loading{display:flex;align-items:center;gap:12px}",
      "#mount-config .cfg-spinner{width:15px;height:15px;border-radius:50%;border:2px solid var(--glass-edge);border-top-color:var(--brand);animation:cfg-spin .8s linear infinite;flex:0 0 auto}",
      "@keyframes cfg-spin{to{transform:rotate(360deg)}}",

      // ---- intro ----
      "#mount-config .cfg-intro{display:flex;align-items:center;gap:13px;margin:0 0 18px}",
      "#mount-config .cfg-intro p{margin:0;font-size:13px}",
      "#mount-config .cfg-intro-mark{font-size:18px;color:var(--brand);filter:drop-shadow(0 0 8px var(--glow-brand));flex:0 0 auto;animation:cfg-cog 14s linear infinite}",
      "@keyframes cfg-cog{to{transform:rotate(360deg)}}",

      // ---- section heads ----
      "#mount-config .cfg-section-head{display:flex;align-items:baseline;gap:12px;margin:24px 0 12px}",
      "#mount-config .cfg-section-head:first-of-type{margin-top:8px}",
      "#mount-config .cfg-section-title{font-size:12px;font-weight:600;letter-spacing:1.4px;text-transform:uppercase;color:var(--brand);font-family:var(--font-mono);position:relative;padding-left:14px}",
      "#mount-config .cfg-section-title::before{content:'';position:absolute;left:0;top:50%;transform:translateY(-50%);width:7px;height:7px;border-radius:2px;background:var(--brand);box-shadow:0 0 10px var(--glow-brand)}",
      "#mount-config .cfg-section-head-adv .cfg-section-title{color:var(--peasant)}",
      "#mount-config .cfg-section-head-adv .cfg-section-title::before{background:var(--peasant);box-shadow:0 0 10px var(--glow-peasant)}",
      "#mount-config .cfg-section-note{font-size:12px}",
      "#mount-config .adv-toggle{margin-left:auto}",

      // ---- group panels ----
      "#mount-config .group{padding:0;overflow:hidden}",
      "#mount-config .group-header,#mount-config .group-summary{display:flex;align-items:center;gap:10px;padding:13px 18px;border-bottom:1px solid var(--glass-edge);background:linear-gradient(180deg,rgba(255,255,255,.025),transparent)}",
      "#mount-config .group-summary{cursor:pointer;list-style:none;user-select:none;transition:background .18s var(--ease)}",
      "#mount-config .group-summary:hover{background:rgba(255,255,255,.04)}",
      "#mount-config .group-summary::-webkit-details-marker{display:none}",
      "#mount-config .group-summary::after{content:'\\25B8';color:var(--faint);font-size:11px;transition:transform .18s var(--ease);margin-left:auto;order:9}",
      "#mount-config details[open] .group-summary::after{transform:rotate(90deg)}",
      "#mount-config .group-adv:not([open]) .group-header,#mount-config .group-adv:not([open]) .group-summary{border-bottom:0}",
      "#mount-config .group-icon{font-size:13px;color:var(--faint);width:18px;text-align:center;flex:0 0 auto}",
      "#mount-config .group-basic .group-icon{color:var(--brand);filter:drop-shadow(0 0 5px var(--glow-brand))}",
      "#mount-config .group-title{font-weight:600;font-size:14px;color:var(--ink)}",
      "#mount-config .group-count{font-size:11px;color:var(--faint);font-family:var(--font-mono);margin-left:6px}",
      "#mount-config .group-summary .group-count{margin-left:0}",
      "#mount-config .group-body{padding:18px;display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:20px 24px}",

      // ---- field rows ----
      "#mount-config .field{margin:0;padding:14px 15px;border-radius:var(--r-sm);border:1px solid transparent;background:var(--glass-2);box-shadow:var(--inner-hi);transition:border-color .2s var(--ease),box-shadow .2s var(--ease),transform .2s var(--ease)}",
      "#mount-config .field:hover{border-color:var(--glass-edge);transform:translateY(-1px)}",
      "#mount-config .field.field-wide{grid-column:1/-1}",
      "#mount-config .field.just-saved{border-color:rgba(90,209,154,.5);box-shadow:0 0 0 1px rgba(90,209,154,.25),0 0 18px -4px var(--glow-ok),var(--inner-hi)}",
      "#mount-config .field-head{display:flex;align-items:center;flex-wrap:wrap;gap:7px;margin:0 0 11px}",
      "#mount-config .field-head .field-label{margin:0}",
      "#mount-config .knob-path{font-size:10px;padding:1px 6px;opacity:.85}",
      "#mount-config .reader-badge{font-size:9px;text-transform:uppercase;letter-spacing:.6px;padding:2px 7px}",
      "#mount-config .reader-badge[data-reader='bin']{color:var(--brain);border-color:rgba(43,182,166,.3);background:rgba(43,182,166,.08)}",
      "#mount-config .reader-badge[data-reader='agent']{color:var(--peasant);border-color:rgba(95,176,230,.28);background:rgba(95,176,230,.08)}",
      "#mount-config .field-status{margin-left:auto;font-size:11px;font-family:var(--font-mono);min-height:14px;transition:opacity .15s var(--ease);opacity:0}",
      "#mount-config .field-status[data-state='saving']{color:var(--dim);opacity:1}",
      "#mount-config .field-status[data-state='saved']{color:var(--ok);opacity:1;text-shadow:0 0 8px var(--glow-ok)}",
      "#mount-config .field-status[data-state='error']{color:var(--warn);opacity:1}",
      "#mount-config .field-ctl{display:block}",
      "#mount-config .field-hint{font-size:12px;color:var(--faint);margin:9px 0 0;line-height:1.5}",

      // ---- boolean toggle + word ----
      "#mount-config .toggle-wrap{display:inline-flex;align-items:center;gap:11px}",
      "#mount-config .toggle-word{font-family:var(--font-mono);font-size:11px;letter-spacing:.5px;text-transform:uppercase;color:var(--faint);transition:color .2s var(--ease)}",
      "#mount-config .toggle-word[data-on='true']{color:var(--ok);text-shadow:0 0 8px var(--glow-ok)}",

      // ---- segmented radio (small enums) ----
      "#mount-config .segmented{display:inline-flex;flex-wrap:wrap;gap:4px;padding:4px;border-radius:var(--r-sm);background:var(--glass-3);border:1px solid var(--glass-edge);box-shadow:var(--inner-hi);max-width:100%}",
      "#mount-config .seg{appearance:none;border:1px solid transparent;background:transparent;color:var(--dim);cursor:pointer;font-family:var(--font-ui);font-size:12.5px;font-weight:500;letter-spacing:-.1px;padding:6px 13px;border-radius:7px;text-transform:capitalize;white-space:nowrap;transition:color .18s var(--ease),background .18s var(--ease),border-color .18s var(--ease),box-shadow .18s var(--ease)}",
      "#mount-config .seg:hover{color:var(--ink);background:rgba(255,255,255,.05)}",
      "#mount-config .seg:focus-visible{outline:2px solid var(--peasant);outline-offset:2px}",
      "#mount-config .seg[aria-checked='true']{color:#1a1205;font-weight:600;background:linear-gradient(180deg,#f7b574,var(--brand));border-color:rgba(244,162,89,.7);box-shadow:0 5px 14px -6px rgba(244,162,89,.6),0 0 0 1px rgba(244,162,89,.22),inset 0 1px 0 rgba(255,255,255,.35)}",

      // ---- custom select (large enums) ----
      "#mount-config .select-wrap{display:block;max-width:340px}",

      // ---- dial / knob (bounded numbers) ----
      "#mount-config .dial-row{display:flex;align-items:center;gap:16px}",
      "#mount-config .dial{flex:0 0 auto;line-height:0}",
      "#mount-config .dial-svg{cursor:ns-resize;touch-action:none;outline:none;display:block}",
      "#mount-config .dial-svg:focus-visible{filter:drop-shadow(0 0 4px var(--glow-brand))}",
      "#mount-config .dial-svg.dragging{cursor:grabbing}",
      "#mount-config .dial-thumb{fill:#ffd9ad;stroke:#1a1205;stroke-width:1.5;filter:drop-shadow(0 0 6px rgba(244,162,89,.7))}",
      "#mount-config .dial-svg:hover .dial-thumb,#mount-config .dial-svg.dragging .dial-thumb{fill:#fff}",
      "#mount-config .dial-aside{display:flex;flex-direction:column;gap:4px;align-items:flex-start}",
      "#mount-config .dial-num{width:84px;text-align:center;font-family:var(--font-mono);font-size:14px;padding:7px 8px}",
      "#mount-config .dial-unit{font-size:10px;font-family:var(--font-mono);text-transform:uppercase;letter-spacing:.6px;padding-left:2px}",

      // ---- unbounded number ----
      "#mount-config input.num{width:140px;max-width:100%;text-align:right;font-family:var(--font-mono)}",

      // ---- duration ----
      "#mount-config .dur-wrap{display:flex;align-items:center;gap:8px;max-width:260px}",
      "#mount-config .dur-wrap .dur{flex:1 1 auto;font-family:var(--font-mono)}",
      "#mount-config .dur-tag{font-size:10px;color:var(--faint);font-family:var(--font-mono);letter-spacing:.5px;white-space:nowrap;flex:0 0 auto}",

      // ---- chips ----
      "#mount-config .chips .chip-add{flex:1 1 90px;min-width:90px;width:auto;font-size:12px;padding:5px 10px}",

      // ---- map / kv ----
      "#mount-config .map-editor .kv-add{margin-top:10px;font-size:12px;padding:6px 12px}",
      "#mount-config .kv-row{align-items:start}",
      "#mount-config .kv-json{font-family:var(--font-mono);font-size:12px;min-height:64px}",
      "#mount-config .kv-json.invalid{border-color:var(--warn);box-shadow:0 0 0 3px rgba(240,197,74,.14)}",
      "#mount-config .kv-x{align-self:center}",
      "#mount-config .kv-empty{font-size:12.5px;margin:0;padding:4px 2px}",

      // ---- responsive ----
      "@media(max-width:560px){#mount-config .group-body{grid-template-columns:1fr}#mount-config .dial-row{gap:12px}}",

      // ---- reduced motion: kill the cog/spinner spins, keep the look ----
      "@media(prefers-reduced-motion:reduce){#mount-config .cfg-intro-mark,#mount-config .cfg-spinner{animation:none!important}#mount-config .dial-fill{transition:none!important}}",
    ].join("\n");
    document.head.appendChild(el("style", { id: "cfg-ui-style" }, css));
  }

  // -----------------------------------------------------------------------------------------------
  // Attach to the runtime. mount() clears the placeholder and calls render(rootEl).
  // -----------------------------------------------------------------------------------------------
  panel.mount("config", render);
})();
