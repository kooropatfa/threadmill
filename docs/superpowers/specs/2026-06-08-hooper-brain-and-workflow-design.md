# Hooper — Brain stand-up, repo structure, and the discussion→ship workflow

> **Status: a design to argue with, not a locked spec.** This document captures the decisions made
> while founding an AI-first company (codename **Hooper**) and defines how its knowledge base
> ("the Brain") is stood up, how its repositories are organized, and how a discussion turns into
> shipped product through a small number of human gates. It builds directly on
> [`the-brain-concept.md`](../../the-brain-concept.md) and
> [`brain-org-roles-and-rhythm.md`](../../brain-org-roles-and-rhythm.md); Hooper is the first real
> consumer of that model, not a reinvention of it.

## TL;DR

Hooper is an **AI-first** company building a basketball product. Everything the company knows lives
in **one Brain** — a Git repo of plain Markdown the whole team reads, plans from, and writes back to.
Product code lives in **one repository** that mounts the Brain read-only. The team works **together**
when planning and designing, then implements in specialties; pull requests stay clean not by splitting
the repo but by assigning a **DRI (Directly Responsible Individual) per ticket** and letting Threadmill's
`owns:` globs enforce the boundaries mechanically. A discussion becomes shipped product through three
human gates: **(0)** *enough context — build the RFC*, **(1)** *verify the RFC and co-plan the
implementation*, **(2)** *the two-key ship gate*. Knowledge compounds every round.

---

## 1. Premise

The bet is the one from [`the-brain-concept.md`](../../the-brain-concept.md): a company can run as an
AI-first operation if its knowledge is a **single, living, version-controlled Markdown base** that both
humans and AI agents read from and write to. Hooper is where that model meets a real product. Nothing
here is novel technology — it is the disciplined assembly of proven parts (Markdown-in-Git, Obsidian,
docs-as-code reviewed in PRs, headless Claude in CI, the Threadmill multi-agent skill) into one operating
loop, applied to one company from day one.

Two things this document deliberately does **not** do: it does not name headcount, and it does not
hard-plan the client technology (see §8). The boundary between pieces of work is **ownership and
file scope**, not team size or a fixed tech choice.

---

## 2. The two repositories

Hooper uses exactly two kinds of repository.

### `hooper-brain` — the source of truth for knowledge

A dedicated repository that *is* an Obsidian vault. It holds everything the company knows, organized by
dimension. Non-technical contributors edit it through Obsidian (the Git plugin commits and pushes for
them); AI reads it to plan and build, and writes back as pull requests. It is mounted **read-only** into
the product repo as a Git submodule pinned to a specific commit — a product builds against a known
snapshot of company knowledge, and adopts newer knowledge by bumping the submodule pointer in its own PR.
(This is §2 of `the-brain-concept.md`, applied.)

### `hooper` — one product repository

The whole team works in **one** product repo: backend and client in one tree, with the Brain mounted at
`brain/`. The headline advantage, and the reason we keep it as one repo:

> **One repo = one clone = one shared context + one shared domain language.**
> When anyone — a person or a Threadmill agent — picks up work, the full aligned chain
> (design ← product ← business ← backend ← client) plus the domain glossary is in reach of a single
> `git clone`. No skipping across three repos to assemble context.

"Working together" means: **we plan and design together, end to end, every specialty in the room** — and
then implement in our specialties. The single repo serves the *together* part; DRI ownership (§3) keeps
the *implement-in-specialties* part clean.

