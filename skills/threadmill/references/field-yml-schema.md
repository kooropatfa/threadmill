# `field.yml` schema + the safe data shapes

The single project profile. Lives at **`field.yml` in the repo root**, committable, replaces the
old `.claude/parallel-work.json`. Written on first run, read on every later run so the skill stays
generic and the user isn't re-asked. Delete a field to force a re-ask. This file documents every
field; a real `field.yml` copies only what applies. It also documents the safe data shapes:
`agents/<id>.json` (`beacon`, `blocked_since`, `epoch`, `resume`), `run.json`, the ready-to-build
approvals record (`<SAFE>/approvals/<id>-<slug>.json`), the beat-tier files, and the lock file
(the `fence` + liveness fields).

---

## `field.yml` — the project profile

```yaml
schema_version: 1

# ── workflow: policies captured in Phase 1; in a multi-agent run usually inherited
#    from .safe/field-defaults.yml instead of re-asked per peasant ──
workflow:
  push:    auto-after-local-green        # auto-after-local-green | explicit-command | never
  promote: ask-each-time                 # merge-pr-to-base | merge-to-deploy-branch |
                                         #   platform-promote | none | ask-each-time
  promote_command: null                  # exact command for platform-promote, e.g. "<deploy-cli> promote <target>"
  worktree: always
  ci_monitoring: true
  pr_gate: []                            # optional pre-PR checks, e.g. ["/simplify", "/code-review"]
  commit_granularity: per-file           # per-file | per-unit
                                         #   per-file (DEFAULT): a Peasant commits after EVERY
                                         #   file it creates or finishes, not when the milestone
                                         #   is done. per-unit: the older behavior - one commit
                                         #   per logical change. Asked once in Phase 1 (and by
                                         #   threadmill-parallel-planning at intake); see
                                         #   "Commit granularity" below
  ready_gate: []                         # human ready-to-build gate: list of approval TIERS
                                         #   (engineer | product) that must approve each milestone
                                         #   before its Peasant starts. [] (default) = gate OFF =
                                         #   today's DAG-only behavior. Non-empty → fail-closed;
                                         #   see "Approvals record" below
  profile_committed: true                # true = field.yml committed (team); false = gitignored (personal)

# ── project: auto-detected on first run; recorded so later runs skip detection ──
project:
  remote: gh                             # 1 remote → use it; many → ask
  base_branch: main                      # git symbolic-ref of remote HEAD
  deploy_branch: null                    # e.g. staging — only if a deploy branch exists
  branch_naming: "<type>/<kebab-desc>"   # inferred from history; ask if unclear; NEVER guess silently
                                         #   seen in the wild: "<initials>/<kebab>", "<type>/<kebab>", "<ticket>-<kebab>"
  source_of_truth: null                  # optional long-lived intake DEFAULT for the plan's
                                         #   source-of-truth binding (decision 0601): a path/URL of
                                         #   the doc plans anchor to. It only SEEDS the per-plan
                                         #   `source_of_truth` frontmatter in the planning index —
                                         #   that frontmatter is THE binding. null (default) =
                                         #   unanchored = today's behavior
  stack:
    language: node                       # node | ruby | python | rust | go | other
    package_manager: npm                 # npm | pnpm | yarn | bundler | uv | poetry | pip | cargo | go
    version_manager: null                # mise | nvm | rbenv | asdf | null
    install: npm ci
    smoke_test: npm run build            # smallest thing that proves the app boots with deps (+DB)
    lint: npm run lint
    test: npm test                       # ONE command that runs EVERY harness the repo ships — not the
                                         #   most convenient one. A repo whose harnesses are several
                                         #   commands names an aggregate that invokes them all, and a
                                         #   harness that CANNOT RUN must exit 2, never 1: 1 means the
                                         #   suite regressed, 2 means nothing was learned. Collapsing
                                         #   the two teaches the next agent to "fix" a healthy harness.
  database:
    kind: none                           # local-per-worktree | shared | none
    engine: null                         # postgres | mysql | other
    dev_db_name_pattern: null            # local-per-worktree only, e.g. "<repo>_dev_<slug>"
    migrations_serialized: false         # true when shared; the migration lock guards DDL
  secrets:
    method: env_example                  # env_example | gitignored_file | env_loader |
                                         #   secrets_manager_cli | platform_env_pull | shell_export | script | none
    detail: ".env.example -> .env.local"

# ── notifications: channels the user opted into (multi-select) ──
notifications:
  channels: [agent-session-file]         # slack | macos | push | agent-session-file | none

# ── multi_agent: safe behavior. auto-on when the record (safe.dir, default .safe/) exists ──
multi_agent:
  enabled: auto                          # auto (true when .safe/ exists) | true | false
  deadlock_policy: auto-break            # auto-break | escalate   (see safe-protocol.md → Deadlock)
  lock_ttl: 30m                          # REQUIRED expiry on every lock (expires = acquired + lock_ttl);
                                         #   backstop only — liveness does the real detection
  lock_takeover_grace: 5m                # reclaim gate: state == suspect AND now − suspect_since ≥ this
  local_beats_dir: /tmp/claude/safe/<repo-slug>/
                                         # beat tier (local, off-git, ephemeral): <id>.jsonl beats,
                                         #   threadmill.jsonl, inbox-<id>.md — never committed
  status_cadence: 60s                    # BEAT cadence — local beat lines at step boundaries, ≤60s
                                         #   target. Git folds are NOT on this clock: material
                                         #   transitions only, plus the safety fold below
  safety_fold: 10m                       # max gap between git folds while working — bounds the
                                         #   cross-machine staleness of agents/<id>.json + run.json
                                         #   (cross-machine only when the safe.push mirror is ON —
                                         #   see the safe: block below)
  context_fill_nudge: false              # false (default) | true — the §8.4 AUTO-NUDGE, read by
                                         #   bin/panel-metrics.mjs. On: an agent whose REAL context
                                         #   fill crosses the §8.2 alert (75%) gets ONE line in its
                                         #   fast lane inbox-<id>.md; re-armed only by a real drop
                                         #   below it or an ack. Estimates never count. Off: nothing
                                         #   is written. See "Context-fill auto-nudge" below
  confer:                                # cross-model design discussion (threadmill-confer skill; confer-protocol.md)
    # ── read by bin/confer.mjs directly (env CONFER_* overrides field.yml overrides the default) ──
    loop_window: 6                       # participant turns the unresolved set must stay flat to suspect looping (CONFER_LOOP_WINDOW)
    loop_similarity: 0.8                 # mean pairwise Jaccard over turn bodies → repeating arguments (CONFER_LOOP_SIMILARITY)
    loop_grace: 2                        # post-LOOPING-nudge participant turns still looping → escalate (CONFER_LOOP_GRACE)
    wait_timeout: 1800                   # seconds --wait blocks before exit 4 (CONFER_WAIT_TIMEOUT)
    foreign_timeout: 600                 # seconds of foreign-side silence before --wait exit 5 (CONFER_FOREIGN_SILENT)
    poll: 3                              # seconds between --wait poll ticks when no file watcher (CONFER_POLL)
    # ── read by the orchestrating agent from the runbook (NOT by the bin) ──
    review_plans: false                  # the thin Threadmill hook: confer a freshly authored plan before
                                         #   executing it (Phase 4). Default OFF — purely opt-in
    default_cli: codex                   # which foreign CLI the hook uses (claude | codex | agy)
                                         #   all three verified headless against a live model; `claude`
                                         #   was the last one proven — probe + a 4-turn consensus round,
                                         #   Claude Code 2.1.267, record:
                                         #   docs/confer/2026-09-09-claude-adapter-live-proof.md
    default_participants: []             # extra foreign models invited by default (e.g. [claude, agy]);
                                         #   [] → just the 2-party default_cli. A "/threadmill discuss X with
                                         #   codex and gemini" invocation overrides it (gemini → agy adapter)
    default_model: ""                    # pin a model slug (e.g. gpt-5.5) to SKIP the "which model?" prompt;
                                         #   blank → the agent asks the user (confer.mjs --list-models)
    default_reasoning: ""                # pin a reasoning effort (low|medium|high|xhigh) to skip that prompt;
                                         #   blank → the model's own default. Both pinned → no prompt at all
    default_mode: auto                   # auto (the current host scribes one-shot foreign calls) | manual (live)
    ask_models_on_implement: true        # before implementing a feature, ASK (AskUserQuestion) whether to
                                         #   invite a cross-model review and with whom — never fires a foreign
                                         #   CLI without consent. false → suppress the prompt
    live_summary: true                   # print a concise per-turn line in-session so the user watches the
                                         #   discussion live (+ transcript path on turn 1). false → quiet
    live_summary_detail: concise         # concise (one-line gist) | full (the foreign turn's full prose)
    record_dir_standalone: docs/confer   # where the agent writes the outcome record when there is no .safe/
    # adapters — custom/override foreign-CLI adapters the RUNBOOK reads to drive --with (like pr_gate:
    # a YAML map the orchestrating agent consumes, NOT the bin — confer.mjs stays model-agnostic).
    # The agent merges these OVER the built-in claude/codex/agy/copilot adapters; a matching key overrides.
    # Auto needs a non-manual_only adapter; otherwise the skill forces Manual + prints the paste-brief.
    # Adapter fields: cmd, args, positional_prompt, model_flag, reasoning_flag (null if baked into the
    # model name), reply (schema|structured-json|fenced-json), schema_flag, manual_only, brief.
    adapters:                            # default {} — built-ins (claude/codex/agy auto; copilot manual) apply
      # codex: { cmd: "codex exec", positional_prompt: true, manual_only: false, model_flag: "-m",
      #          reasoning_flag: "-c model_reasoning_effort=", reply: "schema",
      #          args: ["--sandbox","read-only","--skip-git-repo-check"] }   # verified Auto (codex 0.142.0)
      # claude:{ cmd: "claude -p", positional_prompt: true, manual_only: false, model_flag: "--model",
      #          reasoning_flag: "--effort", reply: "structured-json", schema_flag: "--json-schema",
      #          args: ["--safe-mode","--permission-mode","plan","--tools","Read,Grep,Glob",
      #                 "--disallowedTools","mcp__*","--no-session-persistence","--output-format","json"] }
      # agy:   { cmd: "agy -p", positional_prompt: true, manual_only: false, model_flag: "--model",
      #          reasoning_flag: null, reply: "fenced-json", args: ["--sandbox"] }  # Gemini surface (Antigravity)
      # myhttp:{ cmd: "mycli ask", positional_prompt: true, manual_only: false, model_flag: "-m",
      #          reply: "fenced-json", args: ["--quiet"] }
  timeouts:                              # the silent-peasant decision tree thresholds (peasant-comms.md → A3)
    T_step_suspect: 8m                   # step frozen this long → suspect
    T_step_hung: 15m                     # step frozen this long → confirmed hung
    T_liveness: 10m                      # no heartbeat this long (beats are ~1 min) → presumed not-alive
    T_block_window: 10m                  # a legitimate block older than this → escalate the thread/lock (not the peasant)
    T_nudge_grace: 5m                    # after a nudge, wait this long for movement before escalating
    T_threadmill_dead: 15m               # threadmill.jsonl tail (same-machine) / run.json last_monitor_pass
                                         #   (cross-machine) older than this → Threadmill presumed dead.
                                         #   This is the ONLY spelling. A pre-rebrand `T_traktor_dead:`
                                         #   line no longer configures this clock (the read-both alias
                                         #   closed with rr5) — such a file silently runs the 15m
                                         #   default until the line is renamed.
  beacon_cmd_timeout: 900s               # default wall-clock cap on one foreground command (bin/safe-run.mjs)

# ── safe: WHERE the record lives (`dir`), WHICH branch carries its git tier (`branch`), and
#    whether that tier is mirrored to the remote (`push`). Keys: 1601 + 1902 (dir/branch),
#    1302 for push (normative design:
#    docs/rfcs/2026-07-11-safe-push-design.md). The safe's git tier is LOCAL-FIRST — commits on the
#    dedicated local coordination branch via the `_safe` worktree — and this block opts a repo into
#    mirroring it. THE BRANCH NAME IS A KNOB, NEVER A CONSTANT: `safe` is the DEFAULT, resolved
#    SAFE_BRANCH (env) → safe.branch (below) → `safe`. A repo already carrying `safe/<slug>-planning`
#    refs — the convention /t-pp itself creates — cannot also hold `refs/heads/safe` and must point
#    the knob elsewhere (SAFE_BRANCH=safe-record); `safe-resolve.mjs --intent read --print branch`
#    answers it.
#    safe.push defaults OFF; ABSENT block or key means off — a safe write never
#    touches the network unless this says true. With push on: after each successful local commit —
#    fetch; if behind, re-run JSON CAS transforms against remote HEAD and rebase plain-content
#    stages; plain push to <remote>/<base_branch>, never --force. Network failures are SOFT (warn +
#    retry on the next write; grep-able MIRROR-* markers); local commit/lock failures stay hard.
#    MULTI-MACHINE RUNS REQUIRE push: true — with it off, cross-machine liveness clocks
#    (run.json.threadmill.last_monitor_pass observation, last_heartbeat folds) DO NOT EXIST.
#    The dashboard toggle sets a machine-local RUNTIME override (beat-tier file
#    safe-push.override.json) — it never edits this block; persist explicitly with
#    `field-config.mjs --set safe.push true`. Effective-value precedence per write:
#    SAFE_PUSH env → override file → this key → absent = false. Malformed value → warn + off.
#    No sub-knobs in v1 (remote resolves run.json.remote → project.remote → sole remote; retry
#    bounds are design constants — see the RFC). ──
safe:
  push: false                            # false (default) | true — mirror every git-tier fold to
                                         #   <remote>/<base_branch> (plain push, never --force)
  dir: .safe                             # .safe (default) | .ledger | .agents-hub — the repo's DECLARED
                                         #   record directory. Absent = today's probe, unchanged.
  branch: safe                           # the local coordination branch the git tier commits on;
                                         #   `safe` is the default, not the name. Blank = absent.
                                         #   Both keys: see "Record location — the declaration and its
                                         #   ladder" below. A DECLARATION IS NOT AN ASSERTION.

# ── brain: the once-asked Brain bootstrap choice (decision 0301). Seeded into every new profile so
#    `field-config.mjs --set brain.choice <name>` works thereafter (the helper won't invent a missing
#    top-level parent). A legacy field.yml lacking this block is treated as "absent → ask once, then
#    write the whole block as a normal in-repo edit." Read verbatim by the brain-bridge area. ──
brain:
  choice: solo                           # solo | <name>   (<name> = a bound Brain's clone basename under ~/.brain/)

# ── quirks: non-obvious gotchas discovered during a session, recorded so the next
#    session handles them without rediscovery. Free-form keyed notes. ──
quirks: {}
  # pre_push_runtime: "pre-push hook resolves the wrong runtime; wrap pushes in the version manager,
  #                    e.g. '<version-manager> exec -- git push'"
  # post_write_hook:  "a post-write lint hook can eat newly-created source files before deps install;
  #                    run install first, verify with ls"
```

