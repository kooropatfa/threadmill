// =================================================================================================
// confer.js — the Threadmill Control Panel CONFER / REVIEW tab (milestone m7).
//
// The live confer view — the second "wow": watching the host model discuss a design with invited
// review models (Claude, Codex, Gemini, …) and seeing a model JOIN the discussion live. I render
// confer turns as chat bubbles streamed over m1's SSE as new .jsonl lines append, surface the
// per-turn convergence + resolved/open state, detect a newly-joined participant, raise the judge
// verdict as a banner, and render the .md transcript on demand.
//
// Skin: the "Command Center" comms feed. A frosted glass surface where each speaker has a distinct
// accent glow (the main model — Claude — reads as the protagonist; each review model gets its own
// stable hue; the judge is a mission-control banner, never a bubble). New turns slide in. A model
// JOINING the review is a tasteful animated divider event. All scoped CSS is injected once under
// `.confer` and inherits the shared palette vars from styles.css — I never touch styles.css.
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
//     GET /api/confer/list                → [{repo, confer_id, participants, plan, review_ready, last_turn}]
//        · plan         the plan gid this confer reviews, or null (U4 decision 0402: null ⇒
//                       in-progress-no-plan, a first-class distinct state — the confer is running
//                       but no plan links back yet).
//        · review_ready panel-COMPUTED boolean (U4 decision 0401: single source of truth so the
//                       badge can't lie). TRUE iff a plan links back AND consensus was reached.
//                       I render the "ready to review" badge ONLY when this is true — never
//                       recompute or second-guess it client-side.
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
  // Scoped "Command Center" stylesheet. Injected ONCE, scoped under `.confer`, inheriting every
  // palette + glow + glass var from styles.css (--brand / --ok / --warn / --glass-* / --glow-* /
  // --ease-out …). I add nothing to styles.css; this lives entirely in my one owned file. Motion is
  // gated behind prefers-reduced-motion to honour the shared contract.
  // ---------------------------------------------------------------------------------------------
  var STYLE_ID = "confer-skin";
  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var css = [
      /* the tab shell — a comms console column */
      ".confer{display:flex;flex-direction:column;gap:14px}",

      /* ---- the picker as a refined control bar ------------------------------------------------ */
      ".confer .cc-console{display:flex;flex-direction:column;gap:12px}",
      ".confer .cc-pickrow{display:flex;gap:10px;align-items:center;flex-wrap:wrap}",
      ".confer .cc-eyebrow{display:inline-flex;align-items:center;gap:8px;margin:0;flex:0 0 auto}",
      ".confer .cc-eyebrow .cc-live{width:8px;height:8px;border-radius:50%;background:var(--brain);flex:0 0 auto;" +
        "box-shadow:0 0 10px var(--glow-brain),0 0 0 3px rgba(43,182,166,.16);animation:cc-breathe 2.6s ease-in-out infinite}",
      ".confer .cc-eyebrow b{font-family:var(--font-mono);font-size:11px;letter-spacing:.6px;text-transform:uppercase;color:var(--dim)}",
      ".confer .cc-pickwrap{flex:1 1 240px;min-width:200px}",

      /* ---- the comms feed surface ------------------------------------------------------------ */
      ".confer .cc-feed{position:relative;min-height:170px;max-height:62vh;overflow-y:auto;" +
        "display:flex;flex-direction:column;padding:16px 18px;gap:2px;border-radius:14px;" +
        "background:linear-gradient(180deg,rgba(12,15,21,.55),rgba(14,17,24,.40));" +
        "border:1px solid var(--glass-edge);box-shadow:var(--inner-hi);" +
        "-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}",
      /* a faint scanline strip at the top edge — the console readout feel */
      ".confer .cc-feed::before{content:'';position:sticky;top:0;left:0;display:block;height:1px;margin:0 -18px 8px;flex:0 0 auto;" +
        "background:linear-gradient(90deg,transparent,rgba(244,162,89,.4),rgba(43,182,166,.3),transparent)}",

      /* ---- a turn = a frosted comms bubble with per-speaker accent glow ----------------------- */
      ".confer .cc-turn{position:relative;max-width:88%;margin:0 0 12px;padding:11px 14px 12px;border-radius:14px;" +
        "background:var(--glass-2);border:1px solid var(--glass-edge);" +
        "border-left:3px solid var(--cc-accent,var(--peasant));" +
        "box-shadow:var(--shadow-sm),var(--inner-hi),inset 1px 0 0 -1px var(--cc-accent,var(--peasant));" +
        "-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}",
      /* the accent glow halo bleeding from the speaker's edge */
      ".confer .cc-turn::before{content:'';position:absolute;left:-1px;top:8px;bottom:8px;width:3px;border-radius:3px;" +
        "background:var(--cc-accent,var(--peasant));box-shadow:0 0 14px 1px var(--cc-glow,rgba(95,176,230,.4));opacity:.9}",
      /* the MAIN model (Claude) — protagonist: aligned left-leading, a warmer lit field */
      ".confer .cc-turn.cc-main{margin-right:auto;" +
        "background:linear-gradient(180deg,rgba(40,33,22,.62),rgba(28,24,18,.5))}",
      /* review models — their own accent, sit slightly inset to the right of the protagonist */
      ".confer .cc-turn.cc-review{margin-left:26px;margin-right:auto}",

      ".confer .cc-lbl{display:flex;align-items:center;gap:8px;font-family:var(--font-mono);font-size:10.5px;" +
        "letter-spacing:.3px;margin:0 0 6px}",
      ".confer .cc-lbl .cc-name{color:var(--cc-accent,var(--peasant));font-weight:500;" +
        "text-shadow:0 0 12px var(--cc-glow,rgba(95,176,230,.4))}",
      ".confer .cc-lbl .cc-role{color:var(--faint);text-transform:uppercase;letter-spacing:.6px;font-size:9px;" +
        "border:1px solid var(--glass-edge);border-radius:999px;padding:1px 7px}",
      ".confer .cc-lbl.cc-role-main .cc-role{color:var(--brand);border-color:rgba(244,162,89,.4)}",
      ".confer .cc-lbl .cc-turnno{color:var(--faint);margin-left:auto;font-size:9.5px}",

      ".confer .cc-meta{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:0 0 7px}",
      ".confer .cc-prose{white-space:pre-wrap;color:var(--ink);font-size:13.5px;line-height:1.55}",
      ".confer .cc-prose.cc-quiet{color:var(--faint);font-style:italic}",

      /* convergence chip — a glowing pill keyed by its --cc-accent */
      ".confer .cc-chip{display:inline-flex;align-items:center;gap:5px;font-family:var(--font-mono);font-size:10.5px;" +
        "letter-spacing:.3px;padding:2px 10px 2px 9px;border-radius:999px;color:var(--cc-accent,var(--dim));" +
        "border:1px solid var(--cc-accent,var(--glass-edge));background:rgba(255,255,255,.02);" +
        "box-shadow:0 0 10px -2px var(--cc-glow,transparent),var(--inner-hi)}",
      ".confer .cc-chip .cc-pulse{width:6px;height:6px;border-radius:50%;background:var(--cc-accent,var(--dim));" +
        "box-shadow:0 0 8px var(--cc-glow,transparent)}",
      ".confer .cc-chip.cc-converging .cc-pulse{animation:cc-breathe 2.2s ease-in-out infinite}",

      /* ---- a model JOINING the review = an animated mission-control divider ------------------- */
      ".confer .cc-join{align-self:stretch;display:flex;align-items:center;gap:10px;margin:6px 2px 12px;" +
        "font-family:var(--font-mono);font-size:11px;letter-spacing:.3px;color:var(--cc-accent,var(--ok));" +
        "animation:cc-join-in .55s var(--ease-out) both}",
      ".confer .cc-join .cc-jline{flex:1 1 auto;height:1px;border-radius:1px;" +
        "background:linear-gradient(90deg,transparent,var(--cc-accent,var(--ok)),transparent);" +
        "box-shadow:0 0 8px -1px var(--cc-glow,transparent)}",
      ".confer .cc-join .cc-jtag{flex:0 0 auto;display:inline-flex;align-items:center;gap:7px;padding:3px 13px;" +
        "border-radius:999px;border:1px solid var(--cc-accent,var(--ok));background:rgba(255,255,255,.025);" +
        "color:var(--cc-accent,var(--ok));box-shadow:0 0 16px -4px var(--cc-glow,transparent),var(--inner-hi)}",
      ".confer .cc-join .cc-jcaret{animation:cc-caret 1.4s ease-in-out infinite}",
      ".confer .cc-join .cc-jdot{width:7px;height:7px;border-radius:50%;background:var(--cc-accent,var(--ok));" +
        "box-shadow:0 0 10px var(--cc-glow,transparent);animation:cc-breathe 2s ease-in-out infinite}",

      /* the judge verdict reuses .banner-attention but gets a verdict accent + entry */
      ".confer .cc-verdict{animation:cc-turn-in .45s var(--ease-out) both}",
      ".confer .cc-verdict .cc-vicon{font-size:18px;line-height:1;filter:drop-shadow(0 0 10px var(--cc-glow,transparent))}",

      /* ---- the selected-confer status strip (U4): plan link + review-ready gate ---------------- */
      /* A thin readout row above the feed for the watched confer: which plan it reviews (or the
         distinct in-progress-no-plan state), and a "ready to review" badge ONLY on review_ready. */
      ".confer .cc-status{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 12px;" +
        "padding:8px 12px;border-radius:12px;background:var(--glass-2);border:1px solid var(--glass-edge);" +
        "box-shadow:var(--inner-hi);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}",
      ".confer .cc-status .cc-slabel{font-family:var(--font-mono);font-size:10px;letter-spacing:.6px;" +
        "text-transform:uppercase;color:var(--faint)}",
      /* the plan link — a mono pill that reads as a concrete artifact reference */
      ".confer .cc-planlink{display:inline-flex;align-items:center;gap:6px;font-family:var(--font-mono);" +
        "font-size:11.5px;color:var(--brain);text-decoration:none;padding:2px 10px;border-radius:999px;" +
        "border:1px solid rgba(43,182,166,.4);background:rgba(43,182,166,.06);" +
        "text-shadow:0 0 10px var(--glow-brain)}",
      ".confer .cc-planlink:hover{border-color:var(--brain);background:rgba(43,182,166,.12)}",
      /* the distinct in-progress-no-plan state — dim, quiet, NOT an error (no red) */
      ".confer .cc-noplan{display:inline-flex;align-items:center;gap:7px;font-family:var(--font-mono);" +
        "font-size:11px;color:var(--faint);padding:2px 10px;border-radius:999px;" +
        "border:1px dashed var(--glass-edge);background:rgba(255,255,255,.015)}",
      ".confer .cc-noplan .cc-npdot{width:6px;height:6px;border-radius:50%;background:var(--dim);" +
        "box-shadow:0 0 8px rgba(255,255,255,.12);animation:cc-breathe 2.6s ease-in-out infinite}",
      /* the "ready to review" badge — ok-green, glowing; rendered ONLY when review_ready is true */
      ".confer .cc-ready{display:inline-flex;align-items:center;gap:6px;margin-left:auto;" +
        "font-family:var(--font-mono);font-size:10.5px;letter-spacing:.4px;padding:3px 12px;" +
        "border-radius:999px;color:var(--ok);border:1px solid var(--ok);background:rgba(46,204,113,.06);" +
        "box-shadow:0 0 16px -4px var(--glow-ok),var(--inner-hi);animation:cc-turn-in .42s var(--ease-out) both}",
      ".confer .cc-ready .cc-rdot{width:7px;height:7px;border-radius:50%;background:var(--ok);" +
        "box-shadow:0 0 10px var(--glow-ok);animation:cc-breathe 2.2s ease-in-out infinite}",

      /* transcript drawer header */
      ".confer .cc-tx-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 8px}",
      ".confer .cc-tx{white-space:pre-wrap;word-break:break-word;font-family:var(--font-mono);font-size:12px;" +
        "color:var(--dim);margin:0;max-height:50vh;overflow:auto;line-height:1.55}",

      /* smooth entry on every freshly appended node */
      ".confer .cc-enter{animation:cc-turn-in .42s var(--ease-out) both}",

      /* keyframes — local, prefixed so they never collide with styles.css */
      "@keyframes cc-turn-in{from{opacity:0;transform:translateY(9px) scale(.985);filter:blur(2px)}" +
        "to{opacity:1;transform:none;filter:none}}",
      "@keyframes cc-join-in{from{opacity:0;transform:translateY(6px) scaleX(.7)}to{opacity:1;transform:none}}",
      "@keyframes cc-breathe{0%,100%{opacity:1}50%{opacity:.5}}",
      "@keyframes cc-caret{0%,100%{opacity:.35;transform:translateX(0)}50%{opacity:1;transform:translateX(2px)}}",

      /* honour reduced motion — keep the full look, drop the movement */
      "@media(prefers-reduced-motion:reduce){.confer .cc-enter,.confer .cc-turn-in,.confer .cc-join," +
        ".confer .cc-verdict,.confer .cc-eyebrow .cc-live,.confer .cc-chip .cc-pulse,.confer .cc-jcaret," +
        ".confer .cc-jdot,.confer .cc-ready,.confer .cc-ready .cc-rdot,.confer .cc-noplan .cc-npdot{animation:none!important}}",
    ].join("\n");
    document.head.appendChild(el("style", { id: STYLE_ID, type: "text/css", text: css }));
  }

  // ---------------------------------------------------------------------------------------------
  // Speaker classification. The MAIN model (Claude) reads as the protagonist; every invited review
  // model is its own accented voice; the judge is its own thing (a verdict banner, never a bubble).
  // We never throw on a missing `from`.
  // ---------------------------------------------------------------------------------------------
  function roleName(from) { return (from == null ? "" : String(from)).trim(); }
  function isMain(from, mainRole) {
    var r = roleName(from).toLowerCase();
    var configured = roleName(mainRole).toLowerCase();
    // Participant zero is the opener/host and therefore the main model. Keep the old aliases only
    // as a graceful fallback for old API entries which did not expose participants.
    if (configured) return r === configured;
    return r === "claude" || r === "main" || r === "anthropic";
  }
  function isJudge(from) { return roleName(from).toLowerCase() === "judge"; }

  // A stable, distinct accent per foreign model so two reviewers don't blur together. Each entry pairs
  // the CSS palette var with its matching glow rgba (both already defined in styles.css) so the bubble
  // border, the label text-shadow, and the chip halo all light up in one coherent hue. We cycle a
  // small palette; the MAIN model is reserved its own brand accent (handled in renderTurn).
  var FOREIGN_ACCENTS = [
    { accent: "var(--peasant)", glow: "var(--glow-peasant)" },
    { accent: "var(--sub)",     glow: "rgba(139,127,214,.32)" },
    { accent: "var(--brain)",   glow: "var(--glow-brain)" },
    { accent: "var(--human)",   glow: "var(--glow-human)" },
    { accent: "var(--ok)",      glow: "var(--glow-ok)" },
  ];
  var MAIN_ACCENT = { accent: "var(--brand)", glow: "var(--glow-brand)" };
  function accentFor(state, from) {
    if (isMain(from, state.mainRole)) return MAIN_ACCENT;
    var key = roleName(from).toLowerCase();
    if (!(key in state.accents)) {
      state.accents[key] = FOREIGN_ACCENTS[state.accentIdx % FOREIGN_ACCENTS.length];
      state.accentIdx++;
    }
    return state.accents[key];
  }
  // Apply an accent pair onto an element's local CSS vars so the whole skin keys off it.
  function paintAccent(node, pair) {
    node.style.setProperty("--cc-accent", pair.accent);
    node.style.setProperty("--cc-glow", pair.glow);
    return node;
  }

  // ---------------------------------------------------------------------------------------------
  // Convergence chip — converging / stuck / diverging. A glowing pill keyed by an accent pair from
  // the m2 palette, NEVER alarm-red for a normal "stuck"/"diverging" (those are warn/dim/brand,
  // per the non-red rule).
  // ---------------------------------------------------------------------------------------------
  function convergenceChip(convergence) {
    var c = (convergence == null ? "" : String(convergence)).toLowerCase();
    var pair = { accent: "var(--dim)", glow: "transparent" }, label = c || "—", cls = "";
    if (c === "converging") { pair = { accent: "var(--ok)", glow: "var(--glow-ok)" }; cls = " cc-converging"; }
    else if (c === "stuck") { pair = { accent: "var(--warn)", glow: "var(--glow-warn)" }; }
    else if (c === "diverging") { pair = { accent: "var(--brand)", glow: "var(--glow-brand)" }; }
    var chip = el("span", { class: "cc-chip" + cls, title: "convergence: " + label }, [
      el("span", { class: "cc-pulse" }),
      el("span", { text: label }),
    ]);
    return paintAccent(chip, pair);
  }

  // resolved / open(unresolved) badge — a glowing pill in the same chip idiom.
  function resolvedBadge(turn) {
    if (turn.resolved === true) {
      return paintAccent(el("span", { class: "cc-chip", title: "resolved" }, [el("span", { text: "resolved" })]),
        { accent: "var(--ok)", glow: "var(--glow-ok)" });
    }
    var open = Array.isArray(turn.unresolved) ? turn.unresolved.filter(Boolean) : [];
    var label = open.length ? "open · " + open.length : "open";
    return paintAccent(el("span", {
      class: "cc-chip",
      title: open.length ? "unresolved: " + open.join(", ") : "not yet resolved",
    }, [el("span", { text: label })]), { accent: "var(--warn)", glow: "var(--glow-warn)" });
  }

  // ---------------------------------------------------------------------------------------------
  // Judge verdict styling. CONSENSUS reads positive (ok-green); LOOPING/ESCALATE/NEED-USER read as
  // attention (warn/brand) — NEVER alarm-red (the contract's non-red rule). We reuse .banner-attention.
  // ---------------------------------------------------------------------------------------------
  var VERDICTS = {
    CONSENSUS: { icon: "🤝", accent: "var(--ok)", glow: "var(--glow-ok)", note: "The models agree — consensus reached." },
    LOOPING: { icon: "🔁", accent: "var(--warn)", glow: "var(--glow-warn)", note: "Going in circles — the judge nudged a summarize-and-decide." },
    ESCALATE: { icon: "🆙", accent: "var(--brand)", glow: "var(--glow-brand)", note: "No consensus — escalated for a decision." },
    "NEED-USER": { icon: "🙋", accent: "var(--brand)", glow: "var(--glow-brand)", note: "The discussion needs your input." },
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
      // The END-TURN marker carries the canonical turn `hash` (confer.mjs writes it into both the
      // marker and the reconciled .jsonl line). Extract it so renderTurn's hash guard covers backfilled
      // turns — otherwise a `--reconcile` line with a FRESH ts (but the SAME hash) dodges the structural
      // (turn#|from|ts) key and renders a duplicate bubble.
      var hashM = seg.match(/<!--\s*END-TURN\b[^>]*\bhash=(\S+)/);
      var hash = hashM ? hashM[1] : null;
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
        attention: null, prose: prose, hash: hash,
      });
    }
    return turns;
  }

  // ---------------------------------------------------------------------------------------------
  // The tab. One picker + one comms feed. State is per-mount (one confer watched at a time).
  // ---------------------------------------------------------------------------------------------
  function render(root) {
    injectStyle();
    var scope = el("div", { class: "confer" });
    root.appendChild(scope);

    var state = {
      list: [],            // [{repo, confer_id, participants, plan, review_ready, last_turn}]
      selectedId: null,    // confer_id currently watched
      mainRole: null,      // participant zero: the current host, not hard-coded to Claude
      seenRoles: null,     // Set of roles already seen in the watched confer (participant-joined detection)
      lastFrom: null,      // the previous turn's `from` (participant-joined detection)
      renderedHashes: null,// Set of turn hashes already drawn (dedupe backfill vs live)
      accents: {},         // role → {accent,glow} (stable per foreign model)
      accentIdx: 0,
      emptyStream: true,   // whether the feed is still showing its empty state
    };

    // ---- layout ----
    var picker = el("select", { class: "select", "aria-label": "Choose a confer to watch" });
    var refreshBtn = el("button", { class: "btn ghost", title: "Re-scan active confers", text: "↻" });
    var transcriptBtn = el("button", { class: "btn", text: "Show full transcript", disabled: "" });

    var pickerRow = el("div", { class: "cc-pickrow" }, [
      el("span", { class: "cc-eyebrow" }, [
        el("span", { class: "cc-live", "aria-hidden": "true" }),
        el("b", { text: "Confer / review" }),
      ]),
      el("div", { class: "cc-pickwrap" }, [picker]),
      refreshBtn,
      transcriptBtn,
    ]);
    var pickerHint = el("p", { class: "field-hint", style: "margin:0" },
      ["Watch the main model confer with invited review models — live as turns arrive."]);
    var pickerPanel = el("section", { class: "panel" }, [
      el("div", { class: "cc-console" }, [pickerRow, pickerHint]),
    ]);

    var statusHost = el("div", {});                        // U4: plan link + review-ready status strip
    var verdictHost = el("div", {});                       // judge verdict banner goes here
    var transcriptHost = el("div", {});                    // on-demand transcript .md
    var stream = el("div", { class: "cc-feed", "aria-live": "polite" });
    var streamPanel = el("section", { class: "panel", style: "padding:16px" }, [statusHost, verdictHost, transcriptHost, stream]);

    scope.appendChild(pickerPanel);
    scope.appendChild(streamPanel);

    // ---- empty / status helpers ----
    // A frosted, dim placeholder filler in the feed. `extra` (optional) appends more nodes BELOW the
    // note — used to teach the user how to start a confer (a mono command `.pill` + a closing line).
    // The (title, note) signature is preserved for the plain status messages (loading / picking / …).
    function showStreamMessage(title, note, extra) {
      clear(stream);
      state.emptyStream = true;
      var kids = [
        el("p", { class: "ph-title", text: title }),
        note ? el("p", { class: "ph-note", text: note }) : null,
      ];
      (extra || []).forEach(function (n) { if (n) kids.push(n); });
      stream.appendChild(el("div", { class: "placeholder", style: "border:none;background:transparent;margin:auto 0" }, kids));
    }

    // The "here's how to start a cross-model review" teaching block, shared by the no-confers state
    // and the open-but-silent state. A mono command chip (the `.pill` idiom other tabs use for a
    // copy-this command) + a dim closing line that promises live streaming once turns start.
    function howToStartNodes(closingNote) {
      return [
        el("span", { class: "pill", text: "/threadmill-confer --subject <plan> --with <foreign-cli>" }),
        el("p", { class: "ph-note", style: "margin-top:10px", text: closingNote }),
      ];
    }

    // ---- speaker-change → participant-joined marker ----
    // A turn whose `from` differs from the prior turn AND is a role NOT seen before in this confer
    // means a new model JOINED the discussion. We render a visible, animated join divider once,
    // keyed to that model's own accent so the event lights up in its colour.
    function maybeJoinMarker(from, nextRole) {
      var r = roleName(from);
      if (!r || isJudge(from)) return; // the judge never "joins"
      var changed = state.lastFrom !== null && r !== roleName(state.lastFrom);
      var brandNew = !state.seenRoles.has(r.toLowerCase());
      if (brandNew) state.seenRoles.add(r.toLowerCase());
      // Only mark a join when this role appears for the first time AND it is a genuine speaker change
      // (or the second-or-later distinct speaker — the very first speaker is the opener, not a "join").
      if (brandNew && (changed || state.lastFrom !== null)) {
        var pair = accentFor(state, from);
        var label = r + " joined the discussion" + (isMain(from, state.mainRole) ? "" : " → review");
        var join = el("div", { class: "cc-join", role: "status" }, [
          el("span", { class: "cc-jline", "aria-hidden": "true" }),
          el("span", { class: "cc-jtag" }, [
            el("span", { class: "cc-jdot", "aria-hidden": "true" }),
            el("span", { class: "cc-jcaret", "aria-hidden": "true", text: "▸" }),
            el("span", { text: label }),
          ]),
          el("span", { class: "cc-jline", "aria-hidden": "true" }),
        ]);
        paintAccent(join, pair);
        appendToStream(join);
      }
    }

    function appendToStream(node) {
      if (state.emptyStream) { clear(stream); state.emptyStream = false; }
      if (node.classList) node.classList.add("cc-enter"); // smooth entry on every new node
      stream.appendChild(node);
      // Keep the latest turn in view.
      stream.scrollTop = stream.scrollHeight;
    }

    // ---- U4: the plan link + review-ready status strip for the watched confer ----
    // Reads the /api/confer/list entry for the selected confer and renders, above the feed:
    //   · the plan it reviews as a deep-link (→ #plan)  — OR the distinct in-progress-no-plan state
    //     when `plan` is null (decision 0402: absence of a plan is a first-class visual state).
    //   · a "ready to review" badge ONLY when `review_ready` is true. The flag is panel-COMPUTED
    //     (decision 0401 — plan-links-back AND consensus); the client TRUSTS it and never re-derives
    //     it, so the badge cannot lie or drift from the server's single source of truth.
    function showStatusStrip(entry) {
      clear(statusHost);
      if (!entry) return;
      var kids = [el("span", { class: "cc-slabel", text: "plan" })];
      if (entry.plan) {
        // A concrete plan back-link. Deep-link to the plan tab's anchor for that plan id; harmless
        // if that tab ignores the hash — it still reads as the reviewed artifact.
        kids.push(el("a", {
          class: "cc-planlink",
          href: "#plan:" + encodeURIComponent(entry.plan),
          title: "This confer reviews plan " + entry.plan,
          text: entry.plan,
        }));
      } else {
        // No plan links back yet — in-progress-no-plan. Distinct, quiet, NOT an error.
        kids.push(el("span", { class: "cc-noplan", title: "No plan links back to this confer yet — the review is in progress." }, [
          el("span", { class: "cc-npdot", "aria-hidden": "true" }),
          el("span", { text: "in progress — no plan yet" }),
        ]));
      }
      // The badge — gated STRICTLY on the server-computed review_ready. Never inferred client-side.
      if (entry.review_ready === true) {
        kids.push(el("span", { class: "cc-ready", role: "status", title: "A plan links back to this confer AND consensus was reached — ready to review." }, [
          el("span", { class: "cc-rdot", "aria-hidden": "true" }),
          el("span", { text: "ready to review" }),
        ]));
      }
      statusHost.appendChild(el("div", { class: "cc-status" }, kids));
    }

    // ---- judge verdict banner ----
    function showVerdict(turn) {
      var v = roleName(turn.attention).toUpperCase();
      var spec = VERDICTS[v] || { icon: "⚖️", accent: "var(--warn)", glow: "var(--glow-warn)", note: "Judge verdict." };
      clear(verdictHost);
      var banner = el("div", {
        class: "banner-attention cc-verdict",
        role: "status",
        style: "border-color:" + spec.accent,
      }, [
        el("span", { class: "cc-vicon", text: spec.icon }),
        el("span", {}, [
          el("b", { style: "color:" + spec.accent, text: "Judge: " + (turn.verdict || v || "verdict") }),
          el("span", { text: " — " + (spec.note || "") }),
        ]),
      ]);
      banner.style.setProperty("--cc-glow", spec.glow);
      verdictHost.appendChild(banner);
    }

    // ---- a single turn → a comms bubble ----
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

      var main = isMain(turn.from, state.mainRole);
      var pair = accentFor(state, turn.from);
      // Main model → the protagonist bubble (warmer field, brand accent); review models → their own
      // accent, inset to read as the invited voice. The whole skin keys off the bubble's --cc-accent.
      var bub = paintAccent(el("div", { class: "cc-turn " + (main ? "cc-main" : "cc-review") }), pair);

      var labelText = roleName(turn.from) || "?";
      var roleTag = main ? "main" : "review";
      var label = el("div", { class: "cc-lbl" + (main ? " cc-role-main" : "") }, [
        el("span", { class: "cc-name", text: labelText }),
        el("span", { class: "cc-role", text: roleTag }),
        (turn.turn != null ? el("span", { class: "cc-turnno", text: "turn " + turn.turn }) : null),
      ]);

      var meta = el("div", { class: "cc-meta" }, [
        convergenceChip(turn.convergence),
        resolvedBadge(turn),
        (turn.pass === true
          ? paintAccent(el("span", { class: "cc-chip", title: "passed" }, [el("span", { text: "passed" })]),
              { accent: "var(--dim)", glow: "transparent" })
          : null),
      ]);

      var hasProse = (turn.prose != null && turn.prose !== "");
      var proseText = hasProse ? String(turn.prose)
        : "(turn signal — open the full transcript for the prose)";
      var prose = el("div", { class: "cc-prose" + (hasProse ? "" : " cc-quiet"), text: proseText });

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
          // The confer exists and is open, but no model has spoken yet. This is NOT a failure — there
          // simply is no discussion to show. Say so honestly and point at how a discussion gets going.
          showStreamMessage(
            "Confer open — but still quiet",
            "This confer is open, but no model has spoken yet — the discussion will appear here live " +
              "as the models start exchanging turns (run /threadmill-confer).",
            [el("span", { class: "pill", text: "/threadmill-confer --subject <plan> --with <foreign-cli>" })]
          );
        }
      }, function () {
        if (String(state.selectedId) !== String(conferId)) return; // stale: don't clobber the active stream
        // No transcript .md yet — fine; we'll still stream live turns as they arrive. Same honest framing:
        // the confer is open but silent, so teach rather than just "waiting".
        if (state.emptyStream) {
          showStreamMessage(
            "Confer open — but still quiet",
            "This confer is open, but no model has spoken yet — the discussion will appear here live " +
              "as the models start exchanging turns (run /threadmill-confer).",
            [el("span", { class: "pill", text: "/threadmill-confer --subject <plan> --with <foreign-cli>" })]
          );
        }
      });
    }

    // ---- select a confer to watch ----
    function selectConfer(conferId) {
      var entry = state.list.filter(function (e) { return e.confer_id === conferId; })[0];
      state.selectedId = conferId || null;
      state.mainRole = entry && Array.isArray(entry.participants) ? (entry.participants[0] || null) : null;
      state.seenRoles = new Set();
      state.lastFrom = null;
      state.renderedHashes = new Set();
      state.accents = {};
      state.accentIdx = 0;
      clear(statusHost);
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
      // U4: render the plan link + review-ready gate for this confer (from its list entry).
      showStatusStrip(entry);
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
          // U4: reflect the plan-gate in the option so the distinction reads in the dropdown too —
          // the ready badge (server-computed) wins; otherwise mark in-progress-no-plan vs a plan link.
          if (e.review_ready === true) bits.push("✓ ready to review");
          else if (e.plan) bits.push("plan " + e.plan);
          else bits.push("in progress — no plan");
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
        else if (!state.list.length) {
          // No confers anywhere — teach what this tab is and exactly how to start one. A confer is a
          // cross-model design review (the main model ↔ codex/gemini); none is running right now.
          showStreamMessage(
            "No confer to watch",
            "This tab shows a cross-model design review — the current host discusses a plan " +
              "with invited review models (Claude, Codex, Gemini, or custom). No such review is running right now. " +
              "To start one, run the threadmill-confer skill, e.g.:",
            howToStartNodes("Once it starts, turns will appear here live — bubbles, model joins, and the judge verdict.")
          );
        }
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
      if (transcriptOpen) { clear(transcriptHost); transcriptOpen = false; transcriptBtn.textContent = "Show full transcript"; return; }
      transcriptBtn.textContent = "Loading…";
      var reqId = state.selectedId;
      panel.fetchJSON("/api/confer/transcript?id=" + encodeURIComponent(reqId)).then(function (md) {
        if (state.selectedId !== reqId) { transcriptBtn.textContent = "Show full transcript"; return; }
        var text = typeof md === "string" ? md : (md && md.raw ? md.raw : "");
        clear(transcriptHost);
        var box = el("section", { class: "panel2", style: "margin:0 0 12px" }, [
          el("div", { class: "cc-tx-head" }, [
            el("span", { class: "field-label", style: "margin:0", text: "Full transcript · " + reqId }),
            el("button", { class: "btn ghost", text: "Hide", onclick: function () { clear(transcriptHost); transcriptOpen = false; transcriptBtn.textContent = "Show full transcript"; } }),
          ]),
          el("pre", { class: "cc-tx", text: text || "(empty transcript)" }),
        ]);
        transcriptHost.appendChild(box);
        transcriptOpen = true;
        transcriptBtn.textContent = "Hide transcript";
      }, function (err) {
        clear(transcriptHost);
        transcriptHost.appendChild(el("p", { class: "field-hint", style: "color:var(--warn)", text: "Transcript unavailable: " + String(err && err.message || err) }));
        transcriptBtn.textContent = "Show full transcript";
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
