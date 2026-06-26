// =================================================================================================
// comments.js — the Traktor Control Panel PLAN-REVIEW tab (milestone m6). The wow-factor tab:
// Google-Docs-style human review of the plan, the phase AFTER the AI-review (confer).
//
// THREE capabilities, all attaching to the m2 runtime (window.panel.*) and the m1 routes:
//
//   1. GOOGLE-DOCS-STYLE PLAN REVIEW.  Render the plan (GET /api/plan → milestones + decisions as
//      markdown) as readable prose. Select text → a floating "Skomentuj zaznaczone" CTA appears by
//      the selection → write a comment → it saves to disk (POST /api/comments, durable — survives a
//      server restart). Comments live as RIGHT-MARGIN cards aligned to their anchors.
//
//      ANCHORING (the familyhub technique — quote + nearest-heading-id, NO fragile char offsets):
//        • quote      = selection.toString().trim()  (capped ~4000 chars)
//        • anchor_key = the id of the nearest heading (h2/h3) at-or-above the selection (DOM walk-up,
//                       then a doc-order scan of headings preceding the selection)
//        • anchor_kind = "section" when a heading was found, else "document"
//      On reload: GET /api/comments?plan= and RE-LOCATE each comment — find its heading by
//      anchor_key, search for `quote` within that section, highlight + place the card. If the quote
//      can't be found, the comment is marked "detached" but STILL shown in the rail.
//
//      STATUS LIFECYCLE: open → addressed → resolved → wontfix, toggled on the card, persisted
//      (POST /api/comments re-writes the same id).
//
//   2. BIDIRECTIONAL MESSAGING.  A composer: pick a recipient (an agent id, or traktor/broadcast) +
//      a topic + a message → POST /api/messages/send {to, topic, message}. Shows an ack.
//
//   3. PLAN-GATE + POST-AI-REVIEW STATUS.  Render the confer verdict (confer.verdict) + a deep-link
//      "zobacz dyskusję" → window.panel.showTab('confer') (m7 renders the discussion). Render the
//      "PLAN-READY-FOR-REVIEW / teraz Twoja kolej" signal. NEVER blocks execution — render +
//      collect + signal only.
//
// I own EXACTLY this one served file. I add no CSS file (I reuse m2's class vocabulary + a small
// scoped <style> for the doc/rail layout) and I never touch server code.
// =================================================================================================