### Commit granularity

`workflow.commit_granularity` decides how often a Peasant turns work into a commit. It exists
because the failure it prevents is **silent**: a session that dies mid-milestone leaves an
uncommitted worktree, and `git merge` sees commits, not a dirty tree - so the orchestrator
collects nothing, the build is green because nothing changed, and the loss is invisible.

- **`per-file` (default).** Every file created or finished is committed immediately. A test that
  starts passing is committed. The Peasant does not wait for the milestone to be "done".
- **`per-unit`.** One commit per logical change (the older behavior). Choose it only when a run
  has no session-death risk worth insuring against - a short run on a machine and account with
  headroom.

**Ask it once, at the start of the work**, in Phase 1 alongside push/promote (and at
`threadmill-parallel-planning` intake, which stamps it onto the planning index so every Peasant
brief in the run inherits one answer). Never re-ask per Peasant; a multi-agent run inherits it
from `.safe/field-defaults.yml` like the other workflow policies.

**Why the default is `per-file`, empirically.** In a run on 2026-08-23 two Peasants died within
seconds of each other on an account session limit. Both briefs carried the per-file mandate. One
had already committed a 236-line module and lost nothing - it resumed by writing only the missing
test. The other died before its first file and lost nothing either, because there was nothing yet.
Had either brief said "commit when you are done", the first Peasant's module would have been
zero, and the merge would have reported success. The cost of `per-file` is a longer commit log;
the cost of `per-unit` under an unexpected death is the whole milestone.

