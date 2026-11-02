---
name: threadmill-resume
description: Use to revive a Threadmill run after a machine restart, sleep, crash, or a usage-limit re-login — one command that reads the safe (the record dir on the run's coordination branch — `$THREADMILL_SKILL_ROOT/references/safe-protocol.md` → *Where the safe lives*; a legacy `.ledger/`/`.agents-hub/` is detected and reported, never read) plus the local beat tier, classifies every agent LIVE/SUSPECT/DEAD, and resumes whatever fell — a successor Threadmill takes over via the CAS takeover, dead Peasants are re-dispatched (Auto) or given paste-commands (Manual), and when invoked inside a Peasant worktree it resumes AS that Peasant. Triggers on "/threadmill-resume", "/traktor-resume", "/threadmill-r", "/t-resume", "/t-r", "resume the run", "resume from seif", "resume from ledger", "revive the agents", "the machine restarted", "I hit the usage limit", "continue the orchestra", or stale beats in a repo with .safe/ or .ledger/. Idempotent — when nothing is dead it just renders the status table.
---

# Threadmill resume

**Runtime preflight:** read the `threadmill` skill's
`$THREADMILL_SKILL_ROOT/references/agent-runtime-adapters.md`, map vendor tool names and resolve the installed skill root
(`$THREADMILL_SKILL_ROOT`, §1 there) before any command. Resume semantics do not change across Claude Code, Codex or fallback runtimes.

One command that brings a fallen run back. It reads the **safe** — the record dir (`.safe/` by
default) on the run's **coordination branch**, per the `threadmill` skill's
`$THREADMILL_SKILL_ROOT/references/safe-protocol.md` → *Where the safe lives*, which states that model once so nobody has
to restate it; a run that predates the rename and still has only a legacy record dir is a hard error —
plus the local beat tier and `docs/handoffs/` — never the memory of a dead session — and
revives exactly what died. **Resume, never re-plan: a run with a handoff is never re-planned.**
This file is the runbook only; all protocol mechanics (merged Phase 0 boot ritual, clocks, epoch
CAS, locks, messaging) live in the `threadmill` skill - `$THREADMILL_SKILL_ROOT/references/safe-protocol.md`. Tools are
invoked from the detected Threadmill skill root, never assumed to exist in the project repo.

## Locate the safe

1. `git fetch <remote> <base>` FIRST — but **only when the record can arrive from somewhere else**:
   the `safe.push` mirror is ON, or you are reading another clone's / machine's record. With the
   mirror off (the default) nothing was ever pushed, the local coordination branch already carries
   every writer's commit, and a fetch is a no-op you must not mistake for freshness. Either way,
   read committed state — never a working tree.
2. **The safe dir** (`safe.dir`, `.safe/` by default) **on the run's coordination branch** →
   continue; resolve both with `safe-resolve.mjs --print dir` / `--print branch` rather than
   assuming either (`threadmill` skill, `$THREADMILL_SKILL_ROOT/references/safe-protocol.md` → *Where the safe lives*).
   A legacy `.ledger/` (or
   `.agents-hub/`) and no `.safe/` is a **HARD ERROR** — the toolchain no longer reads it. Do NOT
   auto-migrate: stop and print the one-command migrate hint verbatim, then let the user run it —
   `node "$THREADMILL_SKILL_ROOT/bin/safe-write.mjs" --migrate-legacy` (one command for either
   legacy dir; `git mv`, so lock fences and thread history survive).
3. None of `.safe/`/`.ledger/`/`.agents-hub/` → "no safe here — nothing to resume; to start a
   run, load the `threadmill` skill." Stop.
4. **Repo-anchor guard — the handoff's repo ABS vs this checkout.** Runs BEFORE any
   classification, takeover, or write; the only thing allowed before it is step 1's read-only
   fetch. A `/clear` resets the shell to the session's *original* cwd, which is very often NOT the
   repo the run works on — a superset worktree, a sibling checkout, `~` — and the branch check in
   step 5 does not catch it, because the wrong checkout can sit on the right branch name. That is
   why every handoff carries `## Filesystem context` as its FIRST section (`threadmill` skill,
   `$THREADMILL_SKILL_ROOT/references/handoffs.md`): it is the anchor, and this step is where you use it.

   1. **Find the newest handoff — from the freshest ref that actually CARRIES it, resolved, not
      assumed.** A multi-agent handoff is committed *with* the record (a `safe-write.mjs --stage`
      write lands in the `_safe` worktree), so the coordination branch is where it is; `<remote>/<base>`
      carries it too, but only with the `safe.push` mirror ON. Take the ref the way the read side
      does — the `_safe` worktree's own HEAD and, when the mirror is on, `<remote>/<base>`, whichever
      is fresher (`threadmill` skill, `$THREADMILL_SKILL_ROOT/references/safe-protocol.md` → *Where the safe lives* →
      "Reading it — resolve a ref, never assume a branch"). Then
      `git ls-tree --name-only <ref> docs/handoffs/ | sort | tail -1`, read it with
      `git show <ref>:<path>`. Fall back to the working tree's
      `docs/handoffs/` when no ref carries the path — but say which ref answered, so a stale feature
      checkout is never mistaken for the record. Names sort by their
      `<YYYY-MM-DD>` prefix; on a same-day tie take the one whose commit is newest
      (`git log -1 --format=%ct -- <path>`).
   2. **Read its repo ABS** — the `- **Repo (ABS):** <abs>` bullet of `## Filesystem context`.
      That exact label is the canonical one (`threadmill` skill, `$THREADMILL_SKILL_ROOT/references/handoffs.md` →
      "Filesystem context — MANDATORY, and it comes FIRST"); match the label, not the prose around
      it. A handoff that names the repo some other way, or whose value starts with `~` or `../`
      (the template forbids both — it must be a literal `git rev-parse --show-toplevel`), counts as
      **anchor unavailable**, not as a mismatch: degrade per the last bullet. Degrading is safe;
      expanding or guessing a path is how you end up writing into the wrong checkout confidently.
   3. **Compare realpath to realpath**: `realpath <repo-abs>` vs
      `realpath "$(git rev-parse --show-toplevel)"`. Realpath BOTH sides, never one — symlinked
      homes and macOS's `/tmp` → `/private/tmp` make a raw string compare report mismatches that
      are not real.

   - **equal** → you are anchored in the run's repo; continue to step 5.
   - **different, but this checkout is a registered worktree of this run** → continue to step 5.
     A Peasant worktree is *deliberately* not the run repo, and it must resume normally. Registered
     means either of decision 1001's worktree/session predicates holds against the safe you located
     in step 2: some `agents/*.json` has `worktree` non-null with `realpath(worktree)` equal to this
     checkout's realpathed toplevel, **or** `./.agent-session.md` carries `agent-id: <id>` and an
     `agents/<id>-*.json` exists in the record. (Same predicates the classifier uses — see step 5;
     nothing is re-derived here.)
   - **different and unregistered** → **ABORT. Report-only, zero writes.** Print exactly this, with
     the `cd` as the last line so it can be pasted straight back:

     ```
     REPO ANCHOR MISMATCH — resume ABORTED, nothing was written.
       newest handoff : docs/handoffs/<file>
       handoff repo   : <repo-abs>        (## Filesystem context → Repo (ABS))
       this checkout  : <realpathed git rev-parse --show-toplevel>
       registered worktree of run <run_id>? no
     Run this, then re-run /threadmill-resume there:

     cd <repo-abs>
     ```

     If this checkout is named in the handoff's **Do NOT write these siblings** list, say so on its
     own line — it is corroboration, not a second verdict.
   - **NO AUTO-CD, NO IN-PLACE OVERRIDE** (LOCKED, user decision 2026-07-02). The guard prints the
     `cd` and stops. It does not run it, does not `git -C` around it, and offers no "proceed
     anyway": continuing here would write the run's real work into the wrong checkout, which is the
     exact failure this guard exists to prevent. The only continuation is the operator `cd`-ing and
     re-running `/threadmill-resume` there. (Step 5's branch mismatch *can* be overridden by the
     user; this one cannot — different failure, different severity.)
   - **Degrade gracefully, never crash.** No `docs/handoffs/` at all, no handoff, a handoff with no
     `## Filesystem context` section (it predates the standard), or a section with no Repo (ABS)
     bullet ⇒ the anchor is *unavailable*, not *violated*. Say so in one line — "newest handoff
     `<file>` carries no `## Filesystem context` — repo anchor unchecked" — and continue to step 5,
     which is exactly today's behaviour. Never guess a path, never abort on absence.
5. **Branch-ownership guard (run before any classification or takeover).** A safe dir is
   coordination-only and belongs to ONE run branch; if it was committed on a shared branch it
   leaks into every branch forked from there, so a safe dir (`.safe/`) being
   *present* does NOT mean it is *this* context's run.

   **The predicate is not ours to invent.** Decision 1001 locked it and
   `skills/threadmill/bin/safe-ownership.mjs` is its single implementation — bootstrap, the write
   guard, the panel and this runbook all consume that one bin. Run it; read the JSON:

   ```
   node "$THREADMILL_SKILL_ROOT/bin/safe-ownership.mjs" \
     --safe-root <abs path to the .safe/ you located> \
     --cwd "$(git rev-parse --show-toplevel)" --json
   ```

   → `{verdict, reason, matched_predicate, base_branch, current_branch, cd_hint}`. **Exit status is
   0 for every successful classification, `inherited` included** — a verdict is an answer, not an
   error. Read the verdict from the JSON and never off a bare `$?`, or every inherited record looks
   like a bin failure. A non-zero exit means the classifier could not run at all — only then
   classify by hand from the rules below. (If you must gate in shell rather than parse JSON, pass
   `--exit-code` **explicitly** — 0 owned / 10 inherited / 12 unclassified — and gate on those
   values. Bare `$?` without that flag is the bug.)

   The rules, verbatim from 1001 — for that fallback, and so the report can name what matched.
   Given a record R rooted at `<SAFE>` inside checkout W, with
   `current_branch = git -C W rev-parse --abbrev-ref HEAD`, R is **OWNED** iff ANY of:
   1. `current_branch` === `run.json.base_branch` (exact string equality; detached HEAD ⇒ this
      predicate is false, fall through);
   2. some `agents/*.json` A has `A.branch === current_branch`, OR `A.worktree` non-null with
      `realpath(A.worktree)` === `realpath(W)`;
   3. `W/.agent-session.md` exists with `agent-id: <id>` and an `agents/<id>-*.json` exists in R.

   Plus the **coordination-record exemption** (normative, adopted with the classifier): a record
   living inside a `_safe`/`_ledger`/`_hub` worktree is OWNED by construction — `matched_predicate:
   "coordination-record"` — without the branch predicates, because such a record moved out of the
   feature worktree deliberately and the strict predicates would mark a *live* run inherited. It is
   checked AFTER the unreadable check: canonical-by-construction is not a licence to trust bytes we
   cannot parse. Otherwise R is **INHERITED**.

   Two non-verdicts: no `run.json` in R ⇒ UNCLASSIFIED/fresh — not a ghost, nothing to resume, never
   archived. `run.json` unreadable or missing `base_branch` ⇒ INHERITED-unreadable — resolve by
   hand; nothing unread is ever touched.

   The handoff's **`## Filesystem context`** section also lists **sibling worktrees that MUST NOT be
   written** — cross-check it here; a checkout named there is an old `_ledger`/`_safe` worktree or a
   parallel-run clone that this resume must not touch.

   - **owned** — any `matched_predicate` — → this run owns this checkout; continue. (This is what
     covers "you are inside one of this run's Peasant worktrees", via the agent-branch /
     agent-worktree / agent-session predicates; see "Detect who you are".)
   - **unclassified** (`no-run-json`) → a fresh or idle record, never a ghost. Nothing to resume;
     say so and stop. Do not take over and do not archive.
   - **inherited** → the safe was *inherited* via branch history, not authored here. Do NOT take
     over, do NOT write. Report-only, and print the classifier's `cd_hint` **VERBATIM** as the last
     line — the same string the write guard prints on refusal, so the operator sees one instruction
     in one dialect, not two:

     ```
     INHERITED SAFE — resume ABORTED, nothing was written.
       run           : <run_id>        base_branch: <base_branch>
       this checkout : <current_branch | (detached)>
       matched       : <matched_predicate>
       why           : <reason>
     Run this, then re-run /threadmill-resume there:

     <cd_hint>
     ```

     `cd_hint` is `cd <path>` when a worktree of this repo is already checked out on
     `<base_branch>`, and otherwise `git checkout <base>   # no worktree of this repo is on the
     run's base branch`. It is null iff the verdict is `owned`. Print it as given; do not rephrase
     it, and do not run it.
   - **Resume NEVER archives.** Archival fires ONLY in bootstrap (1001) — this runbook classifies,
     reports and stops. Name the files bootstrap *would* create, so the operator recognises them
     when it does: `run-<base*>-INHERITED.json` and `agents-<base*>-INHERITED/`, where `<base*>` is
     `base_branch` with every character outside `[A-Za-z0-9._-]` replaced by `-` (branch names
     contain `/`) — so `repair/comprehensive` archives as `run-repair-comprehensive-INHERITED.json`
     plus `agents-repair-comprehensive-INHERITED/`. On a double fork BOTH names take the same
     `-<YYYYMMDDTHHMMSSZ>` suffix, inserted before the `.json` extension, never after it. Resume
     names them and creates none.
   - **The remedy is the fork-time ritual, not a gitignore.** The safe stays *tracked* (the locked
     stance); leakage is prevented at write time and at fork time. The canonical ritual lives in the
     `threadmill` skill, `$THREADMILL_SKILL_ROOT/references/safe-protocol.md` → "Forking off a run branch" — point the
     operator there rather than restating it, so it stays current in one place. Override only on
     explicit user confirmation that they really mean to drive `<run_id>` from here — and note that
     step 4's anchor guard has no such override.
6. `.safe/run.json` missing (run predates it) → reconstruct it once from the newest handoff +
   the agent files; ask the user only `launch_mode`.

## Surface the handoff's public state FIRST (after the guards pass)

Once steps 4–5 pass, and before any takeover, dispatch or work, read two things from the newest
handoff (`threadmill` skill, `$THREADMILL_SKILL_ROOT/references/handoffs.md` and `$THREADMILL_SKILL_ROOT/references/work-in-public.md`):

1. **`## Outbox`** — signed outward messages a previous session could not post. If it holds anything
   other than `- none` (or is missing entirely), **show every pending message to the operator first**,
   each with its destination, in one block: *"N messages are waiting to be posted — post them, or
   connect `<connector>` and I will"*. Then continue; do not block on the answer. Once a message is
   posted (by you, through a now-available `post_to_chat`/`tracker`, or by the operator), remove it
   from the Outbox in the next handoff write.
2. **The `## Work in public` block** (older handoffs: inside `## STATUS`), read exactly:
   `- **Work item:**`, `- **Origin:**`, `- **Stakeholders:**`, `- **Contract tier:**`,
   `- **Model plan:**` (reuse it — never re-ask the model plan on resume).
   Carry them unchanged into `.agent-session.md`, every resume brief you generate, and the next
   handoff write: status still goes to the same origin, and the same people get pinged. A missing
   line is reported in one line (*"handoff carries no Work item — ask once at the next entry gate"*),
   never invented. A missing `Contract tier` defaults to re-running the selection rule
   (`$THREADMILL_SKILL_ROOT/references/agent-runtime-adapters.md` §5) and recording the result.

In a multi-agent run the run handoff and its Outbox belong to the Threadmill: a Peasant resuming in
its worktree reads the four lines for its brief, but leaves surfacing and posting to the Threadmill.

## Detect who you are (first match wins)

- `./.agent-session.md` with `agent-id: <id>` ≠ threadmill → **you are that Peasant.** Run the
  **merged Phase 0** (`threadmill` skill, `$THREADMILL_SKILL_ROOT/references/safe-protocol.md`) — it already covers the
  duplicate guard, the in-lock epoch CAS claim, dirty-worktree salvage, lock re-validation, and
  inbox catch-up. Done here.
- cwd inside `../<project>-worktrees/<id>-<slug>` but no session file → infer `<id>` from the
  path, confirm against `agents/<id>.json`, ask the user one yes/no, then run the merged Phase 0.
- cwd is the main repo → **Threadmill candidate**; continue below.

## Classify every agent (read-only — write nothing yet)

Run `node "$THREADMILL_SKILL_ROOT/bin/safe-table.mjs" --dead` after the fetch. Per agent:

- **Beat tail age** — `<local_beats_dir>/<id>.jsonl` (same machine, minute-grade).
- **Branch commit age** — `git log -1 <branch>`.
- **Git-tier state** — `agents/<id>.json` status + `resume.updated` + safety-fold freshness.
- **(Auto) task handle** — the dispatched agent's task status/output.

Verdicts LIVE / SUSPECT / DEAD per the thresholds in `field.yml multi_agent.timeouts`; agents
with `status: done` are excluded. The Threadmill itself: same machine → `threadmill.jsonl` tail age;
cross-machine → `run.json` `threadmill.last_monitor_pass` older than `T_threadmill_dead` → dead —
**and a cross-machine clock exists at all only with the `safe.push` mirror ON**; with it off (the
default) there is no remote view to read, so it is not a stale clock, it is no clock
(`threadmill` skill, `$THREADMILL_SKILL_ROOT/references/safe-protocol.md` → *Where the safe lives*).
**Machine-sleep tell:** ALL beat tails stale at the same timestamp → everything died together,
worktrees and branches intact → full takeover, no per-agent debugging.

## Successor-Threadmill takeover (Threadmill dead, or no live Threadmill)

1. **Read the newest `docs/handoffs/*.md` FIRST** — STATUS (including the work-in-public
   lines), locked decisions, next step — and surface its `## Outbox` as above.
   Also surface the **`## Review & backlog`** section (per-PR verdicts + deferred tickets) so you
   do not re-review work already assessed or silently drop deferred items.
2. Read `run.json` — launch mode, remote/base, wave state, worktrees root.
3. **CAS takeover, as your FIRST git-safe write** (takeover IS the act of becoming Threadmill):
   `AGENT_ID=threadmill node "$THREADMILL_SKILL_ROOT/bin/safe-write.mjs" --run --takeover
   --predecessor "<old session_label>"` — it dies if the committed `session_label` ≠ the
   predecessor, or if the committed `last_monitor_pass`/`takeover_at` is fresher than
   `T_threadmill_dead` (deadness re-validated inside the write-lock); `--force` only with explicit
   user confirmation. Two concurrent resumers cannot both become Threadmill.
4. Arm the beat watcher over `local_beats_dir` (time-based wakeups only where the harness allows
   them — fallback, not default), render the table (`safe-table.mjs`) immediately, append your
   own orchestrator beat, clear any `THREADMILL-STALE` attention flags (also recognise the legacy
   `TRAKTOR-STALE` token from a pre-rebrand peasant) and log the cause.
5. Locks held by dead holders: **flag them in the table — never reclaim as a resume side-effect.**
   Reclaim runs in the monitor loop via `--suspect-lock` → grace → reclaim.
6. Revive dead Peasants (next section).

## Revive dead Peasants

**Diagnose first:** read the dead Peasant's beat tail (last step, `last_cmd`, exit code,
`attention`) and, in Auto, the old task's output (`[cap:notify]` — `TaskOutput` in Claude Code;
absent → the beat tail and the branch are all you have). Died mid-test vs hung on a prompt vs
machine sleep changes the brief's first action. The successor is built EXCLUSIVELY from committed
state — never blind-relaunch, never wipe or recreate an existing worktree.

