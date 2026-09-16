# Launch modes — Manual vs Auto, the wave runbook, nudge semantics, external launchers

How peasants get started, how the Threadmill drives the waves, what a "nudge" concretely is in each
mode, and how Threadmill coexists with external launchers and the built-in Agent Teams. The coordination
protocol (safe files, threads, locks, recovery) is the same regardless of who pressed start — only
*launching* and *reaching* a peasant differ by mode.

There is **no default launch mode** — it's a per-run choice about *this orchestra session*, not a
project setting. The Threadmill asks once at the start of a wave.

---

## Manual mode — the user queues the agents

The user opens `claude` in each worktree terminal themselves. The Threadmill prints the exact
paste-commands, one per peasant:

```
# paste into a new terminal, one per peasant:
cd ../<project>-worktrees/m3-<slug> && claude
# then tell it: "load threadmill, run the Phase 0 boot ritual, you are m3"
```

Each peasant is a FULL independent session with its **own remote-control endpoint** → the user can
talk to it directly from a phone, and its own `PushNotification` reaches the phone directly. The
Threadmill coordinates through the safe but **cannot resurrect** a dead peasant (it's the user's process) —
it escalates "restart window m3".

## Auto mode — the Threadmill queues the agents

The Threadmill launches peasants itself as background sessions (`Agent` tool, `run_in_background: true`)
into worktrees **it created itself before dispatch** — never via the harness's own isolation
parameter (the ban below is mandatory). **Verified limit:** a background session does NOT get its own mobile
remote-control — it's a task owned by the Threadmill; the user sees only the Threadmill on the phone and
reaches peasants only through the safe. So a peasant's `PushNotification` surfaces under the Threadmill,
which re-emits to the user. Upside: the Threadmill can `TaskStop` + re-dispatch a hung peasant. Trade-off:
lazier, less interactive (no direct phone-to-peasant chat).

