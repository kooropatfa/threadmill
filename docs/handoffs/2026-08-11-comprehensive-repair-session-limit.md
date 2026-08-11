# Handoff — comprehensive-repair: 16/31 done, rebrand chain opened, session limit hit

## Filesystem context (READ FIRST — /clear may drop you in the wrong cwd)
- **Repo (ABS):** `/Users/m/projects/threadmill-worktrees/comprehensive-repair` — cd here before ANY command.
  HEAD `92b2ba9` on branch `repair/comprehensive`, remote `gh`.
- Safe dir: `/Users/m/projects/threadmill-worktrees/comprehensive-repair/.safe`
- Peasant worktrees root: `/Users/m/projects/threadmill-worktrees`
- Main clone (the live-skills source the `~/.claude/skills` farm points at):
  `/Users/m/projects/threadmill`
- Beat tier: `/tmp/claude/safe/threadmill/`
- **Sibling checkouts that MUST NOT be written:** `/Users/m/projects/threadmill-worktrees/_safe`
  (the shared write worktree — bins only), `f1-*`..`f10-*`, `m1-*`..`m4-*`, `tscr-impl-pr`,
  `integration-meeting-controls`, and everything under `/Users/m/.superset/worktrees/**`.

## STATUS (2026-08-11 ~02:00 UTC)

**Stopped by a Claude session limit — resets 03:50 Europe/Warsaw.** Nothing was lost: every
collection is committed AND pushed, and `rr0` died before writing a single line (no commits, clean
worktree). This is a clean stopping point, not a crash.

- **16 of 31 milestones collected.** Waves W0–W5 are COMPLETE.
- Baselines: `safe-selftest` **77/77 PASS**, `panel-selftest` **41/41 PASS**.
- **Next step:** `cd /Users/m/projects/threadmill-worktrees/comprehensive-repair` FIRST, then
  re-dispatch `rr0` (worktree and branch already exist, agent file already claimed
  epoch 1 — see "Resuming rr0" below). Then rr1 → rr2 → rr3 → rr4 → rr5, one per wave, rr5 LAST.
  Then finisher (`/simplify` → `/code-review` once over the whole run diff) → PR train → promote.

## Resuming rr0 — it is half-set-up, do not re-create it
- Worktree EXISTS: `/Users/m/projects/threadmill-worktrees/rr0-read-both-substrate`, branch
  `rr0/read-both-substrate`, at `386f8aa`, clean, **zero commits**.
- Its agent file already reads `epoch 1` (it claimed before dying, commit `92b2ba9`). A re-dispatch
  should claim the NEXT epoch, not epoch 0 — or the CAS will refuse.
- The brief it needs is reproduced in the run handoff of 2026-08-08 plus the notes below.

## What rr0 owes (carried over)
1. Its own milestone: dual-key `run.json` (`threadmill:` canonical + `traktor:` alias), read-both
   `AGENT_ID`, and a **resume-smoke drill passing against BOTH** a legacy `traktor:`-only fixture
   and a dual-key one, with the fold writing both keys in one commit. That drill is the safety net
   the whole rebrand chain leans on.
2. **A regression test I owe it.** I fixed `--migrate-legacy` for UNTRACKED records (`git mv`
   refuses a source with nothing tracked — `fatal: source directory is empty` — and an untracked
   legacy record is exactly the population the migration targets, so rd2a's hard error was printing
   a command that failed on its own use case). Fix landed in `safe-write.mjs`; the test belongs to
   rr0, which owns both files. Highest case in use is **S78** — start above it.

## MUST FIX BEFORE THE NEXT RESUME — safe-table reads stale from a Peasant worktree

`safe-table.mjs` renders the whole run as dead when invoked from inside a Peasant worktree, and
that is exactly the path the resume skill tells a Peasant to use (`cd` into its worktree, then
/threadmill-resume). A resume run there sees live agents as dead and can spuriously re-dispatch
them. Reproduced by the orchestrator at the same moment with the same flags: from the run worktree
`rd2b` reads G/done and `rr0` R/booting; from rd2b's worktree both read R/idle, and the legend
prints the beats dir as `/tmp/claude/safe/rd2b-machine-ledger-sweep` instead of the run's.