**Ready-to-build gate applies to revival too.** When the gate is active for the dead Peasant
(field.yml `workflow.ready_gate` non-empty, or its agent file carries a stamped `approval` block),
re-check its `<SAFE>/approvals/<id>-<slug>.json` fetch-first BEFORE re-dispatching (Auto) or
printing its paste-block (Manual): record not `ready` (missing, tier-incomplete, or sha-stale —
e.g. the spec was edited while the Peasant was down) ⇒ do NOT relaunch; print the approval
one-liner with the fresh sha and escalate instead (`threadmill` skill,
`$THREADMILL_SKILL_ROOT/references/launch-modes.md` → wave gate; `$THREADMILL_SKILL_ROOT/references/field-yml-schema.md` → Approvals record).
A revived Peasant re-checks the same gate itself at boot step 8 — this pre-check just avoids
launching a session that would immediately block.

Per dead Peasant, generate the brief from the safe only:

```
RESUME BRIEF — <id> (<slug>)        generated <utc> from the safe @ <short-sha>
You are Peasant <id>, epoch <n+1> to CAS-claim (committed epoch: <n>). Resume; do not re-plan.
- Worktree: ../<project>-worktrees/<id>-<slug>   Branch: <id>/<slug> @ <sha> "<subject>"
- Scope: <scope>   owns: <globs>   depends_on: <ids+status>   done_when: <sentence>
- At death (beat tail): status=<status>  task="<task>"  step="<step>"
  last_cmd="<cmd>"  exit=<code>  progress=<n>
- resume.next_step: "<text>"   (resume.updated <age> ago; git log -1 <age> ago — commits newer
  than resume.updated mean next_step is stale: re-derive from the commits. Git is truth.)
- PR: <resume.pr number/url/state | none>   milestone ETA: <resume.milestone_eta>
- Checklist (your checklist.md section):
  - [x] <done step>
  - [ ] <next step>
- Inbox: <open threads addressed to you | none>
- Locks: <none | locks_held: "<name>" fence=<n> — run --check-lock <name> --fence <n> before ANY
  DDL/release; locks_held is your fence source whenever .agent-session.md is absent>
- Assumptions: <resume.assumptions | none>
- Work item: <from the handoff>   Origin: <from the handoff>   Contract tier: <full | lite>
- Model: <the milestone's model:/effort: override, else run.json.models / the handoff's Model plan peasant entry>
- Stakeholders: <from the handoff | none>   (you never post outward; surface transitions via the safe)
First action: run the merged Phase 0 boot ritual (threadmill skill, $THREADMILL_SKILL_ROOT/references/safe-protocol.md)
— it claims your epoch, salvages any dirty worktree, re-validates locks — then continue from
next_step.
```