Whichever mode: the Threadmill never becomes a peasant, and **no peasant ever launches another peasant**
(in-session sub-peasants via `superpowers:subagent-driven-development` don't count — not safe members).
A launched agent **verifies its pre-created worktree** (path, branch, base — it never creates one),
then comes up through the rest of Phases 2–2.5 (DB scope, env) and runs the Phase-0 boot ritual
(`safe-protocol.md`).

### NEVER hand a peasant `isolation: "worktree"` — the orchestrator creates the worktree (anti-pattern)

**Do not pass `isolation: "worktree"` to the `Agent` tool when dispatching a peasant.** The harness
creates that worktree from the **repo's default branch**, not from `run.json.base_branch`, so every
peasant lands on a branch that does not grow out of the run branch: its commits are unmergeable into
the run, and a `TaskStop` deletes the harness worktree with the uncommitted work still inside it.
This is a reported production failure, not a hypothetical — familyhub / two-rooms-calendar,
2026-07-10: six W0 peasants detached, one peasant's work destroyed at `TaskStop`, no PR collectable.
Full record: `docs/bugs/2026-07-10-isolation-worktree-detaches-peasants.md`.

**The mandatory pattern.** Before dispatch, the Threadmill fetches, then creates the worktree itself:

```
git fetch <remote> <base_branch>          # base_branch comes from run.json — fetch FIRST
git worktree add <worktrees_root>/<slug> -b <id>/<slug> <base_branch>
```

and passes the **READY path + branch** in the peasant's brief ("your worktree is
`<worktrees_root>/<slug>`, branch `<id>/<slug>`, off `<base_branch>` — work ONLY there"). A
dispatched peasant **never creates its own worktree**; at boot it only *verifies* the one it was
handed — `pwd` equals the handed path, `git branch --show-current` equals `<id>/<slug>`, and
`git merge-base --is-ancestor <base_branch> HEAD` proves the branch grows out of the run's base.
Any mismatch ⇒ stop and escalate; never "repair" it by creating a second worktree.

Scope of the ban: **dispatched peasants.** A single-agent run that provisions its own workspace still
delegates to `superpowers:using-git-worktrees` (SKILL.md Phase 2) — there is no orchestrator to hand
it a worktree, and it bases itself off the freshly-fetched base branch itself.

### The peasant MUST commit — never tell it not to (anti-pattern)

**A peasant's brief MUST tell it to commit its work on its own branch before it returns.** This is
not optional and it is not "the orchestrator will collect it later from the working tree." The
orchestrator collects a peasant's work by **merging (or rebasing) its committed branch** — and
`git merge` sees *commits*, not a dirty working tree. Uncommitted changes sitting in a peasant's
worktree are invisible to the merge: the merge reports "already up to date," the build is green
*because nothing changed*, and the orchestrator can ship an **empty** result to prod without
noticing.

So the failure mode is silent and dangerous. Do **not** write "don't commit, I'll collect it" into
a peasant brief. The correct instruction is always: *"commit your work atomically on your branch
`<branch>` with a clear message; do NOT push; the orchestrator merges your branch."* The commit is
the peasant's durable save-point (SKILL.md "Atomic commits as save points") **and** the only channel
through which its work reaches the orchestrator. If you ever catch yourself typing "nie commituj" /
"do not commit" into a dispatch, stop — that guarantees the merge collects nothing.

Recovery if it already happened: the work is not lost — it is uncommitted salvage in each peasant's
worktree (`git status` in `<worktrees_root>/<milestone>`). Commit it *in that worktree* on its
branch, then merge. Verify collection by grepping the merged source for a string only that peasant
introduced (not just "build is green" — an empty merge is also green).

#### How often — `commit_granularity`, and why the default is per file

"Commit atomically" is not the whole instruction; **how often** is a run-level knob,
`field.yml workflow.commit_granularity`, asked once at the start of the work (Phase 1, or the
planning intake) and inherited by every brief in the run.

- **`per-file` (default)** — the brief tells the peasant: *a file created or finished is a commit;
  a test that starts passing is a commit; do NOT wait for the milestone to be done.*
- **`per-unit`** — one commit per logical change, the older behavior.

The default is `per-file` because the loss it insures against is invisible and total. A peasant
killed mid-milestone by a usage limit, a crash, or machine sleep leaves an uncommitted worktree —
and the section above is exactly why that merges to nothing, greenly. Measured on 2026-08-23: two
peasants died seconds apart on an account session limit; the one that had already committed a
236-line module resumed by writing only its missing test, while a per-unit brief would have left
that module at zero with a successful-looking merge.

Put the mandate in the brief in the imperative, with the reason attached — a peasant that
understands *why* commits early even on work it considers unfinished:

> Commit after every file. Merge sees commits, not a dirty tree, so a peasant that dies without
> committing merges to NOTHING — silently, with a green build.

---

## Dispatch bookkeeping — what the Threadmill writes at dispatch (BOTH modes)

Dispatching a Peasant is **two writes and then the launch**, and both writes happen in the *same
dispatch step*, **before** the Peasant's session exists — in Auto before the `Agent` spawn, in
Manual before the paste-block is printed. Skipping either half is the recorded peasant-invisibility
failure (`docs/handoffs/2026-07-01-confer-plan-panel.md`): the run reads dead, the panel never
attaches to its threads, and user↔peasant chat degrades to durable-commit-only delivery with no
live render.

### A local port is a SHARED resource — the peasant that assumes it owns one measures someone else (anti-pattern)

**Every dispatch that may serve or measure a build gets its own port, and the harness proves the
bytes are its own before it trusts a number.** This is the same class of rule as the migration
lock: N agents, one machine, one unmanaged resource.

**The failure, measured.** A repo with a dozen parallel worktrees of the same project. A
measurement runner defaulted to a well-known port. A sibling worktree already held it, serving its
own `dist/client`. The runner loaded that build, found the control it was looking for absent —
because that build predates it — and filed the absence as a **finding about the page**. Exit 0 on
the parts it could still read. Three peasants in one run hit this independently, and each
re-derived the same tell by hand: the served bytes did not match the file on disk. One of them
lost a full measurement round to it before noticing.

The failure is worse than a crash because it is **plausible**. "The picker never announced itself"
reads like a real regression. Nothing in the output says "you are looking at another checkout".

**Two rules, and the second is the one that actually saves you.**

1. **Allocate the port, do not pick it.** The Threadmill hands the port in the brief, derived from
   something stable and per-member (the agent id, the milestone index) rather than a project-wide
   default. A default that every worktree shares is a collision waiting for the second agent.
   Bind `127.0.0.1`, never `0.0.0.0`: a sibling bound wide will otherwise answer for you.

2. **The harness verifies its own footing before measuring.** Fetch the page, hash it, compare
   against the local build on disk. A mismatch is `exit 2` — *the harness could not do its job* —
   never `exit 1` and never a finding. Rule 1 makes the collision unlikely; only rule 2 makes it
   **loud**, and a rule that is merely unlikely to be broken is how this was invisible for a day.

```
served  = md5(GET <base>/<path>)
on disk = md5(dist/client/<path>/index.html)
served !== on disk  ->  exit 2, naming both hashes and the likely cause
```

**Exit codes carry the distinction or nothing does.** `1` means the page regressed. `2` means
nothing was learned either way. Collapsing them turns "I could not open the thing I measure" into
"the thing I measure is broken", and a green run into evidence. The overflow guards in that repo
already kept this split; the newer runner did not, and inherited a whole day of false confidence.

**Peasants: this is also yours.** If your brief did not name a port, do not fall back to a
familiar one — allocate an unused one and say which in your report. Before you trust any number
you measured, prove the bytes were yours. "The build is green" and "I measured my build" are
different claims.

### A review scope is not the cwd — the finisher that reviews a sibling lane's diff (anti-pattern)

**Every brief that orders `/simplify` → `/code-review` also names the range the review is given.**
Same class as the port above: N agents, one machine, one unmanaged resource — here the "current
diff" that a scope-inferring skill resolves for itself.

**The failure, measured.** A Peasant works in `<worktrees_root>/<slug>` on `<id>/<slug>`. Its brief
ends with the required finisher, so it runs `/code-review` with no target. The skill resolves the
current changes against the **session's** working directory, not the worktree the brief handed the
agent — in a dispatched Peasant those are different directories, and the harness restates it after
every shell call (`Shell cwd was reset to <session root>`). What comes back is a full review, with
Criticals, verification and file:line citations — **of another lane's branch**. In one nine-lane run
four Peasants hit it (`f05`, `q02`, `i01`, `n01` — three of them consecutively); each noticed by
hand, re-ran the review with an explicit range, and paid for the review twice. The first recorded
instance in that repo cost ~9 minutes and ~133k tokens on a branch nobody in the run was touching.

The failure is worse than a crash because the output is **plausible**. A review of somebody else's
code reads exactly like a review of yours, and its findings are real — just not about the diff you
are about to push. Nothing in the output says "you are looking at another checkout".

**Three rules, and the second is the one that actually saves you.**

1. **Pass the range, do not let the skill pick it.**
   `/code-review <effort> <remote>/<base_branch>...<branch>` — remote-based on BOTH sides. A local
   `main`/`stg` can be hundreds of commits behind its remote, so `main...<branch>` fails the other
   way: it reviews the base's drift as if you had written it.

2. **Read back the scope the result declares before you act on one finding.** The review names what
   it looked at; if that is not your branch, throw the findings away — do not "fix" them. They
   belong to a lane that is still working, and a cross-lane "fix" lands in a worktree whose owner
   never saw it. Rule 1 makes the mistake unlikely; only rule 2 makes it **loud**.

3. **A skill that takes no range gets its footing from you.** `/simplify` applies its cleanups where
   it stands: run it with the worktree as the session's directory, and check the files it reports
   touching against your `owns` globs before committing.

**Threadmills: this line belongs in the brief, not in the recovery.** An agent left to discover the
trap for itself discovers it *after* the review — when the tokens are already spent. Four lanes of
one run rediscovering the same tell is a defect in the brief, not in the agents.

**Peasants: this is also yours.** If your brief did not name a range, build one from the run's
`base_branch` and your own branch before you type the command, and say in your report which range
the review actually ran on.

### (a) The dispatch stamp — `status: working` + `worktree` + `branch`

At dispatch the Threadmill writes the member's `agents/<id>-<slug>.json`:

```
status: working                  # top-level status — not beacon.phase
worktree: <abs path of the worktree the Threadmill pre-created>
branch: <id>/<slug>
```

One staged write, committed **before** the launch — never after it, and never left as "the Peasant
will fill that in when it boots". The worktree path is the one the Threadmill created itself (the
ban above), so the stamp and the brief hand the Peasant the same path and branch, and its boot-time
*verification* has something authoritative to verify against.

