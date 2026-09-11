# The Brain — Concept & Design

> **Status: a proposal to argue with, not a locked spec.** This document defines what "the Brain"
> actually is, how it is organized, what it is built from, and how it operates. Every section is
> open to challenge; the open questions at the end are real. Nothing here names a real company,
> product, or person — it is written to apply to any team that wants to run this way.

## TL;DR

The Brain is **a Git repository of plain Markdown files** that holds everything a company knows —
decisions, specs, context, market understanding — in one structured, living, version-controlled
place. Humans read and edit it through **Obsidian** (a friendly GUI over that folder); AI reads it
to plan and build, and writes back to it through pull requests. There is no database, no proprietary
format, no magic: the truth is `.md` files in Git, readable by anything.

Everything else in this document is detail on top of that one idea.

---

## 1. What the Brain is

The Brain is a folder of Markdown files, versioned in Git/GitHub. That folder is the **single source
of truth** for what the company knows and has decided.

- **The substrate is plain `.md` in Git.** Not a wiki server, not a SaaS database, not a vector
  store. A file. You can read it in GitHub, in VS Code, in `cat`, on your phone. It survives every
  tool we might adopt or drop.
- **Obsidian is only a lens.** Obsidian is a desktop/mobile app that opens that folder (it calls it
  a "vault") and gives you `[[wiki-links]]`, backlinks, a graph view, and instant search. It stores
  nothing of its own that matters — pull the plug on Obsidian and the knowledge is still just `.md`
  in Git. We use Obsidian because it makes a folder of Markdown pleasant for non-technical people;
  we are never *locked into* it.
- **AI reads it** by loading the relevant `.md` into context. Think of it as a large, structured,
  always-current `AGENTS.md` for the whole company: when an agent picks up a task, it pulls in the
  slices of the Brain that matter and is instantly grounded in the same context a senior teammate
  would have.
- **AI writes it** the same way a person does: it edits `.md` files and **opens a pull request**
  against the Brain repo. Knowledge changes are reviewed like code changes — diffed, discussed,
  attributed, reversible (`git blame`, `git revert`). This is the property no SaaS wiki gives you.

The mental model: **the Brain is to a company what `AGENTS.md` is to a repo — but living, organized
by dimension, and continuously fed.**

---

## 2. Where it lives (v1): a dedicated repo that is also an Obsidian vault

For v1, the Brain is **its own dedicated repository**, and that repository *is* an Obsidian vault.

**Why a dedicated repo (not a `brain/` folder inside a product repo):**

- **Non-technical contributors.** Business, design, and product people contribute by writing notes
  in Obsidian; the Obsidian Git plugin commits and pushes for them (see §4). They never see code,
  build output, or a thousand-file diff — just a clean vault of knowledge.
- **No code noise.** Knowledge history stays readable. The Brain's `git log` is a log of decisions,
  not of refactors and dependency bumps.
- **One Brain, many products.** Several product/code repos can reference the *same* Brain without
  duplicating it.

**How product/code repos use it:** they mount the Brain **read-only** as a Git submodule pinned to a
specific commit. Pinning means a product builds against a known, stable snapshot of company
knowledge — the Brain can move forward without silently changing what a given build "knew." When a
product wants newer knowledge, it bumps the submodule pointer in its own PR.

**Knowledge writes go back as PRs against the Brain repo** — decoupled from code PRs. This is the
main tradeoff of a dedicated repo: a change that touches both code and knowledge is two PRs, not
one. We accept that cost because the prize — a knowledge store that non-technical people can own and
edit comfortably — is worth more than same-PR convenience.

> **Tradeoff, stated plainly.** In-repo (`brain/` folder, docs-as-code, single PR) is what tools
> like Backstage TechDocs do, and it is excellent for engineer-owned docs. We choose the dedicated
> repo for v1 because our contributors are *not all engineers*, and the friendly-vault property
> dominates. If that assumption changes, revisit this.

---

## 3. How it's organized

Top-level folders are **dimensions** — the major lenses through which the company understands
itself. A useful *starting* set:

