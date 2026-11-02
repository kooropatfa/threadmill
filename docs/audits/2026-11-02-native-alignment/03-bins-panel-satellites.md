# Analyst report 3 — bins, panel, satellite skills (2026-11-02)

Read-only audit for the native-alignment run. Refs are against gh/main 098b481.

## Sizes (wc -l)

| Area | Lines | Breakdown |
|---|---|---|
| Record bins | about 5.5k | safe-write 2741, safe-table 640, safe-beat 353, safe-run 301, safe-ownership 177, safe-resolve 141, lib 1191 |
| Panel | about 14.1k | server 4.9k, UI 9.2k (dashboard.js 3841, comments.js 1382, config-ui.js 972, confer.js 771, chat.js 720) |
| Tests | about 9k | safe-selftest 7582, panel-selftest 1153 |

- The panel plus its selftest is about 47% of `bin/`.
- Alias mirrors: 3,418 lines across 11 dirs. They are full verbatim copies, produced by `_aliases/generate-aliases.mjs` (901 lines including farm-guard).

## Duplication

**Aliases**
- Every alias is a full copy.
- The rationale for full copies (`generate-aliases.mjs:4-14`: a pointer is a skippable hop, and skipping it means `/clear` runs before the save) only holds for **save**.
- Three names per skill add nothing.
- The mirrors cite reference files that are missing from their own directories: `t-pp/SKILL.md:20,128,150` cites `references/planning-safe.md`, and the `t-s`/`t-save`/`t-scr` mirrors cite `references/distillate-to-brain.md`.
- No selftest checks that the mirrors stay in sync.
- The alias descriptions probably push other skills over the skill-listing description budget. Several skills show up with no description.

**Cross-doc rule restatement**
- Low. Satellites mostly point at references.

**Doc drift**
- `SKILL.md:14` says the suite renders no dashboards, but it ships a 14k-line panel.
- The `threadmill-panel.mjs:16-20` header says it scans `.ledger/`.

## Dead / legacy

**No orphaned bins.**

**Legacy compat, about 4 months after the rebrand (2026-06-28)**
- References still in the code: `.ledger` ×258, `LEDGER_*` ×153, `agents-hub` ×82, `_ledger` ×71.
- Removal candidates:
  - the `/api/ledger` 410 stub and the `/api/ledger/run` alias;
  - `--migrate-ledger`, which the code itself marks "never advertised";
  - `--migrate-orch-key`;
  - the `LEDGER_WORKTREE`/`HUB_WORKTREE` env reads;
  - the `.agents-hub` probe.
- Keep `--migrate-legacy` as a one-shot script.
- Keep the `/traktor-*` trigger phrases.

**Untested panel routes**
- `/api/plan/approve` (POST)
- `/api/config/set` (POST)
- `/api/comments`
- `/api/config/dump`
- `/api/agent/detail`
- `/api/threads`
- `/api/confer/transcript`
- `/api/plan`
- `/api/resources`

**Untested panel UI modules**
- comments.js, chat.js and config-ui.js are never loaded by a test.

## Panel vs native

| Panel feature | Native replacement |
|---|---|
| fill chart | statusline |
| live status | ListAgents, `/workflows`, `safe-table` |
| plan approve + comments | an Artifact with a shared DB |
| chat | SendMessage / `safe-write --send` |
| remote driving | remote control |
| config editor | `field-config.mjs` |
| resources widget | none needed: it only exists because the panel caused the overheating |

- **Unique:** one machine-wide view across repos and worktrees, including Manual Peasants in other terminals.
- **Verdict:** move the panel to an optional plugin and shrink it to a read-only all-runs view of about 3-4k lines. The core stops telling agents to report fill.

## Git-tier write path

**What the RFC covered**
- The RFC (`docs/rfcs/2026-07-11-safe-architecture-assessment.md:139-166`) chose a local `safe` branch, the `_safe` worktree and an mkdir lock.
- It never evaluated a per-agent file on the agent's own branch, or refs as CAS.

**What it costs**
- About 630 lines of safe-write: worktree/ref resolution ~400 plus the mirror ~230.
- Most of the selftest.

**It doesn't isolate the record**
- `main` tracks 434 `.safe/` files.
- 415 of 1,389 commits on main are `safe(` record commits.

**Simpler design with equal durability**
1. `agents/<id>.json` plus the handoff go on the Peasant's own branch. There is a single writer, so no lock is needed.
2. The orchestrator reads them with `git show <branch>:…`. The object store is shared, so no fetch is needed.
3. `run.json` lives on the run branch, with the orchestrator as its only writer.
4. Real CAS cases (epoch claim, lock reclaim, takeover) use `git update-ref refs/threadmill/<run>/<name> <new> <old>`.
5. Threads become one file per message on the sender's branch. The fast lane stays.
6. Locks give way to milestone path ownership.

Estimate: safe-write shrinks to about 1k lines, and both `_safe` and the mirror disappear. Cost: threads need a redesign. **This should go into a new RFC, not a patch.**

## Ranked list

**Delete**
1. 8 of the 11 alias dirs.
2. Panel chat, comments/approve, config editor and resources widget.
3. Legacy compat paths plus their selftest cases.
4. The `_ledger` notes.

**Merge**
1. Make 4 of the kept aliases one-line pointers. Keep a full copy for save only, and fix the missing refs.
2. Move the panel into an optional plugin.
3. Fix the doc drift.
4. Write a per-branch record + update-ref CAS RFC.

**Keep**
- record bins, bootstrap-agents, field-config, claude-md, confer, scr-audit, farm-guard, the selftest entry.
- Add panel tests for whatever survives.
