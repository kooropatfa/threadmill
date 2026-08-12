# Handoff — ledger-vs-safe regression root cause + silent entrypoint guard (remediation spec)

Written 2026-07-12 (overnight investigation, user asleep). Author: investigation agent working
read-only against the familyhub project and this repo. This document is INPUT for a remediation
run — it identifies root causes and specifies fixes; it changes no behavior by itself.

**Audience note: the fixing agent has NO access to the familyhub machine state.** Every piece of
familyhub evidence is therefore pasted verbatim below. Treat the Evidence section as a frozen
snapshot taken 2026-07-12 ~03:30-04:00 UTC.

## Filesystem context (READ FIRST)

- **Engine repo (this repo):** `/Users/m/projects/threadmill`, remote `gh` =
  `https://github.com/kooropatfa/threadmill.git`. Local `main` == `gh/main` @ `e0289c7`
  (merge of PR #23). Untracked at root: `.ledger.bak/` (user backup — do not touch),
  `.traktor-run.local.json` (stale v9 run note — do not touch).
- **Installed skills are SYMLINKS into this repo's working tree:** `~/.claude/skills/traktor ->
  /Users/m/projects/threadmill/skills/traktor` (and threadmill, t-pp, t-c, ... — 23 links total,
  created Jun 29 / Jul 2). There is NO stale mirror problem: what is installed IS `main`'s working
  tree. The stale text lives in the canonical SKILL.md files themselves.
- **Alias mirrors** (`skills/t-c`, `skills/threadmill-c`, `skills/t-pp`, ...) are generated,
  full-body copies of the canonical skills, produced by `skills/_aliases/generate-aliases.mjs`
  ("To prevent drift, this generator is the single source of truth: it copies the body verbatim
  from each canonical SKILL.md on every run"). Any canonical SKILL.md fix MUST be followed by a
  regeneration pass.
- **A parallel run is mid-flight in this repo:** `comprehensive-repair`, worktree
  `/Users/m/projects/threadmill-worktrees/comprehensive-repair`, branch `repair/comprehensive`,
  HEAD `064103d` ("planning: P6 synthesis — 25 final milestones in .safe/planning/milestones/").
  Its plan already contains area **D ledger-purge (split D0/D1/D2)** and **B safe-bins** (commit
  `19a218f`). **Do not open competing implementation PRs — fold this document's findings into
  that run's milestones, or execute them as that run.** (This discipline is also recorded in
  familyhub: `docs/handoffs/2026-07-11-threadmill-coordination-note.md`.)
- Related open PRs in this repo: #21 (bootstrap SAFE_WORKTREE), #22 (t-scr completeness
  proposal), #24 (peasant must commit), #25 (handoff completeness docs), #26 (t-scr completeness
  impl), #27 (RFC: safe cross-branch leak write-side guard). Merged rebrand PRs: #18, #19, #20.

## Executive summary

Two independent defects, both verified tonight with reproductions:

1. **The `.ledger` steering is in the SKILL.md contracts, not in the bins.** The rebrand
   (PRs #18/#19/#20) fixed the *code*: every bin resolves record dirs and beat dirs
   "read-both, write-new" and prefers `.safe` / `/tmp/claude/safe/` for anything new. But the
   *prose contracts the agents actually follow* still (a) document
   `/tmp/claude/ledger/<repo-slug>/` as the DEFAULT beat dir and instruct the agent to
   `export LEDGER_BEATS_DIR=<resolved>` for the whole session — and the env override is the
   highest-precedence path in every bin, so it silently defeats the fixed code default; and
   (b) instruct creating `.ledger/confer/` (literal `mkdir -p .ledger/confer`) and staging
   `.ledger/confer/<id>.md` for the durable confer record. Hard proof from familyhub: tonight's
   confer (2026-07-12 03:25) ran from a worktree whose git-toplevel basename is
   `_safe_prelaunch`, yet its record landed in `/tmp/claude/ledger/familyhub/confer/` — a path
   the bin's own slug derivation cannot produce; only the SKILL-mandated
   `LEDGER_BEATS_DIR=/tmp/claude/ledger/familyhub` export explains it. Additionally, legacy beat
   dirs were created on Jul 9/10 for repos whose `/tmp/claude/safe/<slug>/` dirs already existed
   — again impossible via the code path, which returns the safe dir whenever it exists.

2. **`confer.mjs` is a silent no-op when invoked through the installed symlink path.** Its
   entrypoint guard compares `import.meta.url` (symlink-resolved by Node's ESM loader) with
   `pathToFileURL(process.argv[1])` (NOT symlink-resolved). Via
   `node ~/.claude/skills/traktor/bin/confer.mjs ...` — the exact invocation every SKILL.md
   mandates — the guard is false, `main()` never runs, and the process exits 0 with no output.
   Even `--badflag` exits 0 silently. Reproduced tonight (transcript below). Only `confer.mjs`
   has this guard; the other bins run their CLI at module top level and are unaffected.

Familyhub's repo-record tier is actually healthy: the live `laser-foundation` agent writes its
run records to `.safe/backlog/` and its beats to `/tmp/claude/safe/laser-foundation/`. The
"legacy `.ledger` in use" sighting is real but lives in the **beat/confer tier** and in the
**legacy vocabulary the contracts still teach** (`ledger-write.mjs`, `LEDGER_BASE`,
`ledger(...)` commit prefixes), which agents then copy into their own handoffs, backlog notes
and even the user's persistent memory — a self-reinforcing loop that will keep resurrecting
`.ledger` until the contracts stop teaching it.

## Evidence from familyhub (verbatim; fixing agent has no access)

### E1 — worktree inventory

`git -C /Users/m/projects/familyhub worktree list` (2026-07-12):

```
/Users/m/projects/familyhub                                 c4fdab3 [main]
/Users/m/.superset/worktrees/familyhub/decorous-vessel      c4fdab3 [decorous-vessel]
/Users/m/.superset/worktrees/familyhub/laser-foundation     c4fdab3 [laser-foundation]
/Users/m/.superset/worktrees/familyhub/wonderful-bramble    30859c7 [wonderful-bramble]
/Users/m/projects/familyhub-worktrees/_audit_phase1_pr      e154e3d [audit/phase1-reports-and-replication-spec]
/Users/m/projects/familyhub-worktrees/_p2_a11y              6349177 [audit/phase2-a11y]
/Users/m/projects/familyhub-worktrees/_p2_ci-gate           080301c [audit/phase2-ci-gate]
/Users/m/projects/familyhub-worktrees/_p2_deps              5a95eb3 [audit/phase2-deps]
/Users/m/projects/familyhub-worktrees/_p2_linter            69bc987 [audit/phase2-linter]
/Users/m/projects/familyhub-worktrees/_p2_rentals-gate      c9ece8c [audit/phase2-rentals-gate]
/Users/m/projects/familyhub-worktrees/_safe_prelaunch       0bcdecc [safe/prelaunch-review-planning]
/Users/m/projects/familyhub-worktrees/_safe_security_audit  b3bc9cc [safe/security-audit-planning]
```

The hero-redesign agent (child-online-safety page `/bezpieczenstwo-w-sieci`) lives in
`/Users/m/.superset/worktrees/familyhub/laser-foundation`, branch `laser-foundation`, live beacon
`.agent-beacon.local.json` last heartbeat `2026-07-12T00:10:37Z`, step "live (prompt)".

### E2 — laser-foundation worktree: NO `.ledger/`, a tracked `.safe/`

Root listing (trimmed to the relevant entries):

```
-rw-r--r--  .agent-beacon.local.json   (Jul 12 02:10)
-rw-r--r--  .agent-session.md          (Jul 11 00:27 — TRACKED, stale: describes the
                                        2026-07-09 sleet-almandine session, not this one)
drwxr-xr-x  .safe                      (agents/ backlog/ checklist.md locks/ planning/
                                        planning-schedule-inventory/ planning-two-rooms/
                                        run.json threads/)
(no .ledger/ directory exists)
```

`git ls-files .safe | wc -l` → **219** — the entire `.safe/` tree is TRACKED on this branch
(inherited from `main`, where a prior run's safe leaked; that leak is the subject of PR #27).
ALL 12 worktrees carry the same committed `.safe/` snapshot. familyhub `.gitignore` lines 65-78:

```
65:# ─── THREADMILL SAFE (.safe/ — coordination-only run record) ──
66:# The safe is NOT gitignored: it is the durable, portable run record and must be
68:# branch-leak that gitignoring was overcompensating for, the safe is committed
70:# rides along into a feature PR. (.ledger/ is legacy; it still holds other runs'
76:# the brain-studio run's .ledger ended up in this unrelated feature branch). A
78:.ledger/
```

So in familyhub: `.safe/` committed and riding along into every branch; `.ledger/` gitignored.

### E3 — the inherited run.json is a FOREIGN, finished run

`/Users/m/.superset/worktrees/familyhub/laser-foundation/.safe/run.json` (verbatim, full):

```json
{
  "run_id": "two-rooms-calendar",
  "base_branch": "safe/two-rooms-calendar-planning",
  "remote": "gh",
  "launch_mode": "auto",
  "worktrees_root": "/Users/m/projects/familyhub-worktrees",
  "wave": "DONE",
  "handoff": "docs/handoffs/2026-07-10-two-rooms-calendar-execution.md",
  "plan_source": ".safe/planning-two-rooms/milestones",
  "updated": "2026-07-10T00:00:00Z",
  "note": "Egzekucja two-rooms-calendar (12 milestone'ow, 5 fal W0-W4, LEDGER-READY+CONFER-VERIFIED). Zgoda Marka 2026-07-10. NADPISUJE martwy run.json tracking-multichannel-planning (zakonczony 2026-07-06, inna galaz) — patrz .safe/planning-two-rooms/INFRA-DEBT-ledger-safe-collision.md.",
  "traktor": {
    "session_label": "traktor-exec-two-rooms-20260710",
    "last_monitor_pass": "2026-07-10T00:00:00Z",
    "started_at": "2026-07-10T00:00:00Z"
  }
}
```

The live hero-redesign agent rides on a DONE run's record of a different run
(`two-rooms-calendar`) — a direct consequence of committing `.safe/` to `main`.

### E4 — the agent's own records go to `.safe/` (repo tier is healthy)

The laser-foundation agent committed its run records to `.safe/backlog/` (commit `1d147c6`
"docs(handoff): persist all t-scr deliverables — backlog, coordination note, startup prompts,
PR spec"): `2026-07-11-run1-safety-fixes.md` (the hero/safety-page run, plan approved) and
`2026-07-11-run2-big-block.md`. Recent branch history:

```
c4fdab3 feat(classes): extract AgeSlider (aurora-glass) — shared on /zajecia + homepage grid
eadf6c7 docs(handoff): RUN 2 UI done + on prod (slider, glery, hero, scenario modal)
4ac5d54 feat(birthday): full-height festive hero + scenario detail modal with prev/next
128a906 feat(classes): class signup form — child name + 'add another child' (second name+age)
d321e66 feat(birthday): addon 'gler' toggle pills (active/inactive like scenario radios) + clearer quote placeholder
4da84e6 feat(classes): age double-slider on /zajecia — filters class cards + weekly grid by child age
add4e04 feat(classes): hide 'Kategorie zajec' category grid on prod behind flag (default OFF)
223d51e docs(handoff): RUN 2 DB migrations done + on prod (4 migrations 20260727*, registered)
159a43d feat(db): backfill classes.class_age_group_id for own sensory/mindfulness/workshop classes (applied to prod)
8bf37af feat(db): birthday_scenarios.thumbnail_url + class_age_groups table & seed (RUN 2 migrations, applied to prod)
```

BUT the backlog note itself still teaches the legacy vocabulary (verbatim excerpt from
`.safe/backlog/2026-07-11-run2-big-block.md`):

```
- `.safe/` (nie `.ledger/`); bin path `~/.claude/skills/traktor/bin/*.mjs`; ledger-write z disable-sandbox.
- Env LEDGER_BASE/SAFE_WORKTREE wg pamięci.
```

("ledger-write with disable-sandbox", "Env LEDGER_BASE ... per memory") — agents keep passing
the legacy names forward because the engine's contracts and env vars still use them. The user's
persistent memory for familyhub contains the same legacy names
(`project_threadmill_planning_base_setup`: "LEDGER_BASE+SAFE_WORKTREE env, ledger-write wymaga
disable-sandbox").

### E5 — the beat tier: legacy `/tmp/claude/ledger/` written AFTER safe dirs existed

Directory creation times (macOS `stat -f "%SB %N"`, i.e. birth time):

```
Jul  8 01:42:10 2026 /tmp/claude/safe/familyhub          <- existed FIRST
Jul 10 09:35:56 2026 /tmp/claude/ledger/familyhub        <- created LATER, legacy tier
Jul  9 10:02:12 2026 /tmp/claude/safe/sleet-almandine    <- existed FIRST
Jul 10 00:14:44 2026 /tmp/claude/ledger/sleet-almandine  <- created LATER, legacy tier
Jul 11 00:27:25 2026 /tmp/claude/safe/laser-foundation   <- current agent's beats (healthy)
```

`/tmp/claude/ledger/` contents (all confer records; the `/tmp/claude/safe/` tier holds the
session beats):

```
/tmp/claude/ledger/familyhub/confer:
2026-07-10-1330-two-rooms-calendar.{md,jsonl,agy-reply.txt,agy-reply2.txt,codex-reply.json,codex-reply2.json,codex-reply3.json}
2026-07-12-0325-prelaunch-review-approach.{md,jsonl,agy-reply.txt,codex-reply.json}   <- TONIGHT
confer-schema.json
/tmp/claude/ledger/sleet-almandine/confer:
2026-07-09-2214-safety-offer-header-fx.{md,jsonl,agy-reply.txt,agy-reply2.txt,codex-reply.json,codex-reply2.json}
confer-schema.json
```

Note `2026-07-09-2214-safety-offer-header-fx` — that confer IS the design record for the
safety-page hero work the laser-foundation agent is now executing. The "coordination record in a
`.ledger`" the user saw is this confer/beat tier, not a repo-root `.ledger/` (none exists in any
familyhub worktree).

### E6 — the smoking gun: tonight's confer frontmatter

Head of `/tmp/claude/ledger/familyhub/confer/2026-07-12-0325-prelaunch-review-approach.md`:

```
---
confer_id: 2026-07-12-0325-prelaunch-review-approach
subject:
  - ".safe/planning-prelaunch-review/mission-brief.md"
repo_root: /Users/m/projects/familyhub-worktrees/_safe_prelaunch
participants: [claude, codex, agy]
models: { claude=claude-fable-5, codex=gpt-5.6-luna, agy=Gemini 3.1 Pro (High) }
reasoning: xhigh
mode: auto
moderator: claude
status: open
opened_by: claude
created: 2026-07-12T01:14:03Z
updated: 2026-07-12T01:30:59Z
turn_token: claude
---
```

Decisive detail: `repo_root` is `/Users/m/projects/familyhub-worktrees/_safe_prelaunch`. The
bins derive the beat-dir slug from `path.basename(git rev-parse --show-toplevel)` — which here
is `_safe_prelaunch`, NOT `familyhub`. The record landing in `/tmp/claude/ledger/familyhub/`
is therefore impossible via the code default (which would also have preferred
`/tmp/claude/safe/...` anyway, see E5). The only mechanism that produces this exact path is the
one the confer SKILL contract mandates: resolve the beats dir per its step 1 — whose documented
default is `/tmp/claude/ledger/<repo-slug>/` — then
`export LEDGER_BEATS_DIR=/tmp/claude/ledger/familyhub` for the whole session; the env override
is the highest-precedence branch in `beatsDir()` in both `confer.mjs` and `safe-beat.mjs`.

familyhub's `field.yml` contains NO `local_beats_dir` key (verified — the file has `project`,
`stack`, `git`, `policies`, `notifications`, `multi_agent`, `quirks`), so SKILL step 1 falls
through to the documented ledger default.

### E7 — tracked `.agent-session.md` leak (secondary finding)

`laser-foundation/.agent-session.md` is TRACKED (`git ls-files` confirms) and contains the
2026-07-09 `sleet-almandine` session description ("Session: sleet-almandine fixes (2026-07-09)
... worktree /Users/m/.superset/worktrees/familyhub/sleet-almandine, branch sleet-almandine").
It was committed in `637031d` "docs(handoffs): owner-fixes-round2 run handoff + session file"
and now every new branch/worktree inherits a stale foreign session file — same leak class as the
committed `.safe/` (E3), different file.

### E8 — familyhub coordination note (already maps findings to this repo's plans)

`laser-foundation/docs/handoffs/2026-07-11-threadmill-coordination-note.md` records that the
user's 2026-07-11 findings map onto the `comprehensive-repair` run's areas, and explicitly:
"NIE otwierać konkurencyjnych PR-ów (duplikat = burdel)" — do not open competing PRs. Its
mapping table row for this problem: "safe = safe (unifikacja ledger→safe) → obszary F
safe-architecture + D ledger-purge + PR #21 → w planie + PR". This handoff honors that: it is
identification + spec only.

## Root cause analysis (exact files and lines in THIS repo)

All line numbers at `main` @ `e0289c7`.

### RC1 — confer contract: legacy beat-dir default + session-wide env export

`skills/threadmill-confer/SKILL.md` (canonical; mirrored verbatim in
`skills/threadmill-c/SKILL.md`, `skills/t-confer/SKILL.md`, `skills/t-c/SKILL.md` at ±1 line):

- **:69-75** — step 1 of the runbook:

  > Resolve the beats dir (env `LEDGER_BEATS_DIR`, else `local_beats_dir` from `field.yml`, else
  > the default `/tmp/claude/ledger/<repo-slug>/`) and **export it for the whole confer session**
  > ```
  > export LEDGER_BEATS_DIR=<resolved-beats-dir>
  > ```

  The DOCUMENTED default is the legacy path, and the mandated export defeats the bins'
  fixed "write-new-to-safe" default, because env override is the top-precedence branch:
  - `skills/threadmill/bin/confer.mjs:73-74` — `if (process.env.SAFE_BEATS_DIR) return ...;
    if (process.env.LEDGER_BEATS_DIR) return ...;`
  - `skills/threadmill/bin/safe-beat.mjs:42-43` — identical precedence.

  This single contract line is what produced every legacy write in E5/E6. **The code was fixed;
  the contract re-breaks it on every confer.**

- **:92, :129-131, :142, :166** — every artifact path in the runbook is
  `$LEDGER_BEATS_DIR/confer/...` (schema, codex reply, agy reply, transcript).
- **:178** — "Read `/tmp/claude/ledger/<repo-slug>/confer/<confer-id>.md` — the whole thread is
  your context." (hardcoded legacy path handed to the foreign model / sub-agents).

### RC2 — confer contract: instructs CREATING `.ledger/confer/` in the repo record

`skills/threadmill-confer/SKILL.md:210-227` (mirrors: `threadmill-c`/`t-c`/`t-confer`
:214-227 region):

```
- **In a Traktor run (`.ledger/` exists):** ...
  AGENT_ID=confer node ~/.claude/skills/traktor/bin/ledger-write.mjs \
    --stage ".ledger/confer/<confer-id>.md" \
    --edit-cmd "mkdir -p .ledger/confer && LEDGER_BEATS_DIR=<beats-dir> node ~/.claude/skills/traktor/bin/confer.mjs --render-record <confer-id> > .ledger/confer/<confer-id>.md" \
    --message "ledger(confer): outcome — <subject-slug> (<turns> turns, consensus)"
  The `mkdir -p .ledger/confer &&` is REQUIRED ...
- **Standalone (no `.ledger/`):** ...
```

An agent following this verbatim in a repo whose record dir is `.safe/` (i.e. every migrated or
fresh repo) will `mkdir -p .ledger/confer` and stage into it — CREATING a fresh `.ledger/`.
The run-detection condition itself ("In a Traktor run (`.ledger/` exists)") keys on the legacy
name.

### RC3 — orchestrator contract still names `.ledger/` as the git tier and the ledger beat default

`skills/threadmill/SKILL.md`:

- **:234** — the two-tier definition paragraph: "The **beat tier** is local and off-git
  (`local_beats_dir`, default `/tmp/claude/ledger/<repo-slug>/`)" and "The **git tier** is
  `.ledger/` on the default branch". This is the sentence every orchestrator reads to learn
  where the record LIVES. On a repo with no record dir, an agent following this prose (not the
  bins) creates `.ledger/`.
- **:24** — "The moment a multi-agent `.ledger/` with peer agents exists on the default
  branch..." + canonical writer named as `bin/ledger-write.mjs`.
- **:163** — safe defaults read from `.ledger/field-defaults.yml`.
- **:191, :240** — confer outcome "folds ... into `.ledger/confer/`".
- **:282** — out-of-scope bugs: "file a new safe-ready ticket at
  `.ledger/backlog/<ts>-<slug>.md`". This is the exact instruction the laser-foundation agent
  adapted (it wrote to `.safe/backlog/` only because `.safe/` happened to exist in that repo).

### RC4 — parallel-planning contract: one fallback still defaults to `.ledger`

`skills/threadmill-parallel-planning/SKILL.md` (mirror `skills/t-pp/SKILL.md`):

- **:35-37** — record-dir resolution is correct read-both/write-new ("`.safe/` if it exists,
  else `.ledger/`, else `.agents-hub/`, else (fresh planning) create `.safe/`") BUT names
  `ledger-write.mjs`/`bootstrap-agents.mjs` as the resolver bins.
- **:235, :271** — `SAFE=$(test -d .safe && echo .safe || (test -d .ledger && echo .ledger || echo .safe))` — correct.
- **:338** — P7 handoff block: `SAFE=$(test -d .safe && echo .safe || echo .ledger)` —
  **missing the `|| echo .safe` tail**; on a repo with neither dir this hands
  `.ledger/planning/milestones` to `bootstrap-agents.mjs`. Inconsistent with :235/:271.

### RC5 — bins: correct behavior, legacy surface (names, messages, env vars)

The bins' resolution logic is correct read-both/write-new; what remains is legacy *surface*
that keeps re-teaching the old vocabulary to agents (who then export the old env vars and write
the old names into handoffs/memory — see E4):

- `skills/threadmill/bin/safe-write.mjs:388-408` — `resolveSafeDir()`: prefers `.safe`, keeps
  writing to an existing `.ledger` (by design), dies on half-migrated. Note :405
  `if (hasLedger) return ".ledger";` means a legacy repo NEVER converges to `.safe` without the
  opt-in `--migrate-ledger`; there is no nudge on the write path (only the `.agents-hub` case
  at :408 prints a hint).
- `skills/threadmill/bin/safe-write.mjs:571, :672, :687, :710, :741` — commit messages still
  emitted as `ledger(<agent>): ...` on beacon/lock writes (durable git history keeps accruing
  "ledger" vocabulary even in pure-`.safe` repos).
- `skills/threadmill/bin/safe-write.mjs:651` — guidance text tells a blocked agent to run
  `node ~/.claude/skills/traktor/bin/ledger-write.mjs --send ...` (legacy shim name as the
  canonical command).
- `skills/threadmill/bin/confer.mjs:72-85`, `safe-beat.mjs:38-53` — beat-dir resolution: env
  override first (SAFE_BEATS_DIR, then LEDGER_BEATS_DIR), then read-both preferring
  `/tmp/claude/safe/<slug>`. Correct — defeated only by RC1's mandated export.
- `skills/threadmill/bin/bootstrap-agents.mjs:47-57` — correct read-both resolver (same shape
  as safe-write).
- Env-var canon is still `LEDGER_*`: `LEDGER_BASE`/`LEDGER_REMOTE`/`LEDGER_WORKTREE`/
  `LEDGER_BEATS_DIR` are the primary names in `safe-selftest.mjs:105,638,823,886,894,898`,
  `threadmill-panel.mjs:540-599`, `skills/t-report/SKILL.md:16`. There are no `SAFE_BASE`/
  `SAFE_REMOTE` equivalents at all.
- Compat symlinks `ledger-{write,run,beat,table,selftest}.mjs -> safe-*.mjs` exist (fine as
  shims) but the SKILL.mds present the LEGACY names as canonical:
  `threadmill-confer/SKILL.md:14,116,125,140,216`, `threadmill/SKILL.md:24,234,240`,
  `threadmill-parallel-planning/SKILL.md:37`, `threadmill-resume/SKILL.md:22`.
- The protocol reference file is still NAMED `skills/threadmill/references/ledger-protocol.md`
  (53 "ledger" mentions) and is cited by that name across the SKILL.mds.

### RC6 — what is NOT the cause (ruled out)

- **Stale installed mirrors:** ruled out — installs are symlinks into this repo's working tree
  (see Filesystem context); mtimes of `confer.mjs`/`safe-write.mjs`/`bootstrap-agents.mjs` are
  Jul 10 21:58 = current `main`.
- **A pre-rebrand run still writing `.ledger/`:** ruled out for familyhub — no `.ledger/` dir
  exists in any of the 12 worktrees; the repo record is `.safe/` everywhere.
- **`bootstrap-agents.mjs`/`safe-write.mjs` write-defaults:** ruled out as the *trigger* here —
  both prefer `.safe` and familyhub has `.safe`. (They remain part of the eradication scope per
  RC5.)

### Reference inventory (counts of `ledger`-mentions per file, `rg -c -i`, for the purge scope)

```
skills/threadmill/bin/safe-selftest.mjs:193      skills/threadmill/references/confer-protocol.md:27
skills/threadmill/bin/threadmill-panel.mjs:180   skills/threadmill-confer/SKILL.md:27
skills/threadmill/bin/safe-write.mjs:105         skills/threadmill-c/SKILL.md:26 (+t-c, t-confer: 26)
skills/threadmill/references/ledger-protocol.md:53
skills/threadmill/bin/panel/dashboard.js:37      skills/threadmill-resume/SKILL.md:20 (+t-r,t-resume,threadmill-r:19)
skills/threadmill-parallel-planning/SKILL.md:37  skills/threadmill/references/field-yml-schema.md:18
skills/t-pp/SKILL.md:37                          skills/threadmill/bin/panel-metrics.mjs:16
skills/threadmill/references/peasant-comms.md:35 skills/threadmill/bin/safe-table.mjs:14
docs/feature-catalog.md:29                       skills/threadmill-parallel-planning/references/planning-ledger.md:14
skills/threadmill/SKILL.md:28                    skills/threadmill/references/handoffs.md:13
skills/threadmill/bin/safe-beat.mjs:13           skills/threadmill-save/SKILL.md:12 (+t-s,t-save,t-scr:12)
```

(Not every mention is a defect — read-both fallbacks and migration docs legitimately name
`.ledger`. The remediation scope is: write-paths, defaults, canonical command/env names, and
run-detection conditions.)

## Bug 2 — silent entrypoint guard in confer.mjs (symlink-invoked = no-op, exit 0)

### The defect

`skills/threadmill/bin/confer.mjs:726-731` (introduced in `488203c`, merged via PR #23
`e0289c7`; comment abridged here — see the file for the full text):

```js
// Entrypoint guard: run the CLI ONLY when this file is the process entrypoint ...
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
```

When invoked through the installed path — `node ~/.claude/skills/traktor/bin/confer.mjs ...`,
which is the EXACT invocation every SKILL.md prescribes — `~/.claude/skills/traktor` is a
symlink, so:

- `process.argv[1]` = `/Users/m/.claude/skills/traktor/bin/confer.mjs` (the symlinked spelling;
  `pathToFileURL` does NOT resolve symlinks),
- `import.meta.url` = `file:///Users/m/projects/threadmill/skills/threadmill/bin/confer.mjs`
  (Node's ESM loader resolves the entry module's real path),

the comparison is false, `main()` never runs, and the process **exits 0 having done nothing and
printed nothing**. Because `main()` also contains the arg parsing, even error paths are dead:
`die()` never fires, so `--badflag` "succeeds".

### Reproduction (run 2026-07-12, cwd = the familyhub main clone)

```
$ node ~/.claude/skills/traktor/bin/confer.mjs --badflag ; echo exit=$?
exit=0                                   <- NO output, exit 0

$ node "$(realpath ~/.claude/skills/traktor/bin/confer.mjs)" --badflag ; echo exit=$?
confer: unknown arg: --badflag
exit=2                                   <- correct behavior via realpath
```

The same silent no-op was hit in tonight's familyhub prelaunch session with a real command
(`--open ...`): nothing was created, exit 0; the operator only noticed because the expected
transcript file never appeared. **A silent no-op in coordination tooling is the worst failure
mode available: the agent believes the record was written and moves on.**

### Affected bins (audited)

```
$ rg -n "pathToFileURL\(process\.argv\[1\]\)" skills/
skills/threadmill/bin/confer.mjs:729     <- the ONLY hit
```

`safe-write.mjs`, `safe-beat.mjs`, `safe-run.mjs`, `safe-table.mjs`, `bootstrap-agents.mjs`,
`safe-selftest.mjs`, `panel-metrics.mjs`, `threadmill-panel.mjs`, `claude-md.mjs`,
`field-config.mjs` run their CLI at module top level — not affected. Risk note: the guard's
comment calls the idiom "Standard Node idiom", so it WILL be copied into the next bin that
needs an import-without-side-effects entry (`mintGroupId` consumers were the motivation).
The fix must land as a reusable, symlink-proof helper, not a local patch.

### Ready patch

```diff
--- a/skills/threadmill/bin/confer.mjs
+++ b/skills/threadmill/bin/confer.mjs
@@
-import { pathToFileURL } from "node:url";
+import { fileURLToPath, pathToFileURL } from "node:url";
@@
-// Entrypoint guard: run the CLI ONLY when this file is the process entrypoint, so `import`ing it
-// (f2/f3 pulling in mintGroupId) runs no side-effects — no arg parsing, no die(), no process work.
-// Standard Node idiom: compare import.meta.url to argv[1] via pathToFileURL.
-if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
-  await main();
-}
+// Entrypoint guard: run the CLI ONLY when this file is the process entrypoint, so `import`ing it
+// (f2/f3 pulling in mintGroupId) runs no side-effects — no arg parsing, no die(), no process work.
+// SYMLINK-PROOF: argv[1] may be a symlinked spelling (~/.claude/skills/traktor/bin/confer.mjs)
+// while import.meta.url is the loader-resolved REAL path — realpath BOTH sides before comparing,
+// or the guard silently no-ops (exit 0, no output) on every symlink-invoked run.
+let isEntrypoint = false;
+try {
+  isEntrypoint = !!process.argv[1]
+    && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
+} catch { isEntrypoint = false; }   // argv[1] unresolvable -> we were imported, stay quiet
+if (isEntrypoint) {
+  await main();
+}
```

(`fs` is already imported at the top of confer.mjs. `pathToFileURL` may then be unused — check
before removing; it is used nowhere else in the file as of `e0289c7`, but verify at patch time.
Realpathing BOTH sides also covers macOS `/tmp` -> `/private/tmp` aliasing.)

### Regression test (must be part of the fix)

Add to `safe-selftest.mjs` (or a dedicated case file) for EVERY bin in `skills/threadmill/bin/`:

1. Create `tmpdir/link-bin` as a symlink chain to the bin's real directory (mirror the install
   shape: symlinked DIRECTORY, not just a symlinked file).