```
brain/                      ← the vault root
├─ technical/               ← architecture, backend, clients, infra
│  ├─ backend.md            ← each product has its own backend (YAGNI; no shared monolith by default)
│  └─ clients/
│     └─ shared-contract.md ← the one doc iOS + Android + backend agree on (API shape, payloads)
├─ business/                ← model, market, pricing, partners
├─ product/                 ← what we're building and why; feature specs; roadmap
├─ design/                  ← UX principles, flows, design language
├─ user/                    ← who they are, what they need, research, feedback
├─ decisions/               ← ADR-0001-*.md … one file per significant, hard-to-reverse decision
├─ _inbox/                  ← raw captures land here first (transcripts, dumps) before they're filed
└─ .obsidian/               ← Obsidian config (themes, enabled plugins) — committed so the vault is portable
```

- **Dimensions are flexible, not a fixed set of five.** Technical / Business / Product / Design /
  User are a sensible *start*, not a constitution. New dimensions (`legal/`, `ops/`, `growth/`,
  `data/`) appear when a real need appears. **Adding a dimension = create the folder + an index
  note.** That's the whole ceremony. Never present the Brain as "five rigid pillars."
- **Each dimension has an index / map-of-content (MOC)** — a note that links out to the important
  notes in that dimension, so a reader (human or AI) has one obvious door in.
- **Cross-links are first-class.** A market insight in `business/` links to the affected feature in
  `product/` via `[[…]]`; the design flow links to the user need it serves. The graph *is* the
  alignment. Agents emit the same `[[wiki-links]]`, so machine-written knowledge is as connected as
  human-written knowledge.
- **`decisions/` holds ADRs** (Architecture/Any Decision Records): short, dated, immutable notes
  capturing *what* was decided, *why*, and *what was rejected*. When a decision is later reversed, a
  new ADR supersedes the old one — you never lose the trail.
- **`_inbox/` is the loading dock** (see §6): raw, unfiled material lands here and is then distilled
  and moved into the right dimension.

---

## 4. What it's built from, and how the Obsidian system actually works

The substrate is plain Markdown in Git/GitHub. On top of that there are three layers; each is a
small, well-understood, swappable tool.

### Layer 1 — Sync: human → GitHub (the [Obsidian Git plugin])

Non-technical contributors should never touch a terminal. The **Obsidian Git plugin** runs inside
Obsidian and **auto-commits and pushes** the vault on an interval and after edits stop. A
salesperson types a note; minutes later it's a commit on GitHub. It works on desktop and (with
caveats) on mobile. That's the entire "how does business get knowledge in" answer: *they write in an
app, the plugin syncs.*

### Layer 2 — How AI reads and writes the Brain (two modes)

1. **As files, in CI — the primary mode.** A GitHub Action checks out the Brain repo and runs Claude
   **headless** (`claude -p`, or the Claude Code GitHub Action). Claude edits the `.md` files and
   opens a PR. **No server-side Obsidian is involved** — to a CI job the Brain is just Markdown in a
   repo. This is the workhorse: ingestion (§6), distillation, cross-linking, and roadmap updates all
   happen here.
2. **As a live vault — optional, for interactive sessions.** When a person wants to work *with*
   Claude on the Brain in real time, an **Obsidian MCP server** exposes the running vault to Claude
   Desktop / Claude Code so it can read, search, and write notes mid-conversation. The
   best-maintained option, [aaronsb/obsidian-mcp-plugin], supports wiki-link graph traversal,
   Dataview queries, and Obsidian Bases; a REST-API-based alternative is [mcp-obsidian]. This mode is
   a convenience, not a dependency — everything it does can also be done as files in CI.

### Layer 3 — Optional power tools (nice-to-have, not core)

- **[Smart Connections]** (+ its MCP, `smart-connections-mcp`) — generates embeddings of the vault
  *locally* (no API key, notes never leave the machine) and gives semantic search. This is what lets
  an agent load *only the relevant* notes instead of the whole vault — the key to keeping context
  small and cheap (tiered loading: a couple thousand tokens of the right context beats a full dump).