### Record location — the declaration and its ladder

`safe.dir` and `safe.branch` are how a repo **states** where its record lives and which local branch
carries the git tier, instead of every bin and every runbook line re-deriving it. Reading them needs
nothing special: `field-config.mjs --get safe.dir` answers, exit 3 = absent — the same seam
`safe-write.mjs` already uses for `safe.push`. Both are registered in `field-config.mjs` and
`panel-config.mjs`, so the Control Panel renders them and `--set` can rewrite them once the line
exists in the profile.

**The ladder, highest first** (decisions 1601 + 1902). Ask `safe-resolve.mjs`, never re-implement it:

1. **CLI flag** — `safe-resolve.mjs --dir <d> --branch <b>` (hermetic tests, one-shot recovery).
2. **Env** — `SAFE_WORKTREE` (root) / `SAFE_BRANCH` (branch).
3. **Declaration** — these two `field.yml` keys.
4. **Probing** — the filesystem probe, and ONLY when 1-3 are all absent.
5. **Half-migrated** — both `.safe/` and a legacy dir, with nothing selecting one: a hard error at
   every intent except `migrate`.

**Absent declaration = today's behaviour exactly**, so no existing repo changes meaning by this
section existing.

**A declaration is not an assertion.** `safe.dir: .safe` in a repo where only `.ledger/` exists is a
**conflict**, not a fallback: at `write`/`start` intent it is a hard error carrying the migrate hint;
at `read` intent it resolves what exists and says so loudly; at `migrate` intent it is the target.
The declaration removes the guess — it does not create the directory.

