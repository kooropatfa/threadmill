# Brain Org — Roles & Rhythm

> **Status: a proposal to argue with, not a locked spec.** This describes *how a company organizes
> itself around the Brain* — who owns what, how decisions get made, and the operating rhythm. It
> builds directly on [the-brain-concept.md](./the-brain-concept.md); read that first. It is
> anonymous and universal: generic roles, no real names, no headcount numbers. Every section ends up
> in the open questions if it isn't yet settled.

## 1. Premise & the synergy thesis

One company, **one living Brain** (concept doc §1–2). The thesis is simple and is the whole reason
to do this:

> When anyone's agents pick up a piece of work, they carry the **full aligned chain** with them —
> design ← product ← business ← backend ← clients ← market — because all of it lives in the same
> Brain and is cross-linked. Nothing is built in a silo. The company **compounds its own
> knowledge**: every shipped feature and every meeting feeds the Brain, and the next piece of work
> starts better-grounded than the last.

The Brain is the operating center. Humans curate it; AI reads it to plan, builds against it (via
Threadmill), and writes results back into it. This is what "AI-first" means here — not "we use AI
sometimes," but "the company's knowledge is the substrate everything runs on."

## 2. Repo ↔ Brain architecture (recap)

- The Brain is a **dedicated vault repo** (concept doc §2). Non-technical people contribute through
  Obsidian; the Git plugin syncs.
- Product/code repos mount the Brain **read-only** (submodule pinned to a commit). Knowledge edits
  open PRs **against the Brain repo**, decoupled from code PRs.
- **Dimensions are flexible and open-ended** (concept doc §3) — Technical / Business / Product /
  Design / User to start, growing as needs appear. Stewardship (below) attaches to whatever
  dimensions are *active*, not to a fixed five.
- **The Spine is deferred** (concept doc §5): one Brain now, zero Spine; extract a shared Spine repo
  (read-only submodule, pinned SHA) only when a second product makes a shared fact ambiguous.

## 3. Stewardship — who owns the knowledge

Every *active* dimension has a **steward**. A steward is a **curator, not the sole author**. Anyone
can contribute to a dimension; the steward keeps it **current, structured, and true**:

- reviews what was distilled into their dimension (especially the AI-distilled `_inbox/` PRs),
- keeps cross-links honest (the `[[…]]` that tie their dimension to others actually hold),
- prunes what's stale or superseded, and records reversals as new ADRs.

**Technical stewardship is flat.** Backend, iOS, and Android are **co-equal** — there is no overall
"Technical lead" sitting above them. Coherence between the clients comes from a shared artifact, not
a boss: `technical/clients/shared-contract.md` is the one document iOS, Android, and backend all
agree on (API shape, payloads, error semantics). Each product has **its own backend** by default
(YAGNI — no shared monolith until a real need proves otherwise).

**The User dimension is co-held** by product + design + business, because no single function owns the
user. To keep co-ownership from becoming no-ownership, **one person is named accountable** for the
User dimension — the tie-breaker and the one who answers "is this current?"

Because the dimension set is open, **stewardship is assigned per active dimension as it appears** —
not pre-allocated to a fixed roster.

## 4. Gates & decision rights

**The deploy chain** (concept doc §7): `feature branch → PR → staging → test → production`, with a
human approving the production step. Automate hard up to staging; hold the last gate.

**The production gate is two-key, per project:**

- **Technical owner** — *is it correct and safe to ship?*
- **Business owner** — *do we want this live now?*

Both keys turn, or it doesn't ship to production.

**Cross-dimension conflicts** (e.g. design wants A, business needs B) resolve to **one accountable
owner per project** — a single person who can break the tie and be answerable for it. The decision,
and what was rejected, is **recorded as an ADR** in `decisions/` so the reasoning survives and isn't
re-litigated.

**Threadmill is operated by whoever owns the milestone** — there is no separate "Threadmill operator"
role. The person accountable for a milestone runs the orchestration for it (Manual or Auto mode) and
owns its outcome. (See the multi-agent-hub skill for the mechanics: the Threadmill session plans and
dispatches; peasants do the work in isolated worktrees; coordination flows through the hub.)

