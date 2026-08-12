# Handoff — comprehensive-repair: main reconciled, W1 dispatched

## STATUS (read first — 2026-08-08 ~01:30 UTC)

Threadmill `comprehensive-repair-orchestrator-successor-2026-08-08` (takeover folded over
predecessor `…successor-2026-08-06T2249`). Run `comprehensive-repair`, branch
`repair/comprehensive`, remote `gh`, mode auto. Everything below is committed AND pushed
(`682a8aa`). Resume with: `cd /Users/m/projects/threadmill-worktrees/comprehensive-repair` FIRST, then `/threadmill-resume`.

**W1 IS COMPLETE — all 6 collected** (rc2, ra1, rb2, rf3, rg4, rg2), each merged `--no-ff`,
checklist ticked, verified post-merge. Baselines now: **safe-selftest 65/65**, **panel-selftest
41/41** (was 25 — rg4's +5 and rg2's +11 assertion blocks applied by the orchestrator, since
neither peasant owns that file).

**W1 and W2 COMPLETE — 10/10 collected.** Baselines: safe-selftest **66/66**, panel-selftest **41/41**.

**W1, W2 and W3 COMPLETE — 13/31 milestones collected.** Baselines: safe-selftest **74/74**,
panel-selftest **41/41**.

**Next action: collect W4 = rd2a, running ALONE** (dispatched `df55dcf`). Its fan-in is verified
complete: all ten depends_on carry `beacon.phase: done` and a `collect(<id>)` merge. Then W5
(rd2b, machine-wide sweep) → rr0..rr5 sequential (the rebrand) → finisher → PR train → promote gate.

**HAZARD rd2a carries:** `generate-aliases.mjs` repoints the `~/.claude/skills` symlink farm at
whatever checkout it runs from. It is briefed to snapshot `readlink` before, restore after, and
prove each entry resolves. Verify that in its report before collecting — this exact failure already
happened on this machine (see below).

