---
id: rl4
slug: prose-calls-the-resolver
area: record-location
depends_on:
  - rl1
  - wc1
owns:
  - skills/threadmill-parallel-planning/SKILL.md
  - skills/t-pp/**
  - skills/threadmill/references/safe-protocol.md
done_when: A grep for the test -d .safe one-liner across skills/threadmill-parallel-planning/SKILL.md and skills/t-pp/ returns nothing, the runbook's durability block instead calls safe-resolve.mjs and states that resolution is repo-declared rather than whatever tree the agent stands in, skills/t-pp/SKILL.md is byte-identical to a fresh node skills/_aliases/generate-aliases.mjs run, and safe-protocol.md's legacy-migration paragraph states the intent-scoped rule with the read-both bins named.
cites:
  - "§3.6 — the prose resolver falls back to .ledger silently, on one branch only: three sites plus the t-pp mirror"
  - "§7.2 — the silent, branch-local prose resolver, still live after #42 merges"
  - "§7.4 — a field.yml key letting a repo state its record location and coordination branch"
  - "§7.6 — the SAFE_BRANCH doc drift"
  - "confer: skill prose calls that CLI instead of embedding SAFE=$(test -d .safe && …)"
  - "confer: read-only diagnostics may read legacy loudly; audit §7.3's blanket gate is superseded"
  - "decision:1601-record-location-declaration"
  - "decision:1602-record-location-glob-boundaries"
---
## Scope
Make the documents say what the tools do. Replace the three embedded shell probes in the `/t-pp` runbook with a call to rl1's CLI and regenerate the mirror; rewrite `safe-protocol.md`'s legacy paragraph, which currently promises a loudness three sites do not deliver while forbidding read-both behaviour five bins depend on; and document the declared record-location and coordination-branch keys plus the precedence ladder in the schema reference.

- The prose defect is two compounding ones (§3.6): resolution is **branch-local** and never says so —
  P0's own boot ritual points the reader at the base branch, which is exactly where a partly-migrated
  repo keeps its stale `.ledger/` — and the fallback is **silent**. Replacing the one-liner fixes the
  silence; the surrounding sentence has to fix the unstated branch-locality.
- Verified site count: 11 occurrences of that one-liner exist in `skills/`. Three plus the t-pp mirror
  are this area's; `planning-safe.md:116` and `threadmill-confer/SKILL.md:219` (with three generated
  mirrors) belong to peer areas and are threaded, not claimed.
- Mirrors are generated. Run `node skills/_aliases/generate-aliases.mjs` and never hand-edit an alias
  directory — the generator copies each canonical body verbatim and overwrites hand edits.
- `safe-protocol.md:86-92` currently reads "the toolchain never silently reads, writes, or falls back
  to a legacy dir." That is wrong in both directions and must become the intent-scoped rule, naming
  the bins that read legacy on purpose so the next agent does not "fix" them.
- `field-yml-schema.md:98` is likewise wc2's to correct; thread it rather than editing. It is this area's to keep honest: `field-yml-schema.md:98`
  documents `confer.default_cli` and #37 rewrites it from `(codex | agy; both verified-headless)` to
  `(claude | codex | agy; verified-headless)`, grouping an adapter with no completed live round
  (§3.4, §7.9) among two proven ones. If `plan-confer-adapter` records BLOCKED, this milestone writes
  the same unproven qualifier there that their confer docs carry.
- `field-yml-schema.md` is NOT this milestone's file (P6 ruling: it belongs to wc2, the schema-registration milestone). Hand wc2 the two keys with the full precedence ladder and the statement that a
  declaration is not an assertion — a declared dir that is absent on disk is a conflict, not a
  fallback. Its line 144 also says "dedicated local `safe` branch"; that is the §7.6 drift inside a
  file this area owns.

## Out of scope
- Any bin behaviour: the lib and CLI (rl1), `safe-write.mjs` (rl2), `bootstrap-agents.mjs` (rl3), the
  beats-dir bins (rl6). Prose only here.
- `skills/threadmill/SKILL.md` — including its §7.6 `git worktree add -B safe` sentence at line 248
  and the `workflow` block of the schema reference. Both are `plan-workflow-contract`'s surfaces
  (decision 1602); thread the wording, do not edit.
- `skills/threadmill-confer/SKILL.md` and its `t-c`/`t-confer`/`threadmill-c` mirrors, and
  `skills/threadmill-parallel-planning/references/planning-safe.md` — peer-owned copies of the same
  one-liner.
- Editing the `/traktor-*` trigger phrases in any frontmatter (permanent, S90).
- Documenting `commit_granularity` or the aggregate test command (`plan-workflow-contract`).

## Expected coordination
- depends_on rl1: prose may only tell an agent to call a CLI that exists, with flags that are frozen.
- Thread to `plan-workflow-contract`: the §7.6 replacement wording for `skills/threadmill/SKILL.md`,
  the two new keys for the `workflow`/config schema surfaces, and the request to keep the schema
  reference and `field.yml.example` consistent with what this milestone documents.
- Thread to `plan-confer-adapter`: `threadmill-confer/SKILL.md:219` carries the same one-liner and its
  three mirrors regenerate from it; publish this milestone's replacement snippet so their ca3 applies
  it verbatim (they asked for exactly that). In the other direction, wait for their ca4 PROVEN/BLOCKED
  verdict before wording the `default_cli` qualifier above — on BLOCKED it lands, on PROVEN it does not.
- Coordinate the regeneration moment: any peer area editing a canonical SKILL.md body in the same wave
  must regenerate the aliases too, or the last commit wins and silently reverts the other.
