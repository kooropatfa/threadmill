// =================================================================================================
// confer.js — the Traktor Control Panel CONFER / REVIEW tab (milestone m7).
//
// The live confer view — the second "wow": watching Claude (the main model) discuss a design with
// invited review models (Codex, Gemini, …) and seeing a model JOIN the discussion live. I render
// confer turns as chat bubbles streamed over m1's SSE as new .jsonl lines append, surface the
// per-turn convergence + resolved/open state, detect a newly-joined participant, raise the judge
// verdict as a banner, and render the .md transcript on demand.
//
// I own EXACTLY this one served file (panel/confer.js → /confer.js). I attach to the m2 runtime and
// the m1 routes — I never touch server code.
//
//   m2 runtime I depend on (window.panel.*):
//     panel.mount('confer', fn)        register my render root (fn(rootEl) renders into the mount)
//     panel.on('confer', cb)           subscribe to live confer turns (one parsed .jsonl line each)
//     panel.fetchJSON(path)            shared fetch → parsed JSON (throws a useful Error)
//     panel.showTab('confer')          how m6 switches here; I read location.hash for the deep-link
//
//   m1 routes I consume:
//     GET /api/confer/list                → [{repo, confer_id, participants, last_turn}]
//     GET /api/confer/transcript?id=<id>  → the .md transcript text (also my backfill source)
//     SSE event 'confer'                  → {repo, file, ...turn}  (a new confer .jsonl line)
//
//   confer .jsonl turn shape (from confer.mjs — matched exactly):
//     participant: {ts, confer_id, turn, from, next, convergence(converging|stuck|diverging),
//                   resolved, unresolved[], pass, hash, attention(LOOPING|ESCALATE|CONSENSUS|
//                   NEED-USER|null)}
//     judge:       {ts, confer_id, turn, from:"judge", next:null, attention:<verdict>,
//                   verdict:<string>}
//
//   Deep-link: opened with #confer:<confer-id> (or ?confer=<id>) → auto-select that discussion.
// =================================================================================================