**`safe.branch` is a knob, never a constant.** `safe` is only the default. A repo that already carries
`safe/<slug>-planning` refs cannot also hold `refs/heads/safe`; git refuses with a ref-lock failure
that is not a race and never settles on retry, and the fix is to point the knob elsewhere
(`SAFE_BRANCH=safe-record`). Prose that hardcodes `-B safe` is wrong for those repos.

**Values outside `safe.dir`'s enum** (`.safe` | `.ledger` | `.agents-hub`) read as unreadable and fall
through to the probe rather than failing the repo. Note that `--set` on either bin does **not** enforce
a knob's enum today — registering the enum documents it and drives the panel control; it is not a
validator.

### Context-fill auto-nudge

`multi_agent.context_fill_nudge` (default **`false`**) is the spec §8.4 auto-nudge. The §8.2 panel
alert already tells the *operator* when an agent's context fills; this knob also tells the *agent*,
through the fast lane it already polls. It ships off because it was deferred twice as easy to make
noisy, so every rule below is a noise rule.

- **What fires it.** A `bin/panel-metrics.mjs --report` whose fill is **real** — an explicit
  `--fill` — at or over the §8.2 alert threshold (75%, read from the dashboard's own PURE-CORE,
  never a second copy). An estimated fill never counts, to fire *or* to re-arm: that is every figure
  that did not come from `--fill` (the env `CONTEXT_FILL` / `CONTEXT_TOKENS_USED`+`CONTEXT_WINDOW`
  source and the token pair included), and decision 1404 makes an estimated zero unknown. The
  per-beat report `safe-beat.mjs` spawns is always an estimate, so the beat loop never nudges.
- **What it writes.** ONE line appended to `<local_beats_dir>/inbox-<id>.md`, in the shape the save
  baton and `--broadcast-save` use — the command first, then a reason bounded at 80 characters, then
  the ack hash: `- /threadmill-scr — auto-nudge: context fill 82% ≥ 75%; … (hash: <h>)`. The command
  is decision 1401-A's recommendation: `/threadmill-scr`, upgraded to `/clear` only when the agent's
  committed resume record is at least as new as its last material beat and the fill is under 95%.
  No new transport, no new file, no git-tier write.
- **One crossing = one nudge.** Once sent, the nudge latches. It re-arms only when a real fill
  drops below the threshold, or when the agent acks the line on its next beat
  (`safe-beat.mjs <id> "<step>" --ack <h>`, the ack every fast-lane line takes). The latch is the
  `nudge: <h>` field on the metrics-series point that fired it, so re-arming writes nothing.
- **Who.** Any id that reports a real fill: Peasants and the orchestrator alike (its fast lane is
  `inbox-threadmill.md`).
- **Off** — the default, and what an absent key means: nothing is written, anywhere.

### Example profiles

- **Per-worktree DB + a deploy branch:** `project.base_branch=<base>`, `project.deploy_branch=<deploy>`,
  `database.kind=local-per-worktree`, `database.dev_db_name_pattern="<repo>_dev_<slug>"`,
  `secrets.method=gitignored_file`, `workflow.promote=merge-to-deploy-branch`, plus discovered `quirks`.
- **Single shared DB:** `database.kind=shared`, `database.migrations_serialized=true`,
  `secrets.method=platform_env_pull`, `workflow.push=auto-after-local-green`,
  `workflow.promote=merge-pr-to-base`, optionally `workflow.pr_gate=["/simplify","/code-review"]`.

---

## No `field.yml` yet → the Threadmill asks the user (3 paths)

On first run with no `field.yml`, auto-detect everything the repo already knows (remote, base branch,
stack markers, branch-naming history — see SKILL.md Phase 1), then ask which path:

1. **Make a default** — auto-detect the maximum; ask ONLY the policies invisible from the repo
   (push? promote? shared DB?). Write `field.yml`.
2. **Modify the default** — show the detected default; the user changes selected fields, the rest stays.
3. **Custom workflow** — the Threadmill prints EXACTLY the schema slots and asks about each in turn,
   nothing unrelated ("doesn't pester about things that don't matter"); assembles `field.yml` from the answers.

Ask once whether to commit `field.yml` (team convention → `profile_committed: true`) or gitignore it
(personal → `false`). Default for a shared repo: commit.

