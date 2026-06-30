// =================================================================================================
// comments.js — the Traktor Control Panel PLAN-REVIEW tab (milestone m6), reskinned to the
// "Command Center" design system (frosted glass · Geist · glow · mission-control callouts).
//
// THE WOW-FACTOR TAB: a Google-Docs-style human review of the plan, the phase AFTER the AI-review
// (confer). Behaviour is unchanged from the original; only the surface is rebuilt to the new
// aesthetic — beautifully typeset prose on a frosted reading surface, elegant margin-comment cards
// on a right rail joined to their highlights by drawn connector lines, glow highlight marks, a glass
// selection chip near the cursor, premium composer + status controls, and a mission-control
// post-AI-review banner.
//
// THREE capabilities, all attaching to the m2 runtime (window.panel.*) and the m1 routes:
//
//   1. GOOGLE-DOCS-STYLE PLAN REVIEW.  Render the plan (GET /api/plan → milestones + decisions as
//      markdown) as readable prose. Select text → a floating "Comment on selection" glass chip
//      appears by the selection → write a comment → it saves to disk (POST /api/comments, durable —
//      survives a server restart). Comments live as RIGHT-MARGIN cards aligned to their anchors,
//      tied to their highlight by an SVG connector line.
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
//      "See discussion" → window.panel.showTab('confer') (m7 renders the discussion). Render the
//      "PLAN-READY-FOR-REVIEW / your turn now" signal. NEVER blocks execution — render +
//      collect + signal only.
//
// I own EXACTLY this one served file. I add no CSS file (I reuse m2's class vocabulary + palette
// vars via a small scoped <style> under .review for this tab's bespoke layout) and never touch
// server code.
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
  var STATUS_LABEL = { open: "open", addressed: "addressed", resolved: "resolved", wontfix: "won't fix" };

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
  function svgEl(tag, attrs) {
    var node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { if (attrs[k] != null) node.setAttribute(k, attrs[k]); });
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
  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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
    connectorSvg: null,// the SVG layer drawing highlight↔card connector lines
    rootEl: null,      // the whole tab root (.review)
    reviewEl: null,    // the doc+rail grid (positioning context for connectors)
    selectionCTA: null,// the floating "Comment on selection" glass chip
    pending: null,     // a captured selection awaiting a comment body
    connectorRAF: 0,   // pending requestAnimationFrame id for connector redraws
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
    root.classList.add("review");
    injectScopedStyle();

    // 1) gate / post-AI-review banner (the mission-control callout)
    root.appendChild(buildGateBanner());

    // 2) the review surface: prose document + right-margin rail (two columns) + a connector layer.
    var review = el("div", { class: "cm-review panel" });
    var docCol = el("article", { class: "cm-doc", id: "cm-doc", "aria-label": "Plan under review" });
    var rail = el("aside", { class: "cm-rail", id: "cm-rail", "aria-label": "Comments" });
    // the SVG layer that draws connector lines from each highlight to its margin card. It sits
    // behind the cards but above the prose; pointer-events:none so it never eats clicks.
    var connectors = svgEl("svg", { class: "cm-connectors", "aria-hidden": "true" });
    state.docEl = docCol;
    state.railEl = rail;
    state.connectorSvg = connectors;
    state.reviewEl = review;
    review.appendChild(connectors);
    review.appendChild(docCol);
    review.appendChild(rail);
    root.appendChild(review);

    // 3) messaging composer
    root.appendChild(buildComposer());

    // the floating selection chip (added to body so it can be positioned over the viewport)
    ensureSelectionCTA();
    wireSelection();

    // load plan + comments, then paint
    refreshAll();

    // live: a confer turn changes only the gate/verdict, not the plan documents — so refresh ONLY the
    // post-AI-review banner. We deliberately do NOT call the full refreshPlan() here: that would
    // re-fetch /api/plan and rebuild the whole prose via paintDoc() (innerHTML wipe), destroying any
    // in-progress drag-selection + the floating CTA chip and needlessly rebuilding highlights/connectors.
    if (window.panel && window.panel.on) {
      window.panel.on("confer", function () {
        window.panel.fetchJSON("/api/plan")
          .then(function (p) { state.plan = p || {}; updateGateBanner(); })
          .catch(function () {});
      });
    }
    // keep connector lines glued to their anchors as the doc scrolls / the viewport resizes.
    docCol.addEventListener("scroll", scheduleConnectors, { passive: true });
    rail.addEventListener("scroll", scheduleConnectors, { passive: true });
    window.addEventListener("resize", scheduleConnectors);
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
          state.docEl.innerHTML = '<p class="muted">Could not load the plan: ' + esc(err && err.message || err) + "</p>";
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

    parts.push('<header class="cm-doc-head">' +
      '<span class="cm-doc-kicker">Plan run' + (plan.repo ? " · " + esc(plan.repo) : "") + "</span>" +
      '<h1 class="cm-title">Plan review</h1>' +
      '<p class="cm-doc-sub">Human review — after the AI review. Select any passage to leave a margin comment.</p></header>');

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
      parts.push('<p class="muted cm-empty-doc">No plan documents in .ledger/planning/ (milestones/decisions). The tab is ready — they will appear here once the planner adds them.</p>');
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
      el("span", { class: "cm-rail-title", text: "Comments" }),
      el("span", { class: "badge cm-rail-count", text: String(comments.length) }),
    ]);
    state.railEl.appendChild(header);

    if (!comments.length) {
      state.railEl.appendChild(el("div", { class: "cm-rail-empty node" }, [
        el("span", { class: "cm-rail-empty-mark", "aria-hidden": "true", text: "“ ”" }),
        el("p", { class: "muted", text: "Select text in the plan on the left to add the first comment." }),
      ]));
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
        card.addEventListener("mouseenter", function () { mark.classList.add("cm-hl-active"); highlightConnector(c.id, true); });
        card.addEventListener("mouseleave", function () { mark.classList.remove("cm-hl-active"); highlightConnector(c.id, false); });
        mark.addEventListener("mouseenter", function () { card.classList.add("cm-card-lit"); highlightConnector(c.id, true); });
        mark.addEventListener("mouseleave", function () { card.classList.remove("cm-card-lit"); highlightConnector(c.id, false); });
        // vertically align the card near its highlight
        alignCardToMark(card, mark);
      }
    });

    // once cards are laid out, draw the connector lines from each highlight to its card.
    scheduleConnectors();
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

  // ---------------------------------------------------------------------------------------------
  // connector lines — an SVG bezier from each highlight to the left edge of its margin card. Drawn
  // in the .cm-review coordinate space; pointer-events:none. Coalesced through rAF so scroll/resize
  // stay smooth.
  // ---------------------------------------------------------------------------------------------
  function scheduleConnectors() {
    if (state.connectorRAF) return;
    state.connectorRAF = requestAnimationFrame(function () {
      state.connectorRAF = 0;
      drawConnectors();
    });
  }
  function drawConnectors() {
    var svg = state.connectorSvg, review = state.reviewEl;
    if (!svg || !review) return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var base = review.getBoundingClientRect();
    svg.setAttribute("width", String(Math.round(base.width)));
    svg.setAttribute("height", String(Math.round(base.height)));
    svg.setAttribute("viewBox", "0 0 " + Math.round(base.width) + " " + Math.round(base.height));

    var docClip = state.docEl ? state.docEl.getBoundingClientRect() : base;
    var marks = state.docEl ? state.docEl.querySelectorAll("mark.cm-hl[data-card]") : [];
    for (var i = 0; i < marks.length; i++) {
      var mark = marks[i];
      var id = mark.getAttribute("data-card");
      var card = state.railEl && state.railEl.querySelector('.cm-card[data-card="' + cssEscape(id) + '"]');
      if (!card) continue;
      var mr = mark.getBoundingClientRect();
      // skip connectors whose highlight is scrolled out of the prose viewport
      if (mr.bottom < docClip.top || mr.top > docClip.bottom) continue;
      var cr = card.getBoundingClientRect();
      var x1 = mr.right - base.left, y1 = (mr.top + mr.bottom) / 2 - base.top;
      var x2 = cr.left - base.left, y2 = (cr.top + Math.min(cr.height, 34) / 2 + 6) - base.top;
      var midX = x1 + (x2 - x1) * 0.5;
      var d = "M " + x1.toFixed(1) + " " + y1.toFixed(1) +
        " C " + midX.toFixed(1) + " " + y1.toFixed(1) + " " +
        midX.toFixed(1) + " " + y2.toFixed(1) + " " +
        x2.toFixed(1) + " " + y2.toFixed(1);
      var path = svgEl("path", { d: d, class: "cm-conn-path", "data-conn": id });
      svg.appendChild(path);
      var dot = svgEl("circle", { cx: x1.toFixed(1), cy: y1.toFixed(1), r: "2.6", class: "cm-conn-dot", "data-conn": id });
      svg.appendChild(dot);
    }
  }
  function highlightConnector(id, on) {
    if (!state.connectorSvg) return;
    var nodes = state.connectorSvg.querySelectorAll('[data-conn="' + cssEscape(id) + '"]');
    for (var i = 0; i < nodes.length; i++) nodes[i].classList.toggle("cm-conn-on", !!on);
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
      card.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "center" });
      card.classList.add("cm-card-flash");
      setTimeout(function () { card.classList.remove("cm-card-flash"); }, 1200);
    }
  }

  // ---------------------------------------------------------------------------------------------
  // a comment card — an elegant margin card on the right rail.
  // ---------------------------------------------------------------------------------------------
  function buildCard(c, detached) {
    var status = STATUSES.indexOf(c.status) === -1 ? "open" : c.status;
    var card = el("div", { class: "cm-card node" + (detached ? " cm-detached" : ""), "data-card": c.id });

    var head = el("div", { class: "cm-card-head" }, [
      el("span", { class: "cm-avatar", "aria-hidden": "true", text: (c.author || AUTHOR).slice(0, 1).toUpperCase() }),
      el("span", { class: "cm-author", text: c.author || AUTHOR }),
      el("span", { class: "cm-status cm-status-" + status, text: STATUS_LABEL[status] || status }),
    ]);
    card.appendChild(head);

    if (c.quote) {
      card.appendChild(el("blockquote", { class: "cm-quote", text: c.quote.slice(0, 220) + (c.quote.length > 220 ? "…" : "") }));
    }
    if (detached) {
      card.appendChild(el("p", { class: "cm-detached-note" }, [
        el("span", { class: "cm-detached-ico", "aria-hidden": "true", text: "⚓" }),
        "detached — the quote was not found in the plan (the text may have changed).",
      ]));
    }
    card.appendChild(el("p", { class: "cm-body", text: c.body || "" }));

    var foot = el("div", { class: "cm-card-foot" });
    // status cycle button
    var next = STATUSES[(STATUSES.indexOf(status) + 1) % STATUSES.length];
    foot.appendChild(el("button", {
      class: "btn ghost cm-mini", title: "Change status",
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
    }).catch(function (err) { flash("Status not saved: " + (err.message || err), true); });
  }

  // ---------------------------------------------------------------------------------------------
  // the floating "Comment on selection" glass chip + selection wiring
  // ---------------------------------------------------------------------------------------------
  function ensureSelectionCTA() {
    if (state.selectionCTA) return;
    var cta = el("button", {
      class: "cm-sel-cta", type: "button",
      onclick: openComposerForSelection,
    }, [
      el("span", { class: "cm-sel-ico", "aria-hidden": "true", text: "✎" }),
      el("span", { text: "Comment on selection" }),
    ]);
    cta.style.display = "none";
    document.body.appendChild(cta);
    state.selectionCTA = cta;
  }

  function wireSelection() {
    document.addEventListener("selectionchange", onSelectionChange);
    // hide the chip when clicking elsewhere (but not when clicking the chip itself)
    document.addEventListener("mousedown", function (e) {
      if (state.selectionCTA && e.target !== state.selectionCTA && !state.selectionCTA.contains(e.target)) {
        // defer so a click on the chip still fires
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
    cta.classList.add("cm-sel-in");
    var top = window.scrollY + rect.top - cta.offsetHeight - 9;
    var left = window.scrollX + rect.left + (rect.width / 2) - (cta.offsetWidth / 2);
    if (top < window.scrollY + 4) top = window.scrollY + rect.bottom + 9; // flip below if no room above
    cta.style.top = Math.max(4, top) + "px";
    cta.style.left = Math.max(4, left) + "px";
  }
  function maybeHideCTA() {
    var sel = window.getSelection && window.getSelection();
    if (!sel || sel.isCollapsed || !sel.toString().trim()) hideCTA();
  }
  function hideCTA() {
    if (state.selectionCTA) { state.selectionCTA.style.display = "none"; state.selectionCTA.classList.remove("cm-sel-in"); }
  }

  // open an inline composer popover for the pending selection
  function openComposerForSelection() {
    if (!state.pending) return;
    var pending = state.pending;
    hideCTA();
    var existing = document.getElementById("cm-new-pop");
    if (existing) existing.remove();

    var pop = el("div", { class: "cm-pop panel", id: "cm-new-pop" });
    pop.appendChild(el("div", { class: "cm-pop-head" }, [
      el("span", { class: "cm-pop-ico", "aria-hidden": "true", text: "✎" }),
      el("span", { class: "cm-pop-title", text: "New comment" }),
    ]));
    pop.appendChild(el("blockquote", { class: "cm-pop-quote", text: pending.quote.slice(0, 180) + (pending.quote.length > 180 ? "…" : "") }));
    var anchorNote = pending.anchor_key ? "§ " + pending.anchor_key.replace(/^.*?--/, "") : "document (no heading above)";
    pop.appendChild(el("p", { class: "cm-pop-anchor" }, [
      el("span", { class: "cm-pop-anchor-lbl", text: "anchor" }),
      el("span", { class: "pill", text: anchorNote }),
    ]));
    var ta = el("textarea", { class: "text cm-pop-ta", placeholder: "Your comment…", rows: "3" });
    pop.appendChild(ta);
    var row = el("div", { class: "cm-pop-row" }, [
      el("button", { class: "btn primary", text: "Save comment", onclick: function () { saveNewComment(pending, ta.value); pop.remove(); } }),
      el("button", { class: "btn ghost", text: "Cancel", onclick: function () { pop.remove(); } }),
    ]);
    pop.appendChild(row);
    document.body.appendChild(pop);
    // position near the selection
    // re-read the live selection rect at open time so an inner scroll of .cm-doc
    // between selecting and clicking doesn't leave us anchored to a stale viewport rect
    var live = captureSelection();
    var rect = (live && live.rect) || pending.rect;
    var top = window.scrollY + rect.bottom + 9;
    var left = window.scrollX + rect.left;
    // keep the popover on-screen vertically (it can be tall once the textarea renders)
    var maxTop = window.scrollY + window.innerHeight - pop.offsetHeight - 8;
    top = Math.max(window.scrollY + 8, Math.min(top, maxTop));
    pop.style.top = top + "px";
    pop.style.left = Math.max(8, Math.min(left, window.scrollX + window.innerWidth - 360)) + "px";
    // close on Escape; submit on Cmd/Ctrl+Enter for a polished editor feel
    ta.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.preventDefault(); pop.remove(); }
      else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); saveNewComment(pending, ta.value); pop.remove(); }
    });
    ta.focus();
  }

  function saveNewComment(pending, body) {
    body = (body || "").trim();
    if (!body) { flash("The comment is empty.", true); return; }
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
      flash("Comment saved (durably on disk).");
    }).catch(function (err) { flash("Comment not saved: " + (err.message || err), true); });
  }

  // ---------------------------------------------------------------------------------------------
  // gate / post-AI-review banner — the mission-control callout: the readiness signal + the verdict
  // + a deep-link into the confer discussion.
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
    var banner = el("div", { class: "banner-attention cm-banner" });
    banner.appendChild(el("span", { class: "cm-banner-glyph", "aria-hidden": "true", text: "◇" }));
    banner.appendChild(el("span", { html: "<b>PLAN-READY-FOR-REVIEW</b> — the plan is past AI review. Your turn now: review and comment." }));
    wrap.appendChild(banner);

    // post-AI-review status console: verdict + deep-link to the confer discussion (m7)
    var status = el("div", { class: "panel2 cm-status-row" });
    var left = el("div", { class: "cm-status-left" });
    left.appendChild(el("span", { class: "cm-status-lbl", text: "After AI review" }));
    if (verdict) {
      var v = slugify(verdict);
      left.appendChild(el("span", { class: "cm-verdict cm-verdict-" + v }, [
        el("span", { class: "cm-verdict-dot", "aria-hidden": "true" }),
        el("span", { class: "cm-verdict-lbl", text: "verdict" }),
        el("span", { class: "cm-verdict-val", text: verdict }),
      ]));
    } else {
      left.appendChild(el("span", { class: "muted cm-verdict-none", text: "no verdict recorded yet (not conferred yet)" }));
    }
    if (conferId) left.appendChild(el("span", { class: "pill cm-confer-id", text: conferId }));
    status.appendChild(left);

    var link = el("button", {
      class: "btn cm-confer-link", title: "Open the discussion in the Confer tab",
      onclick: function () {
        if (!(window.panel && window.panel.showTab)) return;
        // Switch to the confer tab first (this also normalizes the hash to "#confer" via
        // showTab's replaceState), THEN — if we know which confer THIS plan belongs to — set the
        // deep-link hash the confer tab honors (#confer:<id>). Setting location.hash fires a
        // 'hashchange' that confer.js consumes to select that exact confer, instead of letting it
        // fall through to auto-picking the first/only confer in the GLOBAL list (the old mismatch
        // bug: a plan opened an unrelated project's confer). With no id we just open the tab.
        window.panel.showTab("confer");
        if (conferId) {
          try { location.hash = "confer:" + encodeURIComponent(conferId); } catch (e) { /* file:// — ignore */ }
        }
      },
    }, [
      el("span", { text: "See discussion" }),
      el("span", { class: "cm-confer-arrow", "aria-hidden": "true", text: "→" }),
    ]);
    status.appendChild(link);
    wrap.appendChild(status);

    // the FIRST-CLASS approval gate — the decision that leads to execution. Visually distinct from
    // the generic "Send a message" composer below: a strong primary mission-control action, or, if
    // the plan is already decided, a persistent "✓ approved <when>" state that survives reloads.
    wrap.appendChild(buildApprovalGate());
  }

  // ---------------------------------------------------------------------------------------------
  // the plan-approval gate — "Approve plan and execute". A consequential, durable decision: a
  // primary accent action (NOT buried in the message composer). On click → a two-step confirm with
  // an optional note → POST /api/plan/approve {repo, decision:"approve", note} → show the server's
  // honest `next` text. Reflects state.plan.approval on load/reload so an already-approved plan shows
  // a persistent confirmation instead of a fresh button.
  // ---------------------------------------------------------------------------------------------
  function buildApprovalGate() {
    var approval = state.plan && state.plan.approval;
    var repo = (state.plan && state.plan.repo) || null;

    var gate = el("section", { class: "cm-approve panel2", id: "cm-approve" });

    // already decided → persistent state (survives refresh/session).
    if (approval && approval.decision) {
      gate.classList.add(approval.decision === "approve" ? "cm-approve-done" : "cm-approve-rejected");
      var when = fmtWhen(approval.at);
      var icon = approval.decision === "approve" ? "✓" : "✕";
      var head = el("div", { class: "cm-approve-state" }, [
        el("span", { class: "cm-approve-state-ico", "aria-hidden": "true", text: icon }),
        el("div", { class: "cm-approve-state-text" }, [
          el("span", { class: "cm-approve-state-title", text: approval.decision === "approve"
            ? "Plan approved" + (when ? " — " + when : "")
            : "Plan rejected" + (when ? " — " + when : "") }),
          el("span", { class: "cm-approve-state-sub muted", text: approval.decision === "approve"
            ? "Waiting for the Traktor to execute — the signal is saved durably (.ledger/planning/approvals/) plus a thread to the Traktor."
            : "Execution will not start. Saved durably." }),
        ]),
      ]);
      gate.appendChild(head);
      if (approval.note) {
        gate.appendChild(el("blockquote", { class: "cm-approve-note-shown", text: approval.note }));
      }
      return gate;
    }

    // not yet decided → the primary decision control.
    var head2 = el("div", { class: "cm-approve-head" }, [
      el("span", { class: "cm-approve-ico", "aria-hidden": "true", text: "▶" }),
      el("div", {}, [
        el("h2", { class: "cm-approve-title", text: "Approve plan and execute" }),
        el("p", { class: "cm-approve-sub muted", text: "The decision after review. Approving saves a durable signal and notifies the Traktor — a running Traktor will execute it (the panel does not start agents itself)." }),
      ]),
    ]);
    gate.appendChild(head2);

    // the action row: primary approve + secondary reject. Idle state (collapsed).
    var row = el("div", { class: "cm-approve-row", id: "cm-approve-row" });
    var approveBtn = el("button", {
      class: "btn primary cm-approve-go", id: "cm-approve-go",
      onclick: function () { openApproveConfirm("approve", repo); },
    }, [
      el("span", { class: "cm-approve-go-ico", "aria-hidden": "true", text: "✓" }),
      el("span", { text: "Approve plan and execute" }),
    ]);
    var rejectBtn = el("button", {
      class: "btn ghost cm-approve-no",
      onclick: function () { openApproveConfirm("reject", repo); },
      text: "Reject",
    });
    row.appendChild(approveBtn);
    row.appendChild(rejectBtn);
    gate.appendChild(row);

    // a confirm slot (note + confirm/cancel) revealed on first click — empty until armed.
    gate.appendChild(el("div", { class: "cm-approve-confirm", id: "cm-approve-confirm" }));
    return gate;
  }

  // reveal the inline confirm step (optional note + an explicit confirm) for a consequential action.
  function openApproveConfirm(decision, repo) {
    var slot = document.getElementById("cm-approve-confirm");
    var row = document.getElementById("cm-approve-row");
    if (!slot) return;
    if (row) row.style.display = "none";
    slot.innerHTML = "";
    slot.classList.add("cm-approve-confirm-open");

    var isApprove = decision === "approve";
    slot.appendChild(el("p", { class: "cm-approve-confirm-q" }, [
      el("span", { class: "cm-approve-confirm-ico " + (isApprove ? "is-go" : "is-no"), "aria-hidden": "true", text: isApprove ? "✓" : "✕" }),
      el("span", { html: isApprove
        ? "<b>Approve the plan for execution?</b> We'll save a durable signal and notify the Traktor."
        : "<b>Reject the plan?</b> Execution will not start." }),
    ]));
    var note = el("input", { class: "text cm-approve-note", placeholder: isApprove ? "short note for the Traktor (optional)…" : "reason for rejection (optional)…" });
    slot.appendChild(el("label", { class: "field cm-approve-note-field" }, [
      el("span", { class: "field-label", text: "Note" }), note,
    ]));
    var confirm = el("button", {
      class: "btn " + (isApprove ? "primary" : "") + " cm-approve-confirm-btn",
      text: isApprove ? "Yes, approve and execute" : "Yes, reject",
      onclick: function () { submitApproval(decision, repo, note.value, this); },
    });
    var cancel = el("button", {
      class: "btn ghost cm-approve-cancel", text: "Cancel",
      onclick: function () {
        slot.innerHTML = ""; slot.classList.remove("cm-approve-confirm-open");
        if (row) row.style.display = "";
      },
    });
    slot.appendChild(el("div", { class: "cm-approve-confirm-row" }, [confirm, cancel]));
    var ack = el("span", { class: "cm-approve-ack muted", id: "cm-approve-ack" });
    slot.appendChild(ack);
    note.focus();
    note.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.preventDefault(); cancel.click(); }
      else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); confirm.click(); }
    });
  }

  // POST the decision, then reflect the durable state (re-fetch /api/plan so approval is canonical).
  function submitApproval(decision, repo, note, btn) {
    var ack = document.getElementById("cm-approve-ack");
    if (btn) { btn.disabled = true; }
    setAck(ack, "saving…", false);
    var body = { decision: decision, note: (note || "").trim() };
    if (repo) body.repo = repo;
    window.panel.fetchJSON("/api/plan/approve", { method: "POST", body: body })
      .then(function (resp) {
        if (resp && resp.ok) {
          flash(decision === "approve" ? "Plan approved (saved durably)." : "Plan rejected (saved durably).");
          // adopt the durable record optimistically so the persistent state shows immediately…
          state.plan = state.plan || {};
          state.plan.approval = { decision: resp.decision, note: body.note, by: "user", at: resp.at, attention: "PLAN-APPROVED-EXECUTE" };
          updateGateBanner();
          showApprovalNext(resp.next, resp.decision);
          // …then re-fetch the plan so the gate reflects the canonical server-side approval on reload.
          window.panel.fetchJSON("/api/plan" + (repo ? "?repo=" + encodeURIComponent(repo) : ""))
            .then(function (p) { state.plan = p || state.plan; updateGateBanner(); showApprovalNext(resp.next, resp.decision); })
            .catch(function () {});
        } else {
          if (btn) btn.disabled = false;
          setAck(ack, "Not saved: " + ((resp && resp.error) || "server error"), true);
        }
      })
      .catch(function (err) {
        if (btn) btn.disabled = false;
        setAck(ack, "Not saved: " + (err.message || err), true);
      });
  }

  // surface the server's human-readable `next` text as a clear confirmation state under the gate.
  function showApprovalNext(next, decision) {
    if (!next) return;
    var gate = document.getElementById("cm-approve");
    if (!gate) return;
    var existing = document.getElementById("cm-approve-next");
    if (existing) existing.remove();
    var box = el("div", { class: "cm-approve-next" + (decision === "reject" ? " cm-approve-next-reject" : ""), id: "cm-approve-next" }, [
      el("span", { class: "cm-approve-next-ico", "aria-hidden": "true", text: decision === "reject" ? "✕" : "↳" }),
      el("p", { class: "cm-approve-next-text", text: next }),
    ]);
    gate.appendChild(box);
  }

  // a compact, human ISO→local timestamp for the persistent approval state.
  function fmtWhen(iso) {
    if (!iso) return "";
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return String(iso);
      return d.toLocaleString();
    } catch (e) { return String(iso); }
  }

  // ---------------------------------------------------------------------------------------------
  // messaging composer (POST /api/messages/send) — bidirectional: send to an agent / thread.
  // ---------------------------------------------------------------------------------------------
  function buildComposer() {
    var panel = el("section", { class: "panel cm-composer" });
    panel.appendChild(el("div", { class: "cm-composer-head" }, [
      el("span", { class: "cm-composer-ico", "aria-hidden": "true", text: "➤" }),
      el("div", {}, [
        el("h2", { class: "cm-section-title", text: "Send a message" }),
        el("p", { class: "muted cm-section-sub", text: "Write to an agent or a thread as you (user). The message is saved as a durable thread in the Ledger." }),
      ]),
    ]));

    var to = el("input", { class: "text cm-to", placeholder: "to whom (e.g. peasant-m6, traktor, broadcast)", list: "cm-to-list" });
    var dl = el("datalist", { id: "cm-to-list" }, [
      el("option", { value: "traktor" }), el("option", { value: "broadcast" }),
    ]);
    var topic = el("input", { class: "text cm-topic", placeholder: "topic (e.g. review, blocker, question)" });
    var msg = el("textarea", { class: "text cm-msg", placeholder: "Your message…", rows: "3" });

    var send = el("button", {
      class: "btn primary cm-send", text: "Send",
      onclick: function () { sendMessage(to.value, topic.value, msg.value, function () { msg.value = ""; }); },
    });
    var ack = el("span", { class: "cm-ack muted", id: "cm-msg-ack" });

    var grid = el("div", { class: "cm-composer-grid" }, [
      el("label", { class: "field" }, [el("span", { class: "field-label", text: "To" }), to, dl]),
      el("label", { class: "field" }, [el("span", { class: "field-label", text: "Topic" }), topic]),
    ]);
    panel.appendChild(grid);
    panel.appendChild(el("label", { class: "field cm-msg-field" }, [el("span", { class: "field-label", text: "Message" }), msg]));
    panel.appendChild(el("div", { class: "cm-composer-foot" }, [send, ack]));
    return panel;
  }

  function sendMessage(to, topic, message, onOk) {
    to = (to || "").trim(); topic = (topic || "").trim(); message = (message || "").trim();
    var ack = document.getElementById("cm-msg-ack");
    if (!to || !topic || !message) { setAck(ack, "Fill in: to / topic / message.", true); return; }
    setAck(ack, "sending…", false);
    window.panel.fetchJSON("/api/messages/send", { method: "POST", body: { to: to, topic: topic, message: message } })
      .then(function (resp) {
        if (resp && resp.ok) { setAck(ack, "✓ sent to " + to + " (durable thread in the Ledger)", false); if (onOk) onOk(); }
        else setAck(ack, "Not sent: " + ((resp && resp.stderr) || "server error"), true);
      })
      .catch(function (err) { setAck(ack, "Not sent: " + (err.message || err), true); });
  }
  function setAck(node, text, isErr) {
    if (!node) return;
    node.textContent = text;
    node.classList.toggle("cm-ack-err", !!isErr);
    node.classList.toggle("cm-ack-ok", !isErr && !!text);
  }

  // a transient toast for save acks
  function flash(text, isErr) {
    var t = el("div", { class: "cm-toast" + (isErr ? " cm-toast-err" : "") }, [
      el("span", { class: "cm-toast-ico", "aria-hidden": "true", text: isErr ? "!" : "✓" }),
      el("span", { text: text }),
    ]);
    document.body.appendChild(t);
    requestAnimationFrame(function () { t.classList.add("cm-toast-on"); });
    setTimeout(function () { t.classList.remove("cm-toast-on"); setTimeout(function () { t.remove(); }, 300); }, 2600);
  }

  // ---------------------------------------------------------------------------------------------
  // scoped styles — the doc/rail two-column layout, the reading surface, glow highlights, connector
  // lines, the glass selection chip, popover, premium composer + banner, toasts. Everything is
  // scoped under .review and inherits m2's palette vars (--ink/--dim/--traktor/--glass-*/…). Respects
  // prefers-reduced-motion. This only adds what styles.css can't know about (this tab's layout).
  // ---------------------------------------------------------------------------------------------
  function injectScopedStyle() {
    if (document.getElementById("cm-style")) return;
    var css = [
      // ---- the review shell: a frosted reading surface holding prose + a right rail ------------
      ".review .cm-gate{margin:0 0 18px}",
      ".review .cm-review{position:relative;display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:0;align-items:start;padding:0;overflow:hidden}",
      // the SVG connector layer spans the whole grid, behind the cards, above the prose
      ".review .cm-connectors{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2;overflow:visible}",
      ".review .cm-conn-path{fill:none;stroke:rgba(244,162,89,.28);stroke-width:1.25;stroke-linecap:round;transition:stroke .2s var(--ease),stroke-width .2s var(--ease)}",
      ".review .cm-conn-dot{fill:var(--traktor);opacity:.5;transition:opacity .2s var(--ease),r .2s var(--ease)}",
      ".review .cm-conn-path.cm-conn-on{stroke:var(--traktor);stroke-width:1.9;filter:drop-shadow(0 0 5px rgba(244,162,89,.6))}",
      ".review .cm-conn-dot.cm-conn-on{opacity:1}",

      // ---- the prose document: beautifully typeset, generous measure ---------------------------
      ".review .cm-doc{position:relative;z-index:1;min-width:0;max-height:74vh;overflow:auto;" +
        "padding:30px 34px 40px;line-height:1.72;font-size:15.5px;color:var(--ink);" +
        "background:linear-gradient(180deg,rgba(12,15,21,.30),rgba(12,15,21,.12));" +
        "border-right:1px solid var(--glass-edge)}",
      ".review .cm-doc-head{margin:0 0 22px;padding:0 0 18px;border-bottom:1px solid var(--glass-edge)}",
      ".review .cm-doc-kicker{display:inline-block;font-family:var(--font-mono);font-size:10.5px;letter-spacing:1.4px;" +
        "text-transform:uppercase;color:var(--traktor);padding:3px 10px;border-radius:var(--r-pill);" +
        "background:rgba(244,162,89,.10);border:1px solid rgba(244,162,89,.24);margin:0 0 12px}",
      ".review .cm-title{font-size:27px;line-height:1.15;letter-spacing:-.5px;font-weight:600;margin:0 0 8px;color:var(--ink);" +
        "text-shadow:0 0 30px rgba(244,162,89,.10)}",
      ".review .cm-doc-sub{margin:0;font-size:13.5px;color:var(--dim);max-width:62ch;line-height:1.6}",
      ".review .cm-empty-doc{font-size:14px;padding:18px 0}",
      // headings inside the prose — refined, with a quiet brand tick before section heads
      ".review .cm-doc .md-h{scroll-margin-top:14px;letter-spacing:-.3px;line-height:1.3}",
      ".review .cm-doc h1.md-h{font-size:23px;font-weight:600;margin:26px 0 10px}",
      ".review .cm-doc h2.md-h{position:relative;font-size:19px;font-weight:600;margin:30px 0 12px;color:var(--ink);" +
        "padding:0 0 7px 14px;border-bottom:1px solid var(--glass-edge)}",
      ".review .cm-doc h2.md-h::before{content:'';position:absolute;left:0;top:3px;bottom:11px;width:3px;border-radius:3px;" +
        "background:linear-gradient(180deg,var(--traktor),rgba(244,162,89,.2));box-shadow:0 0 10px rgba(244,162,89,.4)}",
      ".review .cm-doc h3.md-h{font-size:15.5px;font-weight:600;margin:22px 0 8px;color:var(--traktor);letter-spacing:-.2px}",
      ".review .cm-grouphead{color:var(--peasant)!important;text-transform:uppercase;letter-spacing:1.4px;" +
        "font-size:12px!important;font-family:var(--font-mono);font-weight:500!important;border-bottom:0!important;" +
        "padding-left:0!important;margin:30px 0 4px!important}",
      ".review .cm-grouphead::before{display:none!important}",
      ".review .cm-group:first-of-type .cm-grouphead{margin-top:6px!important}",
      ".review .cm-doc .md-p{margin:13px 0;color:var(--ink);max-width:74ch}",
      ".review .cm-doc .md-list{margin:13px 0 13px 8px;padding-left:18px;color:var(--ink);max-width:72ch}",
      ".review .cm-doc .md-list li{margin:6px 0;padding-left:4px}",
      ".review .cm-doc .md-list li::marker{color:var(--traktor)}",
      ".review .cm-doc .md-pre{background:var(--glass-3);border:1px solid var(--glass-edge);border-radius:var(--r-sm);" +
        "padding:13px 15px;overflow:auto;font-size:12.5px;margin:14px 0;box-shadow:var(--inner-hi)}",
      ".review .cm-doc .md-code,.review .cm-doc code{font-family:var(--font-mono);font-size:.86em;background:var(--glass-3);" +
        "border:1px solid var(--glass-edge);border-radius:5px;padding:1px 6px;color:var(--peasant)}",
      ".review .cm-doc .md-pre code{border:0;padding:0;background:transparent;color:var(--ink);line-height:1.6}",
      ".review .cm-doc .md-hr{border:0;border-top:1px solid var(--glass-edge);margin:22px 0}",
      ".review .cm-doc strong{color:var(--ink);font-weight:600}",
      ".review .cm-doc em{color:var(--dim)}",
      ".review .cm-mdoc{padding:2px 0}",

      // ---- glow highlight marks — a tasteful underglow, not a garish block ----------------------
      ".review mark.cm-hl{background:linear-gradient(180deg,rgba(244,162,89,.04),rgba(244,162,89,.16));color:inherit;" +
        "border-radius:3px;cursor:pointer;padding:.5px 2px;box-shadow:inset 0 -2px 0 rgba(244,162,89,.55);" +
        "transition:background .2s var(--ease),box-shadow .2s var(--ease)}",
      ".review mark.cm-hl:hover,.review mark.cm-hl.cm-hl-active{background:linear-gradient(180deg,rgba(244,162,89,.12),rgba(244,162,89,.30));" +
        "box-shadow:inset 0 -2px 0 var(--traktor),0 0 18px -4px rgba(244,162,89,.55)}",

      // ---- the right rail of margin cards ------------------------------------------------------
      ".review .cm-rail{position:relative;z-index:3;min-width:0;max-height:74vh;overflow:auto;padding:30px 22px 40px 26px}",
      ".review .cm-rail-head{display:flex;align-items:center;gap:9px;margin:0 0 16px;position:sticky;top:-30px;" +
        "padding:30px 0 10px;background:linear-gradient(180deg,var(--glass-1) 72%,transparent);z-index:4}",
      ".review .cm-rail-title{font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:1.2px;" +
        "color:var(--dim);font-family:var(--font-mono)}",
      ".review .cm-rail-count{font-variant-numeric:tabular-nums}",
      ".review .cm-rail-empty{display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;padding:22px 16px}",
      ".review .cm-rail-empty-mark{font-family:var(--font-mono);font-size:26px;color:var(--faint);line-height:1;opacity:.7}",
      ".review .cm-rail-empty p{margin:0;font-size:12.5px;line-height:1.5}",

      ".review .cm-card{margin:0 0 12px;padding:13px 15px;transition:box-shadow .22s var(--ease),border-color .22s var(--ease),transform .22s var(--ease)}",
      ".review .cm-card:hover,.review .cm-card.cm-card-lit{border-color:var(--glass-edge-hi);transform:translateY(-1px);" +
        "box-shadow:0 12px 30px -14px rgba(244,162,89,.4),var(--inner-hi)}",
      ".review .cm-card-flash{box-shadow:0 0 0 2px rgba(244,162,89,.5),0 12px 30px -10px rgba(244,162,89,.55)!important;border-color:var(--traktor)!important}",
      ".review .cm-detached{border-style:dashed;border-color:rgba(240,197,74,.6)}",
      ".review .cm-card-head{display:flex;align-items:center;gap:8px;margin-bottom:9px}",
      ".review .cm-avatar{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;flex:0 0 auto;" +
        "border-radius:50%;font-family:var(--font-mono);font-size:11px;font-weight:600;color:#1a0e1c;" +
        "background:radial-gradient(circle at 34% 30%,#f6a9da,var(--human));box-shadow:0 0 10px rgba(232,121,196,.4)}",
      ".review .cm-author{font-family:var(--font-mono);font-size:11.5px;color:var(--human);letter-spacing:.2px}",
      ".review .cm-status{margin-left:auto;font-size:9.5px;font-weight:600;text-transform:uppercase;letter-spacing:.6px;" +
        "font-family:var(--font-mono);padding:2.5px 9px;border-radius:var(--r-pill);border:1px solid var(--glass-edge);" +
        "background:var(--glass-3);box-shadow:var(--inner-hi)}",
      ".review .cm-status-open{color:var(--warn);border-color:rgba(240,197,74,.5)}",
      ".review .cm-status-addressed{color:var(--peasant);border-color:rgba(95,176,230,.5)}",
      ".review .cm-status-resolved{color:var(--ok);border-color:rgba(90,209,154,.5)}",
      ".review .cm-status-wontfix{color:var(--faint)}",
      ".review .cm-quote{position:relative;margin:0 0 9px;padding:5px 0 5px 13px;color:var(--dim);font-size:12px;" +
        "font-style:italic;line-height:1.5;border-left:2px solid rgba(244,162,89,.55)}",
      ".review .cm-quote::before{content:'\\201C';position:absolute;left:6px;top:-2px;color:rgba(244,162,89,.4);font-size:15px;font-style:normal}",
      ".review .cm-body{margin:0 0 11px;font-size:13.5px;line-height:1.55;color:var(--ink);white-space:pre-wrap}",
      ".review .cm-detached-note{display:flex;gap:6px;align-items:flex-start;font-size:11.5px;color:var(--warn);margin:0 0 9px;line-height:1.45}",
      ".review .cm-detached-ico{flex:0 0 auto}",
      ".review .cm-card-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap}",
      ".review .cm-mini{padding:4px 11px;font-size:11.5px;font-family:var(--font-mono)}",
      ".review .cm-anchor{font-size:10px;font-family:var(--font-mono);max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",

      // ---- the floating selection chip (a polished glass pill near the cursor) ------------------
      ".cm-sel-cta{position:absolute;z-index:9999;display:inline-flex;align-items:center;gap:7px;cursor:pointer;" +
        "font-family:var(--font-ui);font-size:12.5px;font-weight:600;letter-spacing:-.1px;color:#1a1205;" +
        "padding:7px 14px;border-radius:var(--r-pill);border:1px solid rgba(244,162,89,.7);" +
        "background:linear-gradient(180deg,#f7b574,var(--traktor));" +
        "box-shadow:0 10px 28px -8px rgba(244,162,89,.65),0 0 0 1px rgba(244,162,89,.25),inset 0 1px 0 rgba(255,255,255,.4)}",
      ".cm-sel-cta:hover{filter:brightness(1.05);transform:translateY(-1px)}",
      ".cm-sel-cta.cm-sel-in{animation:cm-chip-in .18s var(--ease-out) both}",
      ".cm-sel-cta .cm-sel-ico{font-size:13px;line-height:1}",
      "@keyframes cm-chip-in{from{opacity:0;transform:translateY(5px) scale(.94)}to{opacity:1;transform:none}}",

      // ---- the new-comment popover -------------------------------------------------------------
      ".cm-pop{position:absolute;z-index:9998;width:340px;padding:16px;box-shadow:var(--shadow-pop),var(--inner-hi);" +
        "animation:cm-pop-in .2s var(--ease-out) both}",
      "@keyframes cm-pop-in{from{opacity:0;transform:translateY(7px) scale(.985)}to{opacity:1;transform:none}}",
      ".cm-pop-head{display:flex;align-items:center;gap:8px;margin:0 0 10px}",
      ".cm-pop-ico{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:7px;" +
        "background:rgba(244,162,89,.14);border:1px solid rgba(244,162,89,.3);color:var(--traktor);font-size:12px}",
      ".cm-pop-title{font-size:13.5px;font-weight:600;color:var(--ink)}",
      ".cm-pop-quote{margin:0 0 9px;padding:6px 0 6px 11px;border-left:2px solid rgba(244,162,89,.55);" +
        "font-size:12px;font-style:italic;color:var(--dim);line-height:1.5}",
      ".cm-pop-anchor{display:flex;align-items:center;gap:7px;margin:0 0 11px;font-size:11px}",
      ".cm-pop-anchor-lbl{font-family:var(--font-mono);text-transform:uppercase;letter-spacing:.6px;color:var(--faint);font-size:9.5px}",
      ".cm-pop-ta{margin:0 0 11px}",
      ".cm-pop-row{display:flex;gap:9px}",

      // ---- the post-AI-review console ----------------------------------------------------------
      ".review .cm-banner{align-items:center}",
      ".review .cm-banner-glyph{flex:0 0 auto;font-size:15px;color:var(--traktor);text-shadow:0 0 12px rgba(244,162,89,.6)}",
      ".review .cm-status-row{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-top:0}",
      ".review .cm-status-left{display:flex;align-items:center;gap:10px;flex-wrap:wrap}",
      ".review .cm-status-lbl{font-family:var(--font-mono);font-size:10px;color:var(--faint);text-transform:uppercase;letter-spacing:1.1px}",
      ".review .cm-verdict{display:inline-flex;align-items:center;gap:7px;padding:4px 12px;border-radius:var(--r-pill);" +
        "border:1px solid var(--glass-edge);background:var(--glass-3);box-shadow:var(--inner-hi);font-size:12px}",
      ".review .cm-verdict-dot{width:7px;height:7px;border-radius:50%;background:var(--dim);flex:0 0 auto}",
      ".review .cm-verdict-lbl{font-family:var(--font-mono);font-size:9.5px;text-transform:uppercase;letter-spacing:.6px;color:var(--faint)}",
      ".review .cm-verdict-val{font-weight:600;color:var(--ink);font-size:12.5px}",
      ".review .cm-verdict-approved,.review .cm-verdict-ship,.review .cm-verdict-go,.review .cm-verdict-ready{border-color:rgba(90,209,154,.5)}",
      ".review .cm-verdict-approved .cm-verdict-dot,.review .cm-verdict-ship .cm-verdict-dot,.review .cm-verdict-go .cm-verdict-dot,.review .cm-verdict-ready .cm-verdict-dot{background:var(--ok);box-shadow:0 0 9px var(--glow-ok)}",
      ".review .cm-verdict-approved .cm-verdict-val,.review .cm-verdict-ship .cm-verdict-val,.review .cm-verdict-go .cm-verdict-val,.review .cm-verdict-ready .cm-verdict-val{color:var(--ok)}",
      ".review .cm-verdict-blocked,.review .cm-verdict-revise,.review .cm-verdict-changes{border-color:rgba(240,197,74,.5)}",
      ".review .cm-verdict-blocked .cm-verdict-dot,.review .cm-verdict-revise .cm-verdict-dot,.review .cm-verdict-changes .cm-verdict-dot{background:var(--warn);box-shadow:0 0 9px var(--glow-warn)}",
      ".review .cm-verdict-blocked .cm-verdict-val,.review .cm-verdict-revise .cm-verdict-val,.review .cm-verdict-changes .cm-verdict-val{color:var(--warn)}",
      ".review .cm-verdict-none{font-size:12.5px}",
      ".review .cm-confer-id{font-size:10.5px}",
      ".review .cm-confer-link{display:inline-flex;align-items:center;gap:6px}",
      ".review .cm-confer-arrow{transition:transform .18s var(--ease)}",
      ".review .cm-confer-link:hover .cm-confer-arrow{transform:translateX(3px)}",

      // ---- the plan-approval gate (the FIRST-CLASS decision → execution) -----------------------
      // distinct from the message composer: a confident accent-framed mission-control action.
      ".review .cm-approve{margin-top:12px;padding:16px 18px;border:1px solid rgba(244,162,89,.34);" +
        "background:linear-gradient(180deg,rgba(244,162,89,.07),rgba(244,162,89,.02));" +
        "box-shadow:inset 0 0 0 1px rgba(244,162,89,.05),var(--inner-hi)}",
      ".review .cm-approve-head{display:flex;align-items:flex-start;gap:12px;margin:0 0 14px}",
      ".review .cm-approve-ico{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;flex:0 0 auto;" +
        "border-radius:9px;background:rgba(244,162,89,.16);border:1px solid rgba(244,162,89,.36);color:var(--traktor);" +
        "font-size:12px;box-shadow:var(--inner-hi),0 0 14px -4px rgba(244,162,89,.6)}",
      ".review .cm-approve-title{font-size:16px;font-weight:600;margin:0 0 3px;color:var(--ink);letter-spacing:-.2px}",
      ".review .cm-approve-sub{margin:0;font-size:12.5px;line-height:1.5;max-width:74ch}",
      ".review .cm-approve-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}",
      // the primary action — a strong, confident (non-garish) accent button
      ".review .cm-approve-go{display:inline-flex;align-items:center;gap:8px;font-size:13.5px;font-weight:600;" +
        "padding:10px 18px;color:#1a1205;border:1px solid rgba(244,162,89,.7);" +
        "background:linear-gradient(180deg,#f7b574,var(--traktor));" +
        "box-shadow:0 10px 26px -10px rgba(244,162,89,.7),0 0 0 1px rgba(244,162,89,.22),inset 0 1px 0 rgba(255,255,255,.38)}",
      ".review .cm-approve-go:hover{filter:brightness(1.05);transform:translateY(-1px)}",
      ".review .cm-approve-go-ico{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;" +
        "border-radius:50%;background:rgba(26,18,5,.18);font-size:11px;font-weight:700;flex:0 0 auto}",
      ".review .cm-approve-no{font-size:12.5px}",
      // the confirm step
      ".review .cm-approve-confirm{}",
      ".review .cm-approve-confirm-open{margin-top:13px;padding-top:13px;border-top:1px solid var(--glass-edge)}",
      ".review .cm-approve-confirm-q{display:flex;align-items:flex-start;gap:8px;margin:0 0 11px;font-size:13px;line-height:1.5;color:var(--ink)}",
      ".review .cm-approve-confirm-ico{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;flex:0 0 auto;" +
        "border-radius:50%;font-size:11px;font-weight:700}",
      ".review .cm-approve-confirm-ico.is-go{background:rgba(90,209,154,.16);color:var(--ok)}",
      ".review .cm-approve-confirm-ico.is-no{background:rgba(240,197,74,.16);color:var(--warn)}",
      ".review .cm-approve-note-field{margin:0 0 11px}",
      ".review .cm-approve-confirm-row{display:flex;align-items:center;gap:9px;flex-wrap:wrap}",
      ".review .cm-approve-confirm-btn[disabled]{opacity:.55;cursor:default;transform:none;filter:none}",
      ".review .cm-approve-ack{font-size:12px;margin-left:2px}",
      // the success "next" callout — the honest what-happens-now state
      ".review .cm-approve-next{display:flex;align-items:flex-start;gap:9px;margin-top:13px;padding:12px 14px;" +
        "border-radius:var(--r-sm);border:1px solid rgba(90,209,154,.4);background:rgba(90,209,154,.07);" +
        "box-shadow:var(--inner-hi);animation:cm-pop-in .2s var(--ease-out) both}",
      ".review .cm-approve-next-reject{border-color:rgba(240,197,74,.4);background:rgba(240,197,74,.07)}",
      ".review .cm-approve-next-ico{flex:0 0 auto;font-family:var(--font-mono);font-size:14px;color:var(--ok);line-height:1.4}",
      ".review .cm-approve-next-reject .cm-approve-next-ico{color:var(--warn)}",
      ".review .cm-approve-next-text{margin:0;font-size:12.5px;line-height:1.55;color:var(--ink)}",
      // the persistent already-decided state (survives reload/session)
      ".review .cm-approve-done{border-color:rgba(90,209,154,.45);" +
        "background:linear-gradient(180deg,rgba(90,209,154,.08),rgba(90,209,154,.02))}",
      ".review .cm-approve-rejected{border-color:rgba(240,197,74,.45);" +
        "background:linear-gradient(180deg,rgba(240,197,74,.08),rgba(240,197,74,.02))}",
      ".review .cm-approve-state{display:flex;align-items:flex-start;gap:12px}",
      ".review .cm-approve-state-ico{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;flex:0 0 auto;" +
        "border-radius:50%;font-size:14px;font-weight:700;background:rgba(90,209,154,.16);color:var(--ok);" +
        "box-shadow:0 0 14px -4px var(--glow-ok)}",
      ".review .cm-approve-rejected .cm-approve-state-ico{background:rgba(240,197,74,.16);color:var(--warn);box-shadow:0 0 14px -4px var(--glow-warn)}",
      ".review .cm-approve-state-text{display:flex;flex-direction:column;gap:3px;min-width:0}",
      ".review .cm-approve-state-title{font-size:14.5px;font-weight:600;color:var(--ink);letter-spacing:-.2px}",
      ".review .cm-approve-state-sub{font-size:12px;line-height:1.5;max-width:74ch}",
      ".review .cm-approve-note-shown{margin:11px 0 0;padding:6px 0 6px 12px;border-left:2px solid rgba(244,162,89,.5);" +
        "font-size:12.5px;font-style:italic;color:var(--dim);line-height:1.5}",

      // ---- the messaging composer --------------------------------------------------------------
      ".review .cm-composer{margin-top:18px}",
      ".review .cm-composer-head{display:flex;align-items:flex-start;gap:12px;margin:0 0 16px}",
      ".review .cm-composer-ico{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;flex:0 0 auto;" +
        "border-radius:9px;background:rgba(95,176,230,.12);border:1px solid rgba(95,176,230,.3);color:var(--peasant);" +
        "font-size:13px;box-shadow:var(--inner-hi)}",
      ".review .cm-section-title{font-size:15.5px;font-weight:600;margin:0 0 3px;color:var(--ink)}",
      ".review .cm-section-sub{margin:0;font-size:12.5px;line-height:1.5}",
      ".review .cm-composer-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}",
      ".review .cm-msg-field{margin-bottom:12px}",
      ".review .cm-composer-foot{display:flex;align-items:center;gap:13px;margin-top:2px}",
      ".review .cm-ack{font-size:12.5px;transition:color .2s var(--ease)}",
      ".review .cm-ack-ok{color:var(--ok)}",
      ".review .cm-ack-err{color:var(--bad)}",

      // ---- the save toast ----------------------------------------------------------------------
      ".cm-toast{position:fixed;bottom:24px;left:50%;transform:translateX(-50%) translateY(14px);z-index:10000;" +
        "display:inline-flex;align-items:center;gap:10px;padding:11px 18px;border-radius:var(--r);" +
        "background:var(--glass-1);border:1px solid rgba(90,209,154,.5);color:var(--ink);font-size:13px;" +
        "opacity:0;transition:opacity .3s var(--ease),transform .3s var(--ease);" +
        "box-shadow:var(--shadow-pop),var(--inner-hi);-webkit-backdrop-filter:blur(var(--blur));backdrop-filter:blur(var(--blur))}",
      ".cm-toast-ico{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;" +
        "background:rgba(90,209,154,.16);color:var(--ok);font-size:12px;font-weight:700;flex:0 0 auto}",
      ".cm-toast-on{opacity:1;transform:translateX(-50%) translateY(0)}",
      ".cm-toast-err{border-color:rgba(240,109,109,.5)}",
      ".cm-toast-err .cm-toast-ico{background:rgba(240,109,109,.16);color:var(--bad)}",

      // ---- responsive: collapse to a single column on narrow viewports -------------------------
      "@media(max-width:880px){.review .cm-review{grid-template-columns:1fr}" +
        ".review .cm-doc{max-height:none;border-right:0;border-bottom:1px solid var(--glass-edge);padding:22px 20px 26px}" +
        ".review .cm-rail{max-height:none;padding:18px 20px 26px}" +
        ".review .cm-rail-head{position:static;padding:0 0 8px}" +
        ".review .cm-connectors{display:none}" +
        ".review .cm-composer-grid{grid-template-columns:1fr}" +
        ".review .cm-card{margin-top:0!important}}",

      // ---- reduced motion: kill animation/transition, keep the full look -----------------------
      "@media(prefers-reduced-motion:reduce){.review *,.cm-sel-cta,.cm-pop,.cm-toast{animation:none!important;transition:none!important}" +
        ".cm-sel-cta.cm-sel-in{opacity:1;transform:none}}",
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