Two causes in the locate block (`safe-table.mjs:41-60`): `resolveSafe()` tries `top` first, and a
Peasant worktree has its OWN `.safe/` frozen at its fork point; and `repoName = basename(top)` uses
the worktree name, which poisons both the `_safe` fallback path and the beats dir. Full ticket with
the proposed fix: `.safe/backlog/20260811-0230-safe-table-stale-from-peasant-worktree.md`.
**Routed to rr0 — it already owns `safe-table.mjs` AND `safe-selftest.mjs`.** Fold it into rr0's
brief when re-dispatching; self-detection via `safe-ownership.mjs` is fine, this is the table layer.

## Open user decisions (nothing blocks on them) — refined by rd2b after re-checking

1. **`ejajowanie` — AUTHORISED BY THE USER, THEN STOPPED BY THE ORCHESTRATOR. Do not retry until
   the migration bug below is fixed.** The user said yes; executing it would have BROKEN the repo.
   It carries 287 TRACKED files under `.ledger/` plus exactly one UNTRACKED file — an open thread
   from the user to the orchestrator (`…-user-asks-traktor-maze-db-seed-followup.md`) that was
   never committed. `git mv` moves only tracked files, so the migration would strand that thread in
   a leftover `.ledger/` and leave the repo half-migrated and hard-erroring — the exact state the
   migration exists to prevent, and it would bury the one file a human wrote by hand. Ticket:
   `.safe/backlog/20260811-0300-migrate-orphans-untracked-files-in-a-partly-tracked-record.md`.
   The repo is UNTOUCHED. **A second, independent reason to hold:** the ejajowanie record exists in
   TWO checkouts — the main repo (288 files) and a `_ledger` coordination worktree under
   `/Users/m/.superset/worktrees/ejajowanie/…` (287 files). Migrating one and not the other creates
   a split-brain the ownership guard would reject anyway; both must move together, in one operation.
   Original framing (kept for the record): The only *operative* legacy record left in scope: 3 linked
   records of one dormant run (`base_branch: main`, untouched since 2026-06-28). The next threadmill
   invocation in that repo will hard-error. Not done unilaterally because `--migrate-legacy`
   COMMITS, the repo sits on `main`, and its own `field.yml` says `promote_policy: explicit`
   ("never merge to main without go-ahead") — another repo's gate, not ours to break. Push stays
   off (`safe.push` absent ⇒ OFF, decision 1302), so the change never leaves the disk and is
   reversible. rd2b recommends yes.
2. **`scrapy-scrapers` + `traktor-worktrees/improve-traktor-confer` — DONE.** Both were 100%
   untracked (10 and 2 files) and were migrated in this session with the user's go-ahead: renamed
   to `.safe/`, file counts preserved, the literal `.ledger/`→`.safe/` text sweep applied (1 file in
   scrapy-scrapers, 0 in the confer worktree), and `git status` in both shows only `?? .safe/` —
   nothing tracked was touched, no commit made anywhere. NOTE: the bin refused to do this itself —
   `--migrate-legacy` insists on creating a coordination worktree even for a pure untracked rename
   that needs none, so the rename was performed by hand replicating the bin's untracked path.
   Worth folding into the migration ticket.
3. **RESOLVED BY VERIFICATION — the `f1` worry is answered, and merging f1 would be HARMFUL.**
   A peer suggested inspecting f1's 2 commits (`cb902e7` race-safe `_safe` creation, `bbfe53a`
   never-pushed local `safe` branch) before touching that worktree, since they touch safe-write.mjs.
   Checked: **rb4's milestone already absorbed them deliberately** as prior art via SELECTIVE PORT
   (decision 1303), and its own text warns why a merge is forbidden — merge-tree shows ~425
   conflicting lines in safe-write.mjs, and f1 carries `f8ab6b9` adding a FOREIGN `.safe/run.json`
   (run `safe-brain-and-skill-fixes`) that "would merge cleanly and silently — the exact
   cross-branch leak this run repairs". Content confirmed present in the run's safe-write.mjs.
   Also verified: **f2, f5, f10 have ZERO commits beyond `integration/safe-brain-and-skill-fixes`**
   — the f-series work is already absorbed there, so removing those worktrees would lose nothing
   (a worktree removal does not delete its branch). Not doing it in this session: this run's record
   marks peasant worktrees "keep until run-end", and the user has not asked.