```
hooper-brain/                          ← OWN repo · Obsidian vault · source of truth for knowledge
├─ technical/   (incl. ubiquitous-language.md = the domain glossary canon — see §4)
├─ business/  product/  design/  user/
├─ decisions/   (ADR-NNNN-*.md)
├─ _inbox/      (raw captures: transcripts, Slack, email, wireframes, sketches → distilled & filed)
└─ .obsidian/   (committed config, portable vault)
        │ mounted read-only (git submodule, pinned SHA)
        ▼
hooper/                                ← ONE product repo · the whole team works here · one shared context
├─ brain/        ← submodule → hooper-brain  (read-only; bump pointer in a PR to adopt newer knowledge)
├─ api/          ← backend (each product = its own backend; YAGNI on a shared monolith)
├─ app/          ← client PLACEHOLDER (tech deferred — see §8; the boundary is owns:, not the contents)
├─ field.yml     ← Threadmill project profile (stack, push/promote policy, db, multi_agent timeouts)
├─ .agents-hub/  ← Threadmill coordination hub (lives on the default branch)
├─ _build_plan/milestones/<id>-<slug>/prompt.md   ← per-milestone contract (owns/depends_on/done_when)
└─ bin/          ← hub-write.mjs · beacon-run.mjs · bootstrap-agents.mjs (portable Node)
```

---

## 3. Clean PRs without splitting the repo

The constraint is firm: **a pull request must be clean — purely backend, or purely one client
technology — because it is reviewed by the human specialist in that technology**, and the technologies
release on independent cadences (see §8). The instinct is to split the repo per technology. We don't —
because that would fight the *one shared context* property of §2. Instead:

**PR cleanliness is decided at ticket-planning time, not at merge time.**

1. **A ticket targets one technology and gets one DRI.** When the RFC is turned into tickets (Gate 1,
   §5), each ticket is scoped to a single technology and assigned a single **Directly Responsible
   Individual** — the person accountable for that slice.
2. **The agent makes the PR on the DRI's behalf.** A Threadmill agent (a Peasant) takes the ticket and
   produces the PR. Because the ticket was single-technology, the PR is single-technology too — clean by
   construction.
3. **The technology's DRI reviews and approves the merge.** The human specialist in that technology owns
   the review. Anyone *may* open a PR in another specialty's area (contribution is never blocked), but the
   **merge is approved by that technology's DRI**.
4. **Threadmill `owns:` globs enforce it mechanically.** Each milestone declares disjoint `owns:` globs;
   an agent literally cannot edit files outside its scope. A backend agent (`owns: api/**`) cannot touch
   client files; a client agent (`owns: app/**`) cannot touch backend files. The clean PR is not a
   politeness convention — it is enforced by what files the agent is allowed to write at all.