**Then the once-asked Brain question (`brain.choice`, decision 0301).** All three paths seed
`brain:\n  choice: solo`. After the profile is written, Phase 1 runs the **ask-once solo-vs-Brain
question** (full flow in SKILL.md → Phase 1): it briefly explains what the Brain is and why it's worth
it, then asks. On "solo" the seeded `choice: solo` stands and we never re-ask. On yes, it walks the
user through the Brain install + a `.brains.yml` `use: [<name>]`, then persists the bound name with
`field-config.mjs --set brain.choice <name>`. The question fires **once per project** and is **not a
hard dependency** — a no/skip just leaves `choice: solo`. A legacy `field.yml` missing the `brain:`
block is "absent → ask once, then write the whole block as a normal in-repo edit."

### Stack detection table (Phase 2.5)

| Marker | Stack | Install | Smoke test (examples) |
|---|---|---|---|
| `package.json` | Node/TS | `npm ci` / `pnpm i` / `yarn` (match lockfile) | `npm run build` / dev server boots / `npm test` |
| `Gemfile` | Ruby | `bundle install` | a tiny spec / `rails runner` that loads the app |
| `pyproject.toml` / `requirements.txt` | Python | `uv sync` / `poetry install` / `pip install -r` | smallest `pytest` / import-the-app |
| `Cargo.toml` | Rust | `cargo build` | `cargo check` / smallest `cargo test` |
| `go.mod` | Go | `go mod download` | `go build ./...` |

Honor a version manager if present (`.tool-versions`/`.mise.toml` → `mise exec --`; `.nvmrc` → `nvm use`;
`.ruby-version` → matching ruby). Install pinned-but-missing toolchains first. On a network timeout,
retry once, then surface verbatim and stop — never silently switch versions; lockfiles are pinned.

### Secrets sourcing

If the app needs secrets to boot and there's an env example, copy it. If secrets come from somewhere
non-obvious (a gitignored config, an env-loader, a secrets-manager CLI, a platform pull command, a
script), ask once how the user normally does it and record it as `secrets.method`/`secrets.detail`.
Confirm any secret file is gitignored before committing anything.

---

## `agents/<id>.json` — per-agent presence file (one writer = that agent)

Keep it small (≤4KB). Existing fields plus the section-4 additions (`beacon`, `blocked_since`) and
the resume contract (`epoch`, `resume`):

```json
{
  "id": "m3",
  "epoch": 3,
  "name": "m3-chat-api",
  "milestone": "3-chat-api",
  "worktree": "../<project>-worktrees/m3-chat-api",
  "branch": "m3/chat-api",
  "scope": "Short paragraph: what this agent owns, in human terms.",
  "owns": ["<dir>/<feature>/**", "<dir>/<shared-lib>/**", "<migrations-dir>/*_<feature>_*"],
  "depends_on": ["m1", "m2"],
  "status": "working",
  "current_task": "Implementing the <feature> module",
  "blocked_on": null,
  "blocked_since": null,
  "open_threads": ["2026-06-05-1430-m3-asks-m2-event-bus"],
  "last_heartbeat": "2026-06-05T14:32:11Z",
  "last_commit_on_branch": "abc1234",
  "notes_for_other_agents": null,

  "beacon": {
    "phase": "implementing",
    "step": "writing failing test for event subscription",
    "last_tool": "Bash",
    "last_cmd": "npm test -- event-bus.spec",
    "last_exit_code": 0,
    "last_step_started": "2026-06-05T14:31:50Z",
    "expected_done_by": "2026-06-05T14:40:00Z",
    "quiet_until": null,
    "progress_counter": 47,
    "subagents": null
  },

  "resume": {
    "updated": "2026-06-05T14:31:50Z",
    "pr": { "number": 42, "url": "<url>", "state": "open" },
    "milestone_eta": "2026-06-05T16:00:00Z",
    "next_step": "wire event-bus retries; then green the spec",
    "locks_held": [ { "name": "migration", "fence": 7 } ],
    "assumptions": [ "event ids are ULIDs — per thread 2026-06-05-1430-m3-asks-m2-event-bus" ]
  }
}
```

Field meanings (the ones that matter for coordination):

- **`epoch`** — top-level int, the **incarnation fence**. Seeded `0` by bootstrap. A session claims
  the identity by an in-lock CAS that bumps `epoch` (the helper refuses if it already moved past
  the value in the session's brief) and rewrites `.agent-session.md` with the new value. Every git
  fold compares its local epoch against the committed one; **mismatch → stop and escalate instead
  of committing.** This is what makes a zombie predecessor's folds bounce (machine wakes, the old
  session resumes next to its replacement) and closes the double-claim race.
- **`status`** — grouped by what the readers do with it, and annotated with **who writes it**, because
  most of these values have no writer in `bin/` at all:
  - **live — but only while beating:** `working` (written by the dispatch stamp,
    `launch-modes.md` → *The dispatch stamp*, and by `safe-write.mjs:1618,1947`) · `blocked` (written by
    the Peasant — `SKILL.md`: "a peasant stays `working`/`blocked`, never `done`") · `pr_open`
    (**no writer found — read only**). `threadmill-panel.mjs:1227` counts all three as working *iff*
    the agent has a fresh beat, and as dead if it doesn't.
  - **terminal:** `done` (`safe-write.mjs:1617`, when the beacon phase reaches `done`) · `merged` ·
    `abandoned` (**both read-only** — `TERMINAL_STATUS`, `safe-write.mjs:2304`, and the panel's
    dead-reason) · `idle` (seeded by `bootstrap-agents.mjs:337`; pre-start, never began, so nothing to
    shed). The panel counts `done`/`merged` as finished and tracks `merged` separately;
    `safe-table.mjs:497` gives `idle` its own `IDLE` band.
  - **pre-start / transitional:** `booting` (written by `safe-write.mjs --claim`) · `dispatched`
    (**read-only** — it appears only in `ADVANCEABLE`, `safe-write.mjs:1616`; the dispatch step stamps
    `working`, not this). A beacon fold only ever ADVANCES out of these two and out of `idle`/`working`,
    so it can never clobber a deliberate blocked/waiting status.
  - **waiting:** `waiting_for_agent` and `broadcasting_help` (both written by `safe-write.mjs:1845` —
    `--send`, and `--send --to broadcast` respectively) · `waiting_for_human` · `blocked_on_lock`.
    `safe-table.mjs:504` reads `waiting_for_human` and `broadcasting_help` for the help column. The
    last two are **protocol vocabulary no bin writes** (`peasant-comms.md` R6 and deadlock B2/B3,
    `safe-protocol.md` → Deadlock) — listed because the protocol reasons in them, not because a tool
    produces them.

  **Read-only is not the same as dead**, and this entry deliberately does not prune those values: a
  status can be written by an agent following the protocol with nothing in `bin/` to prove it. What it
  does mean is that **a reader cannot conclude a value is live from this list alone** — check the
  writers and readers, never the other way round.

  **The list is load-bearing in BOTH directions, and it is the panel that makes it so:** every value it
  does not recognize is classified **dead**. A status missing from here therefore does not read as a
  gap, it reads as a corpse — a reader who trusts an incomplete list concludes that live code is
  unreachable. That has already happened: this entry omitted `blocked`, and a reviewer used the
  omission to argue that the panel's park-detection branch was dead code. The code was right and this
  line was wrong.