4. **The 11 half-migrated checkouts (`f1`–`f10` + the live session worktree) — DEFAULT IS LEAVE.**
   They are broken today (every threadmill call there dies on `both .safe and .ledger exist`), but
   unbreaking them costs 11 unrequested commits on live unmerged feature branches (`f1` +13
   commits, `f5` +23, `f10` +13) plus rename/rename conflict surface against this run's promote —
   and one of them is the live session's own worktree. The record sitting there is dead
   (`traktor-v7-smooth-chat-rebrand`), 1202 protects it, and the run's own leak guard already
   refuses writes from an INHERITED checkout. Both rd2b and the orchestrator recommend leaving them
   to rebase past promote. **No action needed unless the user overrides.**
4. **WITHDRAWN — the main threadmill checkout needed no ruling.** Previously flagged as "`.ledger.bak`
   target name taken by the user's backup". rd2b compared the two directories: the tracked archive
   holds `agents/` + `planning/` + `run.json`, the user's backup is only `threads/<one file>` —
   **zero path collisions**. After promote the tracked `.ledger.bak/` arrives and the user's file
   sits beside it; nothing is overwritten and 1203 stays intact. Recorded as a correction rather
   than silently dropped.
5. **Worktree pruning** (48 registered in this repo alone) is what makes the Bash sandbox die with
   E2BIG. Deferred deliberately: this run marks peasant worktrees "keep until run-end". The clean
   moment is after promote — one prune plus one Claude Code restart.

## BIGGEST OPEN RISK — 142 commits exist only on this disk

`git log --all --not --remotes=gh` counts **142 unique commits** in this repo with no copy on the
remote; 58 local branches have no remote counterpart. This is NOT the run in flight
(`repair/comprehensive` is pushed, and its peasant branches are contained in it). It is older work:
`threadmill-repairs-and-solutions` (122), `m1`–`m4` (99–109 each), `planning/`+`integration/
confer-plan-panel` (93/84), the f1–f5 confer-plan-panel series (~72–74 each),
`integration/safe-brain-and-skill-fixes` (59) — heavily overlapping, 142 deduplicated.

Nothing local flags it: many refs hold the work, `gc` will not touch it, and worktree removal does
not delete branches. Only asking "is this anywhere else?" surfaces it. **Treat remote-reachability
as a precondition before ANY future worktree or branch cleanup** — including the pruning deferred
in this handoff. Ticket: `.safe/backlog/20260811-0400-142-commits-exist-only-on-this-disk.md`.
Push policy here is `explicit-command`, so it waits on the user.

## Traps that cost real time this run — do not re-learn them
- **`fd` is NOT installed** (nor `bat`/`eza`/`sd`/`delta`/`tokei`/`fzf`; only `rg` and `jq`). It
  fails silently in a pipeline: `fd … | wc -l` prints `0`. I reported "zero live `.ledger` dirs"
  from exactly that; `find` then listed 58. **Enumerate with `find`; cross-check every "nothing
  found".**
- **Bash sandbox dies at spawn with E2BIG** — every command needs `dangerouslyDisableSandbox`.
- **Watchdog kills an agent after 600s with no STREAM progress.** Backgrounding a long selftest is
  not enough if you then wait quietly — poll in short steps that each emit output.
- **A brief never widens `owns`.** For a file a peasant does not own, it ships a patch block with an
  insertion anchor and the ORCHESTRATOR applies it at collection. Used cleanly eight times; it also
  removes the conflict surface when two peasants extend the same foreign file.
