// =================================================================================================
// chat.js — the Threadmill Control Panel CHAT command-center tab (milestone m-b1 … m-b5).
//
// ONE place to talk to every Threadmill/peasant across ALL discovered runs, instead of juggling 50
// terminal tabs. Two panes: a left SIDEBAR (runs → their agents + the synthetic "threadmill" /
// "broadcast" targets) and a right CONVERSATION area (a thread rendered as chat bubbles, newest at
// bottom, with a composer). The durable transport is the .safe/threads/ git record (written by
// safe-write --send/--reply); this tab is the human surface over it.
//
// Built in waves on the m2 runtime + m1 routes (I own EXACTLY this one served file, chat.js →
// /chat.js; I never touch server code or other modules):
//   m-b1 (this commit): the tab SHELL — two-pane layout + empty states, no data wiring.
//   m-b2: GET /api/threads?run= + GET /api/thread?run=&id= (server, separate milestone).
//   m-b3: the sidebar tree + the conversation bubbles (confer.js idiom, scoped under .chat) + send
//         via the EXISTING POST /api/messages/send.
//   m-b4: live append via the SSE 'thread-update' event.
//   m-b5: aggregate across all discoverRuns() runs + unread badges + the remote-origin seam (vision).
//
//   m2 runtime I depend on (window.panel.*):
//     panel.mount('chat', fn)     register my render root (fn(rootEl) renders into the mount)
//     panel.fetchJSON(path)       shared fetch → parsed JSON
//     panel.on(type, cb)          subscribe to SSE events (m-b4 uses 'thread-update')
//     panel.showTab('chat')       programmatic switch here
// =================================================================================================