- **`owns`** — glob patterns; other agents read this to figure out who to ask, and the Threadmill reads it for `owns`-collision checks in self-remediation. Be generous but honest.
- **`depends_on`** — agent ids whose `done` is required before this one starts; used to compute waves.
- **`blocked_on`** — `null` or `{ "type": "agent"|"lock"|"human", "ref": "<thread-id>|<lock-name>|<escalation-id>" }`. A ready-to-build-gate block uses `{ "type": "human", "ref": "approval:<id>" }` — resolved by the approvals record flipping `ready`, no `human-escalations/` entry needed.
- **`blocked_since`** — UTC ISO of the moment `blocked_on` was set. Written in the **same** `safe-write.mjs` commit as `blocked_on`, cleared to `null` together with it. This is the deterministic key for deadlock victim selection (`safe-protocol.md` → Deadlock) — never an observation-time clock.
- **`last_heartbeat`** — stamped into the JSON on every git fold (material transitions + the
  `safety_fold` cadence), so on the run's coordination branch (`safe-protocol.md` → *Where the safe
  lives*) it is at most ~`safety_fold` stale. The
  minute-grade liveness clock is the agent's beat file in `local_beats_dir` (tail/mtime — see Beat
  tier below); the old `.agent-heartbeat` file is superseded by it. Other agents still trust
  `last_commit_on_branch` (via `git log -1 <branch>`) more than this for cross-machine liveness.
- **`beacon`** — the structured progress clock. Full semantics in `peasant-comms.md`; the deciding
  facts: it lives **inside this file** (one writer, one atomic write), is mirrored locally at every
  step boundary (the beat tier carries the minute-grade copy), folded to the git tier on every
  **material** phase/step transition (entering/leaving a build, finishing a sub-task, a non-zero
  exit, opening/closing a thread) plus the `safety_fold` cadence — NOT every minute — and its
  `last_exit_code` is stamped by `bin/safe-run.mjs` as a shell side-effect so it stays honest
  even if the model misreads a command's output.
- **`resume`** — the **successor contract**: only what is NOT derivable elsewhere
  (branch/worktree/owns/scope sit above; the last commit is in git; the live step is in the beat
  tier; the milestone decomposition lives in the agent's `checklist.md` section — not duplicated
  here). Seeded `null` by bootstrap. Subfields: `updated` (UTC of the last edit);
  `pr {number, url, state: open|merged|closed}`; `milestone_eta` (UTC); `next_step` (≤120 chars,
  imperative); `locks_held [{name, fence}]` — **the fence source whenever `.agent-session.md` is
  absent**; `assumptions` (≤3 bullets, link threads). Maintained in the local gitignored mirror
  `.agent-resume.local.json` (env `RESUME_FILE`), edited at every material transition (PR
  opened/merged, lock acquired/released, ETA moved >30 min, `next_step` changed) and folded into
  this file by `--beacon` in the same commit (which enforces the `epoch` fence).
  - **The successor test:** a successor reading ONLY `agents/<id>.json`, its `checklist.md`
    section, `.agent-session.md`, and `git log -5 <branch>` can produce its first correct commit.
  - **Git is truth; `resume` is a hint:** commits on the branch newer than `resume.updated` mean
    `next_step` is stale — re-derive it from the commits.

`beacon` enum and ranges: `phase ∈ {booting, planning, implementing, testing, building, installing,
ci-wait, reviewing, subagents, committing, blocked, done}`; `step` free-text ≤120 chars;
`last_exit_code` integer or `null` (null while a command is in-flight); `progress_counter` monotonic
int bumped on every genuinely forward step; `quiet_until` suppresses dead-peasant alarms until its
UTC time; `expected_done_by` only informs (overshoot → suspect, not dead); `subagents` is `null`
unless `phase == subagents` (rollup shape in `peasant-comms.md` → A4).

---

## `run.json` — run metadata (one writer = the Threadmill)

One safe = one run. Protocol rules — lifecycle, `--run` mode, CAS takeover, reconstruction — in
`safe-protocol.md` → Run metadata. The shape:

