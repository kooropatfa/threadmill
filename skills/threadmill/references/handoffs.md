# Run handoffs — the resume contract (`docs/handoffs/` in the working repo)

A **run handoff** is the one document a successor agent needs to take over a run cold — after a
restart, a context reset, an account switch, a machine change, or a human deciding to continue
tomorrow. The safe answers "what is every agent doing *right now*"; the handoff answers "what is this
whole run *about*, where does it stand, and what happens next." Both must exist; neither substitutes
for the other. A successor reads the handoff FIRST, then `.safe/run.json` — the story before the
state.

**The test of a good handoff:** a fresh agent that reads ONLY the handoff and then runs the Phase 0
boot ritual can continue the run without asking the user a single re-discovery question.

---

## Filesystem context — MANDATORY, and it comes FIRST

**Every run handoff carries a `## Filesystem context` section, and it is the FIRST section after the
title — above `## STATUS`.** That ordering is load-bearing, not stylistic: a `/clear` resets the
shell to the session's *original* cwd, which is very often NOT the repo the run works on (a superset
worktree, a sibling checkout, `~`). A successor that starts executing before it re-anchors writes
real work into the wrong checkout — and if the anchor sits mid-file, it reads that anchor *after* it
has already acted. So the anchor goes above everything the reader could act on. This applies to every
handoff, including every `/threadmill-scr` save.

**The three hard requirements.** A handoff missing any of them is incomplete (see "Completeness is
MANDATORY" below; `bin/scr-audit.mjs` refuses the save on a missing or empty section):

1. **Repo (ABS) + HEAD + branch.** The absolute path of the repo this run works on, with the current
   HEAD sha and the branch it sits on — resolved with `git rev-parse --show-toplevel`, never `~`,
   never `../`, never "the same repo as before".
2. **A hard `cd <repo-abs>` as the FIRST instruction of `Next step`.** The `Next step:` line in
   STATUS literally begins with the `cd` into the repo abs-path, and only then names the action. Not
   a footnote, not left implied by the paths listed above: it is the first thing the reader is told
   to do, because it is the first thing that goes wrong.
3. **The sibling checkouts that MUST NOT be written.** One absolute path per line — every other
   checkout that could plausibly be mistaken for the repo: this session's own worktree when it is not
   the repo, Peasant worktrees from this and prior runs, the shared write-worktree, `.bak` record
   directories, superset/agent-harness worktrees. Writing the right file into the wrong checkout is
   exactly the failure this list exists to prevent.

Copy this block verbatim into the handoff and fill it — absolute paths only, no placeholder left:

```markdown
## Filesystem context (READ FIRST — /clear may drop you in the wrong cwd)
- **Repo (ABS):** `<git rev-parse --show-toplevel>` — `cd` here before ANY command. HEAD `<sha>` on `<branch>`.
- **This session's cwd is NOT the repo:** `<abs path of what it actually is>`  <!-- state it whenever true -->
- **Do NOT write these siblings:** `<abs>` · `<abs>` · …  <!-- one per line when the list is long -->
- safe dir: `<abs path to the record dir — safe.dir, default .safe/>` · coordination branch: `<safe-resolve.mjs --print branch>`
- peasant worktrees root: `<abs, e.g. /Users/<u>/projects/<project>-worktrees/>`
- main clone: `<abs path to the main checkout, when it differs from the run worktree>`
- base_branch: `<e.g. main>` · code_base_branch: `<omit if same as base_branch>`
- beat tier: `<local_beats_dir>` (ephemeral — wiped on reboot)
```

The first three bullets are mandatory on **every** handoff. The remaining fields are mandatory
**whenever the run has them** (a run with dispatched Peasants has all of them) — omit a field only
because it does not exist, never because it was not looked up.

**Worked example — the exact target shape:** `docs/handoffs/2026-07-01-confer-plan-panel.md`. Its
first section is this block; its `Next step:` opens with `cd /Users/m/projects/threadmill` FIRST;
and it names the superset worktree it was written from as a MUST-NOT-write sibling. It was written
the day the bug bit — a `/clear` dropped that session into a superset worktree instead of the repo.
Read it before writing your own.

## Where it lives (hard rule)

```
<working repo>/docs/handoffs/<YYYY-MM-DD>-<slug>.md     # committed with the record; travels with the project
                                                        # (off-machine only with the `safe.push` mirror ON)
```

- **Always in the repo the run works on** — the handoff must travel with the project, so any future
  agent opening that repo finds it. Never in a user-home folder, never in a scratch dir, never only
  in the chat. Threadmill deliberately keeps **no local state outside the repo**: the profile is
  `field.yml` (repo root), coordination is the record dir (`safe.dir`, default `.safe/`) on the run's
  coordination branch, worktrees are siblings (`../<project>-worktrees/`), and the handoff is
  `docs/handoffs/` — all of it in or beside the repo, nothing in `~`. (When the threadmill skill repo is itself the project being worked on, the same rule
  puts its handoffs in its own `docs/handoffs/` — that is the rule applying, not an exception.)
- **Multi-agent run:** the handoff is committed **with the rest of the record**, written via
  `bin/safe-write.mjs`
  (`--stage docs/handoffs/<file> --edit-cmd … --message "safe(threadmill): handoff — <what changed>"`),
  same as every safe write — so it lands in `_safe` on the run's **coordination branch**, and a
  successor sees it regardless of any feature branch's state. Which branch that is — and why it is
  not the repository's default branch by rule — is stated once in `references/safe-protocol.md` →
  *Where the safe lives* (canonical: decision 1304). Do not restate the model here; point at it.
- **Single-agent run (single-member safe, no multi-agent protocol):** the handoff lives in the
  agent's worktree on the feature branch, committed with normal atomic commits (the agent created it,
  the agent owns it) — alongside the agent's own `agents/<id>.json`. The durable record is always
  written; only the multi-agent coordination protocol (threads, locks, monitoring) stays off.