**Machine-state repair done this session (out-of-repo, on the user's explicit go-ahead):** all 11
SHORT alias entries in `~/.claude/skills` were dangling — an installer run from a since-deleted
temp checkout (`tm-pp-caffeinate`) had repointed them there, so every short slash-command was dead
machine-wide while the canonical entries kept working, i.e. invisible unless you typed one. All 11
relinked to `/Users/m/projects/threadmill/skills/<alias>` and verified to serve a readable
SKILL.md; zero dangling entries remain. Root cause ticketed
(`.safe/backlog/20260808-0700-alias-farm-repointed-to-temp-dir.md`) and routed to rr3/rr4.
NOTE: the farm serves MAIN-checkout content, so the run's own improvements (ra2's repo-anchor
guard, ra4's regenerated bodies) reach the user only at promote. That is by design (§11.4).

**Landed at W2 collection, by the orchestrator (peasants could not — not their files):**
- rc3's status-fold fix in `safe-write.mjs` (`mutBeacon` now advances top-level `status`). It was
  parked in `.safe/pending-patches/` while rb4 was live in that file, then applied once rb4
  collected. NOTE: only FUTURE folds are affected — already-collected peasants still read
  `status: booting` with `beacon.phase: done`. rb5 (W3) owns the assertion that pins it.
- rb4's two patch blocks: `SAFE_PUSH=1` in the safe-selftest fixture and in panel-selftest's
  `childEnv`. Load-bearing — without them the suite reads 41/66 (25 remote-fixture failures).
- **`field.yml` gained `safe: push: true`.** REQUIRED after rb4: safe.push is OFF when absent
  (decision 1302), and this run is remote-backed, so an absent knob would have silently stopped
  every fold from reaching `gh/repair/comprehensive` while still committing locally.
- ra2's resume-guard scenario as **S67** (it proposed S60; renumbered — S60 is the resolver).

## What changed this epoch

1. **Takeover** — CAS fold succeeded (`RUN-FOLDED`), predecessor's checkpoint honored, no re-plan.

2. **main reconciled into the run branch (`d184702`, merge `c7b21c1`) — THE important change.**
   While this run was parked at the relogin checkpoint, a parallel session landed 6 PRs on main:
   #34 (confer entrypoint guard), #21 (bootstrap SAFE_WORKTREE), #24 (peasant must commit),
   #33 (pp caffeinate), #31 (runtime portability), #25 (handoff completeness standard, trimmed).
   Several of those DUPLICATE W0 milestones that were never pushed (#34↔rd0, #21↔rb1, #24↔rc1,
   #25/#22↔ra0/ra3). The merge reconciles both sides — nothing was discarded.
   - **confer.mjs guard = synthesis of rd0 and #34.** rd0's realpath-BOTH-sides is the stronger
     invariant (one compare covers default resolved-main AND `--preserve-symlinks-main`); #34's
     raw-compare-first keeps it lazy so direct invocation does no filesystem work. Both kept.
     Verified in all four modes: direct, symlink, symlink+`--preserve-symlinks-main`, bare import.
   - **Doc conflicts** (ledger-protocol.md, planning-ledger.md, peasant-comms.md): kept the run's
     side — rd1's canonical safe-named files + compat stubs. Verified the renamed files carry
     main's content in full (780/780 lines, confer_id join intact); only intended renames differ.
   - Selftest **65/65 PASS**, panel-selftest **25/25 PASS** after the merge.

3. **A known trap is now GONE.** The handoff's "`confer.mjs` via `~/.claude/skills` symlink =
   silent no-op until promote lands rd0's fix on main" no longer applies — #34 put that fix ON
   main tonight, so the symlink farm works. Invoking bins by worktree-realpath is still the safer
   habit mid-run, but a symlinked call no longer silently no-ops.

4. **W1 dispatched (`682a8aa`)** — 6 peasants, each in its own worktree off the reconciled tip
   `c7b21c1`, each with approval ready and sha-bound:
   | id | branch | note |
   |----|--------|------|
   | ra1 | ra1/handoff-fscontext-template | canonical handoff template |
   | rb2 | rb2/ownership-classifier | **must resolve rg1's classifier-rules thread** (decision 1001 predicates misclassify the live `_safe`-model run as INHERITED — coordination-record exemption needed) |
   | rc2 | rc2/ban-isolation-worktree-orchestrator-creates | prose + `rg` proof |
   | rf3 | rf3/assessment-publication | no-guess contract: the unresolved-marker grep must come back clean |
   | rg2 | rg2/fill-alerts-dashboard | **ephemeral --port only, never 4317** |
   | rg4 | rg4/backlog-tab | reads rf2's backlog-format thread; **ephemeral --port only** |

## Brief flaw found in W1 — fix it in every later wave

My W1 briefs told rg2 and rg4 to "add panel-selftest assertions", but
`skills/threadmill/bin/panel-selftest.mjs` is outside both milestones' `owns` (it is rg1's, already
collected). rg4 caught it and escalated instead of complying — correct behaviour, and the brief was
wrong. **A brief never widens `owns`.** Resolution issued to both: leave the file untouched, ship a
ready-to-paste assertion block in the final report naming its insertion anchor and expected
assertion-count delta; the ORCHESTRATOR applies both blocks in one commit at collection, which also
removes the conflict surface between the two peasants. Do not repeat the flaw in W2+ briefs: when a
peasant's verification would touch a file it does not own, ask for a patch block, never an edit.

## Peasant deaths in W1 — diagnosed, and the brief fix that follows

Five of six W1 peasants died at least once (ra1, rg4, rg2: API "Connection closed mid-response";
rb2: harness watchdog "no progress for 600s", twice). **None of it was milestone-level failure** —
every death was harness/API level and every peasant was making real progress. All were revived by
resuming the same agent from its transcript (cheap: context intact, no re-briefing), and no
committed work was lost.

**Diagnosed cause of the watchdog stalls:** the watchdog kills an agent after 600s with no stream
progress, and `safe-selftest.mjs` / `panel-selftest.mjs` run for minutes while returning nothing
until they exit — a single foreground selftest call is indistinguishable from a hang.
**Brief fix for W2+ (and already sent to the revived peasants): run long verifications with
`run_in_background: true` and poll, never as a blocking foreground call.**

**What made the deaths survivable:** the "commit early and often, a session can die mid-step" line
in the brief. ra1, rb2, rc2 had committed before dying and lost nothing; rg4 and rg2 died with
uncommitted work and had to be told to commit first on revival. Keep that line in every brief, and
on revival always order "commit what exists" before "continue".

## Brief drift #3 — the done-protocol beacon command was invented, not real

My W1 briefs told peasants to fold with `safe-write.mjs --beacon --phase done --step "…"`.
**Those flags do not exist** — the bin dies with "unknown arg" (`--beacon` takes only an optional
`--epoch`). ra1 hit it, verified it against the bin, and reported it; corrected mid-wave to all
live peasants. **Real contract:** write `phase`/`step` into the worktree-local
`.agent-beacon.local.json`, then `AGENT_ID=<id> LEDGER_BASE=repair/comprehensive node
./skills/threadmill/bin/safe-write.mjs --beacon [--epoch <n>]`. Use the real form in every W2+ brief.

Running tally of brief flaws this wave — all three were caught by peasants, none by me:
`owns` widened by a brief (rg4), long foreground selftest tripping the watchdog (diagnosed after
rb2 died twice), invented beacon flags (ra1). The peasants escalating instead of complying is the
protocol working; the briefs are what needed fixing.

## PENDING PATCH — do not lose this

`.safe/pending-patches/rc3-to-rb4-status-fold-consistency.md` holds a verified fix that is
DELIBERATELY not applied yet: rc3 root-caused the booting/done defect (`mutBeacon()` never assigns
`agent.status`, so no Peasant can write `status: done` — verified: status is assigned only at
safe-write.mjs:816/:916/:936), but the fix lands in rb4's file while rb4 is live in it.
**Apply it as an orchestrator commit right after rb4 collects**, then route its suggested
`status === "done"` assertion to rb5 (W3, owns safe-selftest.mjs).

## Rebrand chain rr0–rr5 — prepared, and one continuity trap

Sequential, one per wave (w6–w11), rr5 strictly LAST. Shape of the chain:
- **rr0** read-both substrate: dual-key `run.json` (`threadmill:` canonical + `traktor:` alias),
  AGENT_ID read-both, a resume-smoke drill against BOTH a legacy `traktor:`-only fixture and a
  dual-key one. Owns safe-write/safe-table/safe-selftest/.gitignore.
- **rr1** identity renames: `ledger(` → `safe(` commit prefixes, orchestrator beat file
  `traktor.jsonl` → `threadmill.jsonl` (read-both), `traktor-panel.mjs`.
- **rr2** the big prose sweep (`skills/**`, README, feature-catalog) down to a committed allowlist.
- **rr3** farm/install/config — incl. correcting `field.yml`'s remote comment, which still says
  `github.com/kooropatfa/traktor` while the real remote is `threadmill`.
- **rr4** machine sweep + symlink farm canonicalisation + re-registering the shared write-worktree
  git-dir from `_ledger` to `_safe`.
- **rr5** shim removal: LAST. `AGENT_ID=traktor` rejected with a hint, `traktor:`-only run.json
  becomes a hard error. Trigger phrases stay recognised forever (confer ruling) — never advertised.

**CONTINUITY TRAP — rr4 inherits rd2b's narrowed scope.** rd2b's milestone said "machine-wide",
but the measured reality was 52 live `.ledger` dirs of which ~31 sit in the user's WORK repos
(`hooper-api` ~26, `tonsser-api` 5). The user was shown the number and **narrowed the scope** to
threadmill + their own projects; the work repos are enumerated in rd2b's report as deliberately
skipped. **rr4's `done_when` demands "zero live unmigrated `.ledger/`" machine-wide and is
therefore unsatisfiable as literally worded** — brief rr4 the same way: honor the narrowing,
satisfy the clause for the in-scope set, and enumerate the skipped work repos rather than quietly
widening back. Do not let a later wave re-open a scope the user closed.

**TOOLING TRAP for every remaining brief:** `fd` is NOT installed on this machine (nor `bat`,
`eza`, `sd`, `delta`, `tokei`, `fzf` — only `rg` and `jq` exist). It fails silently inside a
pipeline: `fd … | wc -l` prints `0` because the error goes to stderr. I reported "zero live
.ledger dirs" from exactly that before `find` listed 52. Use `find` for filesystem enumeration and
cross-check every "nothing found" with a second method.

## Collection protocol (unchanged from W0, proven)
On each peasant's done: `git merge --no-ff <id>/<slug>` into repair/comprehensive → selftest 65/65
+ panel 25/25 → tick checklist → `git pull --no-rebase gh repair/comprehensive` then push (folds
race pushes constantly; retry once). Peasant branches kept until run-end, never pushed.

## User directives issued this epoch (locked)
- **Resume the whole run** (not the rebrand alone) — user chose this over a rebrand-only fast path.
- **Self-merge on green**: PRs may be merged to main without a per-PR ask once selftest is green
  and `/simplify` + `/code-review` are clean. The **promote/run-end gate still belongs to the user**.
- **Confer with agy** at review points. codex is hard-parked on an account usage limit until
  **Aug 28** — do not wait for it; agy (`gemini-3.1-pro-high`) works headless.
  agy needs `--sandbox` and a SELF-CONTAINED prompt (paste the code inline): with tool use it
  auto-denies `read_file` and returns exit 0 with EMPTY output. Always check reply size.

## Known traps (still live)
- Bash sandbox dies at spawn with **E2BIG** — ~105 registered worktrees inflate the sandbox
  profile. Every command needs `dangerouslyDisableSandbox`. Real fix: prune worktrees + restart.
- `safe-write --run` requires `AGENT_ID=traktor` (not `threadmill`) — run.json has one writer.
- Agent files are `.safe/agents/<id>-<slug>.json`, NOT `<id>.json`.
- `--beacon` fold leaves top-level `status:"booting"` when `beacon.phase:"done"` (rc3 territory) —
  W0 members read as booting/dead in the table but their step text proves completion.
- `.traktor-run.local.json` is UNTRACKED and must stay so (rr0 fixes the gitignore gap).
- The `_safe` worktree git-dir is still literally named `_ledger` (rr4 re-registers it).

## Filesystem context
- **Repo (ABS):** `/Users/m/projects/threadmill-worktrees/comprehensive-repair` — the run worktree, branch `repair/comprehensive`.
- W0 peasant worktrees (collected, keep until run-end): `/Users/m/projects/threadmill-worktrees/{ra0,ra3,rb1,rc1,rd0,rd1,rf1,rf2,rg1,rg3}-*`.
- W1 peasant worktrees (in flight): `/Users/m/projects/threadmill-worktrees/{ra1,rb2,rc2,rf3,rg2,rg4}-*`.
- Shared write-worktree `/Users/m/projects/threadmill-worktrees/_safe` — never hand-edit.
- MUST-NOT-TOUCH siblings: `f1-*..f10-*`, `m1-*..m4-*`, `tscr-impl-pr`,
  `integration-meeting-controls`, `/Users/m/.superset/worktrees/**`.
- Symlink farm `/Users/m/.claude/skills/*` → MAIN checkout (`/Users/m/projects/threadmill`) until promote.
- Beat tier: `/tmp/claude/safe/threadmill/`.

## Review & backlog
- PRs #21/#24/#25/#31/#33/#34 merged to main tonight. Still open on GitHub and to be closed as
  "absorbed" at PR-train time: **#22** (implemented by ra3), **#26** (its gate calls ra3's
  `scr-audit.mjs`), **#27** (RFC — write-side leak guard), **#28** (guard half fixed by #34;
  ledger-vs-safe half is this run), **#30** (rebrand RFC — this run's rr0-rr5), **#32** (gitignore
  stance RFC — stance 1 chosen: safe tracked, leakage prevented at write time).
- Deferred: `.safe/backlog/20260711-0200-defer-auto-nudge.md`.