```json
{
  "schema_version": 1,
  "run_id": "2026-06-12-chat-platform",
  "title": "Chat platform build-out",
  "created": "2026-06-12T09:00:00Z",
  "updated": "2026-06-12T14:32:00Z",
  "status": "running",
  "launch_mode": "auto",
  "remote": "origin",
  "base_branch": "main",
  "worktrees_root": "../<project>-worktrees",
  "handoff": "docs/handoffs/2026-06-12-chat-platform.md",
  "plan_source": "docs/plans/chat-platform/",
  "waves": {
    "current": 2,
    "total": 3,
    "members": { "1": ["m1"], "2": ["m2", "m3", "m4"] },
    "launched": { "m1": "2026-06-12T09:05:00Z", "m2": "2026-06-12T11:02:00Z" }
  },
  "threadmill": {
    "session_label": "threadmill-2026-06-12-a",
    "last_monitor_pass": "2026-06-12T14:32:00Z",
    "takeover_at": null,
    "predecessor": null
  }
}
```

- **`status`** — `running | winding-down | complete`. `winding-down` is written as cleanup step 1,
  so an interrupted cleanup is detectable on the next boot.
- **`launch_mode`** — `auto | manual` (`launch-modes.md`). The ONLY field asked of the user when
  reconstructing a missing `run.json` from the handoff + agent files.
- **`handoff` / `plan_source`** — bind the run to its handoff document and originating plan.
- **`waves.members` is a CACHE** — the agents' `depends_on` DAG is the truth. On mismatch,
  recompute from the DAG; never trust `members` over it. `waves.launched` stamps the dispatch UTC
  per agent.
- **`threadmill.session_label`** — the current Threadmill incarnation; `--run` refuses to fold when the
  committed label isn't yours (unless the CAS takeover).
- **`threadmill.last_monitor_pass`** — folded on material transitions + the `safety_fold` cadence
  (the minute-grade Threadmill clock is `threadmill.jsonl`, Beat tier below). This (with `takeover_at`)
  older than `timeouts.T_threadmill_dead` → Threadmill presumed dead; cross-machine observers judge by
  this file, same-machine by `threadmill.jsonl`.
- **`threadmill.takeover_at` / `threadmill.predecessor`** — audit of the last CAS takeover.

Written only via `safe-write.mjs --run` (folds the local mirror `.threadmill-run.local.json`, env
`RUN_FILE`; requires `AGENT_ID=threadmill`). Created at wave 0 in the same ritual step as the handoff;
deleted by the end-of-run ritual.

---

## Approvals record — `<SAFE>/approvals/<id>-<slug>.json` (the ready-to-build gate)

One record per milestone; exists only when the run uses the human ready-to-build gate. **The gate
is active for a member when `workflow.ready_gate` is non-empty OR the member's agent file carries
a stamped `approval` block** (a `--ready-gate <tier>` bootstrap stamps it even while the knob
stays `[]` — the stamp, not the knob alone, is what runtime checks key on; a CLI-requested gate
must never silently not fire). Path: `<SAFE>/approvals/<id>-<slug>.json`, where `<SAFE>` is
resolved by the safe-dir resolver — `.safe/`; a repo carrying ONLY a legacy `.ledger/` or
`.agents-hub/` is a HARD ERROR printing the one-command migrate hint
(`node ~/.claude/skills/threadmill/bin/safe-write.mjs --migrate-legacy`), never a silent
fallback — contract text uses `<SAFE>` and never hardcodes a record dir. An approval entry is
written only on an explicit human approval — the
human runs the printed one-liner, or the Threadmill relays an approval the human explicitly gave
(decision 0501); **the AI never approves anything itself.**

```json
{
  "schema_version": 1,
  "id": "m3",
  "slug": "chat-api",
  "spec_path": "<SAFE>/planning/milestones/m3-chat-api.md",
  "escalated": [],
  "approvals": {
    "engineer": {
      "by": "marek",
      "at": "2026-07-02T14:05:00Z",
      "via": "one-liner",
      "spec_sha": "<sha256 of the spec file's exact bytes>",
      "note": null
    }
  }
}
```

- **`spec_path`** — the milestone document this record gates (the spec the human approved).
- **`approvals`** — a map **keyed by tier** (`engineer` | `product`); there is **no `tier` field
  inside entries**. Entry fields: `by` (who approved), `at` (UTC ISO), `via` (short free-form
  channel label, e.g. `one-liner`), `spec_sha`, `note` (free text or `null`).
- **`spec_sha`** — sha256 over the **exact file bytes** at `spec_path` at approval time — no
  normalization, never frontmatter-only. This is the hash-bind (decision 0503): any later edit to
  the spec flips that tier's approval stale and forces a re-ask; an approval counts only while the
  doc's sha256 still matches.