(function () {
  "use strict";

  // The plan id this tab reviews. The m1 store keys comments by `plan`; the plan route aggregates
  // the whole .ledger/planning, so we use a single stable id for "the whole plan" review surface.
  var PLAN_ID = "plan";
  var AUTHOR = "user";
  var QUOTE_CAP = 4000;

  // Status lifecycle order (the card cycles through these).
  var STATUSES = ["open", "addressed", "resolved", "wontfix"];
  var STATUS_LABEL = { open: "otwarty", addressed: "podjęty", resolved: "rozwiązany", wontfix: "odrzucony" };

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
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function slugify(s) {
    return String(s || "").toLowerCase().trim()
      .replace(/[^\w\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || "section";
  }

  // ---------------------------------------------------------------------------------------------
  // markdown → readable prose. Deliberately small (no external deps; the panel ships nothing) but
  // good enough for the milestone/decision docs: headings, lists, code fences, paragraphs, inline
  // code / bold / italic / links. CRUCIALLY: every h2/h3 gets a STABLE id (slug of its text, with a
  // doc-prefix + dedupe) — those ids are the anchor_keys comments hang off of.
  // ---------------------------------------------------------------------------------------------
  function renderMarkdown(md, idPrefix, usedIds) {
    var lines = String(md || "").replace(/\r\n?/g, "\n").split("\n");
    var html = [];
    var i = 0;
    var inList = false, listTag = "";

    function closeList() { if (inList) { html.push("</" + listTag + ">"); inList = false; listTag = ""; } }
    function headingId(text) {
      var base = idPrefix + "--" + slugify(text);
      var id = base, n = 2;
      while (usedIds[id]) { id = base + "-" + n; n++; }
      usedIds[id] = true;
      return id;
    }

    while (i < lines.length) {
      var line = lines[i];

      // fenced code block
      var fence = line.match(/^```(.*)$/);
      if (fence) {
        closeList();
        var buf = [];
        i++;
        while (i < lines.length && !/^```/.test(lines[i])) { buf.push(lines[i]); i++; }
        i++; // skip closing fence
        html.push('<pre class="md-pre"><code>' + esc(buf.join("\n")) + "</code></pre>");
        continue;
      }

      // headings
      var h = line.match(/^(#{1,6})\s+(.*)$/);
      if (h) {
        closeList();
        var level = h[1].length;
        var text = h[2].trim();
        if (level === 2 || level === 3) {
          var id = headingId(text);
          html.push("<h" + level + ' class="md-h" id="' + esc(id) + '" data-anchor-key="' + esc(id) + '">' + inline(text) + "</h" + level + ">");
        } else {
          html.push("<h" + level + ' class="md-h">' + inline(text) + "</h" + level + ">");
        }
        i++;
        continue;
      }

      // horizontal rule / frontmatter delimiter
      if (/^---\s*$/.test(line)) { closeList(); html.push('<hr class="md-hr">'); i++; continue; }

      // list items (- * or 1.)
      var ul = line.match(/^\s*[-*]\s+(.*)$/);
      var ol = line.match(/^\s*\d+\.\s+(.*)$/);
      if (ul || ol) {
        var want = ul ? "ul" : "ol";
        if (inList && listTag !== want) closeList();
        if (!inList) { listTag = want; html.push("<" + want + ' class="md-list">'); inList = true; }
        html.push("<li>" + inline((ul ? ul[1] : ol[1])) + "</li>");
        i++;
        continue;
      }

      // blank line
      if (/^\s*$/.test(line)) { closeList(); i++; continue; }

      // paragraph: gather consecutive non-blank, non-structural lines
      closeList();
      var para = [line];
      i++;
      while (i < lines.length && !/^\s*$/.test(lines[i]) && !/^(#{1,6}\s|```|\s*[-*]\s|\s*\d+\.\s|---\s*$)/.test(lines[i])) {
        para.push(lines[i]); i++;
      }
      html.push('<p class="md-p">' + inline(para.join(" ")) + "</p>");
    }
    closeList();
    return html.join("\n");
  }
  function inline(s) {
    // escape first, then re-introduce a safe inline subset
    var out = esc(s);
    out = out.replace(/`([^`]+)`/g, '<code class="md-code">$1</code>');
    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, "$1<em>$2</em>");
    out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (m, t, href) {
      if (!/^(https?:|#|\/)/.test(href)) return m;
      return '<a href="' + esc(href) + '" target="_blank" rel="noopener">' + t + "</a>";
    });
    return out;
  }

  // ---------------------------------------------------------------------------------------------
  // module state
  // ---------------------------------------------------------------------------------------------
  var state = {
    plan: null,        // { milestones, decisions, confer, repo }
    comments: [],      // the durable comment objects
    docEl: null,       // the rendered prose container
    railEl: null,      // the right-margin card rail
    rootEl: null,      // the whole tab root
    selectionCTA: null,// the floating "Skomentuj zaznaczone" button
    pending: null,     // a captured selection awaiting a comment body
  };

  // ---------------------------------------------------------------------------------------------
  // anchoring — capture
  // ---------------------------------------------------------------------------------------------
  // Find the nearest heading id at-or-above a DOM node: walk previousElementSibling / parent chain,
  // and as a fallback scan all headings in doc order keeping the last one that precedes the node.
  function nearestHeadingKey(node) {
    if (!node) return null;
    var startEl = node.nodeType === 1 ? node : node.parentElement;
    // 1) climb: for each ancestor, look at it + its previous siblings for a keyed heading
    var cur = startEl;
    while (cur && cur !== state.docEl) {
      var probe = cur;
      while (probe) {
        if (probe.nodeType === 1 && probe.hasAttribute && probe.hasAttribute("data-anchor-key")) {
          return probe.getAttribute("data-anchor-key");
        }
        // a heading may be a descendant's earlier sibling; check inside probe too (last keyed heading)
        if (probe.nodeType === 1 && probe.querySelectorAll) {
          var inner = probe.querySelectorAll("[data-anchor-key]");
          for (var qi = inner.length - 1; qi >= 0; qi--) {
            // accept only a descendant heading that precedes startEl:
            // heading.compareDocumentPosition(startEl) & DOCUMENT_POSITION_FOLLOWING(4)
            // means startEl follows the heading, i.e. the heading precedes it.
            if (inner[qi].compareDocumentPosition(startEl) & 4) {
              return inner[qi].getAttribute("data-anchor-key");
            }
          }
          // no descendant heading precedes startEl → don't short-circuit; keep climbing / fall through to doc-order fallback
        }
        probe = probe.previousElementSibling;
      }
      cur = cur.parentElement;
    }
    // 2) doc-order fallback: last heading whose position precedes the node
    var headings = state.docEl ? state.docEl.querySelectorAll("[data-anchor-key]") : [];
    var found = null;
    for (var k = 0; k < headings.length; k++) {
      var pos = headings[k].compareDocumentPosition(startEl || node);
      // startEl follows the heading?  Node.DOCUMENT_POSITION_FOLLOWING = 4
      if (pos & 4) found = headings[k].getAttribute("data-anchor-key");
      else break;
    }
    return found;
  }

  function captureSelection() {
    var sel = window.getSelection && window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
    var quote = sel.toString().trim();
    if (!quote) return null;
    var range = sel.getRangeAt(0);
    // the selection must be inside our doc
    if (!state.docEl || !state.docEl.contains(range.commonAncestorContainer)) return null;
    if (quote.length > QUOTE_CAP) quote = quote.slice(0, QUOTE_CAP);
    var anchorKey = nearestHeadingKey(range.startContainer);
    var rect = range.getBoundingClientRect();
    return {
      quote: quote,
      anchor_key: anchorKey,
      anchor_kind: anchorKey ? "section" : "document",
      rect: rect,
    };
  }

  // ---------------------------------------------------------------------------------------------
  // anchoring — re-locate on load. Find the heading by anchor_key, then search the section's text
  // for `quote` and wrap the first match in a highlight <mark>. Returns the mark element or null
  // (null ⇒ detached). When anchor is "document" or the heading vanished, search the whole doc.
  // ---------------------------------------------------------------------------------------------
  function sectionNodes(anchorKey) {
    // Return the flow nodes belonging to a section: the heading and everything until the next
    // same-or-higher heading. If no key/heading, return all top-level doc children.
    if (!state.docEl) return [];
    var children = Array.prototype.slice.call(state.docEl.children);
    if (!anchorKey) return children;
    var headEl = state.docEl.querySelector('[data-anchor-key="' + cssEscape(anchorKey) + '"]');
    if (!headEl) return children; // heading gone → search whole doc
    var startLevel = parseInt(headEl.tagName.slice(1), 10) || 2;
    var out = [headEl];
    var n = headEl.nextElementSibling;
    while (n) {
      if (/^H[1-6]$/.test(n.tagName)) {
        var lvl = parseInt(n.tagName.slice(1), 10);
        if (lvl <= startLevel) break;
      }
      out.push(n);
      n = n.nextElementSibling;
    }
    return out;
  }
  function cssEscape(s) {
    if (window.CSS && CSS.escape) return CSS.escape(s);
    return String(s).replace(/["\\]/g, "\\$&");
  }

  // Highlight the first occurrence of `quote` within a set of nodes. Returns the <mark> or null.
  function highlightQuote(nodes, quote, commentId) {
    if (!quote) return null;
    var needle = quote.replace(/\s+/g, " ").trim();
    if (!needle) return null;
    for (var i = 0; i < nodes.length; i++) {
      var mark = highlightInNode(nodes[i], needle, commentId);
      if (mark) return mark;
    }
    return null;
  }
  function highlightInNode(node, needle, commentId) {
    // collect text nodes and a normalized concatenation, then map a match span back to text nodes.
    var walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, null);
    var texts = [], full = "";
    var t;
    while ((t = walker.nextNode())) {
      // skip text already inside a mark (avoid nested highlights)
      if (t.parentElement && t.parentElement.closest && t.parentElement.closest("mark.cm-hl")) continue;
      texts.push({ node: t, start: full.length, raw: t.nodeValue });
      full += t.nodeValue;
    }
    // normalize whitespace for matching (positions map back via a normalized→raw index table)
    var normFull = "", map = []; // map[normIndex] = rawIndex
    for (var c = 0; c < full.length; c++) {
      var ch = full[c];
      if (/\s/.test(ch)) {
        if (normFull.length && normFull[normFull.length - 1] === " ") continue; // collapse
        normFull += " "; map.push(c);
      } else { normFull += ch; map.push(c); }
    }
    var idx = normFull.indexOf(needle);
    if (idx === -1) return null;
    var rawStart = map[idx];
    var rawEnd = map[Math.min(idx + needle.length - 1, map.length - 1)] + 1;
    return wrapRange(texts, rawStart, rawEnd, commentId);
  }
  function wrapRange(texts, rawStart, rawEnd, commentId) {
    // find the text node + offset for rawStart / rawEnd, build a Range, surround with a <mark>.
    var startInfo = locate(texts, rawStart), endInfo = locate(texts, rawEnd);
    if (!startInfo || !endInfo) return null;
    try {
      var range = document.createRange();
      range.setStart(startInfo.node, startInfo.offset);
      range.setEnd(endInfo.node, endInfo.offset);
      var mark = document.createElement("mark");
      mark.className = "cm-hl";
      mark.setAttribute("data-comment", commentId);
      range.surroundContents(mark);
      return mark;
    } catch (e) {
      // surroundContents throws if the range crosses element boundaries; fall back to no highlight.
      return null;
    }
  }
  function locate(texts, rawPos) {
    for (var i = 0; i < texts.length; i++) {
      var t = texts[i];
      if (rawPos >= t.start && rawPos <= t.start + t.raw.length) {
        return { node: t.node, offset: rawPos - t.start };
      }
    }
    return null;
  }

  // ---------------------------------------------------------------------------------------------
  // persistence — POST /api/comments (durable on disk; server stamps created/updated + id if absent)
  // ---------------------------------------------------------------------------------------------
  function persist(comment) {
    return window.panel.fetchJSON("/api/comments", { method: "POST", body: comment })
      .then(function (resp) {
        // server returns {ok, id, count, comment}; adopt its id/timestamps
        if (resp && resp.comment) return resp.comment;
        if (resp && resp.id && !comment.id) comment.id = resp.id;
        return comment;
      });
  }

  function loadComments() {
    return window.panel.fetchJSON("/api/comments?plan=" + encodeURIComponent(PLAN_ID))
      .then(function (arr) { state.comments = Array.isArray(arr) ? arr : []; return state.comments; })
      .catch(function () { state.comments = []; return state.comments; });
  }

  // ---------------------------------------------------------------------------------------------
  // rendering the tab
  // ---------------------------------------------------------------------------------------------
  function render(root) {
    state.rootEl = root;
    root.innerHTML = "";
    injectScopedStyle();

    // 1) gate / post-AI-review banner
    root.appendChild(buildGateBanner());

    // 2) the review surface: prose document + right-margin rail (two columns)
    var review = el("div", { class: "cm-review panel" });
    var docCol = el("article", { class: "cm-doc", id: "cm-doc", "aria-label": "Plan do recenzji" });
    var rail = el("aside", { class: "cm-rail", id: "cm-rail", "aria-label": "Komentarze" });
    state.docEl = docCol;
    state.railEl = rail;
    review.appendChild(docCol);
    review.appendChild(rail);
    root.appendChild(review);

    // 3) messaging composer
    root.appendChild(buildComposer());

    // the floating selection CTA (added to body so it can be positioned over the viewport)
    ensureSelectionCTA();
    wireSelection();

    // load plan + comments, then paint
    refreshAll();

    // live: when an agent beats with attention, a new confer turn, etc., re-pull the gate banner.
    if (window.panel && window.panel.on) {
      window.panel.on("confer", function () { refreshPlan(); });
    }
    return root;
  }

  function refreshAll() {
    refreshPlan();
  }

  function refreshPlan() {
    return window.panel.fetchJSON("/api/plan")
      .then(function (plan) {
        state.plan = plan || {};
        paintDoc();
        updateGateBanner();
        return loadComments();
      })
      .then(function () { paintComments(); })
      .catch(function (err) {
        if (state.docEl) {
          state.docEl.innerHTML = '<p class="muted">Nie udało się wczytać planu: ' + esc(err && err.message || err) + "</p>";
        }
      });
  }

  // paint the markdown prose; collect heading ids for anchoring as we go.
  function paintDoc() {
    var plan = state.plan || {};
    var usedIds = Object.create(null);
    var parts = [];

    var milestones = Array.isArray(plan.milestones) ? plan.milestones : [];
    var decisions = Array.isArray(plan.decisions) ? plan.decisions : [];

    parts.push('<div class="cm-doc-head"><h1 class="cm-title">Plan run' + (plan.repo ? " · " + esc(plan.repo) : "") + "</h1>" +
      '<p class="muted cm-doc-sub">Recenzja ludzka — po AI-review. Zaznacz fragment, aby skomentować.</p></div>');

    if (milestones.length) {
      parts.push('<section class="cm-group"><h2 class="md-h cm-grouphead" id="grp--milestones" data-anchor-key="grp--milestones">Milestones</h2></section>');
      milestones.forEach(function (m) {
        var prefix = slugify(m.name.replace(/\.md$/, ""));
        parts.push('<section class="cm-mdoc" data-doc="' + esc(m.name) + '">');
        parts.push(renderMarkdown(m.text, prefix, usedIds));
        parts.push("</section>");
      });
    }
    if (decisions.length) {
      parts.push('<section class="cm-group"><h2 class="md-h cm-grouphead" id="grp--decisions" data-anchor-key="grp--decisions">Decisions</h2></section>');
      decisions.forEach(function (d) {
        var prefix = slugify(d.name.replace(/\.md$/, ""));
        parts.push('<section class="cm-mdoc" data-doc="' + esc(d.name) + '">');
        parts.push(renderMarkdown(d.text, prefix, usedIds));
        parts.push("</section>");
      });
    }
    if (!milestones.length && !decisions.length) {
      parts.push('<p class="muted">Brak dokumentów planu w .ledger/planning/ (milestones/decisions). Tab jest gotowy — pojawią się tu, gdy planista je doda.</p>');
    }
    state.docEl.innerHTML = parts.join("\n");
  }

  // re-locate every comment and place its card in the rail.
  function paintComments() {
    if (!state.railEl) return;
    // clear old highlights + cards
    Array.prototype.slice.call(state.docEl.querySelectorAll("mark.cm-hl")).forEach(function (m) {
      var parent = m.parentNode;
      while (m.firstChild) parent.insertBefore(m.firstChild, m);
      parent.removeChild(m);
      parent.normalize && parent.normalize();
    });
    state.railEl.innerHTML = "";

    var comments = state.comments.slice().sort(sortByDocPosition);
    var header = el("div", { class: "cm-rail-head" }, [
      el("span", { class: "cm-rail-title", text: "Komentarze" }),
      el("span", { class: "badge", text: String(comments.length) }),
    ]);
    state.railEl.appendChild(header);

    if (!comments.length) {
      state.railEl.appendChild(el("p", { class: "muted cm-rail-empty", text: "Zaznacz tekst w planie po lewej, aby dodać pierwszy komentarz." }));
    }

    comments.forEach(function (c) {
      var mark = null;
      var detached = true;
      if (c.quote) {
        var nodes = sectionNodes(c.anchor_key);
        mark = highlightQuote(nodes, c.quote, c.id);
        if (!mark && c.anchor_key) {
          // section search failed — try the whole doc before declaring detached
          mark = highlightQuote(Array.prototype.slice.call(state.docEl.children), c.quote, c.id);
        }
        detached = !mark;
      }
      var card = buildCard(c, detached);
      state.railEl.appendChild(card);
      if (mark) {
        mark.setAttribute("data-card", c.id);
        // hover/click linking between mark and card
        mark.addEventListener("click", function () { focusCard(c.id); });
        card.addEventListener("mouseenter", function () { mark.classList.add("cm-hl-active"); });
        card.addEventListener("mouseleave", function () { mark.classList.remove("cm-hl-active"); });
        // vertically align the card near its highlight
        alignCardToMark(card, mark);
      }
    });
  }

  // place a card roughly at the vertical offset of its highlight (best-effort margin alignment).
  function alignCardToMark(card, mark) {
    try {
      var docRect = state.docEl.getBoundingClientRect();
      var markRect = mark.getBoundingClientRect();
      var top = Math.max(0, markRect.top - docRect.top);
      card.style.marginTop = (card.previousElementSibling && card.previousElementSibling.classList.contains("cm-card")) ? "" : top + "px";
      card.setAttribute("data-anchor-top", String(Math.round(top)));
    } catch (e) { /* layout not ready — leave default flow */ }
  }

  function sortByDocPosition(a, b) {
    // order cards by where their anchor heading sits in the doc; detached/unkeyed go last.
    var ai = anchorIndex(a.anchor_key), bi = anchorIndex(b.anchor_key);
    if (ai !== bi) return ai - bi;
    return String(a.created || "").localeCompare(String(b.created || ""));
  }
  function anchorIndex(key) {
    if (!key || !state.docEl) return 1e9;
    var heads = Array.prototype.slice.call(state.docEl.querySelectorAll("[data-anchor-key]"));
    for (var i = 0; i < heads.length; i++) if (heads[i].getAttribute("data-anchor-key") === key) return i;
    return 1e9;
  }

  function focusCard(id) {
    var card = state.railEl.querySelector('[data-card="' + cssEscape(id) + '"]');
    if (card) {
      card.scrollIntoView({ behavior: "smooth", block: "center" });
      card.classList.add("cm-card-flash");
      setTimeout(function () { card.classList.remove("cm-card-flash"); }, 1200);
    }
  }

  // ---------------------------------------------------------------------------------------------
  // a comment card
  // ---------------------------------------------------------------------------------------------
  function buildCard(c, detached) {
    var status = STATUSES.indexOf(c.status) === -1 ? "open" : c.status;
    var card = el("div", { class: "cm-card node" + (detached ? " cm-detached" : ""), "data-card": c.id });

    var head = el("div", { class: "cm-card-head" }, [
      el("span", { class: "cm-author", text: c.author || AUTHOR }),
      el("span", { class: "cm-status cm-status-" + status, text: STATUS_LABEL[status] || status }),
    ]);
    card.appendChild(head);

    if (c.quote) {
      card.appendChild(el("blockquote", { class: "cm-quote", text: '“' + c.quote.slice(0, 220) + (c.quote.length > 220 ? "…" : "") + '”' }));
    }
    if (detached) {
      card.appendChild(el("p", { class: "cm-detached-note", text: "⚓ odłączony — nie odnaleziono cytatu w planie (tekst mógł się zmienić)." }));
    }
    card.appendChild(el("p", { class: "cm-body", text: c.body || "" }));

    var foot = el("div", { class: "cm-card-foot" });
    // status cycle button
    var next = STATUSES[(STATUSES.indexOf(status) + 1) % STATUSES.length];
    foot.appendChild(el("button", {
      class: "btn ghost cm-mini", title: "Zmień status",
      onclick: function () { cycleStatus(c, next); },
      text: "→ " + (STATUS_LABEL[next] || next),
    }));
    if (c.anchor_key) foot.appendChild(el("span", { class: "pill cm-anchor", text: c.anchor_kind === "section" ? "§ " + c.anchor_key.replace(/^.*?--/, "") : "doc" }));
    card.appendChild(foot);
    return card;
  }

  function cycleStatus(c, next) {
    var updated = Object.assign({}, c, { status: next });
    persist(updated).then(function (saved) {
      var idx = state.comments.findIndex(function (x) { return x.id === c.id; });
      if (idx >= 0) state.comments[idx] = saved;
      paintComments();
    }).catch(function (err) { flash("Nie zapisano statusu: " + (err.message || err), true); });
  }

  // ---------------------------------------------------------------------------------------------
  // the floating "Skomentuj zaznaczone" CTA + selection wiring
  // ---------------------------------------------------------------------------------------------
  function ensureSelectionCTA() {
    if (state.selectionCTA) return;
    var cta = el("button", {
      class: "btn primary cm-sel-cta", type: "button",
      text: "Skomentuj zaznaczone",
      onclick: openComposerForSelection,
    });
    cta.style.display = "none";
    document.body.appendChild(cta);
    state.selectionCTA = cta;
  }

  function wireSelection() {
    document.addEventListener("selectionchange", onSelectionChange);
    // hide the CTA when clicking elsewhere (but not when clicking the CTA itself)
    document.addEventListener("mousedown", function (e) {
      if (state.selectionCTA && e.target !== state.selectionCTA) {
        // defer so a click on the CTA still fires
        setTimeout(maybeHideCTA, 0);
      }
    });
    window.addEventListener("scroll", maybeHideCTA, true);
  }

  function onSelectionChange() {
    // only act when our tab is visible and the selection is inside the doc
    if (!isVisible()) { hideCTA(); return; }
    var cap = captureSelection();
    if (!cap) { hideCTA(); return; }
    state.pending = cap;
    showCTAAt(cap.rect);
  }
  function isVisible() {
    var scene = document.getElementById("mount-comments");
    if (!scene) return false;
    var sec = scene.closest(".scene");
    return sec ? sec.classList.contains("on") : true;
  }
  function showCTAAt(rect) {
    var cta = state.selectionCTA;
    if (!cta || !rect) return;
    cta.style.display = "inline-flex";
    var top = window.scrollY + rect.top - cta.offsetHeight - 8;
    var left = window.scrollX + rect.left + (rect.width / 2) - (cta.offsetWidth / 2);
    if (top < window.scrollY + 4) top = window.scrollY + rect.bottom + 8; // flip below if no room above
    cta.style.top = Math.max(4, top) + "px";
    cta.style.left = Math.max(4, left) + "px";
  }
  function maybeHideCTA() {
    var sel = window.getSelection && window.getSelection();
    if (!sel || sel.isCollapsed || !sel.toString().trim()) hideCTA();
  }
  function hideCTA() { if (state.selectionCTA) state.selectionCTA.style.display = "none"; }

  // open an inline composer popover for the pending selection
  function openComposerForSelection() {
    if (!state.pending) return;
    var pending = state.pending;
    hideCTA();
    var existing = document.getElementById("cm-new-pop");
    if (existing) existing.remove();

    var pop = el("div", { class: "cm-pop panel", id: "cm-new-pop" });
    pop.appendChild(el("p", { class: "cm-pop-quote", text: '“' + pending.quote.slice(0, 180) + (pending.quote.length > 180 ? "…" : "") + '”' }));
    var anchorNote = pending.anchor_key ? "§ " + pending.anchor_key.replace(/^.*?--/, "") : "dokument (brak nagłówka powyżej)";
    pop.appendChild(el("p", { class: "muted cm-pop-anchor", text: "kotwica: " + anchorNote }));
    var ta = el("textarea", { class: "text cm-pop-ta", placeholder: "Twój komentarz…", rows: "3" });
    pop.appendChild(ta);
    var row = el("div", { class: "cm-pop-row" }, [
      el("button", { class: "btn primary", text: "Zapisz komentarz", onclick: function () { saveNewComment(pending, ta.value); pop.remove(); } }),
      el("button", { class: "btn ghost", text: "Anuluj", onclick: function () { pop.remove(); } }),
    ]);
    pop.appendChild(row);
    document.body.appendChild(pop);
    // position near the selection
    // re-read the live selection rect at open time so an inner scroll of .cm-doc
    // between selecting and clicking doesn't leave us anchored to a stale viewport rect
    var live = captureSelection();
    var rect = (live && live.rect) || pending.rect;
    var top = window.scrollY + rect.bottom + 8;
    var left = window.scrollX + rect.left;
    // keep the popover on-screen vertically (it can be tall once the textarea renders)
    var maxTop = window.scrollY + window.innerHeight - pop.offsetHeight - 8;
    top = Math.max(window.scrollY + 8, Math.min(top, maxTop));
    pop.style.top = top + "px";
    pop.style.left = Math.max(8, Math.min(left, window.scrollX + window.innerWidth - 340)) + "px";
    ta.focus();
  }

  function saveNewComment(pending, body) {
    body = (body || "").trim();
    if (!body) { flash("Komentarz jest pusty.", true); return; }
    var comment = {
      plan: PLAN_ID,
      body: body,
      quote: pending.quote,
      anchor_key: pending.anchor_key || null,
      anchor_kind: pending.anchor_kind,
      author: AUTHOR,
      createdAt: new Date().toISOString(),
      status: "open",
    };
    persist(comment).then(function (saved) {
      // adopt the server's canonical object (with id + timestamps) and repaint
      state.comments.push(saved);
      paintComments();
      flash("Komentarz zapisany (trwale na dysku).");
    }).catch(function (err) { flash("Nie zapisano komentarza: " + (err.message || err), true); });
  }

  // ---------------------------------------------------------------------------------------------
  // gate / post-AI-review banner
  // ---------------------------------------------------------------------------------------------
  function buildGateBanner() {
    var wrap = el("div", { class: "cm-gate", id: "cm-gate" });
    return wrap;
  }
  function updateGateBanner() {
    var wrap = document.getElementById("cm-gate");
    if (!wrap) return;
    wrap.innerHTML = "";
    var confer = (state.plan && state.plan.confer) || {};
    var verdict = confer.verdict || null;
    var conferId = confer.confer_id || null;

    // the readiness signal — non-blocking, draws the eye via .banner-attention (warn/traktor, never red)
    var banner = el("div", { class: "banner-attention" });
    banner.appendChild(el("span", { html: "<b>PLAN-READY-FOR-REVIEW</b> — plan jest po AI-review. Teraz Twoja kolej: przejrzyj i komentuj." }));
    wrap.appendChild(banner);

    // post-AI-review status row: verdict + deep-link to the confer discussion (m7)
    var status = el("div", { class: "panel2 cm-status-row" });
    var left = el("div", { class: "cm-status-left" });
    left.appendChild(el("span", { class: "cm-status-lbl", text: "Po AI-review:" }));
    if (verdict) {
      left.appendChild(el("span", { class: "badge cm-verdict cm-verdict-" + slugify(verdict), text: "werdykt: " + verdict }));
    } else {
      left.appendChild(el("span", { class: "muted", text: "brak zapisanego werdyktu (jeszcze nie skonferowano)" }));
    }
    if (conferId) left.appendChild(el("span", { class: "pill", text: conferId }));
    status.appendChild(left);

    var link = el("button", {
      class: "btn", title: "Otwórz dyskusję w zakładce Confer",
      text: "zobacz dyskusję →",
      onclick: function () { if (window.panel && window.panel.showTab) window.panel.showTab("confer"); },
    });
    status.appendChild(link);
    wrap.appendChild(status);
  }

  // ---------------------------------------------------------------------------------------------
  // messaging composer (POST /api/messages/send) — bidirectional: send to an agent / thread.
  // ---------------------------------------------------------------------------------------------
  function buildComposer() {
    var panel = el("section", { class: "panel cm-composer" });
    panel.appendChild(el("h2", { class: "cm-section-title", text: "Wyślij wiadomość" }));
    panel.appendChild(el("p", { class: "muted cm-section-sub", text: "Napisz do agenta lub wątku jako Ty (user). Wiadomość zapisuje się jako trwały wątek w Ledgerze." }));

    var to = el("input", { class: "text cm-to", placeholder: "do kogo (np. peasant-m6, traktor, broadcast)", list: "cm-to-list" });
    var dl = el("datalist", { id: "cm-to-list" }, [
      el("option", { value: "traktor" }), el("option", { value: "broadcast" }),
    ]);
    var topic = el("input", { class: "text cm-topic", placeholder: "temat (np. review, blocker, question)" });
    var msg = el("textarea", { class: "text cm-msg", placeholder: "Twoja wiadomość…", rows: "3" });

    var send = el("button", {
      class: "btn primary", text: "Wyślij",
      onclick: function () { sendMessage(to.value, topic.value, msg.value, function () { msg.value = ""; }); },
    });
    var ack = el("span", { class: "cm-ack muted", id: "cm-msg-ack" });

    var grid = el("div", { class: "cm-composer-grid" }, [
      el("label", { class: "field" }, [el("span", { class: "field-label", text: "Do" }), to, dl]),
      el("label", { class: "field" }, [el("span", { class: "field-label", text: "Temat" }), topic]),
    ]);
    panel.appendChild(grid);
    panel.appendChild(el("label", { class: "field" }, [el("span", { class: "field-label", text: "Wiadomość" }), msg]));
    panel.appendChild(el("div", { class: "cm-composer-foot" }, [send, ack]));
    return panel;
  }

  function sendMessage(to, topic, message, onOk) {
    to = (to || "").trim(); topic = (topic || "").trim(); message = (message || "").trim();
    var ack = document.getElementById("cm-msg-ack");
    if (!to || !topic || !message) { setAck(ack, "Uzupełnij: do / temat / wiadomość.", true); return; }
    setAck(ack, "wysyłanie…", false);
    window.panel.fetchJSON("/api/messages/send", { method: "POST", body: { to: to, topic: topic, message: message } })
      .then(function (resp) {
        if (resp && resp.ok) { setAck(ack, "✓ wysłano do " + to + " (trwały wątek w Ledgerze)", false); if (onOk) onOk(); }
        else setAck(ack, "Nie wysłano: " + ((resp && resp.stderr) || "błąd serwera"), true);
      })
      .catch(function (err) { setAck(ack, "Nie wysłano: " + (err.message || err), true); });
  }
  function setAck(node, text, isErr) {
    if (!node) return;
    node.textContent = text;
    node.classList.toggle("cm-ack-err", !!isErr);
  }

  // a transient toast for save acks
  function flash(text, isErr) {
    var t = el("div", { class: "cm-toast" + (isErr ? " cm-toast-err" : ""), text: text });
    document.body.appendChild(t);
    requestAnimationFrame(function () { t.classList.add("cm-toast-on"); });
    setTimeout(function () { t.classList.remove("cm-toast-on"); setTimeout(function () { t.remove(); }, 300); }, 2600);
  }

  // ---------------------------------------------------------------------------------------------
  // scoped styles — the doc/rail two-column layout, highlights, popover, toasts. Reuses m2's vars
  // and class vocabulary; this only adds what m2 can't know about (this tab's bespoke layout).
  // ---------------------------------------------------------------------------------------------
  function injectScopedStyle() {
    if (document.getElementById("cm-style")) return;
    var css = [
      ".cm-gate{margin:0 0 16px}",
      ".cm-status-row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:10px}",
      ".cm-status-left{display:flex;align-items:center;gap:8px;flex-wrap:wrap}",
      ".cm-status-lbl{font-size:12px;color:var(--dim);text-transform:uppercase;letter-spacing:.4px;font-weight:600}",
      ".cm-verdict-approved,.cm-verdict-ship,.cm-verdict-go{color:var(--ok);border-color:var(--ok)}",
      ".cm-verdict-blocked,.cm-verdict-revise{color:var(--warn);border-color:var(--warn)}",
      // review surface: prose + right rail
      ".cm-review{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:22px;align-items:start}",
      ".cm-doc{min-width:0;max-height:72vh;overflow:auto;padding-right:6px;line-height:1.6}",
      ".cm-doc .cm-title{font-size:20px;margin:0 0 4px}",
      ".cm-doc-sub{margin:0 0 14px;font-size:13px}",
      ".cm-doc .md-h{scroll-margin-top:12px;letter-spacing:-.2px}",
      ".cm-doc h2.md-h{font-size:17px;margin:20px 0 8px;color:var(--ink);border-bottom:1px solid var(--line);padding-bottom:5px}",
      ".cm-doc h3.md-h{font-size:14.5px;margin:16px 0 6px;color:var(--traktor)}",
      ".cm-grouphead{color:var(--peasant)!important;text-transform:uppercase;letter-spacing:.5px;font-size:13px!important}",
      ".cm-doc .md-p{margin:8px 0;color:var(--ink)}",
      ".cm-doc .md-list{margin:8px 0 8px 18px;color:var(--ink)}",
      ".cm-doc .md-list li{margin:3px 0}",
      ".cm-doc .md-pre{background:#0b0e13;border:1px solid var(--line);border-radius:9px;padding:10px 12px;overflow:auto;font-size:12.5px}",
      ".cm-doc .md-code,.cm-doc code{font-family:ui-monospace,Menlo,monospace;font-size:12.5px;background:#0b0e13;border:1px solid var(--line);border-radius:5px;padding:1px 5px}",
      ".cm-doc .md-pre code{border:0;padding:0;background:transparent}",
      ".cm-doc .md-hr{border:0;border-top:1px solid var(--line);margin:16px 0}",
      ".cm-mdoc{padding:4px 0}",
      // highlight marks
      "mark.cm-hl{background:rgba(244,162,89,.22);color:inherit;border-bottom:2px solid var(--traktor);border-radius:2px;cursor:pointer;padding:0 1px}",
      "mark.cm-hl-active{background:rgba(244,162,89,.42)}",
      // the rail
      ".cm-rail{min-width:0;position:relative}",
      ".cm-rail-head{display:flex;align-items:center;gap:8px;margin:0 0 10px}",
      ".cm-rail-title{font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.5px;color:var(--dim)}",
      ".cm-rail-empty{font-size:13px}",
      ".cm-card{margin:0 0 10px;transition:box-shadow .2s,border-color .2s}",
      ".cm-card-flash{box-shadow:0 0 0 3px rgba(244,162,89,.3);border-color:var(--traktor)}",
      ".cm-detached{border-style:dashed;border-color:var(--warn)}",
      ".cm-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px}",
      ".cm-author{font-family:ui-monospace,monospace;font-size:11px;color:var(--human)}",
      ".cm-status{font-size:10.5px;font-weight:600;text-transform:uppercase;letter-spacing:.4px;padding:2px 7px;border-radius:999px;border:1px solid var(--line)}",
      ".cm-status-open{color:var(--warn);border-color:var(--warn)}",
      ".cm-status-addressed{color:var(--peasant);border-color:var(--peasant)}",
      ".cm-status-resolved{color:var(--ok);border-color:var(--ok)}",
      ".cm-status-wontfix{color:var(--faint)}",
      ".cm-quote{margin:0 0 6px;padding:4px 0 4px 9px;border-left:2px solid var(--traktor);color:var(--dim);font-size:12px;font-style:italic}",
      ".cm-body{margin:4px 0 8px;font-size:13.5px;color:var(--ink);white-space:pre-wrap}",
      ".cm-detached-note{font-size:11.5px;color:var(--warn);margin:0 0 6px}",
      ".cm-card-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap}",
      ".cm-mini{padding:3px 9px;font-size:11.5px}",
      ".cm-anchor{font-size:10.5px}",
      // floating selection CTA
      ".cm-sel-cta{position:absolute;z-index:9999;box-shadow:0 6px 22px rgba(0,0,0,.45);font-size:12.5px;padding:6px 12px}",
      // new-comment popover
      ".cm-pop{position:absolute;z-index:9998;width:320px;box-shadow:0 10px 34px rgba(0,0,0,.5);padding:14px}",
      ".cm-pop-quote{margin:0 0 4px;font-size:12px;font-style:italic;color:var(--dim)}",
      ".cm-pop-anchor{margin:0 0 8px;font-size:11px}",
      ".cm-pop-ta{margin:0 0 10px}",
      ".cm-pop-row{display:flex;gap:8px}",
      // composer
      ".cm-composer{margin-top:16px}",
      ".cm-section-title{font-size:16px;margin:0 0 4px}",
      ".cm-section-sub{margin:0 0 12px;font-size:13px}",
      ".cm-composer-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}",
      ".cm-composer-foot{display:flex;align-items:center;gap:12px;margin-top:6px}",
      ".cm-ack{font-size:12.5px}",
      ".cm-ack-err{color:var(--bad)}",
      // toast
      ".cm-toast{position:fixed;bottom:22px;left:50%;transform:translateX(-50%) translateY(12px);z-index:10000;background:var(--panel);border:1px solid var(--ok);color:var(--ink);border-radius:10px;padding:10px 16px;font-size:13px;opacity:0;transition:.3s;box-shadow:0 10px 30px rgba(0,0,0,.5)}",
      ".cm-toast-on{opacity:1;transform:translateX(-50%) translateY(0)}",
      ".cm-toast-err{border-color:var(--bad)}",
      "@media(max-width:820px){.cm-review{grid-template-columns:1fr}.cm-doc{max-height:none}.cm-composer-grid{grid-template-columns:1fr}}",
    ].join("\n");
    var style = el("style", { id: "cm-style", html: css });
    document.head.appendChild(style);
  }

  // ---------------------------------------------------------------------------------------------
  // attach to the m2 runtime
  // ---------------------------------------------------------------------------------------------
  function attach() {
    if (!window.panel || !window.panel.mount) {
      // runtime not ready yet — retry on next tick (app.js loads first, but be defensive)
      return setTimeout(attach, 30);
    }
    window.panel.mount("comments", render);
  }
  attach();
})();