(function () {
  "use strict";

  if (!window.panel || typeof window.panel.mount !== "function") {
    // The runtime must be present; if it somehow isn't, fail quietly (the shell shows a placeholder).
    if (window.console && console.warn) console.warn("[confer] window.panel not ready — confer tab inert");
    return;
  }
  var panel = window.panel;

  // ---------------------------------------------------------------------------------------------
  // tiny DOM helpers
  // ---------------------------------------------------------------------------------------------
  function el(tag, attrs, kids) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === "class") node.className = attrs[k];
        else if (k === "text") node.textContent = attrs[k];
        else if (k === "html") node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === "on" && typeof attrs[k] === "function") node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] != null) node.setAttribute(k, attrs[k]);
      });
    }
    (kids || []).forEach(function (c) {
      if (c == null) return;
      node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return node;
  }
  function clear(node) { while (node && node.firstChild) node.removeChild(node.firstChild); }

  // ---------------------------------------------------------------------------------------------
  // Speaker classification. The MAIN model (Claude) reads as "you"-style on the right; every invited
  // review model is an agent on the left; the judge is its own thing (a verdict banner, never a bubble).
  // We never throw on a missing `from`.
  // ---------------------------------------------------------------------------------------------
  function roleName(from) { return (from == null ? "" : String(from)).trim(); }
  function isMain(from) {
    var r = roleName(from).toLowerCase();
    // Claude / the main model. The opener is conventionally "claude"; tolerate a couple of aliases.
    return r === "claude" || r === "main" || r === "anthropic";
  }
  function isJudge(from) { return roleName(from).toLowerCase() === "judge"; }

  // A stable, distinct accent per foreign model so two reviewers don't blur together. We cycle a
  // small palette drawn from the m2 CSS variables (peasant / sub / brain / human).
  var FOREIGN_ACCENTS = ["var(--peasant)", "var(--sub)", "var(--brain)", "var(--human)", "var(--traktor)"];
  function accentFor(state, from) {
    var key = roleName(from).toLowerCase();
    if (!(key in state.accents)) {
      state.accents[key] = FOREIGN_ACCENTS[state.accentIdx % FOREIGN_ACCENTS.length];
      state.accentIdx++;
    }
    return state.accents[key];
  }

  // ---------------------------------------------------------------------------------------------
  // Convergence chip — converging / stuck / diverging. Maps to a colour from the m2 palette without
  // ever using alarm-red for a normal "stuck"/"diverging" (those are warn/dim, per the non-red rule).
  // ---------------------------------------------------------------------------------------------
  function convergenceChip(convergence) {
    var c = (convergence == null ? "" : String(convergence)).toLowerCase();
    var color = "var(--dim)", label = c || "—";
    if (c === "converging") { color = "var(--ok)"; }
    else if (c === "stuck") { color = "var(--warn)"; }
    else if (c === "diverging") { color = "var(--traktor)"; }
    return el("span", {
      class: "badge",
      title: "convergence: " + label,
      style: "border-color:" + color + ";color:" + color,
      text: "● " + label,
    });
  }

  // resolved / open(unresolved) badge.
  function resolvedBadge(turn) {
    if (turn.resolved === true) {
      return el("span", { class: "badge", style: "border-color:var(--ok);color:var(--ok)", text: "resolved" });
    }
    var open = Array.isArray(turn.unresolved) ? turn.unresolved.filter(Boolean) : [];
    var label = open.length ? "open · " + open.length : "open";
    return el("span", {
      class: "badge",
      style: "border-color:var(--warn);color:var(--warn)",
      title: open.length ? "unresolved: " + open.join(", ") : "not yet resolved",
      text: label,
    });
  }

  // ---------------------------------------------------------------------------------------------
  // Judge verdict styling. CONSENSUS reads positive (ok-green); LOOPING/ESCALATE/NEED-USER read as
  // attention (warn/traktor) — NEVER alarm-red (the contract's non-red rule). We reuse .banner-attention.
  // ---------------------------------------------------------------------------------------------
  var VERDICTS = {
    CONSENSUS: { icon: "🤝", accent: "var(--ok)", note: "The models agree — consensus reached." },
    LOOPING: { icon: "🔁", accent: "var(--warn)", note: "Going in circles — the judge nudged a summarize-and-decide." },
    ESCALATE: { icon: "🆙", accent: "var(--traktor)", note: "No consensus — escalated for a decision." },
    "NEED-USER": { icon: "🙋", accent: "var(--traktor)", note: "The discussion needs your input." },
  };

  // ---------------------------------------------------------------------------------------------
  // Transcript backfill parser. /api/confer/list does NOT carry turns and there is no "list turns"
  // route, so to seed bubbles for an already-running confer we parse the .md transcript's END-TURN
  // blocks (the same format confer.mjs writes). Each block yields a turn object shaped like a .jsonl
  // line, so it flows through the SAME renderer as a live turn. Never throws on a malformed transcript.
  // ---------------------------------------------------------------------------------------------
  function parseTranscript(md) {
    var turns = [];
    if (!md || typeof md !== "string") return turns;
    // Strip frontmatter (--- … ---) so its colons don't confuse the body scan.
    var body = md.replace(/^---\n[\s\S]*?\n---\n?/, "");
    // Each turn: a "## <role> @ <ts> · turn <n>" heading, a meta block (convergence/resolved/
    // unresolved/pass), the prose, then an END-TURN marker. We split on the headings and read each.
    var headingRe = /^##\s+(\S+)\s+@\s+(\S+)\s+·\s+turn\s+(\d+)\s*$/gm;
    var matches = [];
    var m;
    while ((m = headingRe.exec(body)) !== null) {
      matches.push({ from: m[1], ts: m[2], turn: Number(m[3]), index: m.index, end: headingRe.lastIndex });
    }
    for (var i = 0; i < matches.length; i++) {
      var h = matches[i];
      var segEnd = (i + 1 < matches.length) ? matches[i + 1].index : body.length;
      var seg = body.slice(h.end, segEnd);
      // The meta lines sit at the top; the prose is everything between the meta and the END-TURN marker.
      var convergence = (seg.match(/^convergence:\s*(\S+)/m) || [])[1] || null;
      var resolved = /^resolved:\s*true\s*$/m.test(seg);
      var unresolvedRaw = (seg.match(/^unresolved:\s*\[(.*)\]\s*$/m) || [])[1] || "";
      var unresolved = unresolvedRaw.split(",").map(function (x) { return x.trim(); }).filter(Boolean);
      var pass = /^pass:\s*true\s*$/m.test(seg);
      // Prose = text after the last meta line, before the END-TURN comment.
      var prose = seg
        .replace(/<!--\s*END-TURN[\s\S]*?-->/g, "")
        .replace(/^convergence:.*$/m, "")
        .replace(/^resolved:.*$/m, "")
        .replace(/^unresolved:.*$/m, "")
        .replace(/^pass:.*$/m, "")
        .trim();
      turns.push({
        ts: h.ts, confer_id: null, turn: h.turn, from: h.from, next: null,
        convergence: convergence, resolved: resolved, unresolved: unresolved, pass: pass,
        attention: null, prose: prose,
      });
    }
    return turns;
  }

  // ---------------------------------------------------------------------------------------------
  // The tab. One picker + one stream surface. State is per-mount (one confer watched at a time).
  // ---------------------------------------------------------------------------------------------
  function render(root) {
    var state = {
      list: [],            // [{repo, confer_id, participants, last_turn}]
      selectedId: null,    // confer_id currently watched
      seenRoles: null,     // Set of roles already seen in the watched confer (participant-joined detection)
      lastFrom: null,      // the previous turn's `from` (participant-joined detection)
      renderedHashes: null,// Set of turn hashes already drawn (dedupe backfill vs live)
      accents: {},         // role → css colour (stable per foreign model)
      accentIdx: 0,
      emptyStream: true,   // whether the stream surface is still showing its empty state
    };

    // ---- layout ----
    var picker = el("select", { class: "select", "aria-label": "Choose a confer to watch" });
    var refreshBtn = el("button", { class: "btn ghost", title: "Re-scan active confers", text: "↻" });
    var transcriptBtn = el("button", { class: "btn", text: "pokaż pełny transcript", disabled: "" });

    var pickerRow = el("div", {
      style: "display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:0 0 6px",
    }, [
      el("span", { class: "field-label", style: "margin:0", text: "Confer / review" }),
      el("div", { style: "flex:1 1 220px;min-width:200px" }, [picker]),
      refreshBtn,
      transcriptBtn,
    ]);
    var pickerHint = el("p", { class: "field-hint", style: "margin:0 0 14px" },
      ["Watch the main model confer with invited review models — live as turns arrive."]);
    var pickerPanel = el("section", { class: "panel" }, [pickerRow, pickerHint]);

    var verdictHost = el("div", {});                       // judge verdict banner goes here
    var transcriptHost = el("div", {});                    // on-demand transcript .md
    var stream = el("div", {
      class: "panel2",
      style: "min-height:160px;max-height:62vh;overflow-y:auto;padding:14px 16px;display:flex;flex-direction:column",
      "aria-live": "polite",
    });
    var streamPanel = el("section", { class: "panel", style: "padding:14px" }, [verdictHost, transcriptHost, stream]);

    root.appendChild(pickerPanel);
    root.appendChild(streamPanel);

    // ---- empty / status helpers ----
    function showStreamMessage(title, note) {
      clear(stream);
      state.emptyStream = true;
      stream.appendChild(el("div", { class: "placeholder", style: "border:none;background:transparent" }, [
        el("p", { class: "ph-title", text: title }),
        note ? el("p", { class: "ph-note", text: note }) : null,
      ]));
    }

    // ---- speaker-change → participant-joined marker ----
    // A turn whose `from` differs from the prior turn AND is a role NOT seen before in this confer
    // means a new model JOINED the discussion. We render a visible join marker once, in Polish.
    function maybeJoinMarker(from, nextRole) {
      var r = roleName(from);
      if (!r || isJudge(from)) return; // the judge never "joins"
      var changed = state.lastFrom !== null && r !== roleName(state.lastFrom);
      var brandNew = !state.seenRoles.has(r.toLowerCase());
      if (brandNew) state.seenRoles.add(r.toLowerCase());
      // Only mark a join when this role appears for the first time AND it is a genuine speaker change
      // (or the second-or-later distinct speaker — the very first speaker is the opener, not a "join").
      if (brandNew && (changed || state.lastFrom !== null)) {
        var roleSuffix = nextRole ? "" : "";
        var color = accentFor(state, from);
        var label = "🔵 " + r + " dołączył do dyskusji" + (isMain(from) ? "" : " → review");
        var marker = el("div", {
          style: "align-self:center;margin:6px 0 10px;font-size:12px;font-family:ui-monospace,monospace;" +
            "color:" + color + ";border:1px dashed " + color + ";border-radius:999px;padding:3px 12px;" +
            "background:rgba(255,255,255,.02)",
          role: "status",
          text: label,
        });
        appendToStream(marker);
      }
    }

    function appendToStream(node) {
      if (state.emptyStream) { clear(stream); state.emptyStream = false; }
      stream.appendChild(node);
      // Keep the latest turn in view.
      stream.scrollTop = stream.scrollHeight;
    }

    // ---- judge verdict banner ----
    function showVerdict(turn) {
      var v = roleName(turn.attention).toUpperCase();
      var spec = VERDICTS[v] || { icon: "⚖️", accent: "var(--warn)", note: "Judge verdict." };
      clear(verdictHost);
      var banner = el("div", {
        class: "banner-attention",
        role: "status",
        style: "border-color:" + spec.accent,
      }, [
        el("span", { style: "font-size:18px", text: spec.icon }),
        el("span", {}, [
          el("b", { style: "color:" + spec.accent, text: "Judge: " + (turn.verdict || v || "verdict") }),
          el("span", { text: " — " + (spec.note || "") }),
        ]),
      ]);
      verdictHost.appendChild(banner);
    }

    // ---- a single turn → a chat bubble ----
    function renderTurn(turn) {
      if (!turn || typeof turn !== "object") return;

      // The judge line is not a bubble — it's a verdict banner (+ nothing in the stream).
      if (isJudge(turn.from)) {
        if (turn.attention) showVerdict(turn);
        return;
      }

      // Dedupe: a backfilled transcript turn and its later live .jsonl line can both arrive. We dedupe
      // on the structural (turn#|from|ts) signature — shared by both paths since confer.mjs writes the
      // same ts/turn/from into the .jsonl line and the .md heading — with hash as a secondary guard.
      var fallback = (turn.turn != null ? turn.turn : "?") + "|" + roleName(turn.from) + "|" + (turn.ts || "");
      if (state.renderedHashes.has(fallback) || (turn.hash && state.renderedHashes.has(turn.hash))) return;
      state.renderedHashes.add(fallback);
      if (turn.hash) state.renderedHashes.add(turn.hash);

      // participant-joined detection runs in arrival order, before the bubble.
      maybeJoinMarker(turn.from, turn.next);
      state.lastFrom = turn.from;

      var main = isMain(turn.from);
      var accent = main ? "var(--traktor)" : accentFor(state, turn.from);
      // Main model → an .ag bubble accented as the protagonist (left); review models → .ag with their
      // own accent. We lean on the m2 .bub vocabulary and tint the label + a left border for identity.
      var bub = el("div", {
        class: "bub ag",
        style: "border-left:3px solid " + accent + (main ? ";background:#23211a" : ""),
      });

      var labelText = roleName(turn.from) || "?";
      var roleTag = main ? "main" : "review";
      var label = el("div", { class: "lbl", style: "color:" + accent }, [
        el("span", { text: labelText }),
        el("span", { text: "  ·  " + roleTag }),
        (turn.turn != null ? el("span", { text: "  ·  turn " + turn.turn }) : null),
      ]);

      var meta = el("div", {
        style: "display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:5px 0 6px",
      }, [
        convergenceChip(turn.convergence),
        resolvedBadge(turn),
        (turn.pass === true ? el("span", { class: "badge", style: "border-color:var(--dim)", text: "passed" }) : null),
      ]);

      var proseText = (turn.prose != null && turn.prose !== "") ? String(turn.prose)
        : "(turn signal — open the full transcript for the prose)";
      var prose = el("div", { style: "white-space:pre-wrap;color:var(--ink)", text: proseText });

      bub.appendChild(label);
      bub.appendChild(meta);
      bub.appendChild(prose);
      appendToStream(bub);
    }

    // ---- backfill from the transcript, then mark live ----
    function backfill(conferId) {
      return panel.fetchJSON("/api/confer/transcript?id=" + encodeURIComponent(conferId)).then(function (md) {
        if (String(state.selectedId) !== String(conferId)) return; // stale: selection moved on
        // fetchJSON returns the raw .md text (non-JSON bodies pass through as a string).
        var text = typeof md === "string" ? md : (md && md.raw ? md.raw : "");
        var turns = parseTranscript(text);
        turns.forEach(function (t) { t.confer_id = conferId; renderTurn(t); });
        if (!turns.length && state.emptyStream) {
          showStreamMessage("No turns yet", "This confer has opened but no turns have been exchanged. New turns will stream in live.");
        }
      }, function () {
        if (String(state.selectedId) !== String(conferId)) return; // stale: don't clobber the active stream
        // No transcript .md yet — fine; we'll still stream live turns as they arrive.
        if (state.emptyStream) {
          showStreamMessage("Waiting for the first turn…", "No transcript on disk yet. Live turns will appear here.");
        }
      });
    }

    // ---- select a confer to watch ----
    function selectConfer(conferId) {
      state.selectedId = conferId || null;
      state.seenRoles = new Set();
      state.lastFrom = null;
      state.renderedHashes = new Set();
      state.accents = {};
      state.accentIdx = 0;
      clear(verdictHost);
      clear(transcriptHost);
      transcriptBtn.disabled = !conferId;
      if (picker.value !== (conferId || "")) picker.value = conferId || "";

      if (!conferId) {
        showStreamMessage("Pick a confer to watch", "Choose a discussion from the list above to stream its turns live.");
        return;
      }
      showStreamMessage("Loading " + conferId + "…", null);
      // If the list carried a judge verdict as the last turn, surface it immediately (then backfill bubbles).
      var entry = state.list.filter(function (e) { return e.confer_id === conferId; })[0];
      if (entry && entry.last_turn && entry.last_turn.from === "judge" && entry.last_turn.attention) {
        showVerdict({ from: "judge", attention: entry.last_turn.attention, verdict: entry.last_turn.attention });
      }
      backfill(conferId);
    }

    // ---- populate the picker from /api/confer/list ----
    function loadList(preferId) {
      return panel.fetchJSON("/api/confer/list").then(function (list) {
        state.list = Array.isArray(list) ? list : [];
        clear(picker);
        picker.appendChild(el("option", { value: "", text: state.list.length ? "— choose a confer —" : "— no active confers —" }));
        state.list.forEach(function (e) {
          var lt = e.last_turn || {};
          var bits = [];
          if (Array.isArray(e.participants) && e.participants.length) bits.push(e.participants.join(" ↔ "));
          if (lt.attention) bits.push("⚑ " + lt.attention);
          else if (lt.convergence) bits.push(lt.convergence);
          var tail = bits.length ? "  (" + bits.join(" · ") + ")" : "";
          picker.appendChild(el("option", {
            value: e.confer_id,
            text: e.confer_id + (e.repo ? " · " + e.repo : "") + tail,
          }));
        });
        // Auto-select: an explicit preferId (deep-link) if present in the list, else keep selection,
        // else if there is exactly one confer pick it, else leave on the placeholder.
        var ids = state.list.map(function (e) { return e.confer_id; });
        var target = null;
        if (preferId && ids.indexOf(preferId) !== -1) target = preferId;
        else if (state.selectedId && ids.indexOf(state.selectedId) !== -1) target = state.selectedId;
        else if (state.list.length === 1) target = state.list[0].confer_id;
        if (target) selectConfer(target);
        else if (!state.list.length) showStreamMessage("No active confers", "When a confer (cross-model review) starts, it will appear here to watch live.");
        else if (!state.selectedId) selectConfer(null);
      }, function (err) {
        clear(picker);
        picker.appendChild(el("option", { value: "", text: "— confer list unavailable —" }));
        showStreamMessage("Could not load the confer list", String(err && err.message || err));
      });
    }

    // ---- transcript on demand ----
    var transcriptOpen = false;
    transcriptBtn.addEventListener("click", function () {
      if (!state.selectedId) return;
      if (transcriptOpen) { clear(transcriptHost); transcriptOpen = false; transcriptBtn.textContent = "pokaż pełny transcript"; return; }
      transcriptBtn.textContent = "ładowanie…";
      var reqId = state.selectedId;
      panel.fetchJSON("/api/confer/transcript?id=" + encodeURIComponent(reqId)).then(function (md) {
        if (state.selectedId !== reqId) { transcriptBtn.textContent = "pokaż pełny transcript"; return; }
        var text = typeof md === "string" ? md : (md && md.raw ? md.raw : "");
        clear(transcriptHost);
        var box = el("section", { class: "panel2", style: "margin:0 0 12px" }, [
          el("div", { style: "display:flex;align-items:center;justify-content:space-between;margin:0 0 8px" }, [
            el("span", { class: "field-label", style: "margin:0", text: "Full transcript · " + reqId }),
            el("button", { class: "btn ghost", text: "ukryj", onclick: function () { clear(transcriptHost); transcriptOpen = false; transcriptBtn.textContent = "pokaż pełny transcript"; } }),
          ]),
          el("pre", {
            class: "mono",
            style: "white-space:pre-wrap;word-break:break-word;font-size:12px;color:var(--dim);margin:0;max-height:50vh;overflow:auto",
            text: text || "(empty transcript)",
          }),
        ]);
        transcriptHost.appendChild(box);
        transcriptOpen = true;
        transcriptBtn.textContent = "ukryj transcript";
      }, function (err) {
        clear(transcriptHost);
        transcriptHost.appendChild(el("p", { class: "field-hint", style: "color:var(--warn)", text: "Transcript unavailable: " + String(err && err.message || err) }));
        transcriptBtn.textContent = "pokaż pełny transcript";
      });
    });

    picker.addEventListener("change", function () { selectConfer(picker.value || null); });
    refreshBtn.addEventListener("click", function () { loadList(state.selectedId); });

    // ---- LIVE: append new turns as their .jsonl lines arrive over the single SSE ----
    // The server fans each new confer .jsonl line as a 'confer' event shaped {repo, file, ...turn}.
    // We only render lines for the confer we're watching: match on confer_id (preferred), else on the
    // file basename (<id>.jsonl), so a multi-run machine never cross-contaminates the view.
    panel.on("confer", function (turn) {
      if (!turn || typeof turn !== "object") return;
      if (!state.selectedId) return;
      var matchesId = turn.confer_id != null && String(turn.confer_id) === String(state.selectedId);
      var matchesFile = turn.file != null && String(turn.file) === state.selectedId + ".jsonl";
      if (!matchesId && !matchesFile) return;
      renderTurn(turn);
    });

    // ---- deep-link: #confer:<id> or #confer + ?confer=<id> opens a specific discussion ----
    function deepLinkId() {
      // Hash forms we accept: "#confer:wow-demo", "#confer/wow-demo", "#confer=wow-demo".
      var hash = (location.hash || "").replace(/^#/, "");
      var mHash = hash.match(/^confer[:/=](.+)$/);
      if (mHash) return decodeURIComponent(mHash[1]);
      // Query form: ?confer=<id> (works even when the hash is just "#confer" for the tab switch).
      try {
        var q = new URLSearchParams(location.search);
        if (q.get("confer")) return q.get("confer");
      } catch (e) { /* older browser — ignore */ }
      return null;
    }

    // ---- boot ----
    showStreamMessage("Loading confers…", null);
    loadList(deepLinkId());

    // Re-honour a deep-link if the hash changes while the tab is open (m6 may re-link to another confer).
    window.addEventListener("hashchange", function () {
      var id = deepLinkId();
      if (id) {
        // Refresh the list (the target may have just appeared), then select it.
        if (state.list.some(function (e) { return e.confer_id === id; })) selectConfer(id);
        else loadList(id);
      }
    });
  }

  // Attach to the runtime's confer mount.
  panel.mount("confer", render);

  // Expose the pure parser for unit-checking (the milestone's verification reads turns from a fixture).
  window.__conferParseTranscript = parseTranscript;
})();