## Who writes it (single writer)

- **Multi-agent run → the Threadmill, only the Threadmill.** Peasants never edit the run handoff; their
  state flows through beats + safe folds + threads, and the Threadmill distills it. (A peasant that
  wants something recorded for a successor says so in a thread; the Threadmill folds it in.)
- **Single-agent run → the agent itself.** You are your own orchestrator.

## What it contains (shape)

Filesystem context first (the anchor), STATUS second — a successor must be able to `cd` correctly and
get the picture from the first screen:

```markdown
# Handoff — <run title>

## Filesystem context (READ FIRST — /clear may drop you in the wrong cwd)
<!-- MANDATORY, ALWAYS THE FIRST SECTION. Copy the filled block from "## Filesystem context —
     MANDATORY, and it comes FIRST" above: repo ABS + HEAD + branch, the siblings that MUST NOT be
     written, safe dir, peasant worktrees root, main clone, base_branch. Absolute paths only. -->

## STATUS (updated on every material transition)
- Last updated: <UTC ISO> by <agent-id>
- Phase/wave: <e.g. wave 2 of 3 running>
- Orchestra: m1 done ✅ · m3 working (implementing event bus) · m4 blocked on m3 ⏳
- Blocked on / waiting for: <nothing | the concrete thing>
- Backlog stamped through: <the last milestone whose closed tickets are stamped `fixed` in <SAFE>/backlog/ | "none closed yet">
- Next step: `cd <repo-abs>` FIRST, then <the single next action a successor would take>

## The ask (distilled intent)
<what the user actually wants, including decisions already locked — so nobody re-litigates them>

## Task list
- [x] done things   - [ ] open things (checkboxes, terse)

## Decisions made (and why)
<one line each; link threads/ADRs/escalations instead of restating them>

## Notes for a successor
<gotchas, out-of-scope files, where non-obvious things live, what NOT to touch>

## Handover items (who owes what, and its state)

Anything a member finishes with but cannot do itself - apply a migration on a remote database, deploy
a function, set a secret, run a proof that needs a key the member must not hold - goes HERE as a
checkbox line with an owner, not only into the member's final chat report:

```
- [ ] apply `20261126000000_birthday_payment_terms_reader` on <target>, then run the check in its header — owner: threadmill (from m5)
- [x] set `BANK_RECIPIENT_B64`, then redeploy `enrollment-confirmation` — owner: threadmill (done 2026-09-16, v7, body has no U+FFFD)
```

**Why this is a hard rule and not bookkeeping.** A member's final report is a SNAPSHOT of the moment
it stopped. It has no way to learn what happened afterwards, and a finished agent can be woken again
(a stale timer, a drained watcher, a nudge) - each wake-up re-emits that snapshot, so an item the
Threadmill has already completed is announced as still outstanding, again and again. Measured in a
live run (2026-09-16): a member's "one human step remains: apply this migration" was re-delivered four
times over an hour after the orchestrator had applied and verified it. The noise is the small half;
the real risk is a human reading a done item as undone and doing it twice - and "apply this migration
again" is exactly the operation this skill spends a whole traps table warning about.

The contract:
- **The member** writes each such item as an unchecked line here (and in its PR body) before it
  reports, names the owner, and states the check that proves it done.
- **The Threadmill** ticks the line and stamps what it measured, in the same step it performs the
  item - not later.
- **On any wake-up after finishing**, a member RE-READS this section before restating anything: if the
  line is ticked, it says nothing about it. A re-emitted snapshot is not a new fact, and the
  Threadmill must not relay one to the user as current state either.
- A member never performs its own handover item by taking a credential it was told not to hold; it
  waits for the tick.

## Dispatched agents
| agent | agentId | task-id | worktree abs-path | branch | PR | status |
|---|---|---|---|---|---|---|
| <!-- m1 --> | <!-- id --> | <!-- task-id --> | <!-- /abs/path --> | <!-- branch --> | <!-- #N / none --> | <!-- live/dead/done --> |

> **Note:** agentId and task-id are reusable only within the same session lifetime. After a true
> `/clear` they are historical; resume re-dispatches from `agents/*.json`. The durable,
> session-independent mapping is **worktree abs-path → branch → PR** — fill those columns for every agent.

## Ephemeral state folded in
- Scratchpad abs path: <!-- e.g. $TMPDIR/threadmill-m1-abc123 -->
- What it contained: <!-- bullet list of artifacts that lived only here -->
- Recoverable elsewhere: <!-- "yes — PR bodies on GitHub" / "no — reproduced below" -->

<!-- List any artifact NOT on GitHub here, verbatim, so its post-clear absence reads as expected, not data loss. -->

**HARD RULE: Any decision, verdict, or handle that exists only in this session's context MUST be written here BEFORE any /clear.**

## Review & backlog
<!-- Per-PR review verdicts so a successor does not re-review or lose deferred work. Tickets a merged
     milestone CLOSED are already stamped `fixed` in <SAFE>/backlog/ (that stamp rides the milestone's
     checklist tick, not this table) — this table carries verdicts and DEFERRED work only. A ticket
     that appears here because it was closed but never stamped is the resume hazard below. -->
| PR | verdict | blocking? | notes / deferred tickets |
|---|---|---|---|
| <!-- #N --> | <!-- approved / changes-requested / nits only --> | <!-- yes/no --> | <!-- link or one-liner --> |

## Run distillate
<!-- The accumulated, clear-safe learnings of THIS run. Updated/appended on every /threadmill-scr
     and at every material transition — never reset by a /clear, so it survives the whole run and is
     the body that ships to the Brain once at run end (see "Run distillate" below). One line each;
     keep it honest about what is NOT yet recorded. -->
### What broke
<!-- failures, dead ends, surprises hit this run — the thing a future run should not re-discover -->
### How fixed
<!-- the fix / workaround / decision that resolved each, with a link to the commit/PR/thread -->
### Not-yet-recorded
<!-- loose ends, open questions, learnings worth capturing that haven't landed anywhere durable yet -->
```

- **`## Filesystem context` stays first — no section may be inserted above it.** Everything else in
  the shape is orderable to taste; the anchor is not (see the section at the top of this file).
- The **Orchestra** line duplicates nothing: it is the Threadmill's *distillation* (one line per
  milestone), not the raw table — the live table comes from the safe on demand.
- Link, don't restate: threads, escalations, backlog tickets, `checklist.md` carry their own detail.
- Keep it under ~2 screens. A handoff that needs scrolling to find "next step" has failed its test.
- **STATUS is a CLAIM about state, and an unstamped closed ticket makes it false — treat one as a
  resume hazard.** A milestone that closed backlog tickets in code and left them reading
  `status: open` in `<SAFE>/backlog/` has not merely lagged its bookkeeping: a successor's *first*
  act is to triage from that file, so it re-plans work that is already merged. `finish-the-class`
  merged as PR #47 with ten such tickets still `open`; they were stamped a run later, by hand, and
  the run in between opened by nearly re-planning all ten. The stamp — `status: fixed` +
  `fixed_by: <milestone-id>` + the evidence — belongs in the **same commit as that milestone's
  checklist tick** (`references/launch-modes.md` → "Collecting a milestone"), and
  `Backlog stamped through:` is where a successor reads whether it actually happened. Behind the
  Orchestra line, or blank on a run that has closed something: **verify before you triage.** The
  cost here is not correctness — it is *truth about state*, which is the one thing this file
  exists to carry.

## Run distillate (the run's accumulated learnings)

The `## Run distillate` section is the one part of the handoff that is **about the run as
knowledge**, not as live state — the durable answer to *"what did this run teach us?"* Its three
buckets are fixed (decision 0201):

- **What broke** — failures, dead ends, surprises hit during the run; the thing a future run should
  not have to rediscover.
- **How fixed** — the fix, workaround, or decision that resolved each, linked to its commit/PR/thread.
- **Not-yet-recorded** — loose ends and learnings that have not yet landed anywhere durable.

It is **clear-safe and accumulative**: every `/threadmill-scr` and every material transition
appends to it (never resets it), so it survives each `/clear` and grows across the whole run. Keep
it honest — an empty "Not-yet-recorded" is a stronger signal than a padded one. This section is the
exact body that ships to the bound Brain **once, at run end** (decisions 0202 run-finish-only / 0203
ask-once-default-yes) as a `source: other` `_inbox/` capture — gated on a Brain being bound
(`field.yml` `brain.choice` != `solo`), asked once, default yes. The full mechanism (gate, ask,
capture shape) lives in the `threadmill-save` skill, `references/distillate-to-brain.md`, and fires
inside the run-end ritual (`references/safe-protocol.md`). Until then it is just the run's growing
memo to its own future.

## Update cadence (Threadmill duty)

Update + commit the handoff on **every material transition**: run start (create it — wave 0, the
same setup step that creates `.safe/run.json`, before launching anyone), a wave launched, a
milestone flipping `done`, a deadlock broken / lock taken over, a `human-escalations/` entry, a
decision made with the user, a change of plan, run end. Between material transitions monitor
wakeups do NOT rewrite the handoff (that's the safe's and the beat tier's job) — but if a wakeup
changes your *understanding* of the run ("m4 is hung, restarting it"), that is material: fold it in.

**This session-you also obeys it.** The Threadmill's own context can reset like anyone's; write the
handoff as if the next reader knows nothing you haven't committed.

## Relationship to the other state files

| File | Question it answers | Writer | Lifetime |
|---|---|---|---|
| `docs/handoffs/<date>-<slug>.md` | what is this run, where does it stand, what's next | Threadmill (or solo agent) | until work done → cleanup |
| `.safe/run.json` | what run is this — mode, waves, Threadmill liveness | Threadmill (single writer) | the run |
| `.safe/agents/<id>.json` | what is agent X doing right now | each agent | the run |
| `.safe/checklist.md` | which roadmap boxes are ticked | each agent, own section | the run |
| `.agent-session.md` | who am I, my worktree/branch/db facts | each agent, own worktree | the worktree |
| `.safe/threads/` | agent↔agent conversations | opener (+repliers) | the run |
| `<local_beats_dir>/<id>.jsonl` | live telemetry — what is agent X doing this minute | each agent | the machine/session (ephemeral, off-git) |

## Cleanup ritual (handoffs must not accumulate)

A handoff describes **in-flight** work; once the work is finished it is noise that misleads the next
reader. Rules:

1. **Finished = the handoff's own task list is fully done** (work merged/promoted/abandoned — not
   merely "quiet for a while").
2. **Ask the user first, always:** *"Handoff `<file>` describes finished work — delete it?"* Never
   delete a handoff silently; never delete one you didn't verify is finished.
3. On a yes → `git rm` it, one atomic commit (`docs: remove finished handoff <slug>`). Git history
   keeps the full record; no archive folder needed. (User prefers keeping it? Move it to
   `docs/handoffs/archive/` instead — their call, once per project, record it in `field.yml` quirks.)
4. **Boot-time scan:** at run start (and at boot-triage), glance over `docs/handoffs/` — any handoff
   describing work that is verifiably done goes on the cleanup-proposal list in your first report to
   the user. This is how stale handoffs actually get removed: every boot is a sweep.

**End-of-run: audit the final handoff's anchor BEFORE committing it.** The run-complete handoff is
the first thing a cold successor reads, and it is written directly — not through `/threadmill-scr`
— so the save audit never sees it: `close-the-books`' final handoff shipped with no
`## Filesystem context`, and the next `/threadmill-resume` ran with its repo-anchor guard switched
off. Run the anchor check alone on the exact file you are about to stage — it needs no agent id and
no safe — and commit only on exit `0`:

```sh
node ~/.claude/skills/threadmill/bin/scr-audit.mjs --fs-context --handoff <abs path of the final handoff>
```

Exit `1` names what is missing (the section, its `- **Repo (ABS):**` bullet, or an absolute anchor);
fix it and re-run. A run whose own branch changes `scr-audit.mjs` invokes the run-worktree real path
instead, as the scr runbook's Step 1.5 does.

**End-of-run: ONE combined ask.** When the run this handoff describes ends green, the handoff
cleanup and the safe cleanup are the SAME question, asked once by the Threadmill: *"Run <run_id> is
verifiably green. Clean the safe and remove the finished handoff?"* (`safe-protocol.md` →
End-of-run ritual — the handoff removal is its own commit inside that ritual, per rule 3). Rules
1–4 govern stale handoffs found *outside* a run end, e.g. at the boot-time scan.

## Completeness is MANDATORY — the foundation (not a suggestion)

A handoff is worthless in proportion to what it silently omits. Incompleteness at handover is the
one failure this whole subsystem exists to prevent. Three hard rules, enforced (not aspirational).
Origin: real losses on 2026-07-11 — empty-skeleton records, untracked briefs vanishing on `/clear`,
deliverables left as TODO prose, local commits never pushed and therefore invisible to a successor
on another machine.

### Rule 1 — a handoff is REAL, COMMITTED, and PUSHED files. Always.

No deliverable of a run may exist as a "TODO after clear", a skeleton, a placeholder, or an
instruction-to-be-executed-later. Backlog tickets, coordination notes, startup prompts, decisions,
findings — **each is a file**, committed AND **pushed to the remote**, before any `/clear`. A local
commit is not durable: a successor on another machine, account, or worktree reads only the remote. If
you promised a deliverable this session, it is a file on the remote before you clear — or you have
not finished the save. (This is the write side of the `/threadmill-save` contract; the gate in
Rule 3 enforces it.)

### Rule 2 — every field is FILLED, verbatim; nothing captured only in context survives by luck.

Before declaring a handoff done, re-read it as a stranger and confirm each is concrete, not a stub:

- `## Filesystem context` — present, first, and complete to the three hard requirements plus every
  field the run has (see the top of this file). No `<placeholder>`, no `../`, no `~`, no empty field.
- `## Dispatched agents` — every agent row carries **worktree abs-path → branch → PR**. agentId and
  task-id are unreachable after a `/clear`; the durable identity is worktree→branch→PR.
- `## Ephemeral state folded in` — every artifact in a scratchpad / `$TMPDIR` / off-git location is
  listed with "recoverable elsewhere: yes/no"; if **no**, its content is pasted verbatim here.
- **Dual-level detail — write for the dumbest reader who might pick this up.** The top level is
  complete and precise for a capable agent; under any step whose exact command, string, or line a
  simpler agent could get wrong, add sub-bullets — the `↳ DETAIL:` convention — giving the exact
  path, command, or literal, so even a low-effort model executes without guessing. Recommended
  pattern: a strong agent picks the handoff up, verifies it, and (for large work) splits it into
  cheaper Peasants — never hand parallel planning or a migration to the weakest model.
- **Per-CLI adaptation (action→tool mapping).** A handoff that may be picked up by more than one
  harness (Claude / Codex / Antigravity / any Threadmill- or Brain-integrated agent) carries a small
  action→tool mapping so the same steps execute everywhere — e.g. Antigravity has no `Skill` tool: it
  loads a skill by `view_file` on SKILL.md, edits via `write_to_file` / `replace_file_content`, and
  spawns subagents via `invoke_subagent`. The task content never changes; only the tool names do.
  **Verify the mapping with the target CLI itself — do not guess it.** A cross-model check
  (2026-07-11) caught that Codex has no `run_command` and no generic "edit tools" but
  `exec_command` / `apply_patch` / `view_image` / `update_plan` / `rg`; a guessed table would have
  misled the picker-upper. When you can, ask the foreign CLI to dry-run the handoff's first task and
  report what blocks *it* specifically, then fold the answer back in.
- **Ingestion method per model — ask the model how IT reads best.** Different harnesses absorb a long
  handoff differently; shape the document for its intended reader, and prefer the reader's own stated
  method over a guess. Confirmed method for **Antigravity** (agy stated it itself, 2026-07-11): read
  the WHOLE handoff in one `view_file` (it ingests ~800 lines per call, so a ~300-line handoff is one
  shot → full context before acting); then execute ONE task block at a time and verify before moving
  on (do NOT parallelize the `↳ DETAIL:` sub-bullets — it loses focus); treat `- [ ]` checkboxes as
  state; for a long workflow create a markdown artifact to track plan and progress (it stabilizes its
  context); treat each `↳ DETAIL:` as a verifiable acceptance criterion. That is why this standard
  mandates anchor-first + STATUS-first + checkbox task blocks + verifiable sub-bullets: it is exactly
  the shape a real foreign model asked for.

### Rule 3 — verify before `/clear` (the gate).

Do not print "type /clear" until: `git status` is clean (nothing uncommitted or untracked from this
run), the branch is **not ahead of its remote** (everything pushed), and a completeness audit passes
(no skeleton markers `_Fill from` / `TODO` / `_(…)_`; every Rule-2 field non-empty and
placeholder-free). This is machine-checkable — `bin/scr-audit.mjs` — and that is the point:
completeness moves from "the agent remembered" to "the tool refused to clear without it."

## Obligation to escalate suspicions (STOP-and-document)

Handover quality also means **not silently swallowing a problem you noticed.** If at any point an
agent — orchestrator, Peasant, resumer, or reviewer — hits something wrong, surprising, or
suspicious: a tool that silently no-ops, a record that contradicts the code, a base-branch mismatch,
an inherited or leaked safe, a `/threadmill-scr` that looks like it dropped context, a lint or parser
that "passes" on obviously broken input, or any "oho, something is off here" — it has an
**OBLIGATION**, not an option, to:

1. **STOP** the risky action. Do not clear, do not push over it, do not proceed as if fine.
2. **Document the cause** as precisely as the completeness rules above demand — what was observed,
   the exact file / line / command, the reproduction, why it looks wrong. A vague "seemed broken"
   violates this rule just as much as staying silent does.
3. **Open the most detailed possible PR** to the repo that owns the defect: `kooropatfa/threadmill`
   for engine and mechanism issues, `kooropatfa/brain` for the Brain engine or knowledge pipeline. Do
   not fix-in-place-and-move-on; the fix must be reviewable and land through a human.
4. **Tell the human** plainly what was observed and that a PR was opened — never bury it in a commit
   message.

Do NOT worry about duplication: if the same problem is already tracked, or another agent is fixing
it, the merging agent distills and unifies the overlapping reports. Over-reporting a real defect is
correct behavior; under-reporting it is the failure. Err on the side of too much detail.

This is the handoff-side statement of the same reflex the autonomy contract carries in
`skills/threadmill/SKILL.md` (durable capture — a transcript and `/tmp` are not records; a tooling
bug is escalated as a tool-repo PR with writeup, fix, and regression test). Two surfaces, one
obligation; neither weakens the other.

## Anti-patterns

- **Writing the handoff only at the end of a session.** A handoff written when things are wrapping up
  is a memoir; the value is the one updated *while* things are messy — that's the one that survives a
  crash. Create at run start, update at every material transition.
- **Status only in chat.** Chat dies with the session. If it matters for a successor, it goes in the
  handoff (or a thread the handoff links).
- **A handoff per agent.** One run = one handoff (the Threadmill's). Per-agent facts live in
  `.agent-session.md` and `agents/<id>.json`.
- **Putting the live status table in it.** The table is regenerated every monitor pass from the safe;
  the handoff carries the distilled Orchestra line + next step, not a snapshot that's stale in a minute.
- **Burying the filesystem anchor.** A `## Filesystem context` placed under STATUS, under the task
  list, or at the bottom is a section the reader reaches *after* it has already run commands — in
  whatever cwd the `/clear` left it. Anchor first, or the anchor did not work.
- **A `Next step` that does not start with `cd`.** "Continue implementing the event bus" is not a
  next step for a shell that is pointed at the wrong checkout. `cd <repo-abs>` FIRST, then the action.
- **A handoff that names no absolute paths, no agent handles, and assumes the reader shares this session's
  memory — it does not. Write for a stranger.** No relative paths, no "the same worktree as before", no
  implied session state. If a fact lives only in your context window and not in the handoff, it is gone.

## Completeness is MANDATORY — the foundation (not a suggestion)

A handoff is worthless in proportion to what it silently omits. Incompleteness at handover is the
one failure this whole subsystem exists to prevent. Three hard rules, enforced (not aspirational):

### Rule 1 — a handoff is REAL, COMMITTED, and PUSHED files. Always.
No deliverable of a run may exist as a "TODO after clear", a skeleton, a placeholder, or an
instruction-to-be-executed-later. Backlog tickets, coordination notes, startup prompts, decisions,
findings — **each is a file**, committed AND **pushed to the remote**, before any `/clear`. A local
commit is not durable: a successor on another machine/account/worktree reads only the remote. If you
promised a deliverable this session, it is a file on the remote before you clear — or you have not
finished the save. (This is the write-side of the `/threadmill-save` contract; the audit in Rule 3
enforces it.)

### Rule 2 — every field is FILLED, verbatim; nothing captured only in context survives by luck.
Before declaring a handoff done, re-read it as a stranger and confirm each is concrete, not a stub:
- `## Filesystem context` — every path an ABSOLUTE path (`git rev-parse --show-toplevel` then build
  from it). No `<placeholder>`, no `../`, no `~`, no empty field.
- `## Dispatched agents` — every agent row carries **worktree abs-path → branch → PR** (agentId and
  task-id are unreachable after `/clear`; the durable identity is worktree→branch→PR).
- `## Ephemeral state folded in` — every artifact in scratchpad/`$TMPDIR`/off-git listed with
  "recoverable elsewhere: yes/no"; if **no**, its content is pasted verbatim into the handoff.
- **Dual-level detail (write for the dumbest reader who might pick this up).** The top level is
  complete and precise for a capable agent; under any step whose exact command / string / line a
  simpler agent could get wrong, add sub-bullets (a `↳ DETAIL:` convention works well) giving the
  exact path, command, or literal — so even a low-effort model executes without guessing. Recommend
  the pattern: a strong agent picks up the handoff, verifies, and (for large work) splits into
  cheaper peasants — never hand parallel-planning or migrations to the weakest model.
- **Per-CLI adaptation.** A handoff meant to be picked up by more than one harness carries a small
  action→tool mapping so the same steps execute everywhere; the task content never changes, only the
  tool names do. **Verify the mapping with the target CLI itself, don't guess it** — when you can,
  ask the foreign CLI to dry-run the first task and report what blocks IT specifically, then fold the
  answer back in. The observed per-CLI tool names and per-model ingestion methods live in
  `references/cli-handoff-mapping.md` — they change with every CLI release, so they are kept out of
  this normative standard and updated there.
- **Shape the doc for the intended reader.** Different harnesses absorb a long handoff differently
  and the reader's own stated method beats a guess (again: `references/cli-handoff-mapping.md`). What
  is normative here is the shape those methods all need — STATUS first, numbered checkbox task
  blocks, verifiable `↳ DETAIL` sub-bullets — which is exactly what a real foreign model asked for
  when consulted.

### Rule 3 — verify before `/clear` (the gate).
Do not print "type /clear" until: `git status` is clean (nothing uncommitted/untracked from this
run), the branch is **not ahead of its remote** (everything pushed), and a completeness audit passes
(no skeleton markers `_Fill from`/`TODO`/`_(…)_`; every Rule-2 field non-empty and placeholder-free).
This is machine-checkable — see `bin/scr-audit.mjs` (proposal) — and it is the point: completeness
moves from "the agent remembered" to "the tool refused to clear without it."

## Obligation to escalate suspicions (STOP-and-document)

Handover quality also means **not silently swallowing a problem you noticed.** If at any point an
agent (orchestrator, peasant, resumer, or a reviewer) hits something wrong, surprising, or
suspicious — a tool that silently no-ops, a record that contradicts the code, a base-branch
mismatch, an inherited/leaked safe, a `/t-scr` that looks like it dropped context, a lint/parser
that "passes" on obviously-broken input, or any "oho, something is off here" — it has an
**OBLIGATION**, not an option, to:

1. **STOP** the risky action (do not clear, do not push over it, do not proceed as if fine).
2. **Document the cause** as precisely as the completeness rules above demand — what was observed,
   the exact file/line/command, the reproduction, why it looks wrong. Vague "seemed broken" is a
   violation of this rule just as much as staying silent.
3. **Open the most detailed possible PR** to the repo that owns the defect: `kooropatfa/threadmill`
   for engine/mechanism issues, `kooropatfa/brain` for the Brain engine/knowledge pipeline. Do not
   fix-in-place-and-move-on; the fix must be reviewable and land through a human.
4. **Tell the human** plainly what was observed and that a PR was opened — do not bury it in a
   commit message.

Do NOT worry about duplication: if the same problem is already tracked or another agent is fixing
it, the merging agent distills and unifies overlapping reports. Over-reporting a real defect is
correct behavior; under-reporting it is the failure. Err on the side of too much detail.