2. `node tmpdir/link-bin/<bin>.mjs --definitely-bad-flag` → assert exit != 0 AND non-empty
   stderr. This simultaneously catches (a) any future argv-vs-import.meta.url guard and (b) any
   bin that silently ignores unknown args.
3. For confer.mjs specifically: `node <symlink>/confer.mjs --emit-schema` → assert non-empty
   stdout and exit 0 (positive path through the symlink).

## Recommended remediation plan (ordered)

Feed these into the `comprehensive-repair` run (areas D0/D1/D2 ledger-purge + B safe-bins) or
execute as its milestones — do NOT run as a competing parallel effort (E8).

1. **Fix the confer contract's beat-dir step (RC1) — highest leverage, smallest diff.**
   `skills/threadmill-confer/SKILL.md:69-75`: default becomes `/tmp/claude/safe/<repo-slug>/`;
   the export becomes `SAFE_BEATS_DIR`; add "(legacy `LEDGER_BEATS_DIR` still honored on read)".
   Update every `$LEDGER_BEATS_DIR` interpolation (:92, :129-131, :142, :166) and the hardcoded
   path at :178. Keep the bins' read-both (`confer.mjs:72-85`, `safe-beat.mjs:38-53`) untouched.
2. **Fix the confer fold instruction (RC2).** `skills/threadmill-confer/SKILL.md:210-227`:
   resolve `<SAFE>` the same way the planning skill does (`.safe` if exists, else legacy
   `.ledger`, else create `.safe`), `mkdir -p <SAFE>/confer`, stage `<SAFE>/confer/<id>.md`,
   commit message prefix `safe(confer):`. Re-key the run-detection condition from
   "`.ledger/` exists" to "a record dir exists (`.safe/`, legacy `.ledger/`)".