This maps directly onto Threadmill's milestone contract (confirmed against `skills/threadmill/SKILL.md` and
`skills/threadmill/references/launch-modes.md`): `owns` (disjoint globs), `depends_on` (acyclic), `done_when`
(externally testable), `out_of_scope` (so agents don't gold-plate).

---

## 4. Shared domain language

A cross-functional team needs one vocabulary. Hooper keeps a versioned **ubiquitous-language / glossary**
in the Brain — the canon of domain terms (shot, assist, rebound, drill, …) — at
`brain/technical/ubiquitous-language.md` (it can graduate to its own small dimension if it grows).

- It is the single canon of terms for **humans and agents alike**.
- It is `[[cross-linked]]` from every RFC and spec, so a term always resolves to one definition.
- Every code repo reads it through the read-only submodule, so the names in the code, the tickets, the
  RFCs, and the conversations all match. No term drift between backend and client.

---

## 5. The discussion→ship workflow (three human gates)

This is the loop the company runs. Knowledge flows in continuously; building happens in deliberate bursts
gated by three human decisions.

```
   DISCUSSION  (the whole team — every specialty)
   feature talks · design sessions · wireframes · a sketch drawn live in a call
        │  auto-capture → _inbox/ → Claude headless classifies + distils + files by dimension
        │               → opens a PR + issues → a steward reviews & merges  (the PR/issues ARE the notification)
        ▼
   THE BRAIN grows   (shared context + shared domain language accumulate)
        │
   ═══[ GATE 0 · human ]══  "We have enough context — build the RFC."
        ▼                    (whoever owns the feature decides the Brain holds enough)
   AGENT builds the RFC   (reads the relevant Brain slice + glossary → drafts the WHAT and the WHY)
        │
   ═══[ GATE 1 · human ]══  Verify the RFC AND co-plan the implementation.
        │                    RFC = the what; the implementation plan = the how. A human verifies the RFC and
        │                    co-decides the technical details, then the work is split into tickets —
        │                    one technology, one DRI each.
        ▼
   DRIs + AGENTS implement   (Threadmill: each Peasant in its own worktree, scoped to its owns: globs;
        │                     a clean PR per technology by construction — see §3)
        │
   ═══[ GATE 2 · two-key ]══  Before merge & ship.
        ▼                      Technical DRI turns one key (correct & safe?); business owner turns the
        │                      other (ship now?). Both must clear. The last hop is always a human's call.
   SHIP
        │
        └──→ learnings · new decisions (ADRs) · updated specs ⟲ loop back into the Brain
```

**Gate 0 — "enough context, build the RFC."** A person decides the Brain holds enough to propose what to
build and why. This is the deliberate transition from open-ended discussion to a concrete proposal.

**Gate 1 — verify the RFC and co-plan the implementation.** The RFC answers *what* and *why*; it is not
yet a build plan. A human verifies the RFC is the right thing, then co-decides the technical details the
agents must settle before coding. The output is a set of tickets — each one technology, each with a DRI
(§3). This gate exists because "the requirements are right" and "we know how to build it" are two separate
judgements, and a human owns both before any code is written.

**Gate 2 — the two-key ship gate.** Per `the-brain-concept.md §7`: the **technical DRI** turns one key
(*is it correct and safe?*) and the **business owner** turns the other (*do we want it live now?*). Both
must clear. This gate sits at the end of the deploy chain that §7 spells out —
`feature branch → PR → deploy to staging → test on staging → promote to production` — so everything up to
the staging verification can be automated; the **promote-to-production** hop is the human-held step. The
last hop is held by a person not because the AI is weak, but because no model is yet trusted to ship to
production unattended.

**The loop closes.** Every shipped change leaves a trail — ADRs, updated specs, new RFCs — filed back into
the Brain. The next round starts with more shared context than the last. The team compounds its own
knowledge.

---

## 6. Brain stand-up (empty skeleton first)

The transcript of the founding call does **not yet exist as a file** (it lives in the meeting tool / in
people's heads, not on disk). So the stand-up order is:

1. **Create the empty skeleton** — the `hooper-brain` vault with the dimension folders of §2, each with an
   index/MOC note, plus `_inbox/`, `decisions/`, `.obsidian/`, and the `ubiquitous-language.md` stub. The
   dimensions are a flexible starting set, **not a rigid five** — add `legal/`, `ops/`, `growth/`, `data/`
   when a real need appears.
2. **Wire ingestion** — the auto-export path from the meeting tool (Google Meet / Gemini notetaker, etc.)
   into `_inbox/`, then the GitHub Action that runs Claude headless on each new capture. The ingestion
   *shape* is fixed (`the-brain-concept.md §6`):

   ```
   any source (call transcript · Slack · email · doc · wireframe · sketch)
     → lands raw in _inbox/
     → GitHub Action fires → Claude headless:
          • classifies the capture by dimension
          • distils it into a clean decision / spec note
          • files it into the right folder, adds [[cross-links]]
          • opens a PR + creates follow-up issues
     → the dimension's steward reviews & merges
   ```

   The PR and assigned issues **are** the notification — no folder to watch, no ritual to remember.
3. **Feed the first capture** — once the founding-call transcript exists, drop it into `_inbox/` and let
   the pipeline distil it into the first decision/spec notes. This is the first real knowledge in the Brain.

(Creating the actual vault and wiring the Action is a separate implementation track — see §9.)

---

## 7. How Hooper uses Threadmill to build from the Brain

Once tickets exist (Gate 1), Threadmill carries the build:

- **`field.yml`** at the product repo root is the project profile — stack, push/promote policy, DB config,
  notification channels, and `multi_agent` timeouts (deadlock policy, lock TTL, the three-clock windows).
  It is detected/asked once and committed.
- **Milestones map the RFC to `owns:`-scoped tickets.** Each `_build_plan/milestones/<id>-<slug>/prompt.md`
  is a contract: a scope paragraph, `owns` (disjoint globs), `depends_on` (acyclic), `done_when` (testable),
  `out_of_scope` (≥3 bullets).
- **Peasants work in isolated git worktrees** and coordinate only through the git-backed `.agents-hub/`
  (per-agent status, threads, locks). The Threadmill session plans, launches, watches the three clocks, breaks
  deadlocks, and recovers dead-held locks — it never writes feature code itself.
- **Agents read `brain/` while they code.** The mounted Brain (and its glossary) is the agent's grounding:
  it builds against the same context a senior teammate would have, and emits knowledge changes back as PRs
  against `hooper-brain` (decoupled from the code PR).

---

## 8. Open decisions

These are genuinely open and are recorded here rather than forced.

### 8.1 Independent release cadence — how, exactly?

The technologies (backend + whatever client is chosen) want **independent release cadences** and clean,
single-technology PRs (§3). There are three ways to realize that; the choice is deferred until the client
technology crystallizes. The pros/cons are written **universally** — they hold for the backend and for any
client technology, since the client is not yet decided.

**Option A — one repo + per-path CI/deploy.** One repo; separate pipelines triggered by path
(`api/**` → deploy backend; `app/**` → build the client). Versioning via prefixed tags
(`api-vX`, `client-vY`).
- *Pros:* keeps the one-shared-context advantage of §2 intact; clean PRs already guaranteed by `owns:`
  globs; a single source of truth for the whole product; cross-cutting changes are still one mental model.
- *Cons:* one Git history and one tag namespace, so "what version is the client at vs. the backend" relies on
  tag/path convention rather than a natural per-repo boundary; CI config is more involved (path filters);
  a very large repo can get heavy over time.

**Option B — one repo + a single shared release cycle.** One repo, one tag, everything ships together.
- *Pros:* simplest possible model; nothing to coordinate; ideal at the very start when the whole product is
  shipped as one unit anyway.
- *Cons:* gives up the independent cadence the team explicitly wants — the backend can't move at its own
  speed while the client waits on its own review/release path. Only honest while everything genuinely ships
  together.

**Option C — split into a repo per technology (later).** Separate repos, each mounting the same `hooper-brain`
read-only.
- *Pros:* the most natural boundary for independent cadence and ownership — each repo has its own history,
  tags, CI, and release rhythm; PRs are trivially clean because the repo *is* the boundary.
- *Cons:* loses the one-clone-one-context advantage (an agent or person assembling cross-technology context
  now spans repos); cross-cutting changes become multi-repo; more setup and submodule wiring. Cheap to reach
  later via `git mv` if/when independent cadence genuinely dominates.

**Current lean:** start with one repo (Option A or B), keep the shared context, and split (Option C) only the
day independent cadence genuinely dominates — not a day sooner. Recorded as open; revisit when the client
technology is chosen.

### 8.2 Client technology — deferred

Native iOS + Android, a cross-platform framework, or web — undecided ("some button to do something"). `app/`
is a placeholder; the structure *inside* it is deferred. The work boundary is the `owns:` glob, **not** the
contents, so this decision does not block standing up the Brain or the backend.

### 8.3 Ingestion trigger — deferred

Drive sync vs. webhook vs. an n8n-style flow into `_inbox/` (per `the-brain-concept.md §9`). The *shape*
(`_inbox/` → Action → classify → PR + issues → review) is committed; the exact trigger is not.

### 8.4 The Spine — deferred

With a single product, the dividing rule for a Spine never fires. **v1 has exactly one Brain and zero Spine.**
Extract a Spine the day a second product makes a shared fact ambiguous (`the-brain-concept.md §5`).

---

## 9. What this session is NOT doing

To keep scope honest, the following are explicitly **out of scope** here and are follow-up tracks:

- Creating the real `hooper-brain` vault and the `hooper` product repo.
- Wiring the Meet→`_inbox/` auto-export and the ingestion GitHub Action.
- Ingesting the founding-call transcript (no transcript file exists yet).

This session produces two artifacts only: **this spec** and the **`docs/hooper-workflow.html` visualization**.
After approval, the next track creates the Brain skeleton and the ingestion pipeline.
