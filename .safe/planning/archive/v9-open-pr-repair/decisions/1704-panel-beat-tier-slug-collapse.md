---
id: 1704-panel-beat-tier-slug-collapse
area: panel
raised_by: plan-panel
created: 2026-09-09T01:00:00Z
status: confirmed
recommended: defer
chosen: defer
confirmed_by: user (batch review 2026-09-09, by recommendation)
confirmed_at: 2026-09-09T00:00:00Z
affects_milestones: []
artifact: .safe/planning/areas/panel/artifacts/run-identity-probe.md
cites: []
out_of_doc: true
cross_area: plan-record-location
options:
  - key: defer
    label: backlog ticket plus a thread to plan-record-location; no milestone in this run
    tradeoff: the derivation lives in the WRITERS (safe-run/safe-beat/safe-write) and in run.json, none of which the panel area owns; no audit section reports it, so planning it here would be exactly the out-of-doc milestone the anchored-plan rule forbids; recommended
  - key: plan-it-in-record-location
    label: hand it to plan-record-location as a milestone of theirs this run
    tradeoff: it is a genuine correctness defect and they own the surface — but it is equally out-of-doc for them, and it widens a run whose stated value is closing what the eight PRs already documented
  - key: panel-side-workaround
    label: have the panel synthesise per-run beat identity (e.g. partition <repo>/<agent>.jsonl by run)
    tradeoff: the panel cannot: the lines carry `id` (agent) and no run identity at all, so nothing in the file says which run wrote a line; rejected as impossible from the read side
---
## Decision
The beat tier is keyed on the repo, not the run. Is that this run's work?

## Why this matters now (and why it is not a panel milestone)
Absent `run.json.local_beats_dir`, every writer derives the beat dir as
`<CLAUDE_TMP_ROOT|/tmp/claude>/safe/<basename(main-clone)>` — the *repo* name
(`safe-run.mjs:84-90`, mirrored at `safe-beat.mjs:86-110`, `safe-write.mjs:431-441`, and read at
`safe-table.mjs:130`). So **every concurrent run of one repo appends into one directory**, and two
runs that each have an agent named `pz1` interleave in a single `pz1.jsonl`. The beat line's shape is
`{ts, id, phase, step, last_cmd, last_exit_code, progress_counter, attention}` — it carries the
*agent* id and no run identity whatsoever, so no reader can separate them after the fact.

This is the same class as §3.3 — a key that is not unique per run — one tier down, and it is the
reason decision 1700's recommendation has a known residue: N rows attached to one shared tier credit
a duplicated agent-id to all of them. `local_beats_dir` is the existing per-run escape hatch and the
right place to build on; `bootstrap-agents.mjs` does not write it today.

**No audit section reports this.** It surfaced from reading the writers while verifying the panel's
attachment, which makes it out-of-doc for an anchored plan: one decision, `recommended: defer`, and
planning continues without it.

## Recommendation & assumption (planning proceeds under this)
`defer`. A backlog ticket, plus a thread to `plan-record-location` (topic `beat-tier-slug-collapse`)
so the area that owns the writers and `field.yml` knows it exists while it is designing the declared
record-location key — `local_beats_dir` is the natural companion to that key, not a separate feature.
pn1 plans under decision 1700 regardless, and its regression stays valid either way (one agent-id per
run in the fixture).
