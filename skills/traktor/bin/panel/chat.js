// =================================================================================================
// chat.js — the Traktor Control Panel CHAT command-center tab (milestone m-b1 … m-b5).
//
// ONE place to talk to every traktor/peasant across ALL discovered runs, instead of juggling 50
// terminal tabs. Two panes: a left SIDEBAR (runs → their agents + the synthetic "traktor" /
// "broadcast" targets) and a right CONVERSATION area (a thread rendered as chat bubbles, newest at
// bottom, with a composer). The durable transport is the .ledger/threads/ git record (written by
// ledger-write --send/--reply); this tab is the human surface over it.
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
    sidebarEmpty: "No runs discovered yet — start a Traktor run and its agents appear here to talk to.",
    convEmptyTitle: "Pick someone to talk to",
    convEmpty: "Choose a run's agent, its Traktor, or broadcast on the left — your conversation streams here.",
    composerPlaceholder: "Message… (Enter to send)",
    send: "Send",
    soon: "wiring lands in the next milestone",
  };

  // ---------------------------------------------------------------------------------------------
  // scoped CSS — injected once under `.chat`, inheriting the shared palette vars from styles.css.
  // ---------------------------------------------------------------------------------------------
  var STYLE_ID = "chat-styles";
  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    var css = [
      ".chat{display:grid;grid-template-columns:280px 1fr;gap:14px;height:100%;min-height:0}",
      ".chat .chat-side{display:flex;flex-direction:column;min-height:0;border-right:1px solid var(--line);padding-right:14px}",
      ".chat .chat-side-h{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--dim);margin:0 0 10px;font-family:var(--font-mono)}",
      ".chat .chat-side-list{overflow-y:auto;min-height:0;flex:1;display:flex;flex-direction:column;gap:2px}",
      ".chat .chat-side-empty,.chat .chat-conv-empty{color:var(--dim);font-size:13px;line-height:1.5;padding:18px 4px}",
      ".chat .chat-conv{display:flex;flex-direction:column;min-height:0}",
      ".chat .chat-conv-empty-wrap{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:6px;color:var(--dim)}",
      ".chat .chat-conv-empty-title{font-size:15px;color:var(--ink);font-weight:600}",
      ".chat .chat-stream{flex:1;overflow-y:auto;min-height:0;display:flex;flex-direction:column;gap:10px;padding:4px 2px}",
      ".chat .chat-composer{display:flex;gap:8px;padding-top:10px;border-top:1px solid var(--line)}",
      ".chat .chat-composer textarea{flex:1;resize:none;height:38px;background:var(--panel2);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:9px 11px;font:inherit;font-size:13px}",
      ".chat .chat-composer button{background:var(--peasant);color:#06121d;border:0;border-radius:8px;padding:0 16px;font-weight:600;cursor:pointer}",
      ".chat .chat-composer button:disabled{opacity:.5;cursor:not-allowed}",
      ".chat .chat-soon{font-size:11px;color:var(--dim);font-style:italic;padding:4px 2px}",
    ].join("");
    document.head.appendChild(el("style", { id: STYLE_ID, type: "text/css", text: css }));
  }

  // ---------------------------------------------------------------------------------------------
  // render — the two-pane shell. m-b1: structure + empty states only (no data wiring yet).
  // m-b3+ fill the sidebar tree, the conversation stream, and the composer behavior.
  // ---------------------------------------------------------------------------------------------
  function render(root) {
    injectStyles();
    clear(root);

    var sideList = el("div", { class: "chat-side-list" }, [
      el("div", { class: "chat-side-empty", text: STR.sidebarEmpty }),
    ]);
    var side = el("div", { class: "chat-side" }, [
      el("p", { class: "chat-side-h", text: STR.sidebarTitle }),
      sideList,
    ]);

    var stream = el("div", { class: "chat-stream" }, [
      el("div", { class: "chat-conv-empty-wrap" }, [
        el("div", { class: "chat-conv-empty-title", text: STR.convEmptyTitle }),
        el("div", { class: "chat-conv-empty", text: STR.convEmpty }),
      ]),
    ]);
    var textarea = el("textarea", { class: "chat-input", placeholder: STR.composerPlaceholder, disabled: "" });
    var sendBtn = el("button", { type: "button", disabled: "" }, [STR.send]);
    var composer = el("div", { class: "chat-composer" }, [textarea, sendBtn]);

    var conv = el("div", { class: "chat-conv" }, [
      stream,
      el("div", { class: "chat-soon", text: STR.soon }),
      composer,
    ]);

    root.appendChild(el("div", { class: "chat" }, [side, conv]));
  }

  panel.mount("chat", render);
})();
