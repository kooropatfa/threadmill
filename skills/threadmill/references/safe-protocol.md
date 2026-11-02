# safe protocol — `.safe/`, threads, locks, escalations, deadlock + lock recovery

The multi-agent coordination layer. Loaded on demand when a run has more than one agent (a
`.safe/` record exists on the run's coordination branch). The per-agent isolation/autonomy layer
(Phases 0–6) and the three status clocks are in `SKILL.md` and `peasant-comms.md`; this file is the
**social** layer: how agents present state, talk, share serialized resources, and how the Threadmill
detects + recovers from deadlocks and dead-held locks.

**Invariant (the foundation of section 4):** only the **Threadmill** does cross-agent reasoning and the
irreversible acts (breaking a cycle, taking over a lock). Peasants only (a) write their own
`blocked_on`/`beacon` truthfully and (b) **flag** suspicions. One writer per irreversible act, plus
re-validation inside the safe-write.mjs write-lock against the `_safe` tip (no fetch, no reset) right
before committing →
deterministic and corruption-safe even though every reader may see slightly-stale committed state.

---

## Two tiers — where state lives

The safe is two tiers, split by the cost of a write:

**Beat tier — local, off-git, minute-grade.** Lives in `local_beats_dir` (`field.yml
multi_agent.local_beats_dir`, default `/tmp/claude/safe/<repo-slug>/`):

- `<id>.jsonl` — append-only, one line per beat, written by the agent's OWN loop at step
  boundaries targeting ≤60s (detached `while sleep` touchers stay forbidden — they mask hangs).
  Line schema in `field-yml-schema.md` → Beat tier.
- `threadmill.jsonl` — the Threadmill's own beats, appended on every wakeup/pass.
- `inbox-<id>.md` — the Threadmill→Peasant fast lane (see Messaging below).

Ephemeral by design: it dies with the machine — a dead machine means everything on it is dead
anyway. Durability lives in the git tier. Beat-tier content is **never committed**.

**Git tier — `.safe/` on the run's coordination branch, committable, durable across sessions;
transferable to another machine only with the `safe.push` mirror ON (*Where the safe lives*).** **Material transitions
ONLY** — status changes, milestone done, blocked/unblocked, PR opened/merged, lock ops,
resume-block changes, threads, escalations, `run.json` — plus a slow **safety fold every ≥10 min**
(`multi_agent.safety_fold`) while working, keeping the cross-machine view — which exists only with
the `safe.push` mirror ON (*Where the safe lives*) — ≤10 min stale.

The same split governs a **confer** (a cross-model design discussion, `confer-protocol.md`): its
rapid turns — possibly 20+ — live entirely in the beat tier (`local_beats_dir/confer/`); only the
distilled **outcome** folds to `.safe/confer/`, as ONE commit. Routing per-turn chatter through
the git tier would be exactly the per-minute record-branch commit spam this rule forbids.

**This replaces the old "publish a beacon every ~60s" rule.** Field-proven: minute-cadence folds
are record-branch spam — fatal where the safe rides an API that commits every write — and they
buy nothing the beat tier doesn't provide cheaper. The liveness clocks re-base accordingly:
same-machine = beat-file tail/mtime **plus branch-commit recency — both clocks, never the beat
alone** (`peasant-comms.md` → R4's commit conjunct); cross-machine = branch commits + safety folds + material
transitions — and cross-machine exists **only with the `safe.push` mirror ON**; with it off there is
no remote view to be stale (full clock semantics: `peasant-comms.md`; the knob: *Where the safe
lives*).

---

## What the safe is

```
<repo>/
  .safe/                                  # committed on the coordination branch (see below)
    README.md                             # protocol summary, links to this skill
    checklist.md                          # roadmap progress (edits via safe-write)
    run.json                              # run metadata, single writer = the Threadmill (see Run metadata)
    field-defaults.yml                    # optional: push/promote/notif defaults for all peasants
    agents/
      m1-<slug>.json                      # one file per agent, sole writer = that agent
      m2-<slug>.json
    approvals/
      m1-<slug>.json                      # human ready-to-build approvals, one per milestone; only when
                                          #   workflow.ready_gate is non-empty (see Ready-to-build gate)
    threads/
      <ts>-<from>-asks-<to>-<topic>.md    # one file per conversation, sole writer = opener (replies = exception)
    backlog/
      <ts>-<slug>.md                      # discovered-but-out-of-scope tickets (see remediation.md)
    confer/
      <confer-id>.md                      # cross-model discussion OUTCOMEs only (threadmill-confer; confer-protocol.md)
    broadcast-save/
      <ts>-broadcast-save.json            # going-down fan record: targets + acks + unacked (see Broadcast-save)
    locks/
      migration.lock.json                 # held by one agent at a time
      <other-resource>.lock.json
    human-escalations/
      <ts>-<from>-<topic>.md              # user-visible; created when no agent can help
```

### Where the safe lives — ONE branch model

Three separate answers, in this order — the record **directory**, the **coordination branch** the
git tier is committed on, and the **base branch** that branch is forked from (and mirrored to).
None of them is "the repository's default branch" by rule, and none of them is guessed:

1. **Directory** — `.safe/` by default; `safe.dir` declares it. Ask
   `safe-resolve.mjs --print dir` (Legacy migration, below).
2. **Coordination branch** — the local branch the `_safe` worktree is checked out on and every
   git-tier commit lands on. The NAME is a knob, never a constant: `safe-resolve.mjs --branch`
   (CLI) → `SAFE_BRANCH` (env) → `safe.branch` in `field.yml` → the `safe` default — decision
   1601's ladder, spelled out in `field-yml-schema.md` → `safe:` and answered by
   `safe-resolve.mjs --print branch`. Created once per repo, **forked off the base branch** so
   blobs and lock fences carry over (`git worktree add -B "$SAFE_BRANCH" <wtpath> <base>`), and
   reused on later runs (`git worktree add <wtpath> "$SAFE_BRANCH"`).
3. **Base branch** — `SAFE_BASE` (env) → `run.json.base_branch`, recorded at bootstrap →
   **refuse**. `safe-write.mjs` dies rather than guess one, and dies again when the two disagree,
   because a wrong base lands the record on the wrong branch. It is *often* the repo's default
   branch (`git symbolic-ref refs/remotes/<remote>/HEAD`) but is **never assumed to be**: decision
   1503 made a pushed run branch the base for an entire 16-milestone run, and this repo has now
   done that twice.

**The never-pushed local `safe` branch is the DEFAULT, not the invariant.** With `safe.push: false`
(the default) nothing is ever pushed: the record is durable across sessions through local git and
visible only on this machine — decisions 0101-B/0102-A's model, and the right answer for a
single-machine, single-repo run with no remote mirror. With `safe.push: true` every successful local
commit is **mirrored by plain push to `<remote>/<base_branch>`** — the coordination branch's HEAD
pushed onto the base ref (`git push <remote> HEAD:<base>`), never `--force`, never rewriting remote
history; that refspec is why a mirrored record appears on the run branch's remote counterpart and on
no `safe` ref at all. **Multi-machine runs REQUIRE `true`**: with the mirror off, cross-machine liveness
clocks do not exist at all, they are not merely stale. The branch NAME is not universal either — a
repo carrying `safe/<slug>-planning` refs (the convention `/t-pp` itself creates) can never hold
`refs/heads/safe`, because git will not keep a ref that is both a file and a directory (PR #41), so
the knob must move (`SAFE_BRANCH=safe-record`, or `safe.branch`). Prose that hardcodes `-B safe`, or
that says the safe "lives on the default branch", is wrong for those repos and for every run whose
base is a run branch.

The canonical statement of this model is `docs/rfcs/2026-07-11-safe-push-design.md` → "Canonical
branch model" (decision 1304). The reasoning is already done and is **not re-derived here**:
`docs/rfcs/2026-07-11-safe-architecture-assessment.md` — **§7.2's remediation story** (§5.2: both
historical models become the OFF/ON positions of one knob, forked from `run.json.base_branch`, "not
necessarily the repository default"; and §4.3, which resolves the spec's own "local-only"
parenthetical as a description of the 0101/0102 *contract* rather than of the code) — with the
contradiction this section settles (four live documents, three models, the code a fourth) catalogued
in §3.2, whose §7 recommendation 3 is the rule this section exists to satisfy: **state the branch
model once, and defer to it everywhere else.**

**Reading it — resolve a ref, never assume a branch.** `safe-write.mjs`'s read modes take the
freshest ref that actually carries a record: the `_safe` worktree's own HEAD and `<remote>/<base>`
(the remote first when it is at least as fresh — and a read *fetches* at all only when the mirror is
on), then the coordination branch, then the base branch. The ref that answered is announced on
stderr, and when the branch was NAMED (env or declaration) and did not carry the read, that fallback
is named too (decision 1604). One gap recorded rather than hidden: a named coordination branch that
exists can still lose to `<remote>/<base>` and serve **divergent** record content, not merely an
older copy — `backlog/20260910-0120-coordination-branch-fallback-serves-divergent-content.md`.

Every agent has read-only awareness of the whole safe and write access only to its own files plus
shared locks (acquired/released through the helper). The `_safe` worktree — always on the
coordination branch — lets agents read the latest safe state without disturbing their own branch.

**Legacy migration (`.agents-hub/` / `.ledger/` → `.safe/`) — the rule is scoped by INTENT, not
blanket.** Older runs used `.agents-hub/`, then `.ledger/`, for this same directory. `.safe/` is the
only directory the toolchain ever **writes**; a legacy dir is a migration source. What a bin may do
with one depends on what it is there to do:

- **`write` / `start`** — a legacy-only record (a legacy dir and no `.safe/`) is a **hard error**.
  The bin refuses, resolves nothing, and prints the one-command migrate hint verbatim:
  `node ~/.claude/skills/threadmill/bin/safe-write.mjs --migrate-legacy` — a `git mv` under the
  write-lock, so blobs and lock fences survive, migrating whichever legacy dir exists straight to
  `.safe/`. Nothing starts a run or stages a commit into a dead record.
- **`read`** — read-only diagnostics MAY resolve a legacy dir, and must do it **loudly**: name the
  dir that was resolved on stderr. Silence is the defect here, never the read itself. Five bins
  depend on reading both today — `safe-ownership.mjs`, `safe-table.mjs`, `scr-audit.mjs`,
  `safe-beat.mjs` and `panel-metrics.mjs` — so do not "fix" them into hard errors: a blanket gate
  breaks working diagnostics on every repo that has not migrated yet. A bin that reads legacy
  *silently* is a defect against this rule, and the fix is the announcement, not the refusal.
- **`migrate`** — the escape hatch: it reads the legacy dir precisely because it is about to rename
  it, and it says nothing about it.

More than one record dir present is a corrupted half-migration: a **hard error at every intent
except `migrate`** unless a declaration selects one. Never guess which is live; escalate to the user.

**Ask, never probe.** One resolver answers all of this —
`node ~/.claude/skills/threadmill/bin/safe-resolve.mjs --intent write|start|read|migrate --print dir`
(exit 0 resolved · 2 usage · 3 no record found at all · 4 the intent refuses this state). It reads
the repo's declaration (`safe.dir` / `safe.branch` in `field.yml`) beneath the CLI and env tiers and
above the filesystem probe, so the answer is a repo-level fact rather than a property of whichever
tree the agent is standing in. **A declaration is not an assertion:** `safe.dir: .safe` in a repo
where only `.ledger/` exists is a conflict, not a fallback — a hard error at `write`/`start`, a loud
resolution at `read`, the rename target at `migrate`. The declaration removes the guess; it does not
create the directory.

---

## Run metadata (run.json)

**One safe = one run.** `.safe/run.json` is the run's identity card on the coordination branch —
**single writer: the Threadmill.** Shape (schema-level field docs in `field-yml-schema.md` → run.json):

```json
{ "schema_version": 1, "run_id": "<date-slug>", "title": "…", "created": "…", "updated": "…",
  "status": "running|winding-down|complete", "launch_mode": "auto|manual",
  "remote": "origin", "base_branch": "main", "worktrees_root": "../<project>-worktrees",
  "handoff": "docs/handoffs/<date>-<slug>.md", "plan_source": "<dir>",
  "waves": { "current": 2, "total": 3, "members": {"1": ["m1"]}, "launched": {"m1": "<utc>"} },
  "threadmill": { "session_label": "…", "last_monitor_pass": "<utc>", "takeover_at": null, "predecessor": null } }
```

- **Lifecycle.** Created at wave 0, in the same ritual step that creates the run handoff. `updated`
  and `threadmill.last_monitor_pass` are folded on material transitions plus the `safety_fold` cadence —
  NOT every minute (the minute-grade Threadmill liveness clock is `threadmill.jsonl` in the beat tier).
  Deleted by the end-of-run ritual (below). `waves.members` is a **cache** — the agents' `depends_on`
  DAG is the truth.
- **Threadmill deadness.** The Threadmill is presumed dead when the committed `last_monitor_pass` (and
  `takeover_at`) are older than **`T_threadmill_dead`** (default 15m,
  `field.yml multi_agent.timeouts.T_threadmill_dead`). Cross-machine observers judge by `run.json`;
  same-machine observers judge by `threadmill.jsonl` tail age.
- **Writing (`--run` mode).** `safe-write.mjs --run` folds the local mirror
  `.threadmill-run.local.json` (env `RUN_FILE`) into `run.json`. Requires `AGENT_ID=threadmill`; refuses
  when the committed `threadmill.session_label` is not yours — unless you are performing the CAS
  takeover below.
- **CAS takeover (`--run --takeover --predecessor <label>`).** A compare-and-swap: after the
  helper's in-lock catch-up (a fetch + fast-forward **only with the `safe.push` mirror ON** — with
  it off there is no remote to catch up to, and the local record is already the freshest state) it
  DIES if the committed `session_label != <predecessor>` OR if the
  committed `last_monitor_pass`/`takeover_at` is fresher than `T_threadmill_dead` (override: `--force`
  plus explicit user confirmation). Deadness is re-validated inside the write-lock, so two
  concurrent resumers cannot both become Threadmill.
- **Takeover is the act of becoming Threadmill, not a command feature.** ANY Threadmill session adopting
  an in-flight run — via `/threadmill-resume`, the cold-boot "continue" path, or any other route —
  performs this CAS write as its **FIRST git-safe write**. Command or no command, no exceptions.
- **Reconstruction.** `run.json` absent but `agents/*.json` exist (a pre-run.json safe) → the
  Threadmill reconstructs it once from the newest handoff + the agent files, asking the user only for
  `launch_mode`.

---

## Ready-to-build gate — `approvals/` (opt-in human approval before code)

Active for a member when **`field.yml workflow.ready_gate` is non-empty OR its agent file carries
a stamped `approval` block** (a `--ready-gate` bootstrap stamps it even while the knob stays `[]`
— `field-yml-schema.md` → Approvals record); neither ⇒ every rule in this section is inert and the
protocol reads exactly as today (DAG-only starts). Record shape,
filename, `spec_sha` semantics, the `escalated` union, and the derived `ready|stale|pending` status
are frozen in `field-yml-schema.md` → Approvals record — this section never restates them, it wires
them into the protocol.

**Granting is human-only.** An approval lands in `<SAFE>/approvals/<id>-<slug>.json` only when the
human runs the one-liner the Threadmill prints, or the Threadmill relays an approval the human
explicitly gave (decision 0501). The one-liner is a normal staged safe write — the Threadmill fills
in every placeholder (id, slug, tier, the spec's **current** sha256) so the human pastes it verbatim:

```sh
AGENT_ID=user node ~/.claude/skills/threadmill/bin/safe-write.mjs \
  --stage "<SAFE>/approvals/<id>-<slug>.json" \
  --edit-cmd "<node one-liner writing/merging the tier's approval entry — shape: field-yml-schema.md → Approvals record>" \
  --message "approve <id> <tier> @ <spec-sha256, first 12>"
```

**Agents never self-approve and never de-escalate:** the AI may add a tier to `escalated` on
explicit human instruction, but never removes one and never writes an approval entry itself.

**One rule at every check.** Every check evaluates the **effective-required set** as defined in
`field-yml-schema.md` → Approvals record — the SAME set at bootstrap, boot, fold and wave gate.
The check runs at:

- **Bootstrap** — `bootstrap-agents.mjs` stamps `approval` into the seeded agent files and prints
  one `UNAPPROVED <id>` line per milestone whose record is missing, tier-incomplete, or sha-stale
  (warns, never refuses to seed).
- **Wave launch** — the Threadmill launches (or prints paste-blocks for) approved members only
  (`launch-modes.md` → wave runbook).
- **Peasant boot** — step 8 of the boot ritual below, on a freshly-read record (step 4's rule: read
  through `_safe`; fetch first only with the mirror ON or from another clone).
- **Every material transition** — the ≥10-min safety fold and the PR gate re-run the same check.
  **A mid-flight spec edit stops the Peasant at its NEXT material transition, not instantly.**

**Unmet ⇒ stop, don't guess.** A failed check sets `status: waiting_for_human` +
`blocked_on: {type: "human", ref: "approval:<id>"}` (+ `blocked_since`, same commit); re-check on
the beat cadence — the approval landing flips the record `ready` and the Peasant proceeds without
being told.

**Fail-closed.** When `workflow.ready_gate` is non-empty, an agent file lacking `approval` metadata
counts as UNMET approval — stale paste-blocks, hand-written agent files, and pre-gate seeds cannot
slip past the gate.

---

## Phase 0 — Boot ritual (every session: fresh start, restart, or resume)

This is the ONE boot ritual — the resume steps are folded in; there is no separate resume ritual.
Every step is cheap and idempotent. Before any feature work or any response to the user:

1. **Tooling preflight.** Bin tools are invoked from the skill install path
   (`~/.claude/skills/threadmill/bin/…`) — **NEVER assume they exist in the project repo** (the
   field-proven root cause of silent telemetry loss). Run a no-op `safe-write.mjs` check and
   append one test beat to `local_beats_dir/<id>.jsonl`. Tools unavailable → degrade to
   material-only git cadence and escalate; **never emulate the minute cadence with commits on the
   coordination branch (git or API).**
   1a. **Global self-install check (consented, ask once).** `node ~/.claude/skills/threadmill/bin/claude-md.mjs --check ~/.claude/CLAUDE.md`. Exit 0 (the `THREADMILL-META` block — or a legacy `TRAKTOR-META` block — is present) or the output reports `declined` → do nothing, move on. Exit 3 and *not* declined → **ask the user once, in their language**, whether to add threadmill's meta-instruction to the top of their global `~/.claude/CLAUDE.md` (so every session routes build/dev work through threadmill). On **yes**: `claude-md.mjs --install ~/.claude/CLAUDE.md`. On **no**: `claude-md.mjs --decline ~/.claude/CLAUDE.md` (records the sentinel so we never re-ask) and give the in-character nudge + `/threadmill-uninstall` pointer (SKILL.md "Self-install"). This is the ONE permitted `~/home` write (Hard rules); it is idempotent and consented. Cheap — skip silently once present/declined.
2. **Confirm identity.** From your launch brief or `.agent-session.md` in your worktree —
   `agent-id` must match `.safe/agents/<id>-*.json`. The two disagree → stop and ask. Neither
   exists → you weren't started under this protocol; stop and ask.
   2b. **Read the run handoff** (`docs/handoffs/<date>-<slug>.md` — written with the record, so it
   is on the coordination branch; read it through `_safe`, per step 4; full contract in
   `references/handoffs.md`). It is the resume
   contract: STATUS, decisions already locked, next step. Read it before acting, *especially* if
   this session is a restart/takeover. **Threadmill only:** you are its single writer — update it via
   `safe-write.mjs` on every material transition. While sweeping, flag any handoff describing
   verifiably-finished work as a cleanup proposal to the user (never delete silently).
3. **Duplicate guard + epoch claim.** Is another session already live as you? Your own beat tail
   fresher than 2×`status_cadence`, OR `progress_counter` advanced past your brief's value →
   **Manual:** ask the user ONE question ("another session looks live as <id> — is it still
   running, or did you just restart it?"); **Auto:** hard stop — the Threadmill must have `TaskStop`ped
   the old handle before dispatching you. Clear → claim the identity with the **in-lock epoch CAS**:
   bump the top-level `epoch` in `agents/<id>.json` (the helper refuses if it moved past your
   brief's value) and rewrite `.agent-session.md` with the new epoch. From here, every git fold
   compares your epoch against the committed one; mismatch → stop and escalate instead of
   committing (the zombie fence — see `field-yml-schema.md`).
4. **Refresh the safe view — read it through `_safe`, never through your own branch — then load
   compact state.** Other agents publish their status by committing `agents/<id>.json` on the
   **coordination branch** (*Where the safe lives*). Same machine, same clone: the `_safe`
   worktree's HEAD already carries every writer's commit the moment it lands, so read it directly —
   there is nothing to fetch and nothing to reset. **Fetch first only when the record can arrive
   from somewhere else** — the `safe.push` mirror is ON, or you are reading from a second
   clone/machine/CI — and then read the fetched ref. **Never `reset --hard` the `_safe` worktree:**
   with the mirror off its local-only commits ARE the record, and resetting it to `<remote>/<base>`
   throws the run's history away.
   ```sh
   ls ../<project>-worktrees/_safe/.safe/agents/              # local-first: already current
   git fetch <remote> <base>                                  # mirror ON / another clone only
   git show <remote>/<base>:.safe/agents/<id>.json            # …then read the fetched ref
   ```
   You do NOT switch your own branch.
   - **NEVER read another agent's status from your own working tree / feature branch.** Your branch
     forked off an old `<base>` and carries the *seed* (`status: idle`, `phase: booting`) — reading it
     reports everyone as un-started even when they're `done`. This is the #1 status-reporting bug.
   - **With the mirror ON, if `fetch` fails (auth / offline):** do NOT silently fall back to stale local state and present it
     as current. Read from the freshest ref you *do* have (`<remote>/<base>` via
     `git show <remote>/<base>:.safe/agents/<id>.json`, or the `_safe` worktree) and **state the
     staleness explicitly** ("read from local `<remote>/<base>` @ <sha>, fetch failed — may be N min
     behind"). Ask the human to run `! git fetch <remote> <base>` in-session if a fresh read matters.

   Then load YOUR compact state: your `resume` block (`agents/<id>.json`), your `checklist.md`
   section, `.agent-session.md`, `git log -5 <branch>`, `git status`. **Git is truth; `resume` is a
   hint** — commits on your branch newer than `resume.updated` mean `next_step` is stale; re-derive
   it from the commits.
5. **Dirty worktree → salvage, never discard.** `git status` dirty → review the diff, then either
   WIP-commit (`wip: salvaged from dead session — <what>`) or stash with a note. NEVER discard a
   predecessor's uncommitted work.
6. **Re-validate held locks.** For every entry in `resume.locks_held` (**the fence source whenever
   `.agent-session.md` is absent**), run `--check-lock <name> --fence <n>`. `LOST` → no DDL,
   escalate (see Migration lock step 3). Held nothing → skip.
7. **Triage incoming — local inbox first, then git threads.** Read `local_beats_dir/inbox-<id>.md`
   and ack consumed lines (`ack: <line-hash>` in your beat file). Then the git pass: threads where
   `addressed_to: <your-id>` AND `status: open` → respond; `addressed_to: broadcast` AND open AND
   not yours → decide if in scope (your `owns`/`scope`); threads you opened with no reply >10 min →
   escalation ladder. A member's git pass stays inside its run: a thread opened by no current member,
   the orchestrator or `user` is counted on the INBOX line, never listed (*Forking off a run branch* →
   the triage rule). A takeover, deadlock break, or fleet-wide fix may have happened while you
   were dead — the inbox knows before you do.
8. **Start the beat loop, check the gate, go.** Beat **explicitly via `safe-beat.mjs` at every step
   boundary** — including the boundaries that run no command — targeting ≤60s; `safe-run.mjs`
   additionally beats around the commands it wraps, which is not a liveness strategy on its own
   (`peasant-comms.md` → clock 1's dispatch-mode rule). Every beat also (a) polls your local inbox and (b) checks
   `threadmill.jsonl` age — older than `T_threadmill_dead` → append `attention: "THREADMILL-STALE"`,
   `PushNotification` the user, and write a `human-escalations/` entry (a stale Threadmill must be
   visible without being asked). Before feature work, check your **`depends_on` gate**: re-read
   (per step 4 — through `_safe`, fetched first only with the mirror ON) the `agents/<id>.json` of every id you depend on; start **only** when
   *all* are `status: done`. Gate unmet → set `status: waiting_for_agent`, open/keep a thread to
   the laggard, and **re-check the gate on your beat cadence** — don't block-and-forget. Each
   re-check reports the live gate ("m1 done ✅, m2 still working ⏳ — waiting"); never report a
   dependency's status without a fresh read of the record in the same turn (and, with the mirror ON,
   a fetch in that same turn).
   **Ready-to-build re-check (when `workflow.ready_gate` is non-empty OR your agent file carries
   an `approval` block; on a fresh read per step 4):** read the stamped `approval` block in your own
   `agents/<id>.json` — **knob non-empty + no block = UNMET, fail-closed** — then read your
   milestone doc at `approval.spec_path` (including its `cites:`) **before first code**, recompute
   its sha256, and require every effective-required tier (`field-yml-schema.md` → Approvals
   record) to hold a matching-sha entry in
   `<SAFE>/approvals/<id>-<slug>.json`. Unmet or stale → set `status: waiting_for_human` +
   `blocked_on: {type: "human", ref: "approval:<id>"}` (+ `blocked_since`, same commit) and
   re-check on your beat cadence like the `depends_on` gate. The same re-check re-runs at every
   **material transition** — the ≥10-min safety fold and the PR gate — so a mid-flight spec edit
   stops you at your NEXT material transition, not instantly (see Ready-to-build gate above).
   Fold material changes via
   `bin/safe-write.mjs`, then continue from `resume.next_step` / your checklist section. When you
   need help, jump to "Asking another agent."

---

## Thread file format (`threads/<ts>-<from>-asks-<to>-<topic>.md`)

`<ts>` = `YYYY-MM-DD-HHMM` UTC (stable across rebases — don't rename); `<from>` = your id; `<to>` =
target id or `broadcast`; `<topic>` = 1–4 kebab words.

```markdown
---
id: 2026-06-05-1430-m3-asks-m2-event-bus
opened_by: m3
addressed_to: m2
status: open                # open | resolved | abandoned | escalated
created: 2026-06-05T14:30:00Z
updated: 2026-06-05T14:30:00Z
tags: [event-bus, integration]
---

## m3 @ 2026-06-05T14:30Z

<question — Polish for user-facing context; English for pure code/architecture talk>
```

**Replying (the one exception to "write only files you own"):** you may **append** to a thread you're
addressed in (or self-claim a broadcast). Append `## <your-id> @ <utc-iso>` + message. As a replier
you may bump `updated`, set `status: resolved` if your answer is definitive (the opener can re-open),
or — if not your scope — keep `status: open`, add `redirected_to: <other-id>`, and start with "Not my
scope — try @<other-id> because …". Don't edit prior messages or rewrite frontmatter beyond that.

**Statuses:** `open` (needs action) · `resolved` (answered, skip when scanning) · `abandoned`
(opener gave up) · `escalated` (moved to `human-escalations/`).

---

## Messaging — one-liners + read cadence

Two lanes, picked by durability need.

**Lane 1 — git threads (durable, cross-machine, Peasant↔Peasant).** One-liners in `safe-write.mjs`;
each is one atomic commit:

- **`--send <to> --topic <kebab 1–4 words> --message "<text>"`** (or `-` to read the body from
  stdin). `<to>` ∈ agent ids ∪ {`broadcast`, `threadmill`}. **`user` is a sender, not an addressee** —
  the user's lane back is `human-escalations/` + the status table. Sender = `AGENT_ID` (fallback:
  the `agent-id:` line of `.agent-session.md`). An existing OPEN thread on the same topic → the
  message is appended there, no duplicate thread.
  - **`--block`** — the same commit sets the sender's `status`/`blocked_on`/`blocked_since` (the
    same-commit rule, now enforced structurally). It **dies when the sender holds any lock** —
    "never block on a thread while holding a lock" is structural, not advice. Senders without an
    agent file (`user`, `threadmill`): the agent-file mutation is skipped, and `--block` dies.
- **`--reply <thread-id> --message … [--resolve | --redirect <id> | --reopen]`** — append-only,
  bumps `updated`. Permission set: the opener, the addressee, the `redirected_to` id, a broadcast
  self-claim, or `threadmill` (the deadlock-break allowance); anyone else → die. The opener replying
  with `--resolve` clears its own `open_threads`/`blocked_on`/`blocked_since` in the same commit.
- **`--inbox [<id>] [--json]`** — read-only, lock-free, worktree-free (reads via `git show`): open
  threads addressed to me (+ redirected to me), open broadcasts, and my own threads awaiting a
  reply >10 min — for a member of the current run, only those opened inside it (*Forking off a run
  branch* → the triage rule).

**Lane 2 — local fast lane (same machine, minute-grade, off-git).**

- **Threadmill→Peasant:** the Threadmill writes lines into `local_beats_dir/inbox-<id>.md`; the Peasant
  polls it at EVERY beat (≤60s) and acks each consumed line with `ack: <line-hash>` in its
  `<id>.jsonl`.
- **Peasant→Threadmill:** the beat `attention` field — the Threadmill's watcher greps it and wakes
  immediately.
- Human matters never ride the fast lane: anything for the user → `human-escalations/`.

**User→Peasant is direct:** `AGENT_ID=user node ~/.claude/skills/threadmill/bin/safe-write.mjs
--send m3 --topic … --message …` from any session; Peasants treat `from: user` threads as
top-of-triage. `--on-behalf-of user` survives as optional provenance when the Threadmill relays for
the user. In Manual mode, typing in the Peasant's own terminal stays the zero-latency path.

**Read cadence (the contract):** local inbox — every beat, ≤60s, ack required; git threads —
scanned at every material fold AND at least every ~5 min (slow scan); SLA: same-machine ≤ ~1 min,
cross-machine ≤ ~5 min (urgent cross-machine: the Threadmill relays into local inboxes).

---

## Broadcast-save — fanning the save signal when the orchestrator goes down

When the Threadmill is going down (context full / usage limit) it must shed its OWN context, but a
live Peasant mid-step holds unsaved context too. **Broadcast-save** is the one-shot fan that tells
every live Peasant to run its own save (`/threadmill-scr`) before the orchestrator clears — so a
restart re-enters everyone cheaply and losslessly, not just the Threadmill. It reuses the **three
existing transports** (no new mechanism): the local fast lane, the file-watcher attention wake, and
the durable git thread.

### The wire (`safe-write.mjs --broadcast-save`)

The Threadmill (`AGENT_ID=threadmill`, the single broadcaster — same discipline as `--run`) runs one
command:

```sh
AGENT_ID=threadmill node ~/.claude/skills/threadmill/bin/safe-write.mjs --broadcast-save \
  [--targets "m1,m2,…"] [--liveness-min <m>] [--message "<text>"|-]
```

It does, in ONE write-lock/commit:

1. **Enumerate the live Peasants (decision 0403, *beat-fresh-and-not-terminal*).** A target is live
   iff **(a)** its `status` is non-terminal (not `done`/`merged`/`abandoned`/`idle`), **(b)** it is
   **beat-fresh** — the newest of its `<id>.jsonl` last-line `ts` and the file mtime is under
   `T_liveness` (`--liveness-min`, default 10 min), and **(c)** it **has a beat file at all**. The
   beat-file requirement is the structural exclusion of **ephemeral in-session subagents** — they
   never beat, so they're never targeted (their work returns through the parent's commits). The
   orchestrator (`threadmill`) and `user` are never targets. `--targets` overrides enumeration but the
   same non-terminal + beat-file filter still applies.
2. **Fan over all three transports (decision 0402, *fast-lane-plus-attention*), per target:**
   - **Durable git thread (the mirror).** One open thread per target —
     `threads/<ts>-threadmill-asks-<id>-save.md`, topic `save` — carrying the exact `/threadmill-scr`
     command. This is `apiCompact`'s single-id `sendThread` **generalized to N ids**, all opened in
     the one commit. It is the durable record: a Peasant that *restarts mid-broadcast* still finds
     the signal in the safe. Re-running appends to the open thread (no fork) — idempotent.
   - **Local fast lane.** One line appended to `local_beats_dir/inbox-<id>.md` in the shape the
     Peasant already polls + acks: `- <cmd> (hash: <h>)`. Picked up every beat (≤60s).
   - **Attention / file-watcher wake.** The inbox write is what the Threadmill's beat-dir file
     watcher (and the Peasant's per-beat inbox poll) trips for ≤60s pickup. No extra write — reusing
     the same `attention`/watcher path that wakes a Peasant for any inbox line.
   The fast lane is **best-effort** (off-git, same-machine); the git thread is the durable mirror, so
   a beat-dir write failure never fails the broadcast.
3. **Write the durable broadcast record (decision 0404).**
   `broadcast-save/<ts>-broadcast-save.json` — `{ id, opened_by: threadmill, created, liveness_min,
   status: "fanned", command: "/threadmill-scr", targets: [{id, thread, inbox_hash, fast_lane,
   acked, ack_at}], skipped: [...], unacked: [<all target ids>] }`. It is the record the
   bounded-block wait reads and updates.

Output: `BROADCAST-SAVE <record-id> targets=<id,…>` (plus the skipped reasons). No live Peasant → a
validated **no-op** (commits nothing, exit 0) — the orchestrator clears immediately; there is no one
to wait for.

### The Peasant receive → run-`/threadmill-scr` → ack contract

A Peasant that finds a broadcast-save signal — a `save` thread `addressed_to` it, **or** an
`inbox-<id>.md` line carrying the `/threadmill-scr` command (whichever it sees first) — at its next
**clean step boundary**:

1. Runs **`/threadmill-scr`** (the save → `/clear` → resume move; see `threadmill-save`), writing its
   resume-ready handoff to the safe in exactly the shape `/threadmill-resume` consumes.
2. **Acks both lanes** so the orchestrator's wait sees it saved: ack the fast-lane line with
   `safe-beat.mjs <id> "<step>" --ack <hash>` (records `ack: <hash>` in its `<id>.jsonl`), **and**
   `--reply <save-thread> --message "saved — handoff written" --resolve` on the durable thread. The
   thread `resolved` is the durable ack; the beat `ack` is the fast same-machine signal.

Acking before `/clear` is fine — the ack is a beat/thread write, not part of the context being shed.

### Bounded-block wait + no-ack fallback (caller side: decisions 0401 + 0404)

The wire **fans and records**; the **wait loop belongs to the caller** (the going-down instruction,
SKILL.md). After `--broadcast-save` returns the record id and target set, the orchestrator:

- **Bounded-block (0401):** polls acks for **one beat window (~60–90s)** — a target is acked when its
  `save` thread is `resolved` (durable) or its beat carries `ack: <its inbox_hash>` (fast). It does
  **NOT** block unbounded: an orchestrator going down because it is already constrained cannot afford
  a wedged Peasant hanging it forever.
- **On timeout (0404, *record-and-flag-for-resume*):** it updates the broadcast record
  (`status: "timed-out"`, `unacked: [<still-unacked ids>]`, flipping each acked target's
  `acked:true`) and writes a `human-escalations/<ts>-broadcast-save-unacked.md` so the miss is
  visible — then **clears regardless**. It never silently loses context and never hangs.
- **Resume re-issue:** on the next `/threadmill-resume`, the resumed Threadmill reads the newest
  `broadcast-save/*.json` with a non-empty `unacked` set and **re-runs `--broadcast-save --targets
  <unacked>`** for those Peasants (or resumes them from their last durable state). Re-running is
  idempotent — it appends to the still-open `save` threads — so a re-issue never duplicates work.

### Cross-area wiring (who calls this)

- **SKILL.md (f5)** owns the going-down INSTRUCTION: it invokes `--broadcast-save`, runs the
  bounded-block ack-poll, and on timeout records the unacked set + escalates (the loop above).
- **The panel fleet baton (f2)** owns the UI trigger that fires the broadcast for the whole fleet at
  once — the multi-id analogue of the per-agent `/api/compact` button.
- **`/threadmill-resume`** re-issues `--broadcast-save --targets <unacked>` from the newest record.

---

## Asking another agent

**You know who:** read their `agents/<id>.json` (alive, topic in scope), then one line:
`node ~/.claude/skills/threadmill/bin/safe-write.mjs --send <them> --topic <topic> --message
"<question>"`. Add `--block` ONLY if you genuinely cannot continue — it atomically appends the
thread to your `open_threads` and sets `status: waiting_for_agent`,
`blocked_on: {type:"agent", ref:"<thread-id>"}`, **and `blocked_since: <utc-now>`** in the same
commit (and refuses while you hold any lock — release first, ask, re-acquire). Continue other
unrelated work; don't busy-wait — your beat-cadence inbox poll picks up the reply.

**You don't know who → broadcast:** `--send broadcast --topic …`; with `--block` your status
becomes `broadcasting_help`. If nobody self-claims within ~10 min, escalate.

**Answering:** `--reply <thread-id> --message … --resolve` when your answer is definitive (the
opener can `--reopen`), or `--redirect <other-id>` starting with "Not my scope — try @<other-id>
because …".

**Closing your own thread:** `--reply <thread-id> --message "<wrap-up>" --resolve` — as the opener
this also removes it from your `open_threads`, clears `blocked_on`/`blocked_since` if they referred
to it, and sets your `status` back to `working`. One commit, helper-driven.

**Escalation ladder:** targeted ask → ~10 min → re-broadcast (the opener may amend their own thread's
`addressed_to`) → ~10 min or all "Not my scope" → create `human-escalations/<ts>-<you>-<topic>.md`
(`agent`, `thread_ref`, `attempted_helpers`, `# Problem` / `# What I tried` / `# What I need`), set
the thread `escalated`, set your status `waiting_for_human` + `blocked_on:{type:"human",...}`. Don't
poll the user; record the resolution in the file even if the answer comes via chat.

---

## Writing to the safe — `bin/safe-write.mjs`

All safe writes go through this helper (run it with `node ~/.claude/skills/threadmill/bin/safe-write.mjs …`
— the skill install path, never assumed in the project repo; it ships as a portable Node script so
it works on macOS, Linux, and Windows). **Local-first:** the commit lands on the coordination branch
inside `_safe` and IS the truth the moment it lands; the network is touched only by the optional
mirror, strictly afterwards. The only race in the design is two agents writing the record at the
same millisecond; the helper closes it. It: acquires a **cross-OS write-lock** (an atomic `mkdir` of
`.safe/.write-lock`, with a stale-lock TTL and exit/signal cleanup so a failure mid-section can't
orphan it — no `flock` dependency); runs your edits in `_safe`; `git add` only the paths you touched
(never `-A`); commits with the Claude co-author trailer; then releases the lock. It does **not** open
with `fetch + reset --hard`: local-first has no remote race to reset for, and a reset would discard
local-only record commits and revert an operator's uncommitted correction (decision 1004). Instead
the local phase is all-or-nothing — whatever the helper modified and did not commit is restored from
HEAD on every exit path, while edits that were already there when it took the lock are the
operator's and are never touched.

**The mirror — `safe.push: true` only.** It runs strictly after a successful local commit and can
never un-commit, rewrite or block it: fetch; **if behind**, JSON CAS mutations (`--run`, the lock
modes, a `--send --block` agent-file edit) are **re-run with their validation against the fetched
remote HEAD** — never rebase-replayed, so a stale takeover or a double lock cannot land — while
plain content (`--stage`, `--beacon`) is rebase-replayed; then a plain push to
`<remote>/<base_branch>`, never `--force`. Up to 5 backoff attempts. **Network failures are SOFT**
(one warning, retried on the next write); local commit/lock failures stay hard. Knob, precedence and
the dashboard override: `field-yml-schema.md` → `safe:`; design:
`docs/rfcs/2026-07-11-safe-push-design.md`. Reading in `_safe` directly is
fine; **all writing must go through the helper.** Modes:
`--stage "<p1,p2>" --edit-cmd "<shell>" --message "<msg>"` (general — `<shell>` runs in `_safe` and
mutates the named paths); `--beacon` (fold the local `.agent-beacon.local.json` +
`.agent-resume.local.json` into your `agents/<id>.json`; enforces the epoch fence, refreshes holder
fields of locks you hold in the same commit); `--run [--takeover --predecessor <label>] [--force]`
(Threadmill-only: fold `.threadmill-run.local.json` into `run.json`, see Run metadata above);
`--send`/`--reply`/`--inbox` (see Messaging above);
`--broadcast-save [--targets …] [--liveness-min <m>]` (Threadmill-only: fan the going-down save
signal to N live Peasants over the three transports + write the durable record, see Broadcast-save
above); `--acquire-lock <name> --reason <text>
[--ttl <min>]`, `--release-lock <name>`, `--suspect-lock <name>`,
`--check-lock <name> [--fence <n>]` (read-only), `--reclaim-lock <name> --dead-holder <id>
[--grace <s>] [--force]` (Threadmill-only takeover, see Lock recovery below); `--migrate-legacy`. The
real implementation is in `bin/safe-write.mjs`.

---

## Migration lock (shared serialized resource)

When the project uses ONE shared database (or any globally-serialized resource), guard it:

1. **Acquire** before any DDL: `node bin/safe-write.mjs --acquire-lock migration --reason "m3 adds <table>"`.
   This writes `locks/migration.lock.json` (schema in `field-yml-schema.md`) with you as `holder`,
   `state: held`, a fresh `fence` (returned to you — **record it locally in `.agent-session.md`
   AND in `resume.locks_held`**, the fence source when the session file is gone),
   `expires = acquired + lock_ttl` (REQUIRED, never null; `--ttl`/`SAFE_LOCK_TTL_MIN` to tune),
   and your `holder_branch`/`holder_last_commit`/`holder_last_heartbeat`/`holder_beacon`. Already
   held → the helper prints the current holder plus a ready-made `--send <holder> --topic lock-eta`
   one-liner; ask for the ETA or work on something that doesn't touch migrations. While you hold
   it, your git folds refresh `holder_last_heartbeat`/`holder_beacon` automatically (`--beacon`
   updates held locks in the same commit).
2. **Write + apply** the migration locally; commit the migration file on YOUR branch (not in the safe).
3. **Before the irreversible step (DDL / `--release-lock`): re-check the fence** with
   `node ~/.claude/skills/threadmill/bin/safe-write.mjs --check-lock migration --fence <your recorded fence>`
   (read-only, lock-free; exit 0 `HELD-BY-YOU` / exit 3 `LOST`). `LOST` — live `fence` moved,
   `holder != you`, or `state != held` — means **you lost the lock** (it was taken over while you
   were unresponsive). Do NOT run DDL; roll back any local-only DDL; open a `human-escalations/`
   "I lost the migration lock (fence X→Y); migration <id> may be half-applied — needs
   reconciliation." Exit 0 → proceed.
4. **Broadcast** "schema moved" (`threads/<ts>-<you>-asks-broadcast-migration-applied.md`) so others
   pull the latest schema before their next session.
5. **Release immediately** after apply + broadcast: `node bin/safe-write.mjs --release-lock migration`.

**Rule of thumb:** hold the lock for minutes, not hours — it covers create→apply→commit only. Do schema
*thinking* before grabbing it.

---

## Deadlock detection + auto-break (4a)

### Build the wait-for graph

Nodes = live agents (`status != done/idle`). Edge **A → B** = "A waits for something B must provide."
Resolve each blocked agent's `blocked_on`:

- **`type: "agent"`** (`ref` = thread id): read the thread's `addressed_to`. A live target id → edge
  **A → target**. `broadcast` → an edge to each plausible owner (by `owns`/`scope`); no plausible
  owner → no edge (it's an escalation candidate, not a deadlock). Thread already
  `resolved`/`abandoned`/`escalated` → A's `blocked_on` is stale; ping A to refresh, no edge.
- **`type: "lock"`** (`ref` = lock name): edge **A → holder** (read live from the lock file). Holder
  dead → that's the Lock-recovery path below, not a cycle.
- **`type: "human"`** → sink (the user); never part of an agent-agent cycle; ignore for detection.
- A self-edge (A blocked on its own thread / a lock it already holds) = a degenerate 1-cycle; tell A
  to clear its own `blocked_on`.

### Detect

Iterative DFS with WHITE/GRAY/BLACK marks; a back-edge to a GRAY node = a cycle; walk the GRAY stack
to print the exact path. Advisory + idempotent (read-only) — run it on every Threadmill monitor pass
(watcher wakeups + record-read passes) and on-demand whenever any peasant transitions to
`waiting_for_agent`/`blocked_on_lock`. Catches both
shapes: mutual-thread (2-cycle A→B, B→A) and mixed thread+lock.

```bash
# Run read-only from the _safe worktree. Prints "CYCLE: a -> b -> ... -> a" or "NO_CYCLE".
detect_cycle() {
  local safe=".safe"
  # 1. For each agents/*.json with blocked_on != null, resolve ref -> target id (rules above),
  #    emit "<from> <to>" edges (jq over agent files; thread/lock lookups to resolve the ref).
  # 2. Iterative DFS over the edge set with WHITE/GRAY/BLACK colouring; a GRAY target is a
  #    back-edge => cycle. On a back-edge, walk the GRAY stack to print the cycle path.
  : # reference implementation; the Threadmill may also reason over the JSON directly.
}
```

### Deterministic victim (two observers → same victim)

The choice must be a pure function of committed data so observers never fight (the Threadmill is normally
the sole observer, but a peasant may independently *flag* a cycle):

1. **Primary — newest block wins (becomes victim):** the agent in the cycle with the **maximum
   `blocked_since`**. It "closed the loop," so unwinding it disturbs the least prior work. Note
   `blocked_since` is committed state, not an observation-time clock.
2. **Tie-break — highest `id` lexicographically.**

Both keys are functions of the cycle membership only → identical for any observer. The irreversible
act is still gated through the single Threadmill writer inside the write-lock, which re-validates
against the `_safe` tip before acting — so a stale flag can never cause a wrong break.

### Break (Threadmill-only, `deadlock_policy: auto-break`)

1. **Re-validate inside the write-lock.** Under the lock the `_safe` worktree IS the record's tip
   (`safe-write.mjs` does no fetch and no reset); re-run `detect_cycle` against it. Cycle gone (someone replied) → abort, commit nothing.
2. **Don't delete the victim's `blocked_on`** (you never edit another agent's file). Instead append a
   Threadmill message to the victim's **blocking thread** (an orchestration write, the same allowance the
   escalation ladder uses): *"Deadlock `m9 → m3 → m9`. You (m9) are the deterministically-chosen
   victim (newest block; tie-break by id). Stop waiting on this thread. Either (a) proceed with a
   reasonable default and note the assumption, (b) re-scope so you no longer need m3, or (c) re-block
   as a fresh `human` escalation — NOT on m3. Clearing your own `blocked_on` is your action."* Set the
   thread frontmatter `cycle_break: <break-id>`; `status` stays `open`.
3. The **victim**, next wake, clears its own `blocked_on`/`blocked_since`, sets `status: working`,
   proceeds. The others are untouched; the cycle unwinds once the victim answers.
4. **Always log** `human-escalations/<ts>-cycle.md` (audit) regardless of policy:

```markdown
---
type: deadlock
break_id: 2026-06-05-1500-cycle-m3-m9
observer: threadmill
created: 2026-06-05T15:00:00Z
cycle: [m9, m3]
victim: m9
victim_rule: "max blocked_since; tie-break highest id"
edges:
  - "m9 -> m3 via thread 2026-06-05-1440-m9-asks-m3-schema (blocked_since 2026-06-05T14:45Z)"
  - "m3 -> m9 via thread 2026-06-05-1442-m3-asks-m9-events (blocked_since 2026-06-05T14:42Z)"
action: auto-break        # or: escalated-to-user
---
# Deadlock
Mutual wait between m9 and m3.
# Resolution
Victim m9 told to stop waiting and proceed/re-scope. m3 left intact; cycle unwinds once m9 answers.
```

Under `deadlock_policy: escalate` (the alternative knob): steps 1 and 4 are identical, but instead of
step 2 the Threadmill fires `PushNotification` + writes the same entry with `action: escalated-to-user`
and the **proposed** (same-rule) victim, then waits. The determinism still matters — the proposal is
reproducible across Threadmill restarts.

### Prevention (peasant-facing rules)

- **Lock ordering.** Need more than one lock? Acquire in a fixed global order: **lexicographic by lock
  name.** Never hold lock B while requesting lock A < B. (Eliminates lock-only cycles.)
- **Never block on a thread while holding a lock.** If mid-migration you discover you need another
  agent's input, **release the lock first**, ask, then re-acquire. The lock covers create→apply→commit only.
- **Prefer broadcast-with-default over a hard block.** If you can proceed on a reasonable assumption,
  set `blocked_on` only if you genuinely cannot continue — a soft FYI thread (`status: working`)
  creates no wait-for edge and can't deadlock.
- **Don't cross-block the same pair.** About to open a blocking thread to B while B has an open blocking
  thread to you? Answer B's first (or ask non-blockingly).
- **Write `blocked_since` honestly** — victim selection depends on it; write it in the same commit as
  `blocked_on`.

---

## Lock recovery after a holder dies (4b)

Liveness-based takeover with a fencing token. Lock state is a three-value enum —
**`state ∈ {held, suspect, released}`** (a takeover ends in a `released` tombstone, not a fourth
state). The TTL is only a backstop, and even then nobody seizes a lock directly: "TTL expired AND
no live Threadmill" routes through `/threadmill-resume` (below).

### Detect — who, and what proves death (not slowness)

A would-be claimant that finds the lock held runs a **read-only liveness probe** before doing anything:

```bash
# probe_lock_holder <name> -> ALIVE | SUSPECT | DEAD   (read-only, from _safe)
probe_lock_holder() {
  local lock=".safe/locks/$1.lock.json"
  # ALIVE   if holder_branch committed within ~T_liveness, OR holder_beacon.expected_done_by is
  #         in the future, OR holder_beacon.quiet_until in the future (announced long migration).
  # SUSPECT if no heartbeat >= ~T_liveness AND no branch commit in that window AND beacon frozen
  #         AND expected_done_by absent-or-passed, BUT lock TTL not yet expired.
  # DEAD    if SUSPECT conditions hold AND the takeover grace deadline has passed.
}
```

Death is **never** declared on a single signal. It requires **death evidence (liveness + commit +
beacon)**, all three agreeing: (1) liveness — 3 missed (~10 min) not covered by `quiet_until`; (2)
commit — `git log -1 holder_branch` shows no movement in the window; (3) beacon — `phase`/`step`
frozen AND `expected_done_by` absent-or-passed. (Not the three *status* clocks of
`peasant-comms.md`.) A
holder doing a legitimately long migration that **announced** its ETA (`expected_done_by`/`quiet_until`)
is NOT declared dead until that time — the "a migration can take a while" guard. All three agree →
mark `state: suspect`; takeover additionally requires the **grace gate** — `now − suspect_since ≥
lock_takeover_grace` (default 5m / 300s).

Both detect; **only the Threadmill acts.** A claimant that probes SUSPECT/DEAD runs
`--suspect-lock <name>` (allowed for ANY agent; requires the lock `held` and the holder not
yourself; sets `state: suspect` + `suspect_since`/`suspect_by`; idempotent — re-validates the
holder still looks dead inside the write-lock), notifies the Threadmill (thread
`addressed_to: threadmill` or a `human-escalations`-style note), and goes to work on something else.
It NEVER seizes the lock itself.

### Safe takeover (Threadmill-only, one atomic safe-write)

`node $THREADMILL_SKILL_ROOT/bin/safe-write.mjs --reclaim-lock <name> --dead-holder <id>` does the
following, after the helper acquires the write-lock — validating against the `_safe` tip, with no
fetch and no reset (with the `safe.push` mirror ON, the mirror phase re-runs this CAS against the
fetched remote HEAD afterwards):

1. **Gate, then re-probe on the in-lock state.** The reclaim REFUSES unless `state == suspect`
   AND `now − suspect_since ≥ lock_takeover_grace` (`--grace <s>` to tune, `--force` to override
   with explicit user confirmation). Holder revived (heartbeat moved / branch committed / beacon
   advanced) or already released → ABORT, restore `state: held` (or leave released) in its own
   commit — a "false alarm, holder alive" note.
2. Still dead → rewrite the lock to a **`released` tombstone that preserves a bumped `fence`** (do NOT
   delete the file — deleting would reset the fence and let a revived stale holder match a future
   acquire's fence; monotonicity of the token must hold across the resource's whole life): set
   `holder: null`, `state: released`, **`fence` +1**, and fill `taken_over_from/by`, `takeover_reason`,
   `takeover_observer: threadmill`, `takeover_at`. A waiting claimant then `--acquire-lock`s fresh (which
   reads the tombstone's fence and bumps it again).
3. **Write `human-escalations/<ts>-lock-takeover.md`** (audit): `type: lock-takeover`, `dead_holder`,
   `holder_branch`, the death-evidence `proof` (`last_heartbeat`, `last_branch_commit`,
   `beacon_frozen_since`, `expected_done_by`), `fence_old`/`fence_new`, `outcome`.
4. `PushNotification` to the user — a holder dying mid-migration may have left a half-applied schema.

Doing the re-probe-and-rewrite inside the one write-lock prevents the revive-mid-reclaim race. Two
observers can't both take over: the second's edit-script re-reads fresh state, sees a higher `fence`
on a `released` tombstone, and aborts.

### TTL × liveness × revival

- **Liveness is the real signal** (~10–15 min); **TTL (30m) is the backstop.** `expires` is
  REQUIRED on every lock (`acquired + lock_ttl`). **TTL expired AND no live Threadmill → run
  `/threadmill-resume`** — it revives or replaces the Threadmill, which then reclaims through the same
  suspect → grace → fence-bump path. A claimant never takes a lock over itself: self-takeover was
  the one un-audited irreversible write in the system, and it is gone.
- **Revival safety = fencing (keystone).** Step 3 of "Migration lock" above is mandatory: immediately
  before any DDL or `--release-lock`, the holder compares the live `fence` against the value it
  recorded at acquire time. Mismatch (or `holder != me` / `state != held`) → it lost the lock → no
  DDL, roll back, escalate. The fence makes a stale holder's writes impossible to mistake for valid.

---

## End-of-run ritual — cleaning the safe

Trigger: on the monitor pass where the LAST milestone flips `done`, the Threadmill runs the green
check, then asks. Never cleans automatically.

**Green preconditions — ALL must hold, on freshly-read record state (per step 4: through `_safe`;
fetched first only with the `safe.push` mirror ON or when reading from another clone):**

1. `checklist.md` fully ticked.
2. Every agent `status: done`.
3. Every `resume.pr` merged or promoted — verify via `gh pr view` when `gh` is available; degrade
   to `git merge-base --is-ancestor <branch> <remote>/<base>` when it is not. Before merge, each PR
   met the Phase-5 definition of done (every check green or a logged justified exception, every
   review comment addressed/resolved, `reviewDecision: APPROVED`) — a PR merged on required-checks
   only does NOT satisfy this.
4. Zero open threads.
5. Zero locks `held` or `suspect`.
6. Zero unresolved escalations.

Any precondition false → report what is outstanding and stop; do NOT ask. All green → ask the user,
verbatim:

> Run <run_id> is verifiably green. Clean the safe and remove the finished handoff?
> Surviving: backlog/ (N tickets), field-defaults.yml, lock tombstones.

On yes, five ordered steps:

1. Fold `run.json.status: winding-down` (its own commit — an interrupted cleanup stays detectable
   on the next boot).
2. Branch/worktree teardown per agent via `superpowers:finishing-a-development-branch`.
3. ONE commit deleting `agents/*`, `threads/*`, `approvals/*` (gate runs only — per-run records,
   not resource tombstones), `checklist.md`, resolved `human-escalations/` entries, and `run.json`.
4. The existing handoff ritual — close out and remove the finished handoff, its own commit
   (`references/handoffs.md`).
5. `rm -rf` the run's `local_beats_dir` (the ephemeral tier needs no ceremony).

**Lock tombstones survive, period.** Fence monotonicity belongs to the RESOURCE's life, not the
run's: a remote machine may still hold a recorded fence, and a deleted tombstone would reset the
token and let a revived stale holder match a future acquire. `backlog/` and `field-defaults.yml`
survive too.

---

## Forking off a run branch — archive the inherited record FIRST

A safe committed on a run branch is carried by **every branch forked from it**. The fork inherits a
`run.json` + `agents/` describing a run it has nothing to do with, and from then on the panel counts
ghost Peasants and shows a ghost run (hit live on the confer-plan-panel run: 15 Peasants instead of
5). Two mechanisms cover this and they are complementary, not alternatives:

- **Detect-on-read.** `bin/bootstrap-agents.mjs` classifies the record it is about to seed into and
  archives an INHERITED one — at the filesystem level, uncommitted, so you can inspect the archive
  before it becomes history — then seeds fresh. `/threadmill-resume` classifies with the **same**
  predicate but is **report-only**: it names the archive files and prints the exact `cd`, and it
  **never archives**. Archival fires in bootstrap and nowhere else.
- **Fork-time archival — the ritual below.** You are forking; you already know it. Archive the
  record in one commit so the ghost never reaches anyone's panel in the first place. This mirrors
  `191209f` / `0304636`, which archived a finished `planning/` subtree exactly this way: `git mv`,
  one `chore:` commit, rename visible in history.

**Every reader asks — the norm that keeps this class closed.** Detect-on-read is not a feature of
two bins; it is the rule for any code that reads a record and presents it as *the* run — a table, a
panel, a report, a resume brief, a status line, a reader added tomorrow. Before it renders a
record's `run.json` or `agents/` as the run, it asks the one classifier (`classify()` in
`bin/lib/ownership.mjs`; `safe-ownership.mjs --json` from a shell) about the record it actually
resolved, with the checkout that record sits in as the checkout under classification, and it never
re-derives the rules (decision 1001). An `inherited` answer is shown, never hidden (decision
1402-A): the verdict, its reason and the classifier's `cd_hint` come first, verbatim; the record's
rows stay visible as a foreign run's and are never fed to an action — `safe-table.mjs` prints the
verdict above its header and its `--dead` exits 10 rather than hand the takeover protocol a foreign
run's members, the panel badges and demotes the run and drops it from needs-you, and the write
guard, bootstrap and `/threadmill-resume` act on the same verdict. This is the condition backlog
`20260807-2245` (subtree-scoped safe + gitignore) was closed on as superseded: the record stays
one-per-checkout and tracked, so forks keep carrying inherited copies, and those are harmless only
while every reader asks. A reader that presents a record without asking re-opens the class — treat
it in review as that defect, not as a style point.

**A member's triage stays inside its run — the same question, asked of a thread.** A run's
conversations are not archived with it (`threads/` stays where it is, verbatim), and
`safe-write.mjs --run --open` closes every thread the run it archives still had open (S117-cs12).
Runs archived before that opener existed were never walked, so their open threads would reach every
booting member's Phase 0 step 7 triage forever. They are kept out of triage on the READ side, never
closed by editing them: a dead run's thread file has no living opener, and the single-writer rule does
not lapse with the run. When the reader is a MEMBER of the current run — it has `agents/<id>-*.json` in the record
being read — `--inbox` and the INBOX summary every fold prints list only threads opened by a member,
the orchestrator (`threadmill`) or `user`; any other opener's open thread is counted on the
summary line, `(N open from outside this run — not shown)`, and never listed (S122-cs13). A reader
that is not a member keeps the whole view: the orchestrator, because it holds the `--reply --resolve`
allowance and is therefore the one reader that can still close such a thread, and a planner
(`plan-<area>`), whose peers are planners and never members. A new triage lister applies the same
rule, or it re-opens the class (backlog `20260911-0930`).

### The ritual

Run it from the root of the checkout that carries the record, **on the new branch**, before any
other work:

```sh
SAFE=$(node ~/.claude/skills/threadmill/bin/safe-resolve.mjs --intent write --print dir) || exit 1
#   a legacy-only record exits 4 with the migrate hint — archive nothing until it has been migrated
OWN=~/.claude/skills/threadmill/bin/safe-ownership.mjs

# 1. VERDICT — ask the normative classifier. Never re-derive the rules by hand.
node "$OWN" --safe-root "$SAFE" --cwd . --json

#    Archive ONLY on   verdict "inherited" + matched_predicate "branch-mismatch".
#    "base-branch" / "agent-branch" / "agent-worktree" / "agent-session" / "coordination-record"
#        => OWNED. This is a LIVE run and you are inside it — archiving it would destroy it. Stop.
#    "unreadable-run-json" => STOP and resolve by hand. We never archive what we cannot read.
#    "no-run-json"         => nothing to archive (fresh/idle record). Stop.
#    The CLI exits 0 for EVERY successful classification, inherited included — a verdict is an
#    answer, not an error. Gate on the JSON, or pass --exit-code (0 owned / 10 inherited /
#    12 unclassified). Never gate on $? alone.

# 2. NAMES — sanitize base_branch; branch names contain '/', archive names must not.
BASE=$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).base_branch' "$SAFE/run.json")
BASE_SAN=$(printf '%s' "$BASE" | sed 's/[^A-Za-z0-9._-]/-/g')
SUF=''
if [ -e "$SAFE/run-$BASE_SAN-INHERITED.json" ] || [ -e "$SAFE/agents-$BASE_SAN-INHERITED" ]; then
  SUF="-$(date -u +%Y%m%dT%H%M%SZ)"                 # double fork: ONE stamp, BOTH names
fi

# 3. ARCHIVE — git mv, so history records a rename (precedent 191209f / 0304636).
git mv "$SAFE/run.json" "$SAFE/run-$BASE_SAN-INHERITED$SUF.json"
[ -d "$SAFE/agents" ] && git mv "$SAFE/agents" "$SAFE/agents-$BASE_SAN-INHERITED$SUF"
git commit -m "chore: archive inherited run record before forking off $BASE"
```

### The archive names (decision 1001, one spec, three consumers)

| what | becomes |
|---|---|
| `<SAFE>/run.json` | `<SAFE>/run-<base*>-INHERITED.json` |
| `<SAFE>/agents/` | `<SAFE>/agents-<base*>-INHERITED/` |

`<base*>` is `run.json.base_branch` with **every character outside `[A-Za-z0-9._-]` replaced by
`-`** — so `repair/comprehensive` archives as `run-repair-comprehensive-INHERITED.json` +
`agents-repair-comprehensive-INHERITED/`. Paste the *sanitized* name, never the raw branch.

**Double fork.** If either target already exists, both take the **same** `-<YYYYMMDDTHHMMSSZ>`
suffix — inserted *before* the `.json` extension, never after it — so the archived `run.json` and
its `agents/` stay a correlated pair. A same-second triple fork adds `-2`, `-3`, … The `sed` above
reproduces the sanitize rule for ASCII branch names, which is all git branch names are in practice;
for a non-ASCII branch name take the string from the implementation itself, which replaces per
*character* where `sed` replaces per *byte*:

```sh
OWN="$OWN" BASE="$BASE" node -e 'import(process.env.OWN).then(m=>console.log(m.sanitizeBaseBranch(process.env.BASE)))'
```

(The environment form is a habit now, not a workaround: importing `safe-ownership.mjs` runs no
CLI in any call shape — its entrypoint guard asks the runtime (`import.meta.main`), never `argv[1]`,
so a module path passed in `argv` is inert too. S68b-cs3 drives both.)

### What not to do

- **Do not hand-roll the verdict.** `safe-ownership.mjs` is the single normative implementation
  (decision 1001); bootstrap, the panel, `safe-write.mjs`'s write guard and the resume runbook all
  act on *its* verdict. A shell reimplementation of the *classification* is exactly the drift 1001
  exists to prevent — which is why step 1 spawns the bin instead of comparing branches itself. Step
  2's `sed` transcribes only the *naming* rule, and the one-liner above cross-checks it against
  `sanitizeBaseBranch` when it matters.
- **Do not archive from `/threadmill-resume`.** Resume classifies and *reports* — it names these
  archive files and prints the classifier's `cd_hint` verbatim, then stops. Report-only, zero writes.
- **Do not delete the inherited record.** It is another run's bookkeeping and may still be the only
  copy of a Peasant's state; archive it under its INHERITED name and leave it in history.
- **Do not archive a record living in a coordination worktree** (`_safe` / `_ledger` / `_hub`). The
  classifier calls it OWNED (`coordination-record`) because it is canonical by construction — it was
  placed there by the run, not carried along by a fork. If step 1 says OWNED, the answer is "don't".
- **Do not run this anywhere but the checkout you actually forked.** The verdict answers a *branch*
  question, not a *path* one: a different clone sitting on the same branch NAME as the run classifies
  `owned` / `base-branch` with a null `cd_hint`, correctly, because nothing in the record can see
  which copy of the repo you are in (measured by ra2 on a wrong-checkout fixture). For this ritual
  that errs safe — you get told to stop, never to archive the wrong thing — but it is why the resume
  runbook pairs the branch-ownership guard with a path-level repo anchor. They are complementary,
  not redundant.

---

## Roadmap checklist (`checklist.md`)

Lightweight progress tracking: one `## M<n> — <title>` section per milestone, `- [x]`/`- [ ]` items,
each agent owns its own section, edits via `bin/safe-write.mjs`. This is the file the human checks for
"where are we." Keep entries terse.

## Bootstrap (`bin/bootstrap-agents.mjs`)

Reads safe-ready milestone documents (the "For planners" shape in `SKILL.md`) from the build-plan
location and prefills `agents/*.json` (`id`, `scope`, `owns`, `depends_on`, `done_when`, seeding
`"epoch": 0` and `"resume": null`) so a peasant started against the roadmap has everything from the
moment it loads. Optional convenience; the Threadmill
can also write the agent files directly via `safe-write.mjs`.
