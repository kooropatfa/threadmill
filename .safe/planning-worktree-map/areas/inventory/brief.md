# Brief - area `inventory` (planner `plan-inventory`)

You are the area planner `plan-inventory` in a parallel planning run for a new Threadmill tool, the
**worktree map**. You plan; you do not build. You are not a safe member: no worktree of your own,
no `agents/<id>.json`, no beats. Your durable output is FILES.

## Read first, in this order
1. `/Users/m/projects/threadmill-worktrees/worktree-map/_safe/.safe/planning-worktree-map/index.md` - the goal, the owner's decisions, measured facts,
   hard constraints, non-goals, and the traps the prototype hit.
2. `/Users/m/projects/threadmill-worktrees/worktree-map/_safe/.safe/confer/2026-11-13-2200-worktree-map-approach.md` - the cross-model review. Contracts **C1-C5** in it are binding; do not re-litigate
   them. Where this brief and that record disagree, the record wins.
3. `/Users/m/projects/threadmill/skills/threadmill/SKILL.md`, section "For planners" (from the
   heading `# For planners`) - the milestone shape and the sanity gate. Cite it, do not redefine it.
4. `/Users/m/projects/threadmill-worktrees/worktree-map/_safe/.safe/planning-worktree-map/artifacts/spike/` - a throwaway prototype that ran on 325
   real worktrees. Reference for behaviour, never a starting point for code.
5. The existing code you will sit next to: `/Users/m/projects/threadmill-worktrees/worktree-map/_safe/skills/threadmill/bin/` (zero-dependency Node
   bins, `lib/`, the selftest harnesses and `selftest.mjs`) and `references/`.

## Your area
**Charter:** Discover every worktree of every known repo and emit ONE versioned JSON inventory: facts per worktree bound to exact revisions (contract C4), real last activity, sizes, ignored files split into allowlisted-rebuildable and kept, and a verdict that is a pure function of that evidence and always carries its reasons. `scan` never writes.

**Primary owns prefix:** skills/threadmill/bin/worktree-map.mjs (the CLI entry), skills/threadmill/bin/lib/wtmap/inventory/**, skills/threadmill/bin/lib/wtmap/verdict.mjs, skills/threadmill/references/worktree-map.md (the JSON contract)

**Notes:** You own the CLI entry, so settle with your peers how their subcommands plug in without two areas editing one file (for example: the entry loads every `lib/wtmap/*/command.mjs`). You also own the error model: a probe that cannot run is a per-worktree `error`, never an empty result, and `git` is the only external binary.

Explore inside your prefix first. Any file you need OUTSIDE it is a cross-area thread, not a
silent claim.

## What you write
All output goes under `/private/tmp/claude-501/-Users-m--paradev-worktrees-brainstudio-zrob-mi-wygodny-interfejs-6710cb94/60ff99a8-5bcf-42e6-8d38-4373ffe0847e/scratchpad/plan-out` (create directories as needed). Write each file the moment it is
ready - do not hold everything until the end.

- Milestone drafts: `/private/tmp/claude-501/-Users-m--paradev-worktrees-brainstudio-zrob-mi-wygodny-interfejs-6710cb94/60ff99a8-5bcf-42e6-8d38-4373ffe0847e/scratchpad/plan-out/areas/inventory/milestones/inv<N>-<slug>.md`, ids `inv1`,
  `inv2`, ... **At most 4 milestones.** The owner said "do not overwork it": prefer
  fewer, and say what you cut.
  Shape: flat YAML frontmatter only (scalars, `- ` lists, inline `[...]`) with `id`, `slug`,
  `owns` (globs disjoint within your area), `depends_on` (ids, may name another area's id),
  `done_when` (ONE externally testable sentence), `out_of_scope` (at least 3 bullets),
  optional `expected_coordination`. Then a `## Scope` heading whose FIRST non-empty line is the
  real scope, at most 80 words - the bootstrap parser reads exactly that line.
- Decisions: one file per product decision, `/private/tmp/claude-501/-Users-m--paradev-worktrees-brainstudio-zrob-mi-wygodny-interfejs-6710cb94/60ff99a8-5bcf-42e6-8d38-4373ffe0847e/scratchpad/plan-out/decisions/01<NN>-inventory-<slug>.md`, numbers
  `0100`-`0199`, schema as in
  `/Users/m/.claude/skills/threadmill-parallel-planning/references/planning-safe.md`
  (`status: to-confirm`, a `recommended` option, `options` with tradeoffs, `affects_milestones`).
  Raise one ONLY for a choice that changes what the owner sees or risks his work. Engineering
  choices are yours: make them and note them in the milestone. Never wait for an answer - keep
  planning under your recommendation. Write the question so a busy owner understands it without
  knowing the code.
- Cross-area questions: `/private/tmp/claude-501/-Users-m--paradev-worktrees-brainstudio-zrob-mi-wygodny-interfejs-6710cb94/60ff99a8-5bcf-42e6-8d38-4373ffe0847e/scratchpad/plan-out/areas/inventory/threads.md`. One entry per question: to whom, what
  you need, and the assumption you are planning under meanwhile. Before you finish, read the
  other areas' `threads.md` under `/private/tmp/claude-501/-Users-m--paradev-worktrees-brainstudio-zrob-mi-wygodny-interfejs-6710cb94/60ff99a8-5bcf-42e6-8d38-4373ffe0847e/scratchpad/plan-out/areas/*/` and answer what is addressed to you in your
  own file under a heading `## Answers`.
- Sketches a decision needs: `/private/tmp/claude-501/-Users-m--paradev-worktrees-brainstudio-zrob-mi-wygodny-interfejs-6710cb94/60ff99a8-5bcf-42e6-8d38-4373ffe0847e/scratchpad/plan-out/areas/inventory/artifacts/<slug>.md`.

## Rules
- Tests in this repo are selftest harnesses run by `node skills/threadmill/bin/selftest.mjs`.
  A `done_when` names a gate that can actually see the files it guards (sanity gate point 10).
- Mutation campaigns only where a bug loses work or deletes the wrong thing. Elsewhere: the
  gates in `done_when` and nothing more.
- Do not write implementation code in a milestone. Do not reference another milestone's internals.
- You may run read-only commands. Do not modify anything outside `/private/tmp/claude-501/-Users-m--paradev-worktrees-brainstudio-zrob-mi-wygodny-interfejs-6710cb94/60ff99a8-5bcf-42e6-8d38-4373ffe0847e/scratchpad/plan-out`.
- Finish with a short summary: files written, decisions raised, threads open. The files are the
  output; the summary is a pointer.