- **Dataview** — query notes like a database (e.g. "all open decisions", "every feature touching
  `[[checkout]]`") to generate live indexes and dashboards.
- **Templater + Obsidian Bases** — enforce a consistent shape on new notes (frontmatter, sections)
  so that automated ingestion always has an unambiguous structure to file into, and give native
  database-style views.
- **Copilot for Obsidian / Text Generator** — in-app chat and drafting over the vault, for humans
  who prefer to stay inside Obsidian.

### Closest existing system, and what we borrow from it

[breferrari/obsidian-mind] is the nearest thing to this idea that already ships: an Obsidian vault
template that gives an AI coding agent **persistent memory across sessions**. It is worth studying
closely because its mechanics are exactly ours, just scoped to *one person's work-memory*
(standups, 1:1s, performance evidence) rather than a whole company. Its hook-based design maps
directly onto what we need:

| obsidian-mind mechanism            | What we reuse it for in the Brain                          |
|------------------------------------|------------------------------------------------------------|
| `SessionStart` injects goals/context | How an agent loads the right Brain slice when work begins |
| `UserPromptSubmit` classifies input  | The ingestion classifier that files captures by dimension |
| `PostToolUse` validates wiki-links   | Link hygiene — no broken `[[…]]` in machine-written notes |
| Tiered ~2K-token loading via search  | Loading only relevant notes (pairs with Smart Connections) |
| Dataview / Bases dashboards          | Auto-generated dimension indexes and roadmap views        |

We **re-target** it: its dimensions are personal (perf review); ours are the company dimensions of
§3, and the writer is wired to Threadmill + CI rather than to a single agent's memory. It's a strong
candidate to fork as a starting template (see open questions, §9).

### Why Obsidian, and not the alternatives

- **vs. Notion / Confluence / Tana** — these store content in a proprietary database behind an API.
  Not plain files, not naturally Git-versioned, no `git blame` or PR review *of the knowledge
  itself*, and an agent needs bespoke API glue to touch them. We want the source of truth to be
  files.
- **vs. Logseq / Dendron / Foam** — all are also Markdown-on-Git and would work. Obsidian wins on
  ecosystem maturity (the Git plugin, multiple MCP servers, Smart Connections), its graph/backlink
  UX, and approachability for non-technical people.
- **vs. a RAG vector store** — a vector index is a *derived* artifact, not a source of truth. It's
  great as a search layer *on top* (that's exactly what Smart Connections is), but the canonical
  store stays Markdown-in-Git.
- **vs. raw Markdown with no Obsidian** — fine for engineers, but it loses the GUI, backlinks, and
  graph that make the Brain usable by business and design — which is the entire point of v1.

---

## 5. The Spine (deferred — explained, not built)

A natural question once there are several products: "how do the Brains talk to each other?" They
don't. **Brains don't communicate live** — there is no messaging bus between knowledge stores.

A **Spine** is simply a **shared Markdown repository that multiple products include read-only**
(a Git submodule, pinned to a commit). "Communication" between products is just *shared reference to
the same notes*, not a network call. The Spine holds the facts that are true across products
(company-wide principles, the shared client contract, cross-product policy); each product's own Brain
holds what's specific to it.

**The dividing rule:** a fact belongs in the Spine only if changing it would affect more than one
product. With a single product, that rule never fires — **so v1 has exactly one Brain and zero
Spine.** The distinction only starts to matter at product #2.

**It is cheap to extract later.** When a second product forces the issue:

1. `git mv` the shared notes into a new repo (the Spine).
2. Add that repo as a read-only submodule in each product's Brain.
3. Fix the `[[links]]` that crossed the boundary.

That's it — no migration, no rewrite. **Recommendation: build one Brain now; extract a Spine the day
a second product makes a shared fact ambiguous, and not a day sooner.** (Use the term *Spine* for
this concept consistently; do not call it anything else.)

---

## 6. Ingestion — how knowledge gets in, automatically

The promise is that **nothing said is ever lost, and no human has to remember to write it down.**
The default is automatic capture and automatic filing.

```
meeting tool (Google Meet / Gemini notetaker, Otter, Granola, AssemblyAI, …)
  → auto-transcript lands in  _inbox/   (via Drive sync / webhook / an n8n flow)
  → a GitHub Action fires on the new file
  → Claude headless (claude -p / Claude Code Action):
        • classifies the capture by dimension
        • distils it into a clean decisions / spec note
        • files it into the right folder, adds [[cross-links]]
        • opens a PR  +  creates follow-up issues for any action items
  → the dimension's steward reviews and merges
```

The key design property: **"someone always knows there's a new transcript" requires no discipline.**
The Action fires on a file landing in `_inbox/`; the resulting **pull request and assigned
issues *are* the notification** — nobody has to watch a folder or remember a ritual — the work shows
up in the normal review queue. This is the same pattern as `obsidian-mind`'s `UserPromptSubmit`
classifier (§4), and the same transcript→notes flow that existing meeting-notes skills already
implement; we are assembling proven parts, not inventing a pipeline.

The **exact trigger** (Drive sync vs. webhook vs. n8n) is an open question (§9); the *shape* —
inbox → Action → classify → PR + issues → review — is the commitment.

---

## 7. Deploy & gate model

Knowledge feeds plans; plans get built (by Threadmill — see the roles doc) and shipped. Shipping
follows one chain:

```
feature branch  →  PR  →  deploy that branch to STAGING  →  test on staging  →  promote to PRODUCTION
                                                                                  ↑ a human approves this step
```

This is **not** "merge staging into production." Each change rides its own branch to staging, is
verified there, and is then *promoted* to production as a deliberate, human-approved step.

**The production gate is two-key, per project:**

- **Technical owner** turns one key: *is it correct and safe to ship?*
- **Business owner** turns the other: *do we want this live now?*

Everything up to production can be fully automated — build, tests, even self-merge to staging. The
last hop is held by a person, not because the AI is weak, but because no model is yet trusted to
deploy to production unattended. Two things are never skipped: **work stays visible** (tickets +
PRs, never a black box) and **the final push to production is always a human's call.** This will
move toward more autonomy over time; for now a human on the last gate is simply safer.

---

## 8. Prior art & alternatives

We are not inventing from nothing. The honest framing: **no complete "AI-first company operating
system" exists yet — but every building block is mature.**

- **`AGENTS.md`** — the minimal end of the spectrum: a single agent-context file, now a broadly
  adopted standard across many repos. The Brain is, in spirit, an `AGENTS.md` grown into a living,
  multi-dimensional, continuously-fed knowledge base.
- **Backstage TechDocs (docs-as-code)** — the enterprise end: Markdown living next to code, updated
  in the same PR as the change it documents. This is the company-scale proof that "knowledge as
  versioned Markdown reviewed in PRs" works. We differ mainly by putting the Brain in its own
  vault repo for non-technical friendliness.
- **`breferrari/obsidian-mind`** — the closest AI-native implementation; see §4 for what we borrow.
- **AI-native wiki patterns** — "LLM Wiki" / obsidian-wiki / vault-for-founders experiments show the
  same instinct (a vault as an agent's knowledge base); none is a full company OS.
- **Obsidian tooling** — Obsidian Git, the MCP servers, Smart Connections, Dataview, Templater,
  Bases (see §4); curated at [awesome-obsidian-ai-tools].

The bet is not on a novel technology; it's on **assembling these mature parts into one disciplined
operating loop**.

---

## 9. Open questions

These are genuinely open — answers welcome.

1. **Adopt `obsidian-mind` as the starting template, or build the vault from scratch?** Forking buys
   us working hooks and a sensible structure; building clean avoids re-targeting someone else's
   perf-review-shaped design.
2. **When exactly do we extract the Spine?** "At product #2" is the principle; the concrete trigger
   and the submodule pinning policy need pinning down.
3. **How many dimensions in practice?** Five is a starting guess. What's the real working set, and
   who decides when to add one?
4. **The exact ingestion trigger** — Drive sync, a webhook, or an n8n flow into `_inbox/`?
5. **Review SLA for `_inbox/` PRs** — how fast must a steward triage a freshly-distilled capture
   before it goes stale?
6. **Mobile sync reliability** — the Obsidian Git plugin on mobile has known limitations; is that
   acceptable for non-technical contributors, or do we need a fallback capture path?

---

<!-- Reference links -->
[Obsidian Git plugin]: https://github.com/Vinzent03/obsidian-git
[aaronsb/obsidian-mcp-plugin]: https://github.com/aaronsb/obsidian-mcp-plugin
[mcp-obsidian]: https://github.com/MarkusPfundstein/mcp-obsidian
[Smart Connections]: https://github.com/brianpetro/obsidian-smart-connections
[breferrari/obsidian-mind]: https://github.com/breferrari/obsidian-mind
[awesome-obsidian-ai-tools]: https://github.com/danielrosehill/awesome-obsidian-ai-tools