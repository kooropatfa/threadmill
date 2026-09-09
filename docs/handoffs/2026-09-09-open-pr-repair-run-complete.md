# Handoff — run `open-pr-repair` (the eight open PRs)

## STATUS

**The run is COMPLETE.** 16/16 milestones done and collected onto `planning/open-pr-audit`; every
agent file reads `status: done`; the checklist has no unticked box. Nothing is pushed to `main`.

**The one thing left is a human decision:** merge PR **#44** (`planning/open-pr-audit` → `main`) under
`promote: ask-each-time`. Decision 1503 makes that PR the single promote gate for the whole run, and
decision 1800's honesty condition is satisfied — `ca4` returned PROVEN and `ca3` wrote the label the
proof earned, so nothing unproven reaches `main` when it lands.

## Filesystem context

- Repo: `/Users/m/projects/threadmill` (on `main`, untouched — `main == gh/main`)
- Run branch: `planning/open-pr-audit`, checked out in the coordination worktree
  `/Users/m/projects/threadmill-worktrees/_safe`
- Record: `.safe/` on that branch — `run.json`, `agents/` (16), `checklist.md`, `planning/`,
  `backlog/` (27), `confer/`, `threads/`
- Anchor: `.safe/planning/artifacts/2026-09-09-open-pr-audit.md` — **§8 overrides §1-§7**
- Beat tier: `/tmp/claude/safe/threadmill` (off-git, dies with the machine)

## Verify in one command

```sh
cd /Users/m/projects/threadmill-worktrees/_safe
node skills/threadmill/bin/selftest.mjs          # sandbox disabled — panel-selftest binds a port
# selftest: safe-selftest PASS · panel-selftest PASS · panel-config PASS · scr-audit PASS
# selftest: exit 0 — 4 passed, 0 failed, 0 could not run
```

`wc4` built that aggregate this run; before it, `field.yml` named one harness of four. Exit codes:
**0** all green · **1** an assertion failed · **2** a harness could not run. When both occur, 1 wins.

Individual drills at the run tip: `safe-selftest` **104/104** (baseline 91) · `panel-selftest` **70**
(baseline 41) · `scr-audit` **34** · `panel-config` **22**. No count is pinned in any doc — by design.

## The eight PRs

| PR | disposition | where |
|---|---|---|
| #43 | **landed**, wave 0, alone — the unblock | run branch |
| #42 | **landed** with a `Tracked by:` stamp, never `fixed_by:` | run branch |
| #36 | **closed as superseded** (decision 1501, user-approved) — it filed a bug report under `docs/handoffs/`, which `references/handoffs.md:1` defines as the resume contract and `:226` scans at every boot | closed, content in rl1/rl3/rl4/rl5 |
| #37 | **landed** by `ca1`, label written by `ca3` after `ca4`'s PROVEN | run branch |
| #39 | **landed** by `pn1`, plus the beats-attachment companion without which it would have turned invisible runs into visibly dead ones | run branch |
| #41 | **landed** by `rl2` on the declared-location ladder | run branch |
| #38 + #40 | **landed together** by `wc1` as one union, from `wc3`'s pre-computed sentence | run branch |

#42 and #43 stay open on GitHub and will close themselves as *merged* when #44 lands, so their
authors keep the commits.

## What the run actually closed

- **§7.1 / §7.2** — the silent legacy fallback. `bootstrap-agents.mjs` refuses on the `start` intent
  with a refusal byte-identical to `safe-write.mjs`'s (shasum-compared, not eyeballed); all **11**
  prose-resolver sites now call `safe-resolve.mjs --intent`. Zero remain — the only surviving match is
  the deliberate anti-pattern quote at `safe-resolve.mjs:11`.
- **§7.3** — intent-scoped conformance (`S93`-`S99`), not the blanket gate the audit first proposed;
  five read-both bins keep working, each with a written reason that the gate fails without.
- **§7.4** — `safe.dir` / `safe.branch` declared, registered in **both** schema surfaces, with the
  ladder CLI → env → declaration → probe asserted on all three axes.
- **§7.5** — the panel regression `#39` never wrote: two coordination records yield two rows, both
  reading `active` off one shared beat tier.
- **§7.6 / §7.7** — the `SAFE_BRANCH` doc drift, and `references/bin-architecture.md`, which
  reconciles the new bin-import rule with in-repo decision **1001** instead of overturning it.
- **§7.8** — the aggregate runner and the four stale counts in the files a cold agent reads.
- **§7.9** — closed by `ca4`'s PROVEN, including the read-only surface the foreign model contested.

## Where a successor should look first

1. `.safe/planning/index.md` — locked constraints, waves, both finisher records.
2. The anchor's **§8** — six corrections to the orchestrator's own audit, five expansions, and the
   toolchain friction this run hit.
3. `.safe/backlog/` — **27 tickets**, every one measured, none speculative. The ones that matter:
   `20260910-0030` (the liveness clock reads healthy in-session Peasants as dead — this misleads the
   monitoring tree), `20260909-2300` (`--model haiku` silently runs `claude-sonnet-5`, so a confer
   record names a model that never ran), `20260909-2100` (`safe-table.mjs` resolves the record from
   cwd only), `20260909-2200` (a directory-wide `--stage` committed a held write-lock — the
   orchestrator's own mistake, fixed and recorded).

## Decisions taken during execution, not planning

- **1503** — the planning branch IS the run base. Closed two blockers at once: the plan does not exist
  on `main`, and "an integration branch that is never collected" is unexpressible in a model that
  stamps `done` at collection.
- **1504** — `bin/lib/ownership.mjs` is `rl6`'s, because §3.1's arrangement is a **move** and a move
  edits `safe-ownership.mjs`. `rl1` refused to take it and was right: a copy would have put two live
  implementations of a correctness-critical classifier on the tree, which 1001 forbids.
- **1505** — `bin/lib/record-location.mjs` goes to `rl5` after `rl1` was collected and `rl2` found a
  real defect in it. The fix and its gate land in one hand.

## Three things the orchestrator did at collection

Each because the owner had been collected and the file had no live writer, following this run's own
rg2→rg1 precedent:

1. `bin-architecture.md` §4.4 — `rl6`'s 13 per-site dispositions, transcribed verbatim.
2. `panel-selftest.mjs` — `pn2`'s threaded render assertions (56 → 70).
3. `safe-selftest.mjs` — `S94`'s exemption for the two config bins, with the reason the gate demands
   and the condition under which it expires.

## Next step

Ask the user to merge PR #44. Nothing else is owed by this run.