(function () {
  if (!window.panel || typeof window.panel.mount !== "function") {
    if (window.console && console.warn) console.warn("[chat] window.panel not ready — chat tab inert");
    return;
  }
  var panel = window.panel;

  // ---------------------------------------------------------------------------------------------
  // tiny DOM helper (each module keeps its own, mirroring confer.js / dashboard.js)
  // ---------------------------------------------------------------------------------------------
  function el(tag, attrs, kids) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === "class") node.className = attrs[k];
        else if (k === "text") node.textContent = attrs[k];
        else if (k === "html") node.innerHTML = attrs[k];
        else if (k === "dataset") Object.keys(attrs[k]).forEach(function (d) { node.dataset[d] = attrs[k][d]; });
        else if (k.slice(0, 2) === "on" && typeof attrs[k] === "function") node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] != null) node.setAttribute(k, attrs[k]);
      });
    }
    (Array.isArray(kids) ? kids : kids != null ? [kids] : []).forEach(function (c) {
      if (c == null || c === false) return;
      node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return node;
  }
  function clear(node) { while (node && node.firstChild) node.removeChild(node.firstChild); }

  // English UI strings (work + UI are always English).
  var STR = {
    sidebarTitle: "Runs & agents",
    sidebarEmpty: "No runs discovered yet — start a Threadmill run and its agents appear here to talk to.",
    convEmptyTitle: "Pick someone to talk to",
    convEmpty: "Choose a run's agent, its Threadmill, or broadcast on the left — your conversation streams here.",
    composerPlaceholder: "Message… (Enter to send)",
    send: "Send",
    threadmillTarget: "Threadmill",
    peasantKind: "Peasant",
    broadcastTarget: "broadcast",
    threadEmpty: "No messages yet — say something to start the conversation.",
    sending: "Sending…",
    sendFailed: "Couldn't send: ",
    sendDegraded: "⚠ Sent in degraded mode — ",
    loadFailed: "Couldn't load this conversation.",
    you: "you",
    horizon: "<b>Local now.</b> Live two-way works for runs on this machine with an agent running to reply. Remote runs (other machines, the cloud Treadmill) are the next horizon — they'll appear here unchanged once a remote resolver lands.",
    // context header (shown above the thread for a Peasant) — what it's doing + any help-request to you
    ctxHelp: "⚑ needs you",
    ctxStep: "doing",
    ctxCmd: "last command",
    ctxBlocked: "blocked on",
    ctxStatus: "status",
    ctxNote: "This is what the Peasant was doing and why it pinged you — reply below.",
  };

  // The selected conversation target: { runKey, project, to } where `to` is an agent id / "threadmill" /
  // "broadcast". A conversation maps to a thread (topic-keyed); a fresh target starts topic "chat".
  var selected = null;
  var lastRuns = [];
  var awaitingOnly = false; // "Show awaiting" filter: show only runs flagged needs_you (waiting on you)

  // m-b5: per-target unread state. We remember (in localStorage) the last timestamp the user VIEWED a
  // (run, to) conversation; a thread-update newer than that lights a has-new dot until the user opens
  // it. Client-side only (the server stays read-only, zero-dep). Keyed by run.key+to so it works
  // unchanged for a future origin:"remote" run.
  //
  // WHAT IS TRUE TODAY, because the two halves are not joined yet: the TIMESTAMPS persist (markViewed
  // writes them, migrateViewed carries them across the rebrand), but nothing reads them back to seed
  // a dot. `hasNew` starts empty on every load and is filled ONLY by live SSE thread-updates, so a
  // dot survives an SSE burst, not a reload. Comparing a thread's newest update against these
  // timestamps on load is the missing half — and keeping the stored state correct is what makes
  // writing that half possible at all, which is why the migration below has to be right.
  var hasNew = Object.create(null);            // "<runKey>\x1f<to>" -> true (a live update arrived unseen)
  function tgKey(runKey, to) { return runKey + "\x1f" + to; }

  // Sidebar PROJECT grouping (mirrors dashboard.js's per-run collapse idiom). Runs share a `project`
  // (the /api/runs project field), so ~9 hooper-api runs fold into ONE expandable "hooper-api" group
  // instead of piling up flat. State is module-scoped so it SURVIVES every SSE-driven re-render:
  //  - `collapsedProjects` holds the project keys whose group is collapsed (its runs hidden).
  //  - `collapseSeeded` tracks projects we've already applied the DEFAULT to, so a later manual
  //    toggle is never overwritten by a re-seed. DEFAULT: a group with any still-alive run (active or
  //    completed) starts EXPANDED; a fully-dead group starts COLLAPSED.
  var collapsedProjects = Object.create(null); // projectKey -> true when the group is collapsed
  var collapseSeeded = Object.create(null);    // projectKey -> true once the default was applied
  // Apply the collapse DEFAULT once per project, keyed on whether the group has any non-dead run;
  // after the one-time seed the operator's manual toggle owns the state. `anyAlive` omitted → READ.
  function projectCollapsed(projectKey, anyAlive) {
    if (anyAlive != null && !collapseSeeded[projectKey]) {
      collapseSeeded[projectKey] = true;
      if (!anyAlive) collapsedProjects[projectKey] = true; // fully-dead group defaults collapsed
    }
    return !!collapsedProjects[projectKey];
  }

  // Per-RUN collapse: each run (a worktree/branch under a project) hides its Peasants when collapsed,
  // because a run can have a LOT of them. Default COLLAPSED (the list is long); the operator expands
  // the run they want. Module-scoped, survives the SSE rebuild. runSeeded guards the one-time default.
  var collapsedRuns = Object.create(null);
  var runSeeded = Object.create(null);
  function runCollapsed(runKey) {
    if (!runSeeded[runKey]) { runSeeded[runKey] = true; collapsedRuns[runKey] = true; } // default collapsed
    return !!collapsedRuns[runKey];
  }
  function toggleRun(runKey) { if (collapsedRuns[runKey]) delete collapsedRuns[runKey]; else collapsedRuns[runKey] = true; buildSidebar(); }

  // A run's display identity = its branch (or worktree basename), NOT the project name (which is
  // already the group header above it). So "familyhub > familyhub" becomes "familyhub > ai-copy-rework".
  function runLabel(g) {
    if (g.branch) return g.branch;
    if (g.worktree) { var s = String(g.worktree).replace(/[\\/]+$/, ""); var i = Math.max(s.lastIndexOf("/"), s.lastIndexOf("\\")); return i >= 0 ? s.slice(i + 1) : s; }
    return g.key || g.repo || "run";
  }
  // >>> CHAT-VIEWED-LS BEGIN  (sliced by panel-selftest — keep these markers)
  // Per-target "already viewed" timestamps, persisted in localStorage. The rebrand renamed TWO
  // things in one commit, and a migration that carries only the first is no migration at all:
  //   - the storage KEY: `traktor-chat-viewed` -> `threadmill-chat-viewed`;
  //   - the orchestrator conversation's TARGET: `to: "traktor"` -> `to: "threadmill"` — and `to` is
  //     the tail of every entry key INSIDE the blob (tgKey = runKey + "\x1f" + to).
  // A bare rename of the storage key silently resets every operator's read state. Moving the blob
  // but not its entry keys is the same bug one level down: the orchestrator's timestamp lands under
  // `<run>\x1ftraktor`, the panel only ever looks up `<run>\x1fthreadmill`, and the one conversation
  // the migration exists for comes back unread. So migrateViewed() adopts the legacy value ONCE, on
  // the first read, re-keying its entries as they move, and drops the legacy key.
  //
  // Three invariants, each load-bearing:
  //   - the canonical key WINS. We adopt only when it is absent, so a value already written under
  //     the new key is never clobbered by staler legacy state. migrateTargets() applies that same
  //     rule per ENTRY: a re-keyed entry never overwrites one the blob already holds.
  //   - the legacy key does not survive a call. Dropping it in BOTH branches is what makes this a
  //     one-time migration rather than a read that consults two keys forever; it also makes the
  //     function idempotent — a second call finds nothing to move and changes nothing.
  //   - nothing is DROPPED. A blob that is not a JSON object, and a key whose target segment cannot
  //     be found, are carried across unchanged. State we cannot re-key costs at most one stale
  //     unread dot; deleting an operator's read state because we could not parse it is not a
  //     migration, it is the data loss the migration exists to prevent.
  var LS_KEY = "threadmill-chat-viewed";
  var LS_KEY_LEGACY = "traktor-chat-viewed";
  var TO_LEGACY = "traktor", TO_CANON = "threadmill"; // the orchestrator target, renamed with the key
  // The two sides of a key are NOT symmetric, and the asymmetry is deliberate. Reading splits on a
  // literal "\x1f" because that is the separator the OLD code actually wrote into this blob — frozen
  // history, not today's format. Writing goes through tgKey(), because what we produce has to be what
  // the panel will look up. (Same rename, same rule as tools/migrate-legacy-orch-artifacts.mjs's
  // rekeyOrch(), which does this for the machine-side artifacts a browser can never reach — except
  // that one may DROP a legacy entry the canonical key already covers, because there both spellings
  // name one agent. Here they could name two different conversations, so the loser is kept.)
  function migrateTargets(raw) {
    var blob; try { blob = JSON.parse(raw); } catch { return raw; }  // not JSON — carry it verbatim
    if (!blob || typeof blob !== "object" || Array.isArray(blob)) return raw;
    var out = {}, moved = false;
    Object.keys(blob).forEach(function (k) {
      var i = k.lastIndexOf("\x1f"); // `to` is what follows the LAST separator, so read from the end
      var canon = (i < 0 || k.slice(i + 1) !== TO_LEGACY) ? null : tgKey(k.slice(0, i), TO_CANON);
      if (canon === null || Object.prototype.hasOwnProperty.call(blob, canon)) { out[k] = blob[k]; return; }
      out[canon] = blob[k]; moved = true;
    });
    return moved ? JSON.stringify(out) : raw;
  }
  function migrateViewed() {
    try {
      var ls = window.localStorage;
      var canonical = ls.getItem(LS_KEY);
      if (canonical !== null) {                                                        // canonical wins
        ls.removeItem(LS_KEY_LEGACY);
        // …but WINNING IS NOT THE SAME AS BEING RIGHT. The intermediate build moved the blob under
        // this key and dropped the legacy key WITHOUT re-keying the entries, so a blob already here
        // can still be filed under the legacy target — and that operator has nothing left to adopt.
        // Re-key in place. Entries on any other target pass straight through, so once there is
        // nothing left to move migrateTargets() returns its input and we write nothing at all.
        var repaired = migrateTargets(canonical);
        if (repaired !== canonical) ls.setItem(LS_KEY, repaired);
        return false;                                                    // no legacy blob was ADOPTED
      }
      var legacy = ls.getItem(LS_KEY_LEGACY);
      if (legacy === null) return false;                                               // nothing to adopt
      ls.setItem(LS_KEY, migrateTargets(legacy));
      ls.removeItem(LS_KEY_LEGACY);
      return true;
    } catch { return false; } // private mode / quota — unread just won't persist, harmless
  }
  function loadViewed() {
    migrateViewed(); // the ONE read path, so the adoption happens before any caller sees {}
    // A MAP OR NOTHING. migrateTargets carries a JSON-but-not-an-object blob across on purpose, but
    // handing that value out is worse than dropping it: markViewed() would set a composite key on an
    // array and JSON.stringify would drop it again, so read state could never be written back.
    try {
      var v = JSON.parse(window.localStorage.getItem(LS_KEY) || "{}");
      return (v && typeof v === "object" && !Array.isArray(v)) ? v : {};
    } catch { return {}; }
  }
  function markViewed(runKey, to) {
    try {
      var v = loadViewed(); v[tgKey(runKey, to)] = new Date().toISOString();
      window.localStorage.setItem(LS_KEY, JSON.stringify(v));
    } catch { /* private mode / quota — unread just won't persist, harmless */ }
  }
  // <<< CHAT-VIEWED-LS END

  // The most-relevant open thread for a (run, to): newest open thread addressed to that target, else
  // the newest of any status (/api/threads is already newest-first). Drives which thread we render +
  // reply into; null → a fresh "chat" conversation.
  function pickThreadFor(threads, to) {
    var mine = (threads || []).filter(function (t) { return t.addressed_to === to; });
    var open = mine.filter(function (t) { return t.status === "open"; });
    var pool = open.length ? open : mine;
    return pool.length ? pool[0] : null;
  }
  // The send topic = the loaded thread's frontmatter tag (reply-in-place), else "chat" (fresh thread).
  // safe-write appends to an open same-(to,topic) thread, so this keeps a conversation in one file.
  function topicFromFrontmatter(fm) {
    if (fm && fm.tags) {
      var m = String(fm.tags).match(/[a-z0-9]+(?:-[a-z0-9]+){0,3}/);
      if (m) return m[0];
    }
    return "chat";
  }

  // ---------------------------------------------------------------------------------------------
  // scoped CSS — injected once under `.chat`, inheriting the shared palette vars from styles.css.
  // ---------------------------------------------------------------------------------------------
  var STYLE_ID = "chat-styles";
  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    var css = [
      // Bound the chat to one screen. The ancestors (.wrap/.scenes/.scene) have no resolved height, so
      // height:100% has nothing to measure and the grid grew past the viewport (Send pushed below the
      // fold). A hand-counted calc(100vh - 230px) under-counted the real chrome (variable header height
      // + .wrap's 96px bottom padding). Instead we set --chat-h in JS from the element's REAL distance
      // from the viewport top (measureChatHeight, on mount + resize), so the ceiling is always exact:
      // .chat-side-list and .chat-stream scroll INSIDE and .chat-composer stays pinned. Fallback to a
      // viewport calc until JS measures.
      ".chat{display:grid;grid-template-columns:280px 1fr;gap:14px;height:var(--chat-h,calc(100vh - 260px));min-height:0;overflow:hidden}",
      ".chat .chat-side{display:flex;flex-direction:column;min-height:0;border-right:1px solid var(--line);padding-right:14px}",
      ".chat .chat-side-h{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--dim);margin:0 0 10px;font-family:var(--font-mono)}",
      // "Show awaiting" filter toggle — cut the list to runs that pinged you and wait for a reply.
      ".chat .chat-awaiting{display:flex;align-items:center;gap:7px;margin:0 0 8px;padding:6px 8px;border-radius:7px;cursor:pointer;" +
        "font-size:11.5px;color:var(--dim);border:1px solid var(--glass-edge);background:transparent;user-select:none}",
      ".chat .chat-awaiting:hover{color:var(--ink)}",
      ".chat .chat-awaiting.on{color:var(--brand);border-color:rgba(244,162,89,.42);background:rgba(244,162,89,.1)}",
      ".chat .chat-awaiting-cb{margin:0;accent-color:var(--brand);cursor:pointer}",
      ".chat .chat-awaiting-n{margin-left:auto;font-variant-numeric:tabular-nums;opacity:.8}",
      ".chat .chat-side-list{overflow-y:auto;min-height:0;flex:1;display:flex;flex-direction:column;gap:2px}",
      ".chat .chat-side-empty,.chat .chat-conv-empty{color:var(--dim);font-size:13px;line-height:1.5;padding:18px 4px}",
      ".chat .chat-conv{display:flex;flex-direction:column;min-height:0;overflow:hidden}",
      ".chat .chat-conv-empty-wrap{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:6px;color:var(--dim)}",
      ".chat .chat-conv-empty-title{font-size:15px;color:var(--ink);font-weight:600}",
      // needs-you / "what it's doing" context header above the thread (filled by loadContext).
      ".chat .chat-ctx{flex:0 0 auto;margin:0 0 10px;padding:10px 12px;border-radius:8px;background:var(--panel2);border:1px solid var(--line);font-size:12.5px;line-height:1.5}",
      ".chat .chat-ctx-row{color:var(--dim)}",
      ".chat .chat-ctx-row b{color:var(--ink);font-weight:600}",
      ".chat .chat-ctx-row .mono{font-family:var(--font-mono);color:var(--ink)}",
      ".chat .chat-ctx-attn{color:var(--brand)}.chat .chat-ctx-attn b{color:var(--brand)}",
      ".chat .chat-ctx-blocked{color:var(--bad)}.chat .chat-ctx-blocked b{color:var(--bad)}",
      ".chat .chat-ctx-note{margin-top:6px;color:var(--dim);font-size:11px;font-style:italic}",
      ".chat .chat-stream{flex:1;overflow-y:auto;min-height:0;display:flex;flex-direction:column;gap:10px;padding:4px 2px}",
      // padding-right reserves the ~4px the focus ring (outline 2px + offset 2px) draws OUTSIDE the
      // textarea border-box, so the ring no longer pokes past the panel edge. (border-box can't include
      // an outline.) The textarea also gets an inset focus ring so it never overflows regardless.
      ".chat .chat-composer{display:flex;gap:8px;padding:10px 4px 0 0;border-top:1px solid var(--line)}",
      ".chat .chat-composer textarea:focus-visible{outline-offset:-2px}",
      ".chat .chat-composer textarea{flex:1;min-width:0;resize:none;height:38px;background:var(--panel2);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:9px 11px;font:inherit;font-size:13px}",
      ".chat .chat-composer button{background:var(--peasant);color:#06121d;border:0;border-radius:8px;padding:0 16px;font-weight:600;cursor:pointer}",
      ".chat .chat-composer button:disabled{opacity:.5;cursor:not-allowed}",
      ".chat .chat-soon{font-size:11px;color:var(--dim);font-style:italic;padding:4px 2px}",
      // PROJECT groups — a collapsible header that wraps a project's runs (its target trees nest under it).
      ".chat .chat-project{margin-bottom:6px}",
      ".chat .chat-project-h{display:flex;align-items:center;gap:7px;padding:6px 6px;border-radius:7px;cursor:pointer;font-size:12.5px;font-weight:600;color:var(--ink);user-select:none;transition:background .15s var(--ease)}",
      ".chat .chat-project-h:hover{background:rgba(255,255,255,.04)}",
      ".chat .chat-project-h:focus-visible{outline:2px solid var(--peasant);outline-offset:-2px}",
      ".chat .chat-project-caret{font-size:10px;color:var(--dim);flex:0 0 auto;width:10px;text-align:center}",
      ".chat .chat-project-state{width:7px;height:7px;border-radius:50%;flex:0 0 auto;background:var(--dim)}",
      ".chat .chat-project[data-state='active'] .chat-project-state{background:var(--ok)}",
      ".chat .chat-project[data-state='dead'] .chat-project-state{background:var(--bad)}",
      ".chat .chat-project-name{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".chat .chat-project-count{flex:0 0 auto;font-family:var(--font-mono);font-size:10.5px;font-weight:500;color:var(--dim);background:var(--panel2);border:1px solid var(--line);border-radius:9px;padding:0 7px;line-height:16px}",
      ".chat .chat-project-runs{padding-left:8px}",
      // sidebar tree
      ".chat .chat-run{margin-bottom:6px}",
      // run header = clickable collapse toggle; identity is the branch/worktree (not the project name).
      ".chat .chat-run-h{font-size:12px;font-weight:600;color:var(--ink);padding:5px 6px 5px 14px;display:flex;align-items:center;gap:6px;cursor:pointer;border-radius:6px}",
      ".chat .chat-run-h:hover{background:rgba(255,255,255,.04)}",
      ".chat .chat-run-caret{font-size:9px;color:var(--faint);width:9px;flex:0 0 auto}",
      ".chat .chat-run-h .chat-run-state{width:7px;height:7px;border-radius:50%;flex:0 0 auto;background:var(--dim)}",
      ".chat .chat-run-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:var(--font-mono);font-weight:500}",
      ".chat .chat-run[data-state='active'] .chat-run-state{background:var(--ok)}",
      ".chat .chat-run[data-state='dead'] .chat-run-state{background:var(--bad)}",
      // a run waiting on you: amber accent + a ⚑ flag, so it stands out in a long list.
      ".chat .chat-run.needs-you > .chat-run-h{color:var(--brand)}",
      ".chat .chat-run.needs-you > .chat-run-h .chat-run-state{background:var(--brand);box-shadow:0 0 8px var(--glow-brand)}",
      ".chat .chat-run-flag{margin-left:auto;color:var(--brand);font-size:12px}",
      ".chat .chat-target{display:flex;align-items:center;gap:7px;padding:5px 6px 5px 18px;border-radius:7px;cursor:pointer;font-size:12.5px;color:var(--dim);transition:background .15s var(--ease),color .15s var(--ease)}",
      ".chat .chat-target:hover{background:rgba(255,255,255,.04);color:var(--ink)}",
      ".chat .chat-target.on{background:var(--peasant);color:#06121d;font-weight:600}",
      ".chat .chat-target .chat-target-ic{opacity:.7;font-size:11px}",
      ".chat .chat-target.is-broadcast,.chat .chat-target.is-threadmill{font-style:italic}",
      // m-tree-2: sub-peasants indented one level under their parent peasant (the agent tree)
      ".chat .chat-target.is-sub{padding-left:34px;font-size:11.5px;color:var(--faint)}",
      ".chat .chat-target.is-sub .chat-target-ic{opacity:.5}",
      // bubbles (confer.js idiom, scoped under .chat)
      ".chat .chat-bubble{max-width:78%;padding:9px 12px;border-radius:12px;font-size:13px;line-height:1.45;white-space:pre-wrap;word-break:break-word;border:1px solid var(--line);background:var(--panel2)}",
      ".chat .chat-bubble .chat-bubble-h{font-size:10.5px;letter-spacing:.04em;text-transform:uppercase;color:var(--dim);margin-bottom:3px;font-family:var(--font-mono)}",
      ".chat .chat-bubble.from-user{align-self:flex-end;background:var(--peasant);color:#06121d;border-color:transparent}",
      ".chat .chat-bubble.from-user .chat-bubble-h{color:rgba(6,18,29,.6)}",
      ".chat .chat-bubble.from-threadmill{align-self:flex-start;border-color:var(--brand);box-shadow:0 0 10px rgba(244,162,89,.12)}",
      ".chat .chat-bubble.from-agent{align-self:flex-start;border-color:var(--sub)}",
      ".chat .chat-conv-head{font-size:13px;color:var(--ink);font-weight:600;padding:2px 2px 10px;border-bottom:1px solid var(--line);margin-bottom:4px}",
      ".chat .chat-conv-head .chat-conv-sub{font-weight:400;color:var(--dim);font-size:11px;margin-left:8px;font-family:var(--font-mono)}",
      ".chat .chat-err{color:var(--bad);font-size:12px;padding:4px 2px}",
      // m-b5 has-new badge + the local/remote-horizon footer label
      ".chat .chat-target-name{flex:1}",
      ".chat .chat-target-new{width:8px;height:8px;border-radius:50%;background:var(--brand);box-shadow:0 0 8px var(--glow-brand);flex:0 0 auto;animation:chatnew 1.6s var(--ease) infinite}",
      "@keyframes chatnew{0%,100%{opacity:1}50%{opacity:.45}}",
      ".chat .chat-horizon{margin-top:auto;padding:10px 6px 2px;font-size:10.5px;line-height:1.4;color:var(--dim);border-top:1px solid var(--line)}",
      ".chat .chat-horizon b{color:var(--ink);font-weight:600}",
    ].join("");
    document.head.appendChild(el("style", { id: STYLE_ID, type: "text/css", text: css }));
  }

  // ---------------------------------------------------------------------------------------------
  // Live DOM handles (set on render so live events / async loads can patch in place).
  // ---------------------------------------------------------------------------------------------
  var sideListEl = null, streamEl = null, headEl = null, textareaEl = null, sendBtnEl = null, chatRootEl = null, ctxEl = null;

  // Give .chat an EXACT ceiling: its real distance from the viewport top (offsetTop accounts for the
  // variable header + tabs + .wrap padding) minus a small bottom gutter — no magic number, no missing
  // .wrap bottom padding. Set as a CSS var so the grid resolves it; re-run on resize. Guarded for the
  // chat tab not being mounted/visible (rect.top 0 when hidden → skip, keep the CSS fallback).
  function measureChatHeight() {
    if (!chatRootEl || !chatRootEl.isConnected) return;
    var top = chatRootEl.getBoundingClientRect().top;
    if (top <= 0) return; // tab hidden / not laid out yet → leave the calc() fallback
    var h = Math.max(240, Math.round(window.innerHeight - top - 24)); // 24px bottom breathing room
    chatRootEl.style.setProperty("--chat-h", h + "px");
  }
  window.addEventListener("resize", measureChatHeight);

  // m-tree-2: a run's chat targets as the full agent TREE — the parent Threadmill, each peasant, and (one
  // level deeper) each peasant's light-trace sub-peasants from beacon.subagents (m-tree-1). Each target
  // is {to, kind:'threadmill'|'peasant'|'sub'|'broadcast', parent}. A sub-peasant is addressed by routing to
  // its PARENT's inbox tagged with the sub id (sub-peasants are light/beat-tier, not their own git file),
  // so messaging reuses the existing transport unchanged. Cached per run key.
  var runTargetsCache = Object.create(null); // key -> [{to,kind,parent},...]
  function subIdsOf(row) {
    var s = row && row.subagents;
    if (!s) return [];
    var arr = Array.isArray(s) ? s : [s];
    return arr.map(function (x) { return typeof x === "string" ? x : (x && x.id); }).filter(Boolean);
  }
  function loadRunTargets(runKey) {
    if (runTargetsCache[runKey]) return Promise.resolve(runTargetsCache[runKey]);
    return panel.fetchJSON("/api/safe/run?key=" + encodeURIComponent(runKey)).then(function (detail) {
      var rows = (detail && Array.isArray(detail.rows)) ? detail.rows : [];
      var targets = [{ to: "threadmill", kind: "threadmill" }];
      rows.forEach(function (r) {
        if (!r || !r.id) return;
        targets.push({ to: r.id, kind: "peasant" });
        subIdsOf(r).forEach(function (sid) { targets.push({ to: sid, kind: "sub", parent: r.id }); });
      });
      targets.push({ to: "broadcast", kind: "broadcast" });
      runTargetsCache[runKey] = targets;
      return targets;
    }, function () { return (runTargetsCache[runKey] = [{ to: "threadmill", kind: "threadmill" }, { to: "broadcast", kind: "broadcast" }]); });
  }

  function targetLabel(to, kind) {
    if (kind === "threadmill") return STR.threadmillTarget;
    if (kind === "broadcast") return STR.broadcastTarget;
    // A worker entry reads as a "Peasant", keeping its addressable id so it's still identifiable.
    // (sub-peasant rows are indented by CSS; the parent prefix lives in the conversation head.)
    return STR.peasantKind + " · " + to;
  }
  // Bubble-header label: the orchestrator reads "Threadmill" — the STR label, never the raw wire id;
  // a worker line reads as a Peasant; the human is "you". User-visible copy carries no internal id.
  function fromLabel(from) {
    if (from === "user") return STR.you;
    if (from === "threadmill") return STR.threadmillTarget;
    if (from === "broadcast") return STR.broadcastTarget;
    return STR.peasantKind + " · " + from;
  }
  function targetIcon(kind) {
    if (kind === "threadmill") return "🧵⚙️";  // Threadmill = thread (🧵) + mill (⚙️), no longer the 🚜 tractor
    if (kind === "broadcast") return "📢";
    if (kind === "sub") return "↳";  // a sub-peasant under its parent
    return "•";
  }

  // ---------------------------------------------------------------------------------------------
  // Sidebar — runs grouped by PROJECT (collapsible), each run expandable to its targets. Clicking a
  // target selects it. Dead-only groups collapse by default; the collapse state survives SSE rebuilds.
  // ---------------------------------------------------------------------------------------------
  // Group the flat /api/runs list by project, preserving first-seen order both for groups and the runs
  // within each. project key falls back to repo/key so a project-less run still gets its own group.
  function groupRunsByProject(runs) {
    var byKey = Object.create(null), order = [];
    runs.forEach(function (g) {
      var runKey = g.key || g.repo;
      var projectKey = g.project || g.repo || runKey;
      if (!byKey[projectKey]) { byKey[projectKey] = { key: projectKey, label: projectKey, runs: [] }; order.push(projectKey); }
      byKey[projectKey].runs.push(g);
    });
    return order.map(function (k) { return byKey[k]; });
  }

  function buildSidebar() {
    clear(sideListEl);
    // "Show awaiting" filter: only runs that pinged you and wait for a reply (server's needs_you). Lets
    // you cut the long list down to "who actually needs me right now". The toggle rides the top of the list.
    var awaitingCount = lastRuns.filter(function (g) { return g.needs_you; }).length;
    var toggle = el("label", { class: "chat-awaiting" + (awaitingOnly ? " on" : "") }, [
      (function () { var cb = el("input", { type: "checkbox", class: "chat-awaiting-cb" }); cb.checked = awaitingOnly;
        cb.addEventListener("change", function () { awaitingOnly = cb.checked; buildSidebar(); }); return cb; })(),
      el("span", { text: "Show awaiting" }),
      el("span", { class: "chat-awaiting-n mono", text: String(awaitingCount) }),
    ]);
    sideListEl.appendChild(toggle);

    var runs = awaitingOnly ? lastRuns.filter(function (g) { return g.needs_you; }) : lastRuns;
    if (!runs.length) {
      sideListEl.appendChild(el("div", { class: "chat-side-empty", text: awaitingOnly ? "No runs are awaiting your reply right now." : STR.sidebarEmpty }));
      return;
    }
    groupRunsByProject(runs).forEach(function (grp) {
      var anyAlive = grp.runs.some(function (g) { return g.state !== "dead"; });
      var collapsed = projectCollapsed(grp.key, anyAlive);
      var groupState = anyAlive ? "active" : "dead";

      var runsWrap = el("div", { class: "chat-project-runs" });
      var caret = el("span", { class: "chat-project-caret", "aria-hidden": "true", text: collapsed ? "▸" : "▾" });
      var header = el("div", {
        class: "chat-project-h",
        role: "button", tabindex: "0",
        "aria-expanded": collapsed ? "false" : "true",
        title: (collapsed ? "expand" : "collapse") + " project " + grp.label,
        onclick: function () { toggleProject(grp.key); },
        onkeydown: function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleProject(grp.key); } },
      }, [
        caret,
        el("span", { class: "chat-project-state" }),
        el("span", { class: "chat-project-name", text: grp.label }),
        el("span", { class: "chat-project-count", text: String(grp.runs.length) }),
      ]);

      var groupEl = el("div", { class: "chat-project", dataset: { state: groupState, project: grp.key } }, [header, runsWrap]);
      // Render the group's runs only when expanded (lazy — collapsed dead groups don't fetch targets).
      if (!collapsed) grp.runs.forEach(function (g) { runsWrap.appendChild(buildRunBlock(g)); });
      sideListEl.appendChild(groupEl);
    });
  }

  // Toggle a project group open/closed and re-render the sidebar. The module-scoped collapsedProjects
  // map carries the new state through the rebuild (and through any later SSE-driven buildSidebar).
  function toggleProject(projectKey) {
    collapsedProjects[projectKey] = !collapsedProjects[projectKey];
    buildSidebar();
  }

  // One run block: the run header (state dot + run label) + its lazily-loaded target tree (the parent
  // Threadmill, each peasant, its sub-peasants, and broadcast). Unchanged per-run behaviour, now nested
  // under its project group.
  function buildRunBlock(g) {
    var runKey = g.key || g.repo;
    var collapsed = runCollapsed(runKey);
    var needsYou = !!g.needs_you;
    var runEl = el("div", {
      class: "chat-run" + (needsYou ? " needs-you" : ""),
      dataset: { state: g.state || "dead" },
    }, [
      el("div", {
        class: "chat-run-h", role: "button", tabindex: "0",
        "aria-expanded": collapsed ? "false" : "true",
        title: (collapsed ? "expand" : "collapse") + " run " + runLabel(g) + (needsYou ? " — needs you" : ""),
        onclick: function () { toggleRun(runKey); },
        onkeydown: function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleRun(runKey); } },
      }, [
        el("span", { class: "chat-run-caret", "aria-hidden": "true", text: collapsed ? "▸" : "▾" }),
        el("span", { class: "chat-run-state" }),
        el("span", { class: "chat-run-name", text: runLabel(g) }),
        needsYou ? el("span", { class: "chat-run-flag", title: g.needs_you_reason || "needs you", text: "⚑" }) : null,
      ]),
    ]);
    if (collapsed) return runEl; // header only — its Peasants are hidden until expanded
    var targetsWrap = el("div", { class: "chat-run-targets" });
    runEl.appendChild(targetsWrap);
    loadRunTargets(runKey).then(function (targets) {
      clear(targetsWrap);
      targets.forEach(function (tg) {
        var to = tg.to, kind = tg.kind;
        var on = selected && selected.runKey === runKey && selected.to === to;
        var unseen = !!hasNew[tgKey(runKey, to)];
        var cls = "chat-target chat-kind-" + kind + (on ? " on" : "") +
          (kind === "broadcast" ? " is-broadcast" : kind === "threadmill" ? " is-threadmill" : "") +
          (kind === "sub" ? " is-sub" : "");
        var t = el("div", {
          class: cls,
          dataset: { run: runKey, to: to },
          // m-tree-2: a sub-peasant carries its parent so messaging can route to the parent's inbox tagged with the sub id.
          onclick: function () { selectTarget(runKey, g.project || g.repo || runKey, to, kind, tg.parent); },
        }, [
          el("span", { class: "chat-target-ic", text: targetIcon(kind) }),
          el("span", { class: "chat-target-name", text: targetLabel(to, kind) }),
          unseen ? el("span", { class: "chat-target-new", title: "new message" }) : null,
        ]);
        targetsWrap.appendChild(t);
      });
    });
    return runEl;
  }

  function markSelectedTarget() {
    var all = sideListEl ? sideListEl.querySelectorAll(".chat-target") : [];
    for (var i = 0; i < all.length; i++) {
      var t = all[i];
      var on = selected && t.dataset.run === selected.runKey && t.dataset.to === selected.to;
      t.classList.toggle("on", !!on);
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Conversation — load the selected target's thread and render its messages as bubbles.
  // ---------------------------------------------------------------------------------------------
  function selectTarget(runKey, project, to, kind, parent) {
    // m-tree-2: a sub-peasant is light (no own thread/inbox) → route its messages to the PARENT's
    // inbox, tagged with the sub id, so the existing thread transport carries it unchanged. The
    // conversation still reads the parent's thread; sendTo/parent drive where a send actually lands.
    selected = {
      runKey: runKey, project: project, to: to, kind: kind || "peasant",
      parent: parent || null, sendTo: (kind === "sub" && parent) ? parent : to,
      threadId: null, topic: "chat",
    };
    if (hasNew[tgKey(runKey, to)]) { delete hasNew[tgKey(runKey, to)]; buildSidebar(); } // clear the badge
    markViewed(runKey, to);
    markSelectedTarget();
    textareaEl.disabled = false; sendBtnEl.disabled = false;
    headEl.textContent = "";
    headEl.appendChild(document.createTextNode(targetLabel(to, kind)));
    headEl.appendChild(el("span", { class: "chat-conv-sub", text: (kind === "sub" && parent ? "↳ under " + parent + " · " : "") + project }));
    loadContext();        // what this Peasant is doing + any help-request to you (above the thread)
    loadConversation();
  }

  // Fetch /api/agent/detail for the selected Peasant and render a context header above the thread, so
  // a "needs you" run isn't an empty conversation — you see WHAT it was doing and WHY it pinged you.
  // (The needs-you signal lives in the last beat, not in a thread.) Only for real peasants/subs, not
  // the synthetic threadmill/broadcast targets. Cleared/hidden when there's nothing to show.
  function loadContext() {
    if (!ctxEl) return;
    ctxEl.style.display = "none"; clear(ctxEl);
    if (!selected || selected.kind === "broadcast" || selected.kind === "threadmill") return;
    var id = selected.sendTo || selected.to;
    panel.fetchJSON("/api/agent/detail?run=" + encodeURIComponent(selected.runKey) + "&id=" + encodeURIComponent(id))
      .then(function (d) {
        if (!d || (selected.sendTo || selected.to) !== id) return; // selection moved on while loading
        var aj = d.agent_json || {};
        var beats = Array.isArray(d.beats) ? d.beats : [];
        var last = beats.length ? beats[beats.length - 1] : null;
        var attn = (last && last.attention) || null;
        var step = (last && last.step) || (aj.beacon && aj.beacon.step) || null;
        var status = aj.status || null;
        var blocked = aj.blocked_on ? (aj.blocked_on.ref || aj.blocked_on.type || String(aj.blocked_on)) : null;
        var lc = d.last_cmd || null;
        var rows = [];
        if (attn) rows.push(el("div", { class: "chat-ctx-row chat-ctx-attn" }, [el("b", { text: STR.ctxHelp + ": " }), el("span", { text: String(attn) })]));
        if (status) rows.push(ctxRow(STR.ctxStatus, String(status)));
        if (step) rows.push(ctxRow(STR.ctxStep, String(step)));
        if (blocked) rows.push(el("div", { class: "chat-ctx-row chat-ctx-blocked" }, [el("b", { text: STR.ctxBlocked + ": " }), el("span", { text: String(blocked) })]));
        if (lc && lc.cmd != null) rows.push(ctxRow(STR.ctxCmd, String(lc.cmd) + (lc.exit != null ? "  (exit " + lc.exit + ")" : "")));
        if (!rows.length) return; // nothing useful → keep it hidden (a fresh chat with no beats)
        rows.push(el("div", { class: "chat-ctx-note", text: STR.ctxNote }));
        rows.forEach(function (r) { ctxEl.appendChild(r); });
        ctxEl.style.display = "block";
      }, function () { /* detail unavailable → just show the thread, no header */ });
  }
  function ctxRow(k, v) {
    return el("div", { class: "chat-ctx-row" }, [el("b", { text: k + ": " }), el("span", { class: "mono", text: v })]);
  }

  function loadConversation() {
    if (!selected) return;
    clear(streamEl);
    streamEl.appendChild(el("div", { class: "chat-conv-empty", text: "…" }));
    panel.fetchJSON("/api/threads?run=" + encodeURIComponent(selected.runKey)).then(function (threads) {
      // a sub-peasant's conversation lives in its PARENT's thread (selected.sendTo); peasants/threadmill use their own.
      var th = pickThreadFor(threads, selected.sendTo || selected.to);
      if (!th) { selected.threadId = null; selected.topic = "chat"; renderMessages([]); return; }
      selected.threadId = th.thread_id;
      return panel.fetchJSON("/api/thread?run=" + encodeURIComponent(selected.runKey) + "&id=" + encodeURIComponent(th.thread_id))
        .then(function (full) {
          selected.topic = topicFromFrontmatter(full.frontmatter);
          renderMessages(full.messages || []);
        });
    }).catch(function () { clear(streamEl); streamEl.appendChild(el("div", { class: "chat-err", text: STR.loadFailed })); });
  }

  function bubbleClass(from) {
    if (from === "user") return "from-user";
    if (from === "threadmill") return "from-threadmill";
    return "from-agent";
  }
  function renderMessages(messages) {
    clear(streamEl);
    if (!messages.length) {
      streamEl.appendChild(el("div", { class: "chat-conv-empty", text: STR.threadEmpty }));
      return;
    }
    messages.forEach(function (m) { streamEl.appendChild(buildBubble(m)); });
    streamEl.scrollTop = streamEl.scrollHeight;
  }
  function buildBubble(m) {
    return el("div", { class: "chat-bubble " + bubbleClass(m.from) }, [
      el("div", { class: "chat-bubble-h", text: fromLabel(m.from) }),
      el("div", { text: m.message || "" }),
    ]);
  }
  // Exposed so m-b4's live SSE append can add a bubble without a reload.
  function appendBubble(m) {
    if (!streamEl) return;
    var emptyNote = streamEl.querySelector(".chat-conv-empty");
    if (emptyNote) clear(streamEl);
    streamEl.appendChild(buildBubble(m));
    streamEl.scrollTop = streamEl.scrollHeight;
  }

  // ---------------------------------------------------------------------------------------------
  // Composer — POST the existing /api/messages/send (on-behalf-of user). Optimistic local bubble.
  // ---------------------------------------------------------------------------------------------
  function send() {
    if (!selected || !textareaEl.value.trim()) return;
    var message = textareaEl.value.trim();
    // m-tree-2: a sub-peasant has no own inbox → route to the PARENT (selected.sendTo) and prefix the
    // message with @<sub-id> so the parent knows it's for/about that sub-peasant. Everything else sends
    // straight to the selected target. Reuses the existing /api/messages/send transport unchanged.
    var isSub = selected.kind === "sub" && selected.sendTo !== selected.to;
    var wire = isSub ? ("@" + selected.to + " " + message) : message;
    var body = { to: selected.sendTo || selected.to, topic: selected.topic || "chat", message: wire, repo: selected.runKey };
    textareaEl.value = ""; sendBtnEl.disabled = true; sendBtnEl.textContent = STR.sending;
    appendBubble({ from: "user", message: message }); // optimistic (show the human's text, not the @-wire form)
    var hadThread = !!selected.threadId;
    panel.fetchJSON("/api/messages/send", { method: "POST", body: body })
      .then(function (out) {
        sendBtnEl.disabled = false; sendBtnEl.textContent = STR.send;
        // Degraded-mode send (no _safe coordination worktree — the server wrote the thread locally,
        // uncommitted): the message DID land on disk, but say so loudly instead of looking normal.
        if (out && out.degraded) {
          streamEl.appendChild(el("div", { class: "chat-err", text: STR.sendDegraded + (out.warning || "") }));
          streamEl.scrollTop = streamEl.scrollHeight;
        }
        // /simplify(efficiency): the optimistic bubble already shows the user's line and the agent's
        // reply will arrive via the thread-update SSE (m-b4) — so DON'T full-reload (2 fetches +
        // parse every .md). Only when this send OPENED a new thread do we do one light /api/threads
        // to learn its id (so live-appends match), and we do NOT re-render the messages.
        if (!hadThread) {
          panel.fetchJSON("/api/threads?run=" + encodeURIComponent(selected.runKey)).then(function (threads) {
            var th = pickThreadFor(threads, selected.sendTo || selected.to);
            if (th) selected.threadId = th.thread_id;
          }, function () { /* the next select reconciles */ });
        }
      },
      function (e) {
        sendBtnEl.disabled = false; sendBtnEl.textContent = STR.send;
        streamEl.appendChild(el("div", { class: "chat-err", text: STR.sendFailed + (e && e.message || e) }));
      });
  }

  // ---------------------------------------------------------------------------------------------
  // render — the two-pane shell, wired to /api/runs (sidebar) + /api/thread (conversation).
  // ---------------------------------------------------------------------------------------------
  function render(root) {
    injectStyles();
    clear(root);

    sideListEl = el("div", { class: "chat-side-list" });
    var side = el("div", { class: "chat-side" }, [
      el("p", { class: "chat-side-h", text: STR.sidebarTitle }),
      sideListEl,
      // m-b5 honesty label: this is local-now; the remote/cloud horizon is the documented seam.
      el("div", { class: "chat-horizon", html: STR.horizon }),
    ]);

    headEl = el("div", { class: "chat-conv-head" }, [
      el("span", { class: "chat-conv-empty-title", text: STR.convEmptyTitle }),
    ]);
    ctxEl = el("div", { class: "chat-ctx", style: "display:none" }); // needs-you / "what it's doing" context header
    streamEl = el("div", { class: "chat-stream" }, [
      el("div", { class: "chat-conv-empty", text: STR.convEmpty }),
    ]);
    textareaEl = el("textarea", { class: "chat-input", placeholder: STR.composerPlaceholder, disabled: "" });
    textareaEl.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
    });
    sendBtnEl = el("button", { type: "button", disabled: "", onclick: send }, [STR.send]);
    var conv = el("div", { class: "chat-conv" }, [
      headEl, ctxEl, streamEl,
      el("div", { class: "chat-composer" }, [textareaEl, sendBtnEl]),
    ]);

    chatRootEl = el("div", { class: "chat" }, [side, conv]);
    root.appendChild(chatRootEl);
    measureChatHeight(); // set --chat-h from the element's real top offset (exact, not a magic number)
    // re-measure after layout settles + once more shortly after (the tab may mount while hidden, so the
    // first measure can read top<=0; these catch it once it's visible).
    requestAnimationFrame(measureChatHeight);
    setTimeout(measureChatHeight, 120);

    // Load the run list for the sidebar; re-render the sidebar when it lands.
    panel.fetchJSON("/api/runs").then(function (out) {
      lastRuns = Array.isArray(out) ? out : (out && Array.isArray(out.runs) ? out.runs : []);
      buildSidebar();
      consumeDeeplink();   // m-ux-needsyou-ui: honor a "Open chat with this Peasant" jump from the dashboard
    }, function () { buildSidebar(); });
  }

  // m-ux-needsyou-ui: the dashboard's drawer "Open chat with this Peasant →" sets the location hash
  // "#chat:<runKey>[:<id>]" (the SAME deep-link idiom confer uses) then switches here. We read it on
  // load and on hashchange: expand that run's group and select its Peasant (or the run's Threadmill if
  // no id). The target rides the navigation, so there's no side-channel and no staleness window.
  function consumeDeeplink() {
    var hash = (location.hash || "").replace(/^#/, "");
    var m = hash.match(/^chat:([^:]+)(?::(.+))?$/);
    if (!m) return;
    var runKey = decodeURIComponent(m[1]);
    var id = m[2] ? decodeURIComponent(m[2]) : null;
    var run = lastRuns.filter(function (g) { return (g.key || g.repo) === runKey; })[0];
    if (!run) return;
    var project = run.project || run.repo || runKey;
    if (collapsedProjects && project in collapsedProjects) delete collapsedProjects[project]; // expand its group
    buildSidebar();
    selectTarget(runKey, project, id || "threadmill", id ? "peasant" : "threadmill", null);
  }

  // ---------------------------------------------------------------------------------------------
  // m-b4: live append. The server watches .safe/threads/ and emits a 'thread-update' per new
  // `## <from> @` section. If it belongs to the open conversation (same run + addressed_to == the
  // selected target, OR the user's own echo), append a bubble live; otherwise it's a future has-new
  // signal (m-b5 lights the sidebar badge). A user's own message already showed optimistically, so we
  // skip a duplicate user echo for the open thread.
  // Which (run, to) does a thread_id address? thread ids are <ts>-user-asks-<to>-<topic>.
  function targetOfThreadId(tid) {
    var m = tid && tid.match(/-asks-(.+?)-[a-z0-9]+(?:-[a-z0-9]+){0,3}$/);
    return m ? m[1] : null;
  }
  panel.on("thread-update", function (ev) {
    if (!ev || ev.from === "user") return; // the user's own line is already shown optimistically
    var open = selected && ev.run === selected.runKey &&
      (selected.threadId ? ev.thread_id === selected.threadId
        : (ev.thread_id && ev.thread_id.indexOf("-asks-" + selected.to + "-") !== -1));
    if (open) { appendBubble({ from: ev.from, message: ev.message }); return; }
    // m-b5: not the open conversation → light a has-new badge on that (run, target) in the sidebar.
    // /simplify(efficiency): flip JUST the one badge node, never rebuild the whole sidebar — a full
    // teardown (O(runs×agents) DOM + rebound handlers) on every incoming reply scales badly with
    // message-rate. Only fall back to a rebuild if that target row isn't on screen yet.
    var to = targetOfThreadId(ev.thread_id);
    if (!to) return;
    hasNew[tgKey(ev.run, to)] = true;
    addNewBadge(ev.run, to);
  });

  // Add the has-new dot to a single sidebar target in place (no rebuild). If the row isn't rendered
  // yet (its run's targets haven't loaded), the next buildSidebar/selection will pick up hasNew[].
  function addNewBadge(runKey, to) {
    if (!sideListEl) return;
    var t; try { t = sideListEl.querySelector('.chat-target[data-run="' + cssEsc(runKey) + '"][data-to="' + cssEsc(to) + '"]'); } catch (e) { t = null; }
    if (!t || t.querySelector(".chat-target-new")) return;
    t.appendChild(el("span", { class: "chat-target-new", title: "new message" }));
  }
  function cssEsc(s) { return String(s).replace(/["\\]/g, "\\$&"); }

  // m-ux-needsyou-ui: honor a #chat:<runKey>[:<id>] deep-link set AFTER the tab is already mounted
  // (dashboard's Open-chat sets the hash + showTab). Mirrors confer's hashchange handler. Only acts on
  // a chat: hash, and only when the run list is loaded.
  window.addEventListener("hashchange", function () {
    if (/^#chat:/.test(location.hash || "") && lastRuns.length) consumeDeeplink();
  });

  panel.mount("chat", render);
})();