- **`escalated`** — tier names added at approval time (an engineer escalates a milestone to
  `product` by adding that tier here — decision 0502's mechanism). Starts `[]`; tiers only ever
  add — the AI may add one on explicit human instruction but never removes one.
- **Effective required tiers** at ANY check = the stamped `approval.required` ∪ the record's
  `escalated` list. `approval.required` is the tier list stamped into the milestone's
  `agents/<id>.json` at bootstrap: the union of `workflow.ready_gate` and the milestone document's
  `approval:` flag (the tier-union rule, decision 0502).
- **Derived `status` — never stored, always recomputed:** `ready` iff EVERY effective-required
  tier has an entry whose `spec_sha` equals the current spec's sha256; `stale` iff any
  effective-required tier's entry mismatches the current sha; else `pending`.
- **Fail-closed:** when `workflow.ready_gate` is non-empty, an agent file lacking `approval`
  metadata counts as UNMET approval; and a stamped `approval` block is enforced even when the
  knob is empty (see the active-gate rule above).

---

## Beat tier — local telemetry files (off-git)

Live in `multi_agent.local_beats_dir` (default `/tmp/claude/safe/<repo-slug>/`). Ephemeral by
design — never committed, dies with the machine; durability lives in the git tier
(`safe-protocol.md` → Two tiers). Its files:

- **`<id>.jsonl`** — append-only, one JSON line per beat, written by the agent's OWN loop at step
  boundaries targeting ≤60s (via `bin/safe-run.mjs` / `bin/safe-beat.mjs`; detached
  `while sleep` touchers are forbidden — they mask hangs). The beat line:

  ```json
  {"ts": "2026-06-05T14:31:50Z", "id": "m3", "phase": "implementing",
   "step": "writing failing test for event subscription",
   "last_cmd": "npm test -- event-bus.spec", "last_exit_code": 0,
   "progress_counter": 47, "attention": null}
  ```

  Enums/ranges as in `beacon` above. `attention` is `null` or a short reason —
  `"THREADMILL-STALE"`, `"blocked: <why>"`, `"ack:<line-hash>"`, `"done"` — the Threadmill's watcher
  greps it and wakes immediately. The column is an opaque pass-through, so a value the reader does
  not know is still surfaced verbatim rather than dropped.
- **`threadmill.jsonl`** — the Threadmill's own beats, appended on every wakeup/pass; its tail age is the
  same-machine Threadmill-liveness clock (`timeouts.T_threadmill_dead`).
- **`inbox-<id>.md`** — the Threadmill→Peasant fast lane; polled by the Peasant at every beat, each
  consumed line acked with `ack: <line-hash>` in its `<id>.jsonl`. With
  `multi_agent.context_fill_nudge` on it also carries the context-fill auto-nudge (see above).
- **`<id>.metrics.jsonl`** — the context-fill series, appended only by `bin/panel-metrics.mjs
  --report`: one `{ts, context_fill, tokens_used?, tokens_remaining?, estimated?, nudge?}` object
  per line. `estimated: true` marks a figure that did not come from `--fill`; `nudge: <h>` marks
  the point that fired the auto-nudge, and is its latch.
- **`confer/<confer-id>.{md,jsonl,lock}`** — a cross-model discussion's off-git transcript, signal
  lane, and turn-token guard (the `threadmill-confer` skill; `confer-protocol.md`). Like the rest of
  the tier, ephemeral — only the discussion's distilled outcome is folded to git, once.

The old `.agent-heartbeat` file is **superseded by the beat file's mtime** — one artifact fewer.
Same-machine liveness = beat tail/mtime; cross-machine liveness = branch commits + git folds — and
only with the `safe.push` mirror ON (`safe-protocol.md` → *Where the safe lives*).

---

## Lock file — `locks/<resource>.lock.json` (e.g. `migration`)

Held by one agent at a time, acquired/released through `bin/safe-write.mjs`. Existing fields
(`holder/reason/acquired/expires`) plus the section-4 additions for liveness-based recovery and
corruption-safe takeover (`safe-protocol.md` → Lock recovery):

```json
{
  "holder": "m3",
  "reason": "m3 adds <table> table",
  "acquired": "2026-06-05T14:00:00Z",
  "expires": "2026-06-05T14:30:00Z",

  "state": "held",
  "suspect_since": null,
  "suspect_by": null,
  "holder_branch": "m3/chat-api",
  "holder_last_commit": "abc1234",
  "holder_last_heartbeat": "2026-06-05T14:32:11Z",
  "holder_beacon": { "phase": "apply-migration", "step": "running DDL", "expected_done_by": "2026-06-05T14:10:00Z" },
  "fence": 7,

  "taken_over_from": null,
  "taken_over_by": null,
  "takeover_reason": null,
  "takeover_observer": null,
  "takeover_at": null
}
```

- **`state`** — `held | suspect | released` (the single source of truth for "may DDL proceed"; a
  takeover ends in `released`, not a fourth state). Release and reclaim write a **`released`
  tombstone that preserves the (bumped) `fence`** — the file is never deleted, so the fencing token
  stays monotonic across the resource's whole life and a revived stale holder can never match a
  future acquire's fence. A fresh `--acquire-lock` reads the tombstone's fence and bumps it again.
- **`suspect_since` / `suspect_by`** — stamped by `--suspect-lock <name>` (allowed for ANY agent;
  requires the lock `held` and the holder not yourself; idempotent). They gate the reclaim:
  `--reclaim-lock` (Threadmill-only) refuses unless `state == suspect` AND `now − suspect_since ≥
  multi_agent.lock_takeover_grace`.
- **`expires`** — **REQUIRED, never null**: `acquired + multi_agent.lock_ttl` (30m default;
  `--ttl` / `SAFE_LOCK_TTL_MIN` to tune). The backstop only — liveness does the real detection.
  TTL expired AND no live Threadmill → run `/threadmill-resume`; a claimant never seizes the lock itself.
- **`holder_branch` / `holder_last_commit`** — let an observer cross-check liveness via `git log -1 holder_branch` (the most-trusted liveness signal).
- **`holder_last_heartbeat`** — copy of the holder's liveness clock, refreshed on every git fold while held (`--beacon` updates held locks in the same commit), so a claimant doesn't have to open the holder's whole agent file.
- **`holder_beacon`** — snapshot of the holder's beacon (`phase`/`step`/`expected_done_by`); what distinguishes "a migration legitimately taking a while" from "hung."
- **`fence`** — monotonically increasing **fencing token**, bumped on every acquire AND every takeover. The corruption-safety keystone: a revived holder re-checks before any DDL — `--check-lock <name> --fence <n>` compares the live `fence` against the value it recorded (in `.agent-session.md`, or `resume.locks_held` when that file is gone) at acquire time; `LOST` (exit 3) means it lost the lock and must abort.
- **`taken_over_*` / `takeover_*`** — audit fields written only on a takeover
  (`taken_over_from/by`, `takeover_reason`, `takeover_observer`, `takeover_at`), mirroring the
  `human-escalations/` entry.
