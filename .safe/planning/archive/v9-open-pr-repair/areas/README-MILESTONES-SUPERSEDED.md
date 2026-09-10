# The area milestone drafts are SUPERSEDED — do not brief from them

**Canonical milestones live in `.safe/planning/milestones/`.** Nothing else.

Each area planner drafted its milestones under `areas/<area>/milestones/` during P3. At P6 the
orchestrator synthesised them into the canonical set and then applied rulings and finisher findings
that the drafts never received — ownership moves between areas, dependency edges, gate corrections,
and the `depends_on` block-form fix without which the real parser silently drops every dependency.

The drafts were therefore deleted rather than left to rot: a peasant briefed from a stale draft would
have edited a file another milestone owns, or run against a gate that no longer exists.

**Still canonical in this directory:**
- `areas/<area>/brief.md` — the durable dispatch brief, re-dispatchable verbatim on a planning resume.
- `areas/<area>/artifacts/*.md` — the reproductions, inventories and the #38+#40 union sentence.

Full history of every draft is in git; `git log --follow` on any milestone in
`.safe/planning/milestones/` reaches its area-draft ancestor.