**This is the ONE sanctioned cross-writer moment.** `agents/<id>-<slug>.json` is otherwise
strictly single-writer — that agent alone, fenced by `epoch`. The exception is bounded to exactly
these three fields at exactly this instant: the Peasant has no live window yet, so there is no
writer to race. Single-writer discipline resumes the moment the Peasant boots and claims its epoch;
from then on the Threadmill only *reads* that file.

**Who writes `done`.** `status: done` at finish is the **Peasant's own** write, part of its final
fold. The Threadmill stamps `done` only at collection, and only for a Peasant that exited without
stamping it — never pre-emptively, and never as a shortcut around one that is still alive.

**Top-level `status` is the field readers read.** The status table, the wave gate and the panel's
SSE liveness gate all key on top-level `status`; `beacon.phase` is the finer-grained progress clock
and is **not** a substitute for it. A fold that advances `beacon.phase` to `done` while leaving
`status: booting` makes a finished Peasant read as booting-or-dead in every one of those views, so
the two MUST be kept consistent at each material transition. (Enforcing that inside the safe write
tooling is the tooling's job; this contract states the invariant the tooling has to satisfy.)

### (b) Every dispatch passes `SAFE_BEATS_DIR`

Every dispatch, in both modes, carries `SAFE_BEATS_DIR=<local_beats_dir>` into the Peasant's
environment, so the whole run's beats land in **one** dir — the dir the panel discovers and attaches
by repo-basename. Every beat-tier bin already honors this variable at *highest* precedence (above
`field.yml`'s `local_beats_dir`, above the `/tmp/claude/safe/<repo>/` default), so passing it at
dispatch is sufficient on its own — no bin change is involved.

- **Auto** — set it in the spawned session's environment where the runtime adapter exposes an env
  map (`references/agent-runtime-adapters.md`); where it does not, make it the opening line of the
  brief so it is exported before any bin call:

  ```
  export SAFE_BEATS_DIR=<local_beats_dir>
  ```

- **Manual** — prefix it onto the printed paste-command itself, so the human cannot forget it:

  ```
  # paste into a new terminal, one per peasant:
  cd <worktrees_root>/m3-<slug> && SAFE_BEATS_DIR=<local_beats_dir> claude
  # then tell it: "load threadmill, run the Phase 0 boot ritual, you are m3"
  ```

Why this is not cosmetic: "live" means a working-ish `status` **AND** a fresh beat in the *attached*
beats dir. (a) supplies the first half, (b) points the beats at the dir the readers watch, and (c)
below is what makes there be beats at all — any one of the three missing and the entire liveness
chain reads dead, the SSE hub never watches that run's threads, and the Threadmill's own
silent-peasant decision tree starts judging a healthy Peasant off beats it cannot see.

**And one sentence about the OTHER directory a brief hands over.** Wherever a brief tells a member to
put a temporary file, or to re-run a call with the sandbox disabled (a Peasant worktree is outside the
Bash sandbox's write allowlist, so its commits and file writes need exactly that), paste this line
with it — it costs one sentence and it fails silently without it
(`backlog/20260910-2230-tmpdir-differs-inside-and-outside-sandboxed-bash.md`; the reference half is in
`peasant-comms.md`):

> `$TMPDIR` is not one path — a file written in a sandboxed Bash call is not necessarily the file a
> sandbox-disabled call reads, and the miss comes back as an empty file, not an error; wherever the
> two modes must meet (a schema, a patch, a fixture), pin an ABSOLUTE path.

### (c) Every dispatch MANDATES the beat — an in-session Peasant has no implicit pulse

`SAFE_BEATS_DIR` says *where* the beats land. It does not make any. A Peasant dispatched as an
in-session agent (the Auto-mode `Agent` spawn) emits a beat only when it *happens* to wrap a command
in `safe-run.mjs`; its normal work — reading, reasoning, editing files, committing through plain git
— wraps no command, so it produces **no beat at all** while working. The orchestrator then reads a
working member as dead in the dangerous direction: `safe-table.mjs` painted a member **R** off a
12-minute stale beat **77 seconds before that member committed exactly the work it was dispatched
for**, across all three waves of one run
(`backlog/20260910-0030-beat-clock-reads-healthy-subagent-peasants-as-dead.md`).

The fix is one paragraph in the brief, and it belongs there rather than only in
`peasant-comms.md` — **a dispatched Peasant never reads the reference file that governs it; it reads
its brief.** Paste this verbatim into every dispatch brief (both modes), immediately after the
`export SAFE_BEATS_DIR=…` line from (b), substituting the member's id:

> **Beat at every step boundary** — you are an in-session agent, so **nothing beats for you**.
> `safe-run.mjs` only beats around commands it wraps, and reading, reasoning and editing wrap no
> command, so a working stretch emits nothing. Run this yourself at every step boundary — after a
> batch of reads, before and after an edit, at each commit — targeting ≤60s between beats:
>
> ```
> node ~/.claude/skills/threadmill/bin/safe-beat.mjs <id> "<what you just did>"
> ```
>
> It is one cheap shell call, not a status report, and it also carries your context-fill report for
> free. If your beat goes stale past ~10 min the orchestrator's decision tree starts treating you as
> dead and may nudge you, reclaim your lock, or restart you mid-work — so beat even when all you
> have to say is "still reading X". Keep wrapping shell commands in `safe-run.mjs` as well: that
> keeps `last_exit_code` honest, which is a different clock.

Two notes for the orchestrator:

- **The mandate is on the member, not on the wrapper.** Never "solve" a silent member by telling it
  to route more work through `safe-run.mjs`, and never by stamping beats on its behalf — a beat the
  member did not emit is a detached toucher with extra steps and hides every real hang
  (`peasant-comms.md`, clock 1's hard rule).
- **Dispatching without this paragraph rebuilds the false red**, and it is not repairable by
  monitoring harder: the counter-signal is `commit`, which the silent-peasant tree is now required
  to read before it may classify a member dead (`peasant-comms.md` → R4). Both halves are the
  contract; the brief is your half.

### (d) Every dispatch REQUIRES the beacon fold at the FIRST material transition — not only at finish

(c) fixes the beat tier. It says nothing about the git tier, and a brief that copies (c) verbatim —
as this run's own wave-1 dispatch did — still produces the other half of the same split. `clear-the-shelf`
wave 1 dispatched eight members, all eight worked ~20 minutes, all eight were killed by an external
`HTTP 429`, and the committed record at that moment read, for every one of them:

```
cs1 epoch=1 status=booting phase=booting resume=null      (4 commits already on its branch)
cs6 epoch=1 status=booting phase=booting resume=null      (10 commits)
…all eight identical
```

The beat tier had the truth. The tier that survives the machine, feeds the wave gate and is **all a
cold successor gets** had nothing but the seed
(`backlog/20260911-0220-dispatch-brief-never-asks-for-a-beacon-fold.md`). `20260910-0030` fixed the
false-**dead** direction of this split; this is the false-**un-started** direction, and it is worse in
one specific way: `resume: null` means a revival cannot read `next_step` at all and must re-derive
intent from the beat tail (machine-local, wiped on reboot) plus `git log`.

Paste this verbatim into every dispatch brief (both modes), substituting the member's id and the
epoch it claimed:

> **Fold your beacon IMMEDIATELY, and keep folding.** The beat tier is local and dies with the
> machine; the safe is the only tier a successor can read. Write both mirrors in your worktree —
> `.agent-beacon.local.json` = `{"phase":"working","step":"<what you are doing>","progress_counter":<n>,"epoch":<n>}`
> and `.agent-resume.local.json` = `{"next_step":"<the next concrete step>","updated":"<date -u>"}` —
> then fold them:
>
> ```
> node ~/.claude/skills/threadmill/bin/safe-write.mjs --beacon --epoch <n>
> ```
>
> Do it at your **first material transition** (the moment you have read your contract and know your
> first step — *not* at finish), again at every material transition, and at least every 10 minutes.
> The fold is what advances your top-level `status` to `working` and publishes your `resume` — until
> it runs, every reader sees you as un-started and a revival has no `next_step` to resume from.

Two notes for the orchestrator:

- **The fold is the member's, exactly like the beat.** Never write another member's beacon or resume
  mirror — an orchestrator-stamped beacon is a detached toucher with extra steps, and it hides the
  one failure the field is there to reveal.
- **A member that has beaten and committed but never folded is a CONTRACT failure you can detect** —
  fresh beat + commits on its branch + `status: booting` is that signature exactly. Read it as a
  brief that shipped without this paragraph, and fix the brief; do not fold on the member's behalf.

---

## The wave runbook (Threadmill)

Drive waves off the `depends_on` DAG:

0. **Wave 0 — open the run handoff + `run.json`** *before launching anyone*: create the handoff
   (`docs/handoffs/<date>-<slug>.md` in the working repo, via `safe-write.mjs` —
   `references/handoffs.md`) AND `.safe/run.json` (run metadata: run id, launch mode, base branch,
   waves — single writer: the Threadmill; shape in `safe-protocol.md`) in the same wave-0 setup. Then
   update the handoff at every wave launch, milestone `done`, escalation, plan change, and at run
   end (then propose the combined handoff + safe cleanup).
1. **Wave 1:** launch agents whose `depends_on` is empty (typically the foundational milestone, `m1`).
2. When a milestone flips `status: done`, **launch the next wave** (agents whose `depends_on` ⊆ {done})
   and **update `run.json.waves`** (`current`, `members`, `launched`) on every wave launch — the
   agents' `depends_on` DAG stays the truth; `waves` is a cache of it. Flipping that flag IS the
   **collection** step, and it carries two obligations of its own — assert *provenance*, and stamp the
   backlog tickets the milestone closed (“Collecting a milestone”, below).
3. Continue until all done.

When the ready-to-build gate is active — `field.yml workflow.ready_gate` non-empty, OR any
member's agent file carries a stamped `approval` block from a `--ready-gate` bootstrap
(`field-yml-schema.md` → Approvals record) — the **human gate** rides on top of the DAG at every
wave boundary (neither ⇒ this whole block is inert and the runbook above reads exactly as today):

- **Approved members only.** A wave member is launched (Auto) or gets its paste-block printed
  (Manual) only when — **fetch-first**, from the freshly-resolved record (through `_safe`; a fetch
  only matters with the `safe.push` mirror ON — `safe-protocol.md` → *Where the safe lives*) — its
  `<SAFE>/approvals/<id>-<slug>.json` record derives `ready` for every effective-required tier
  (`field-yml-schema.md` → Approvals record — the SAME set at every check). **Fail-closed:** an agent file lacking
  `approval` metadata is UNMET approval — never launch it. Unapproved members are held back while
  the rest of the wave proceeds; one that slips through anyway stops itself at boot step 8 with
  `waiting_for_human` + `blocked_on: {type: "human", ref: "approval:<id>"}`
  (`safe-protocol.md` → Ready-to-build gate).
- **The minimal read-schema — `status, approver, timestamp, cites`.** Those four fields are the
  gate's **required fetch-first READ floor**: what a reader MUST be able to answer about a member
  before launching it. They are a *view over* the existing `<SAFE>/approvals/<id>-<slug>.json`
  record, **not a replacement for it** (decision 1101, `view-mapping` — zero breaking change, and
  the `spec_sha` staleness machinery plus multi-tier escalation are preserved). The mapping:

  | minimal field | where it comes from in the record |
  |---|---|
  | `status` | **derived, never stored** — `ready` when every effective-required tier is stamped and the sha still matches; `stale` when `spec_sha` ≠ the current spec bytes (decision 0503); `unmet` when a required tier is missing — and absent `approval` metadata is `unmet` too (fail-closed) |
  | `approver` | `approvals.<tier>.by` |
  | `timestamp` | `approvals.<tier>.at` |
  | `cites` | provenance, resolved through `spec_path` + `spec_sha` → the milestone doc's `cites:` frontmatter. An additive **OPTIONAL** `cites` field MAY also be stamped onto the record by the approval one-liner; a record without it is fully valid and derives `cites` the long way |

  Canonical path is `<id>-<slug>.json`; spec §10.3's `.safe/approvals/<id>.json` spelling is
  shorthand for the same record. The full record shape (`schema_version`, `id`, `slug`,
  `spec_path`, `escalated`, `approvals.<tier>.{by, at, via, spec_sha, note}`) is defined in
  `references/field-yml-schema.md` → Approvals record — this section documents the read view only
  and never redefines the record.
- **Ask one wave early.** When launching wave N, print (or relay) the approval one-liners for wave
  N+1's members (the one-liner is specified in `safe-protocol.md` → Ready-to-build gate) — the
  human approves while wave N works, so the gate overlaps the run instead of serializing it.
- **Sha-stale ⇒ escalate, never launch.** A record whose `spec_sha` no longer matches the current
  spec bytes derives `stale` (decision 0503): re-print the ask with the fresh sha and escalate to
  the user; a mid-flight spec edit stops an already-running Peasant at its NEXT material
  transition — the ≥10-min safety fold or the PR gate — not instantly.
- **Briefs carry provenance.** Every dispatch/resume brief MUST carry the milestone's `spec_path`
  and the planning index path, so boot step 8 can read the milestone doc (incl. `cites:`) before
  first code and recompute the sha for its own fetch-first re-check.

Parallelism **across runs** is a human practice — prefer one live Threadmill run at a time
(decision 0701; deliberately not a knob).

How "launch" happens:
- **Manual:** the Threadmill does NOT spawn anyone — it prints paste-commands; the human opens terminals.
  Wave timing is the human's call, informed by the Threadmill's state reports.
- **Auto:** the Threadmill spawns the wave itself, watches `agents/*.json` for `done`, spawns the next wave
  automatically, and surfaces each transition via `PushNotification` so the user is never surprised.

Either way, each launch carries the bookkeeping above it — the `status: working` + `worktree` +
`branch` stamp, the `SAFE_BEATS_DIR` pass-through, the pasted **beat mandate**, and the pasted
**beacon-fold mandate** ("Dispatch bookkeeping" (a)/(b)/(c)/(d)). All four are part of the dispatch
step, not follow-up chores; a brief that ships without (c) produces a member the monitor cannot read,
and one that ships without (d) produces a member the *record* cannot read — working, committing, and
still `status: booting` with `resume: null` to every successor.

Between wave events, monitoring is **watcher-first**: arm a file watcher (the harness Monitor
facility where available) over `local_beats_dir` — beat staleness and `attention` flags wake the
Threadmill ≤60s after a change. Time-based wakeup-polling is the FALLBACK, used only where the harness
allows free wakeups (some reserve `ScheduleWakeup` for `/loop` — check before relying on it). On
EVERY wakeup: render the table via `safe-table.mjs`, append the Threadmill's own beat via
`safe-beat.mjs threadmill "<step>"` (never a hand-rolled append) — one command grows both
`threadmill.jsonl` and `threadmill.metrics.jsonl`, the dashboard's orchestrator fill meter (decision
1404) — run the silent-peasant decision tree (`peasant-comms.md`), plus the deadlock /
lock-recovery procedures (`safe-protocol.md`) as needed. **Cross-machine view exists only with the
`safe.push` mirror ON:** with the mirror off (the default) the other machine's clocks do not exist at
all — they are not merely stale — so there is nothing to fetch; where it is on, `git fetch` at a ≥60s
floor (`safe-protocol.md` → *Where the safe lives*). Monitoring is the default activity, not a side
effect of happening to wake up.

### Collecting a milestone — assert PROVENANCE, and stamp the tickets it closed

Flipping a milestone to `done` (step 2) is **collection**, and collection has a **where** and two
obligations. The obligations were not discharged by sixteen consecutive collections in run
`open-pr-repair` — filed by the orchestrator against itself as
`<SAFE>/backlog/20260910-2200-the-orchestrator-verifies-outcomes-not-provenance.md`. The *where* was
wrong in every run before `clear-the-shelf`, and that one cost more than truth.

Say plainly why the obligations matter: **neither gap cost correctness.** Both cost **truth about
state**, which is the one thing the record exists to hold. The entire argument for a git-backed safe
is that a later reader trusts it without reconstructing the session — and a stale `open` and a
mis-attributed close are exactly the two ways that trust is spent.

#### (0) Merge in a THROWAWAY worktree and fast-forward `_safe` — never `git merge` inside it

`_safe` is the worktree **every live member's `safe-write` commits through**. Merging a member's
branch there opens a window — between the conflict and its resolution — in which the record has a
`MERGE_HEAD` and unmerged index entries while N Peasants are still writing beacons, threads and
locks into it. The write-lock serialises *writers*; it knows nothing of a merge somebody started
outside it (`backlog/20260911-0010-…`).

And the window was worse than "a commit lands inside the merge": `safe-write`'s `stageAndCommit`
opens with a bare `git reset`, which **deletes `MERGE_HEAD` and collapses every unmerged entry** — so
a write in the window exited 0 while silently **aborting the orchestrator's merge**, leaving conflict
markers in the tree as an ordinary modification and the member's branch no longer a parent of
anything. On `close-the-books` four writers were live across such a window and nothing but luck kept
them out of it.

So collect **somewhere else**, and let the record only ever fast-forward:

```sh
# once per collection, from the main clone. ABSOLUTE paths under worktrees_root — deliberately not
# $TMPDIR: two git worktrees that must see the same files is exactly the case where the sandboxed and
# unsandboxed values of $TMPDIR differ and the miss reads as an empty tree (20260910-2230).
C=<worktrees_root>/_collect-<member>
git worktree add --detach "$C" run/<run_id>      # DETACHED: `_safe` keeps the branch checked out
git -C "$C" merge --no-ff <member>/<slug>        # conflicts are resolved HERE, in a tree nobody writes to
git -C "$C" <the aggregate gate>                 # …and the gate runs HERE, on the merged tree
git -C <worktrees_root>/_safe merge --ff-only "$(git -C "$C" rev-parse HEAD)"   # a REF MOVE, nothing more
git worktree remove "$C"
```

`--detach` is load-bearing: git will not check the run branch out in two worktrees, and `_safe` is
the one that must keep it. And the final `--ff-only` doubles as the **concurrency check** — if a
member's `safe-write` landed on the run branch while you were gating, `_safe` is no longer an
ancestor of your merge, git refuses, and the correct response is to redo the collection from the new
tip. A refused fast-forward is the procedure working.

A fast-forward has **no window**: it moves a ref, it never creates `MERGE_HEAD`, and it cannot
conflict. Gate on the throwaway tree, not on `_safe` — the whole point is that the record is never
the place where a merge is *in progress*.

Two things make this enforceable rather than advisory:

- **`safe-write` now refuses every write into a mid-operation coordination worktree**, on one line
  carrying the marker **`MID-MERGE`** — it names the state (`MERGE_HEAD <sha>`, `CHERRY_PICK_HEAD`,
  `REVERT_HEAD`, a rebase, or bare unmerged paths), names the finish/abort commands, and writes
  nothing. If an orchestrator sees `MID-MERGE` in a member's output, **the member is not broken —
  the collection is in the wrong worktree.** Fix the procedure, never the member, and never resolve
  or abort someone else's merge to get a write through.
- **The same refusal fires on the run opener** (`--run --open`), so collecting and opening a run
  cannot interleave.

The ticket lists a second direction — the orchestrator takes the write-lock for the duration of the
merge, so `safe-write` serialises against it like any other writer. That is a legitimate option where
the lock's fencing covers a long hold; it is **not** a substitute for this procedure, because it
still leaves the record as the place the merge happens. Use it only on top of a fast-forward
procedure, never instead of one.

#### (1) Verify that the author's COMMIT landed, not just that the behaviour did

A grep, a line number and a green aggregate prove an **outcome**. They say nothing about *whose
commit* produced it — and when the work arrived as someone else's PR, that difference is the author
keeping their commit in the history or not.

- **A milestone whose job is to land an existing PR carries the provenance assertion in its own
  `done_when`**, in this exact shape:

  ```sh
  git merge-base --is-ancestor gh/<branch> HEAD   # exit 0 ⇒ the author's commits ARE in this tree
  ```

  `done_when` is where it belongs and nowhere else. The Peasant reads `done_when` before it starts,
  so the merge-or-reimplement decision is forced into the open at dispatch; and the orchestrator can
  re-run one command on the collected tree instead of asking anybody what “landed” meant.
- **A Peasant that intends to REIMPLEMENT rather than merge says so in its report, before the
  collection** — in those words, with the reason. Reimplementing is a legitimate choice (a stale
  branch, a conflicting refactor, a shape the run has already outgrown); making it *silently* is
  not, because “landed” reads as *merged* to every later reader, starting with the orchestrator.
- **A reimplementation is closed as superseded-by-implementation, with the evidence** — never as
  merged. GitHub cannot auto-close a PR whose commits are not ancestors, and claiming otherwise puts
  a false statement in the one place the author is certain to read.
- **The assertion is cheap only while the milestone is still open.** On PR #41 `rl2` reported
  *“#41 landed on that ladder”*, the orchestrator read *merged*, and `70d5fcd` was never an ancestor
  of the run branch. By the time the gap surfaced the region had been rewritten `+68/-157`, so a late
  merge would have conflicted and reintroduced the pre-library shape. There was no repair left —
  only an accurate close.

#### (2) Stamp the backlog tickets the milestone closes — in the SAME commit as its checklist tick

A ticket closed in code but still reading `status: open` in `<SAFE>/backlog/` is not a bookkeeping
lag; it is a **false record**. The next run triages from that file and re-plans work that is already
merged. **A backlog whose status lags the code is worse than no status at all** — no status makes a
reader check; a wrong status makes a reader act.

- **Verify on the collected tree, then stamp, then tick — one commit.** Same evidence discipline as
  the code gate: re-run the ticket's own repro against the collected tree, then write
  `status: fixed` + `fixed_by: <milestone-id>` + the evidence into the ticket, then tick
  `<SAFE>/checklist.md`. Staging both in a single `safe-write.mjs --stage` means the two can never
  disagree, and no successor has to work out which one is current.
- **`tracked_by:` vs `fixed_by:` binds the collector too.** `open-pr-repair` locked the rule — *a
  report may carry `tracked_by:`; only the milestone that actually merges the fix writes
  `fixed_by:`* — and applied it correctly to incoming reports while never applying it to its own
  output. The rule is about who may claim a fix, so it binds whoever is claiming one; at collection
  that party is the orchestrator.
- **A ticket that cannot be stamped at collection is a scoping signal, not a deferral.** If the
  collected tree does not let you verify the ticket, its milestone's `done_when` never actually
  covered it. Say so in the collection and either re-scope the milestone or file what remains — do
  not tick the box and promise the stamp later.
- **Precedent.** `finish-the-class` closed ten tickets in code, was gated, and merged as PR #47 —
  and all ten still read `status: open` afterwards, because closing them was nobody's `done_when`
  and the orchestrator did not do it either. They were stamped a run later, by hand, after
  re-verifying each against `main`. The run after *that* opened by nearly re-planning them.

Neither rule is enforced by a tool today, and neither is waiting for one — both are checks a
collector runs and writes down; gate them in a later run if the discipline slips. The record side of
the same obligation — why an unstamped closed ticket is a **resume hazard** — is
`references/handoffs.md` → the STATUS contract.

---

## What a "nudge" concretely is (per mode)

A nudge is a message into the peasant's input asking it to re-evaluate, **with the specific evidence
attached** (the failed `last_cmd` + code, or the frozen `step` + age). It is escalation-shaped: nudge
first, restart only if the nudge doesn't move the needle (decision-tree R8→R9). The mechanism differs
by who owns the process.

**Manual mode (user owns the process).** The Threadmill can't inject input into a peasant it didn't spawn
and can't restart it. A nudge therefore is:
- A safe-thread one-liner — `safe-write.mjs --send m3 --topic nudge --message "nudge: your last
  command exited 1, are you still waiting on it?"` — durable and cross-machine; the live peasant's
  thread scan picks it up within ~5 min.
- Same machine, faster: append the same line to `inbox-m3.md` in `local_beats_dir` — the local fast
  lane. Manual peasants poll their inbox at EVERY beat (≤60s) and ack in their beat file, so this is
  the ≤1 min channel.
- Simultaneously raise an attention signal to the **user** (who owns the terminal): the Threadmill (the
  user's session in Manual mode) fires `PushNotification` + a light `human-escalations/` note "m3 looks
  stuck on a failed `<cmd>`; nudged via thread; if it doesn't move, restart window m3."
- Past R9 (confirmed hung/dead): the Threadmill cannot resurrect → escalate "restart window m3" with the
  paste-block from "Reviving a fallen run" below.

**Auto mode (Threadmill owns the task).** The Threadmill has the task handle and acts directly:
- **Soft nudge (R3, R8):** deliver the nudge text into the running task via the same channel used to
  brief it, evidence included verbatim. **If the harness does not support steering a live background
  task** (the open technical question in the plan, A8), fall back to the safe-thread nudge like Manual
  and wait one grace window.
- **Hard nudge / restart (R9, R4 dead, R0):** `TaskStop` the task, then re-dispatch the *same* brief in
  the *same* worktree/branch. The restarted peasant re-runs Phase 0 and resumes from branch + safe.
  Restart-once: dies/hangs again → `PushNotification` + `human-escalations/`, no loop-restart.
- Arm a **Monitor** over the safe (`agents/*.json` staleness + `last_exit_code` flips) so the Threadmill
  reacts to a peasant going non-zero-and-frozen in seconds, not only on its ~60s monitor pass. Because an Auto
  peasant's own push only reaches the Threadmill, this Monitor + re-emit is what gets its distress to the
  phone.

**Mitigation for the steering unknown:** if steering a live Auto task isn't available, instruct Auto
peasants (in their brief) to **commit before any long/suspect step**, so a `TaskStop` + restart loses
nothing. This makes the whole design robust to the open question either way.

---

## Reviving a fallen run (per mode)

Machine restart, usage-limit logout, a killed terminal — sessions die; the run state doesn't. In BOTH
modes: **diagnose first from the dead peasant's beat tail** (`<id>.jsonl` in `local_beats_dir` —
last step, last_cmd, exit code, `attention`), build the successor **from commit state only** (the
resume brief comes from the safe — see the `threadmill-resume` skill), and **never wipe a worktree**:
uncommitted work in it is salvage, not garbage.

- **Auto:** `TaskStop` the old task handle FIRST (no zombie next to its replacement), then
  re-dispatch the resume brief built from the safe into the *same* worktree/branch.
- **Manual:** print one paste-block per dead peasant — `cd <worktree> && claude`, then type
  `/threadmill-resume` — the command rebuilds identity, epoch claim, and next step from the safe.

Full runbook (agent classification, Threadmill takeover, edge cases): the `threadmill-resume` skill.

---

## External launchers (paseo.sh, conductor.build, etc.)

The safe is a coordination **protocol**, agnostic to how sessions are launched and surfaced. With an
external launcher present:
- **Launcher owns:** spawning sessions, worktree-per-session plumbing, cross-device/mobile UI, the
  visual dashboard.
- **Threadmill + safe own:** what each agent works on (`scope`/`owns`/`depends_on`), how they talk
  (threads), shared-resource locks, escalations, recovery, the autonomy contract.

When such a launcher is present the Threadmill **delegates Manual-mode launching and mobile to it** instead
of printing paste-commands: the user spawns worktree sessions from the launcher's UI, each loads this
skill and runs Phase 0, and the launcher's mobile view replaces/augments the Threadmill's `PushNotification`
channel. Detect from the environment or just ask once: *"Launching through paseo/conductor, or should I
print paste-commands (Manual) / spawn them myself (Auto)?"* Nothing else in the protocol changes.

---

## Relationship to Claude Code Agent Teams

Claude Code ships a native **Agent Teams** feature (experimental). It overlaps this safe: a team lead,
teammates as independent sessions, a shared task list with dependency tracking + file-lock claiming, a
mailbox for direct messaging. Where each fits:

- **Prefer Agent Teams** for short, in-session parallel work that finishes in one sitting — research,
  multi-angle review, competing-hypothesis debugging, a feature split across a few files for an hour.
  Lighter to start, messaging built in.
- **Prefer this git-backed safe** when the work spans **days/weeks** (peasants restart, sessions die,
  context compacts — the safe survives because state is in commits); needs an **audit trail** (every
  status change is a commit); needs **true worktree isolation** (Agent Teams teammates share one
  workspace and can overwrite each other); touches a **shared DB / serialized resource** (Agent Teams
  has no migration lock — this safe does, with liveness-based recovery); or must be **driven from a
  phone over time**.

Not mutually exclusive: a Threadmill running this safe can let an individual peasant use Agent Teams (or
in-session sub-peasants) *inside* its own worktree for a short burst of parallel exploration. The safe
coordinates across the long-lived orchestra; Agent Teams / sub-peasants handle short bursts within one
peasant.

---

## Optional pre-PR gate

If `field.yml` defines `workflow.pr_gate` (e.g. `["/simplify", "/code-review"]`), then in Phase 5,
between "local tests green" and "push + open PR", run each gate command in this session, address
findings, commit, and only then push + open the PR. A gate that produces no findings is fine — note it
in the PR body ("ran the pre-PR gate clean").