- **Auto** (`run.json.launch_mode: auto`): stop the dead agent's old task handle BEFORE
  re-dispatching — never two sessions under one id (`[cap:task_control]`, `TaskStop` in Claude
  Code). **Without `task_control`** you cannot prove the old session is gone: do not re-dispatch;
  write a `human-escalations/` entry naming the agent, its worktree and the exact restart command,
  and let the operator restart it. Then re-dispatch the brief as a background
  agent in the existing worktree, **with the model plan's Peasant model + effort** (the milestone's
  `model:`/`effort:` frontmatter wins; `[cap:model_select]`/`[cap:effort_select]`). Restart-once rule: a second death on the same milestone →
  escalate to the user, don't loop.
- **Manual**: print one paste-block per dead Peasant and stop — never launch terminals:

```
# m3 — dead 22m (beat tail: step "running tests", last_cmd "npm test", exit 1)
cd ../<project>-worktrees/m3-chat-api && claude --model <m> --effort <level>   # model plan / milestone override; or codex -m <m> -c model_reasoning_effort=<level>
# then type: /threadmill-resume     (it detects the worktree and resumes as m3)
```

Symmetric on purpose: the Peasant-side resume is this same command.

Edge cases:

- Worktree deleted → prepend `git worktree add ../<project>-worktrees/<id>-<slug> <branch>`.
- Branch never pushed → warn "work may exist only in the dead worktree — inspect before
  recreating anything."
- Dependency gate unmet → the revived agent comes up into the normal poll-the-gate wait. Correct.
- Dead Peasant whose milestone is `done` → nothing to revive; propose the checklist tick instead.

## Idempotency

- Nothing dead → render the table + "all <n> agents live — nothing to resume." Zero safe
  writes, zero dispatches.
- A live Threadmill exists and you were invoked in the main repo → do NOT take over; report-only.
- Two resumers in parallel → the takeover is one CAS commit; the loser sees it land and
  downgrades to report-only.

## What this skill does NOT do

- Never re-plans — a run with a handoff is never re-planned.
- **Never `cd`s for you and never auto-fixes a wrong checkout** — both guards in "Locate the safe"
  print the exact command and stop (LOCKED 2026-07-02).
- **Never archives an inherited record.** Archival is bootstrap's, per decision 1001; resume only
  names `run-<base*>-INHERITED.json` / `agents-<base*>-INHERITED/` so the operator recognises them.
- Never reclaims locks as a resume side-effect.
- Never edits another agent's files.
- Never launches anything in Manual mode.
- Duplicates no protocol mechanics — clocks, epoch CAS, locks, messaging, and the merged Phase 0
  all live in the `threadmill` skill's `references/`.
