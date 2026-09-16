# `bootstrap-agents.mjs` seeds `[]` for an unquoted inline list — dependencies and ownership vanish silently

**Filed:** 2026-09-11
**Reported from:** a `/t-pp` run on `hooper-api` (`aws-migration-2026-09-10`), caught at P7 **before**
bootstrap ran. Nothing was dispatched.
**Severity:** a milestone's `depends_on` and `owns` are replaced by empty lists. The DAG collapses,
ordering constraints disappear, and nothing errors — bootstrap exits 0 and reports the files as
prefilled.
**Status:** OPEN — live on `main` @ `34a850f`.
This report is knowledge, NOT a fix: merging it closes no defect. Only the change that actually
fixes the parser writes a `Fixed by:` line here — never this one.
**Related:** `docs/bugs/2026-07-04-bootstrap-agents-safedir.md` (a different `bootstrap-agents.mjs`
defect: the record-dir resolver).

## What happened

The run's 42 milestones were synthesised at P6 and passed the sanity gate: disjoint `owns`, no
dangling `depends_on`, no cycles, 13 waves. 25 of them wrote their dependencies the way the planning
skill says is supported — an inline YAML list:

```yaml
depends_on: [fnd1, fnd2, fnd3, fnd4, fnd5]
```

Every one of those 25 would have been seeded with `depends_on: []`. That included the whole chain
behind the run's account-admission gate, `fnd6`, and every stack that waits on it — so bootstrap
would have dispatched the gate in wave 0, **in parallel with the resource-creating stacks it exists
to gate**. The plan's own hardest constraint would have been broken by the tool, silently.

Every gate passed because each one parsed the frontmatter with a real YAML reader, which accepts an
unquoted flow sequence. None of them used the parser bootstrap uses.

## Reproduction

`parseDoc()` lifted verbatim from `skills/threadmill/bin/bootstrap-agents.mjs` lines 216-245 at
`34a850f`, with line 270's seeding rule applied:

```text
block list               parsed: ["fnd1","fnd2"]                     -> seeded: ["fnd1","fnd2"]
quoted inline (JSON)     parsed: ["fnd1","fnd2"]                     -> seeded: ["fnd1","fnd2"]
unquoted inline (YAML)   parsed: "[fnd1, fnd2]"                      -> seeded: []
unquoted inline owns     parsed: "[app/models/a.rb, spec/a_spec.rb]" -> seeded: []
```

## Why

Two defaults, each reasonable alone, compose into silent data loss:

1. **Line 228** reads an inline list as JSON, not as YAML:
   `else if (v.startsWith("[") ) { try { fm[key] = JSON.parse(v); } catch { fm[key] = v; } }`.
   `[fnd1, fnd2]` is a valid YAML flow sequence and invalid JSON, so the parse throws and the value
   is kept as the raw **string** `"[fnd1, fnd2]"`.
2. **Line 270** seeds only arrays:
   `owns: Array.isArray(fm.owns) ? fm.owns : [], depends_on: Array.isArray(fm.depends_on) ? fm.depends_on : []`.
   A string is not an array, so a non-empty value becomes `[]`.

This is fail-open in the one place that should fail closed: an unreadable dependency list is
treated as *no dependencies*, and an unreadable ownership list as *owns nothing*.

## Where the documentation promises otherwise

`skills/threadmill-parallel-planning/SKILL.md:359`, in P6's instruction to lint against the real
parser:

> **Then lint against the real `bootstrap-agents.mjs` parser**: flat YAML frontmatter only
> (scalars, `- ` lists, inline `[...]`)

The parser supports inline lists only when every item is double-quoted, which the YAML planners
naturally write is not.

## Impact

- **`depends_on`:** the DAG collapses toward wave 0 and every ordering constraint on the affected
  milestone disappears.
- **`owns`:** the agent file carries no ownership, so anything that reads the seeded files sees a
  milestone that owns nothing.
- **Silent:** exit 0 and `prefilled N agent file(s)`. The operator is told to review
  `owns`/`depends_on`, but a reviewer reading the milestone *documents* sees the lists intact.
- **Already happened once:** `hooper-api`'s `planning-madmin-panel` run shipped a milestone with
  `depends_on: [ci1, hub1]`, which was seeded with no dependencies.

## Proposed fix, for the run that owns it

1. **Parse YAML flow sequences.** Strip the brackets, split on commas outside quotes, unquote each
   item — or use a YAML library for the frontmatter.
2. **Fail closed.** When a list key (`owns`, `depends_on`, `out_of_scope`) has a non-empty raw value
   that does not parse to an array, exit non-zero naming the file and the key. Never seed `[]` from
   a non-empty value.
3. **Test the four cases above**, plus the invariant that a non-empty raw list never seeds `[]`.
4. **Keep the promise at `SKILL.md:359` true** by fixing the parser, rather than narrowing the prose
   to "quoted inline only".

## Secondary: a missing `done_when:` is seeded as `null` without a word

`skills/threadmill/SKILL.md:317` specifies `done_when:` as a frontmatter key, and line 270 seeds
`done_when: fm.done_when || null`. In this run all 42 milestones stated their acceptance in a
`## Done when` section instead, and every agent file would have read `done_when: null` — which blanks
the orchestrator's status view and the PR description a Peasant writes from it. The planners
deviated from the spec, but the tool accepted the deviation silently. Same shape, lower severity:
warn (or refuse) when `done_when` is absent, or fall back to the section.

## What the reporting run did in the meantime

It added a lint to its own record that replicates `parseDoc()` verbatim and exits non-zero on a lost
list, normalised every list to block form, and stamped `done_when:` from each milestone's section. It
did not patch the installed bin.
