---
id: 20260911-0140-bootstrap-seeds-a-flow-style-depends-on-as-none
title: "bootstrap-agents seeds a flow-style `depends_on: [a, b]` as NO dependencies — a gated milestone becomes launchable in wave 1"
status: open
tracked_by: "cs3"
type: defect
priority: high
created: 2026-09-11T01:40:00Z
updated: 2026-09-11T01:40:00Z
origin: "run:clear-the-shelf · wave 0 · caught by the orchestrator reviewing seeded agent files before commit"
---
# A valid YAML list of dependencies is silently seeded as `[]`

## Repro

A milestone doc with a flow-style list — valid YAML, and the shape `depends_on: []` already uses:

```yaml
depends_on: [cs1, cs3, cs4]
```

```sh
node ~/.claude/skills/threadmill/bin/bootstrap-agents.mjs .safe/planning/milestones
grep depends_on .safe/agents/cs8-*.json     # "depends_on": [],
```

`bootstrap-agents.mjs:228` tries `JSON.parse` on any value starting with `[`; unquoted ids are not
JSON, so the catch keeps the raw STRING; `:270` then seeds `Array.isArray(fm.depends_on) ?
fm.depends_on : []` — an empty list. No warning. The same holds for `owns: [a/**, b/**]`, which
would seed a milestone that owns nothing.

## Why high

`depends_on` is the wave gate. A member seeded with `[]` passes its own start gate and the
orchestrator's wave launch in wave 1 — concurrently with the members whose files it was meant to
inherit. In this run that is `cs8` (takes `safe-write.mjs` from `cs1`) editing the same file as `cs1`
at the same time: the exact collision the DAG exists to prevent, caught only because the orchestrator
read a seeded file by eye before committing it. `depends_on: []` works by accident, which is why no
previous run noticed.

## Proposed fix

Parse a flow-style list of bare scalars (`[a, b, c]` → `["a","b","c"]`), or refuse loudly naming
the key and file — never fall through to `[]`. Apply to every list key the seed reads (`depends_on`,
`owns`). Pin with a safe-selftest case over a fixture milestone using each form.

## What wave 0 did

Rewrote `cs8` and `cs9` to block-style lists and re-seeded before committing any agent file.

## Out of scope

- A full YAML parser (the minimal parser is deliberate — zero dependencies).
- The approvals / ready-gate path (the rest of cs3).
- Re-seeding any archived run.