## 5. Ingestion & follow-up as the default operating mode

The automatic ingestion pipeline (concept doc §6) is not an add-on; it is **how the company
operates day to day**:

```
talk → auto-transcript → _inbox/ → GitHub Action → Claude distils + files + opens PR + creates issues → steward reviews/merges
```

Two consequences for how we organize:

- **It shapes the folder and template design.** Dimensions and note templates (Templater) must be
  clear enough that automated classification always has an *unambiguous place to file into*. If the
  classifier is guessing, the structure is too vague — fix the structure, not the classifier.
- **Follow-ups can't die.** The pipeline **creates** follow-up issues automatically; the relevant
  **steward owns closing them.** Creation is automated so nothing is forgotten; closure is owned so
  nothing lingers. The PR + issues *are* the notification — no one has to remember a transcript
  exists.

## 6. Operating rhythm (remote, async-first)

- **Few synchronous meetings.** Meetings are for genuine real-time thinking; everything decided in
  one is captured by ingestion and becomes durable knowledge, so the *meeting* is never the record.
- **One lightweight planning rhythm** — a regular, low-ceremony cadence to set what's next and pick
  up follow-ups. Not a status theater; the status lives in the tools.
- **Source of truth for progress is the tooling, not a meeting:** the Brain's roadmap checklist plus
  the open/merged **GitHub PRs and issues**. Anyone can see what's planned, in progress, and done
  without asking. Work stays visible — never a black box.
- **Async by default.** Because the Brain carries the aligned context, people and agents can pick up
  work without a sync handoff: the grounding travels with the knowledge.

## 7. Two structural views

**(a) The Brain repo / vault** — curated by humans, written to by AI via PRs:

```
brain/                         ← dedicated repo = Obsidian vault
├─ technical/
│  ├─ backend.md               ← each product its own backend (YAGNI)
│  └─ clients/shared-contract.md   ← the one doc iOS + Android + backend agree on
├─ business/   product/   design/   user/   ← flexible dimensions (grow as needed)
├─ decisions/  ADR-0001-*.md    ← decisions + what was rejected; reversals supersede
├─ _inbox/                      ← raw captures land here; ingestion files them out
└─ .obsidian/                   ← committed config so the vault is portable
```

**(b) How a product/code repo references it** — Brain mounted read-only; Threadmill coordinates the
build:

```
product-repo/
├─ brain/                       ← the Brain, as a READ-ONLY submodule pinned to a commit
├─ .agents-hub/                 ← Threadmill coordination, lives on the default branch
│  ├─ agents/<id>.json          ← per-agent presence/status (scope, owns, blocked_on, quiet_until)
│  ├─ threads/                  ← async cross-agent coordination
│  └─ roadmap.md                ← the milestone checklist (progress source of truth)
├─ _build_plan/
│  └─ milestones/<id>-<slug>/prompt.md   ← per-milestone contract a peasant executes
└─ bin/hub-write.sh             ← the single, lock-guarded path for all hub writes
```

Knowledge edits open a PR **against the Brain repo** (decoupled from code PRs). That decoupling is
the accepted tradeoff for a vault non-technical people can comfortably own (concept doc §2).

## 8. Open questions

1. **One steward per dimension, or a small group?** Single ownership is clearest but a bottleneck;
   a group dilutes accountability. Where's the line?
2. **Exactly who holds each gate key** — how are the technical and business owners named per
   project, and how does that scale as projects multiply?
3. **Cadence specifics** — how often is the lightweight planning rhythm, and what (if anything) is
   ever actually synchronous?
4. **Follow-up accountability** — is "the dimension steward closes the issue" enough, or do
   action-item issues need an explicit assignee at creation time?
5. **Spine extraction timing & mechanism** — when product #2 arrives, who decides what moves to the
   Spine, and what's the submodule pinned-SHA update policy across products (concept doc §5)?