- `safe-write --run` requires `AGENT_ID=traktor` (one writer for run.json) until rr0 lands read-both.
- Agent files are `.safe/agents/<id>-<slug>.json`, not `<id>.json`.
- **rr4 SCOPE IS CONTESTED — DO NOT ACT WITHOUT A DIRECT ANSWER FROM THE USER.**
  *Standing decision (direct, recorded):* the user was shown the measured count and chose
  "threadmill + my own repos only" over "the whole machine per 1502", so 36 records in the WORK
  repos are deliberately skipped. *Claimed reversal (UNVERIFIED, relayed by a peer agent):* that
  the user later said rr4 goes ahead machine-wide after all. **A peer relay is not the user's
  approval** — the orchestrator refused to rewrite this section on that basis. Ask the user
  directly before rr4 runs.
  **AND a technical hold that applies EITHER WAY:** the partial-tracked migration bug is NOT yet
  fixed (`.safe/backlog/20260811-0300-migrate-orphans-untracked-files-in-a-partly-tracked-record.md`).
  `git mv` moves only tracked files, so a record with a mix strands the untracked ones and leaves
  the repo half-migrated. This is exactly why `ejajowanie` was stopped (287 tracked + 1 untracked
  thread the user hand-wrote). Work repos are the MOST likely to carry mixed states, so
  machine-wide rr4 must wait for rr0's fix regardless of the scope answer. **rr4 must run
  `git status --porcelain -- .ledger` in EVERY repo before touching it.**
  Peer-supplied operational data, useful whichever way the scope lands (from
  `docs/audits/2026-08-11-machine-ledger-sweep.md`): 56 live `.ledger` remain (was 58 —
  scrapy-scrapers and improve-traktor-confer already migrated); 36 are work repos (4 in
  `.superset/worktrees/hooper-api`, 24 in `projects/hooper/hooper-api-worktrees`, 3 in
  `projects/hooper/hooper-api` incl. 2 under `.claude/worktrees`, 5 in the tonsser family);
  33 `.ledger.bak` stay untouched (1203).
  *(superseded wording kept below for the record)*
- **rr4 inherits rd2b's narrowed scope** — its `done_when` says "zero live unmigrated `.ledger/`"
  machine-wide, which is unsatisfiable: the user narrowed the sweep and 36 records in the work repos
  (`hooper-api`, `tonsser-api`) are deliberately skipped. Satisfy it for the in-scope set and
  enumerate the skipped repos; do NOT quietly re-widen.

## Machine state changed this session (outside the repo, with the user's explicit go-ahead)
All 11 SHORT alias entries in `~/.claude/skills` were dangling — an installer run from a
since-deleted temp checkout had repointed them there, so every short slash-command was dead
machine-wide while the canonical entries kept working (i.e. invisible unless you typed one).
Restored to `/Users/m/projects/threadmill/skills/<alias>`, each verified to serve a readable
SKILL.md; zero dangling entries remain. Root cause ticketed
(`.safe/backlog/20260808-0700-alias-farm-repointed-to-temp-dir.md`), durable guard routed to rr3/rr4.
The farm serves MAIN-checkout content, so this run's improvements reach the user only at promote.

## Review & backlog
- 8 backlog tickets filed this session; five are defects peasants found while doing something else
  (inert 75/95 context baton, unsettable `agent.status`, silent `--send/--reply`, the
  `SAFE_WORKTREE` approvals path, the alias farm). One ticket was **wrong when filed and has been
  corrected in place** (`safe-ownership` guard — it already realpaths; rb5's S72 now audits the
  whole class).
- Still open on GitHub, to close as "absorbed" at PR-train time: #22, #26, #27, #28, #30, #32.
- A capture of this session's engineering learnings is open as a Brain PR:
  `kooropatfa/muzg-knowledge` PR #34 (never merged by the agent — a human lands it).

## Ephemeral state folded in
- `/tmp/claude/safe/comprehensive-repair/` — this run's beat tier (`threadmill.jsonl` = the
  orchestrator's own beats). Recoverable elsewhere: **yes** — every material transition is also
  folded to `.safe/` in git; the beat tier is minute-grade telemetry only. Dies with the machine
  by design; nothing here is needed to resume.
- `/tmp/claude/safe/_safe/` and
  `/tmp/claude/safe/deferred-zezwalam-paralelizm-max-w-obrbie-fal-kro/` — session-scoped beat files
  from the write worktree and the invoking session. Recoverable: **yes**, same reason.
- The confer transcripts under `/tmp/claude/safe/threadmill/confer/` are ephemeral, but the one that
  mattered was folded to `.safe/confer/2026-08-07-0230-confer-plan-panel-delivery-review.md` and the
  rebrand consensus lives at `.safe/confer/2026-08-06-2324-area-r-rebrand-approach.md`. Both durable.