3. **Fix the orchestrator contract's tier definitions (RC3).** `skills/threadmill/SKILL.md:234`
   (beat default -> `/tmp/claude/safe/<repo-slug>/`; git tier -> "`.safe/` on the default branch
   (legacy `.ledger/` read-supported)"), :24, :163 (`.safe/field-defaults.yml`, read-both), :191,
   :240 (`.safe/confer/`), :282 (`.safe/backlog/`). Present `safe-write.mjs`/`safe-run.mjs` as
   the canonical bin names everywhere (shims stay for compat).
4. **Fix the P7 fallback (RC4).** `skills/threadmill-parallel-planning/SKILL.md:338` -> the
   :235/:271 form ending in `|| echo .safe`.
5. **De-ledger the bins' emitted surface (RC5).** safe-write.mjs commit prefixes
   `ledger(...)` -> `safe(...)` (:571, :672, :687, :710, :741 — grep for `ledger(` to be
   exhaustive); the :651 guidance command -> `safe-write.mjs`; introduce `SAFE_BASE`/
   `SAFE_REMOTE`/`SAFE_WORKTREE` as primary env names with `LEDGER_*` read as deprecated
   fallbacks (one stderr deprecation line when a `LEDGER_*` name is the one that resolved) —
   touchpoints: safe-write.mjs, safe-selftest.mjs, threadmill-panel.mjs, panel-metrics.mjs,
   `skills/t-report/SKILL.md:16`. NOTE: PR #21 (SAFE_WORKTREE in bootstrap) already starts this.
6. **Add a write-path convergence nudge.** `safe-write.mjs:405` (`hasLedger -> ".ledger"`):
   keep the behavior (never break live legacy runs) but print one stderr line per write:
   "writing to legacy .ledger/ — migrate with `node ~/.claude/skills/traktor/bin/safe-write.mjs
   --migrate-ledger` when the run is quiet". Legacy repos currently never learn the migration
   exists.
7. **Rename `references/ledger-protocol.md` -> `references/safe-protocol.md`** with a one-line
   stub left at the old name (SKILL.mds cite it by filename in >10 places); sweep citations.
   Same treatment for `threadmill-parallel-planning/references/planning-ledger.md`.
8. **Regenerate ALL alias mirrors** — `node skills/_aliases/generate-aliases.mjs` — after steps
   1-4 (t-c/t-confer/threadmill-c, t-pp, t-r/t-resume/threadmill-r, t-s/t-save/t-scr,
   traktor-* carry full copies of the stale text; the generator overwrites them from canonical).
9. **Apply the confer.mjs entrypoint-guard patch (Bug 2)** as specified above, extracting the
   realpath comparison into a tiny shared helper (e.g. `bin/lib/is-entrypoint.mjs` or an
   exported function) so the next bin that needs an import-safe entry reuses the symlink-proof
   version.
10. **Add the symlink regression test** (Bug 2 section) to `safe-selftest.mjs` for every bin,
    plus a selftest case asserting that a fresh-repo simulated run (SKILL-following: resolve,
    export, write) creates `.safe/` + `/tmp/claude/safe/<slug>/` and never `.ledger` anywhere.
11. **Downstream cleanups OUTSIDE this repo** (record here so they are not lost; execute in a
    familyhub session, not from this run): (a) stop committing `.agent-session.md` and the
    stale foreign `run.json` on `main` (interacts with PR #27's write-side leak guard — the
    committed `.safe/` policy is familyhub's deliberate choice per its `.gitignore` 65-78, but
    a DONE run's `run.json`+219 files riding into every feature branch is the cost); (b) refresh
    the user's memory notes that hard-teach `LEDGER_BASE`/`ledger-write`
    (`project_threadmill_planning_base_setup`, `project_git_remote_and_migrations`) once the
    env rename (step 5) lands; (c) the beat-tier records already written under
    `/tmp/claude/ledger/` are ephemeral — no migration needed, they die with the machine.

## Acceptance criteria

- [ ] `rg -n '/tmp/claude/ledger' skills/*/SKILL.md` returns ZERO hits (the only allowed
      mentions of that path live in bins' read-both comments and migration docs).
- [ ] `rg -n 'LEDGER_BEATS_DIR=' skills/*/SKILL.md` returns ZERO hits; the exported name in
      contracts is `SAFE_BEATS_DIR`.
- [ ] `rg -n 'mkdir -p \.ledger|--stage "\.ledger|\.ledger/confer|\.ledger/backlog|\.ledger/field-defaults' skills/`
      returns ZERO hits.
- [ ] `skills/threadmill-parallel-planning/SKILL.md` has no `|| echo .ledger` tail-default
      (all three SAFE= resolutions end `|| echo .safe`).
- [ ] With `/tmp/claude/safe/<slug>/` present and NO beat-dir env set, a full confer
      (open/append/render) touches nothing under `/tmp/claude/ledger/`.
- [ ] `node <symlinked-dir>/confer.mjs --badflag` exits non-zero AND prints an error;
      `node <symlinked-dir>/confer.mjs --emit-schema` exits 0 with non-empty stdout; the new
      selftest case covers every bin via a symlinked directory.
- [ ] New commits produced by `safe-write.mjs` in a `.safe/` repo carry `safe(...)` prefixes;
      a write into a legacy `.ledger/` repo prints the one-line migration nudge.
- [ ] `node skills/_aliases/generate-aliases.mjs` run after the SKILL edits produces
      byte-identical output on a second run (mirrors in sync).
- [ ] `safe-selftest.mjs` green.
- [ ] No change breaks a live legacy run: read-both stays; `--migrate-ledger` stays opt-in;
      `LEDGER_*` env names keep working (with a deprecation line).

## Appendix — investigation trail (for reproducibility)

- familyhub inspected read-only: `git worktree list`, `git ls-files`, `git log`, `ls`/`stat` on
  `/Users/m/.superset/worktrees/familyhub/laser-foundation`, `/tmp/claude/{safe,ledger}/`.
  Nothing in familyhub was modified, committed, or signaled.
- This repo inspected at `main` @ `e0289c7`; the bug-2 repro ran against the working tree
  (bins mtime Jul 10 21:58 == `main`).
- Guard introduced in `488203c` ("integrate meeting-controls + confer-plan-panel skill work"),
  first released to `main` via PR #23 merge `e0289c7`.
- The `comprehensive-repair` planning run (branch `repair/comprehensive` @ `064103d`, 25
  milestones) is the designated owner of the eradication; this handoff is its input.
