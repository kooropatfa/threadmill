# Planning contract — writing roadmaps that work with this safe

Moved verbatim from `SKILL.md` → "For planners". `SKILL.md` keeps a pointer under that heading;
other skills (`threadmill-parallel-planning`, the `t-pp` alias) cite "For planners", so both names
lead here.

## For planners — writing roadmaps that work with this safe

A roadmap is "safe-ready" when each milestone can be picked up by a single agent that has, from the milestone document alone, everything it needs to fill its `agents/<id>.json` and start. Per-milestone document must contain (and only contain): `id` + `slug`; a ≤80-word scope paragraph (written from the perspective of *what the agent owns*); `owns:` glob patterns (disjoint across milestones); `depends_on:` hard dependencies only (a DAG); a one-sentence testable `done_when:`; an `out_of_scope:` bullet list (≥3 bullets — without it agents gold-plate); optional `expected_coordination:` notes; plus the two optional keys below.

**Optional `model:` / `effort:`** (default-absent): a per-milestone override of the run's Peasant model plan — e.g. `model: opus` + `effort: xhigh` on a risky migration while the rest run fast (`references/models-and-effort.md`). Shown to the operator in the model-plan question; never a reason to re-ask mid-run.

**Two optional frontmatter keys** (both default-absent — a plan without them means exactly today's behavior; both are flat keys today's bootstrap parser accepts, unknown-key-safe):

- **`approval:`** — the complexity flag (decision 0502). `approval: product` marks the milestone as needing the product green-tick on top of the engineer approval; read only when the run enables the ready-to-build gate (`field.yml workflow.ready_gate` non-empty — `references/field-yml-schema.md` → Approvals record). Tiers only ever add — the engineer approver may escalate any milestone to product at approval time; the AI never removes a tier or approves anything itself.
- **`cites:`** — provenance (decision 0602): a list of free-form refs, each naming a section/anchor of the plan's bound source-of-truth document (e.g. `"§3.2 — Ready gate"`) or a confirmed decision id (e.g. `"decision:0502"`). **Required iff the plan is anchored**; unanchored plans omit it, unchanged. A plan is **anchored** when its `source_of_truth` binding is non-empty — the planning index's `source_of_truth` frontmatter (per-plan, decision 0601), seeded from the optional `field.yml project.source_of_truth` default.

**Planners must NOT:** decompose milestones into per-day/per-PR tasks (that's the executing agent's job); write code in the milestone document; reference other milestones' implementation details (say "needs event subscription from m2 — open a thread for the shape", not "use `events.ts` from m2"); sequence within a milestone; pre-name files (`owns: app/api/ai/**` is fine; "create `app/api/ai/chat/route.ts`" is over-specified); **plan out-of-doc work into a milestone** — in an anchored plan, work not traceable to the source-of-truth document is NEVER silently planned or built: raise it as ONE decision-queue entry (default disposition: defer to the backlog) and plan on without it (decision 0603).

**The `UNVERIFIED:` no-guess clause (anchored plans):** every claim about the source-of-truth document carries a citation to it; a claim the planner cannot verify against the doc is written with the literal marker `UNVERIFIED:` and queued as a decision — never asserted from recollection (decision 0605). Enforcement hook: the sanity gate's point 8 spot-check.

**Sanity gate before declaring safe-ready** (points 1–7 always; point 8 only when the plan is anchored):

1. every milestone has a unique `id`/`slug`;
2. `owns:` globs are disjoint;
3. `depends_on:` is acyclic;
4. at least one milestone has `depends_on: []` (Wave 1);
5. every `done_when:` is externally testable;
6. every `out_of_scope:` has ≥3 bullets;
7. for each `m_a depends_on m_b`, `m_a`'s `expected_coordination` mentions `m_b`;
8. **citation coverage + no-guess spot-check (anchored plans only, decisions 0604/0605):** when `source_of_truth` is non-empty, every milestone's `cites:` is non-empty and each cite names a section of the bound doc or a confirmed decision id; any scope sentence not covered by a cite → decision queue/backlog before declaring safe-ready; and `rg "UNVERIFIED:"` over the milestone docs returns no unresolved marker — every hit is queued as a decision first.

Pass → drop the milestone documents where the safe bootstrap reads them (`references/safe-protocol.md` → `bin/bootstrap-agents.mjs`).

**Emit the plan contract:** when the user wants to plan a large effort in a separate session (Regime 2), on a trigger like *"print the Threadmill plan contract"* the Threadmill outputs, ready to paste: the per-milestone required fields, the "must NOT" rules, the milestone-document template, the sanity gate, and a one-line instruction to produce one document per milestone and hand the set back.
