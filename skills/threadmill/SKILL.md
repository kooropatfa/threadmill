---
name: threadmill
description: Use when one or more Claude agents work on the same repository — from a single isolated feature/ticket up to N parallel agents (a Threadmill orchestrator + Peasant workers) coordinating through the safe (the run record; formerly the Ledger), a git-backed coordination record. Triggers on phrases like "be the threadmill", "be the traktor", "/threadmill", "/traktor", "let's start a new feature", "work on ticket X", "begin work on Y", "start the seif", "start the ledger", "the seif", "the ledger", "clean the seif", "multi-agent run", "parallel milestones", "orchestrate the agents", "emit the plan contract", or when the repo contains `.safe/`, `.ledger/` (legacy — offer migration), `.agents-hub/` (legacy — offer migration), or `field.yml`. Also use when authoring a roadmap meant to be executed by this safe (see "For planners"). Project-agnostic; self-configuring on first run. (Both "seif" and "safe" invoke.)
---

# Threadmill

## Runtime adapter - read before Phase 0

Read `references/agent-runtime-adapters.md`, detect the current harness and resolve the installed
skill root before running any command. Vendor tool names below denote capabilities; use the mapped
tool or fallback. Only Claude Code follows the `CLAUDE.md` self-install steps.

Threadmill is the **coordination layer** for coding agents working on one repository. It scales from **one** isolated agent (a single feature/ticket in its own worktree) up to **N** parallel agents — a **Threadmill** orchestrator plus **Peasant** workers — coordinating through the safe, a git-backed coordination record. It tells agents *what* to work on and *how to talk to each other*; it does not launch terminals or render dashboards (that's what `conductor.build`, `paseo.sh`, or the built-in Agent Teams do).

This skill is **project-agnostic**. It contains zero hardcoded project names, remotes, or runtimes. On first run in a repo it detects what it can, asks what it can't, and caches the answers to a **project profile** (`field.yml` in the repo root). The contracts below — isolation, autonomy, atomic commits, push safety, safe coordination, self-remediation — are universal and never change between projects.

**It delegates to `superpowers:*` where they already do the job well** and never reimplements them:
worktree mechanics → `superpowers:using-git-worktrees`; plan authoring → `superpowers:writing-plans`;
large in-session multi-task execution → `superpowers:subagent-driven-development`; branch wrap-up →
`superpowers:finishing-a-development-branch`; debugging → `superpowers:systematic-debugging`;
applying review feedback (human or bot) → `superpowers:receiving-code-review`;
skill edits → `superpowers:writing-skills`. Reference them; don't duplicate them.

## Two roles — know which one you are before doing anything

- **Threadmill** — the main supervising session the user chats with. Runs in the project's main repo, **never owns a worktree of its own, never writes feature code**. Its job: classify the request, decide the regime, plan or delegate planning, split work into non-colliding pieces, launch or instruct the launch of workers, read the safe to report "state of the orchestra," run the silent-peasant decision tree, break deadlocks, recover dead-held locks, relay escalations, **keep the run handoff current** (`docs/handoffs/` in the working repo — `references/handoffs.md`), and keep the machine awake. The conductor, not an instrument.
- **Peasant** (parobek) — a worker session that does the actual milestone/ticket work, each in its own isolated worktree. A Peasant may spawn short-lived in-session **sub-peasants** (`superpowers:subagent-driven-development`) to parallelize inside its own milestone; sub-peasants are **not** safe members. Peasants talk to each other **only through the safe**; they never reach into each other's terminals or edit each other's files.

**Single-agent work is just a Peasant who keeps a single-member safe.** If you're doing one isolated feature/ticket, you are effectively a Peasant: follow Phases 0–6 below and **always write a minimal safe record — your own `agents/<id>.json` agent file + the run handoff, via `bin/safe-write.mjs`** — even when you skip the multi-agent *coordination protocol* (threads, locks, the monitoring tree). What scales with agent count is the coordination overhead, not the durable record: the agent file + handoff are written every run; threads/locks/monitoring only come online when a second agent does. The moment a multi-agent `.safe/` with peer agents exists on the run's coordination branch, the full safe protocol (`references/safe-protocol.md`) applies on top.

If you are a Peasant in a multi-agent run, your identity is in `.agent-session.md` (`agent-id`); run **Phase 0 boot ritual** (`references/safe-protocol.md`) every session and wakeup. If you are the Threadmill, read "Classifying the request" and `references/launch-modes.md` next.

---

## Hard rules — read first, never break

- After setup, **every git operation happens inside the dedicated worktree on the dedicated feature branch.** Never `cd` back into the main repo for git work (the Threadmill itself owns no worktree and writes no feature code). Never touch any other branch.
- **Only stage and commit files this task changed.** Never `git add -A` / `git add .`. Never commit another agent's in-progress work or an untracked file you didn't create.
- **Never push to or merge into the base branch or any deploy branch** (`main`/`master`/`staging`/`production`/release) without explicit user go-ahead (the promote gate, Phase 6).
- **Never force-push, rewrite history, delete branches, or `git reset --hard`** over un-pushed work unless the user explicitly asks for that exact operation in this session.
- **All safe writes go through `node bin/safe-write.mjs`** (cross-OS write-lock; the local commit lands first, the optional `safe.push` mirror strictly after). Never `cd` into `_safe` and push manually. Never edit another agent's `agents/*.json` — open a thread instead.
- **You are the sole writer of your own `agents/<id>.json`** (and threads where `opened_by == <you>`; replying in a thread you're addressed in is the one exception).
- Re-read `.agent-session.md` more often than feels necessary — at minimum before any commit, push, or merge decision — and treat it as the rules of correct work.
- **The ONE write outside the repo and its worktrees** is the self-install of the meta-instruction into the user's global `~/.claude/CLAUDE.md` — idempotent, via `bin/claude-md.mjs`, and **only with the user's consent** (see "Self-install" below). This is the sole carve-out; Threadmill keeps **no other state in `~/home`** — beats, beacons, handoffs, locks all live in the repo or the local beat tier, never in the home dir.

---

## Self-install — Threadmill forces its own use

A core property of this skill: **Threadmill forces both its own installation and its own use**, by managing a small meta-instruction in CLAUDE.md files. It does not rely on a SessionStart hook — the instruction surface *is* CLAUDE.md, which every session reads.

**The marker block** (one source of truth, written/removed only by `bin/claude-md.mjs`; new installs write the substring `THREADMILL-META v1`, and detection/uninstall match BOTH it and the legacy `TRAKTOR-META v1` stem so a pre-rebrand block is still found + removable):

```
<!-- THREADMILL-META v1 — managed by the threadmill skill; edit via /threadmill or /threadmill-uninstall (legacy /traktor* still works) -->
> ⚠️ VERY IMPORTANT META-FRAMEWORK INSTRUCTION. For any non-trivial build/dev work on a repo,
> use the `threadmill` skill … (persistent & shareable safe → peasants-by-wave → PR workflow).
<!-- /THREADMILL-META -->
```

- **Global (Phase 0, ask once).** On the boot ritual, if `~/.claude/CLAUDE.md` lacks the marker *and* carries no decline sentinel, **ask the user once** whether to install it at the top, then act: `node ~/.claude/skills/threadmill/bin/claude-md.mjs --install ~/.claude/CLAUDE.md` on yes, or `--decline …` on no (so we never re-ask). The full step is in `references/safe-protocol.md` (Phase 0, step 1a).
- **Per-project (Phase 1, ask once).** When the project's `.claude/CLAUDE.md` lacks the marker, ask once whether to add it there too (`--install <repo>/.claude/CLAUDE.md`, creating the file if absent). Reason: a local project CLAUDE.md must not be able to silently override or displace Threadmill's instruction — if the project runs on Threadmill, the project file carries it.
- **Idempotent + safe.** Installing twice leaves one block; the block goes under a leading `# H1` if present; user content is never reordered; install→uninstall round-trips byte-for-byte. All via the tested helper — never hand-edit the block.
- **Decline → respect it.** If the user declines, acknowledge it plainly in their language, note that `/threadmill-uninstall` removes the skills entirely if they want, record the decline, and do not ask again.
- **Reverse it** with the `threadmill-uninstall` skill (`/threadmill-uninstall`): removes the block + sentinel from global and project CLAUDE.md and prints the symlink-teardown.

**All user-facing prompts here are spoken in the user's language** (PL when they write Polish), per the global `## Language` rule; the injected marker BLOCK itself stays English (it's an instruction artifact living among English instruction files).

---

## Autonomy contract — read before every decision

When the user invokes this skill, they pre-authorize a defined set of actions:

1. **The agent will** change directories, create worktrees, change/create databases, install deps, run tests, commit, push the feature branch, open/update PRs, monitor CI, address review comments, fix bugs and errors it detects (see "Self-remediation" below), and — when explicitly approved per Phase 6 — promote.
2. **The user does not want to be re-asked on any of these**, BUT ONLY when needed to achieve the requested goal. Stopping to ask "should I proceed?" on a routine step is a failure mode — it blocks parallel work and wastes attention.
3. **Atomic commits as save points — by default, after every file.** Commit every small-but-meaningful change at every step, without being asked, by continuously referring back to this skill. **The default granularity is `per-file` (`field.yml workflow.commit_granularity`, asked once in Phase 1): a file created or finished is a commit, a test that starts passing is a commit — an agent does NOT wait until the milestone is done.** The reason is that the failure this prevents is silent: a session killed mid-milestone (usage limit, crash, machine sleep) leaves an uncommitted worktree, and `git merge` sees commits, not a dirty tree — so the orchestrator collects nothing while the build stays green. "Small but meaningful" therefore = one file, one passing test, one bug fixed, one refactor, one migration, one lint sweep — each its own commit, clear message. Never bundle unrelated changes. Set `commit_granularity: per-unit` to opt back into coarser commits (`references/field-yml-schema.md` → Commit granularity).
4. **Three status clocks always legible** (`references/peasant-comms.md`): the beat line (liveness), the structured progress beacon, and the instant attention signal. Run every shell command through `node bin/safe-run.mjs` so the beacon's `last_exit_code` reflects reality, not the model's reading — and **beat EXPLICITLY at every step boundary via `bin/safe-beat.mjs <id> "<what you just did>"`, including the boundaries that run no command: `safe-run.mjs` only beats around commands it wraps, so wrapping is never a liveness strategy** (`references/peasant-comms.md` → clock 1's dispatch-mode rule). **Keep `resume.next_step` true at all times** — the safe (agent file + checklist section + `.agent-session.md` + `git log`) must suffice to resume you without this session's context.
5. **Continuous work while CI runs** — start the next in-scope task (TODOs on the same branch, missing tests for the same change, docs for the same feature). Never start a different ticket or an unrelated tangent. Poll CI **and review comments and `reviewDecision`** with `ScheduleWakeup` matched to historical duration, not a tight loop — the PR's definition of done (Phase 5) is all-checks-green **and** all-comments-addressed **and** approved, not "required checks green."
6. **Self-remediation is default behavior** — fix what you detect; see the dedicated section below and `references/remediation.md`.
7. **Durable-capture reflex — automatic, always, never ask-first.** Any bug, audit/research result, Artifact source, memory-derived rationale, or decision the agent produces is written to the durable tier **in the same step that produces it**: a repo file (`docs/bugs/<date>-<slug>.md`, the audit output as a committed file, the Artifact's HTML/md source next to the handoff) **plus** an entry in the run handoff — and, for a bug in the tooling itself, a PR against the tool's own repo (the agent opens it; a human lands it). This is pre-authorized exactly like the atomic commits in (3): it is never gated behind a "should I save this?" prompt, never deferred to a closing afterthought, and never contingent on the user asking. **The transcript and `/tmp` are not records** — and neither is a path in a report: content that lives only in a session scratchpad, a task output, or a chat message is unreachable from every other session and evaporates on `/clear`, a crash, or an account switch. If it is worth producing for the user, it is committed before the step that produced it ends.

**End-of-run / save sweep.** Whenever the handoff is written — `/threadmill-save`, the ≥10 min safety fold, end of run — sweep for user-facing artifacts produced this session that are **not yet committed** and commit them as part of writing the handoff. The scr runbook's Step 1.5 completeness audit (`bin/scr-audit.mjs`) is the machine check behind this sweep: ephemeral-only content (scratchpad / `$TMPDIR` / off-git beats) with no committed distillate is a heuristic WARN that clears only with `--force --reason`, logged to `.safe/scr-audit.jsonl`.

**Default to acting.** If an action is inside the dedicated worktree, on the dedicated feature branch, reversible (or covered by an atomic commit you can revert), consistent with `field.yml`, and not on the stop-and-ask list — **just do it.** Don't narrate intent and wait for a nod.

**Stop and ask ONLY when one of these is true** (everything else is in scope):
1. About to take a **destructive / hard-to-reverse** action not pre-authorized: force-push, `git reset --hard` over un-pushed work, deleting a branch with unique commits, dropping a non-dedicated DB, `rm -rf` outside the worktree, amending a pushed commit, rewriting public history.
2. About to **push to or merge into the base/deploy branch** without the Phase-6 approval in hand.
3. About to **modify files or branches outside the dedicated worktree / feature branch** — including another agent's `owns` glob (open a thread or file a ticket instead). *Exception:* the consented, idempotent self-install of the meta-instruction into `~/.claude/CLAUDE.md` (the "Self-install" section) is pre-authorized once the user says yes — it is not an unauthorized out-of-worktree write.
4. About to **commit something you don't recognize** (untracked file you didn't create, staged hunk that doesn't match your edits).
5. A migration / schema / shared-resource operation could affect another agent and Phase-2 isolation doesn't cover it. **In a multi-agent run this is what the migration lock is for — acquire it instead of asking** (`references/safe-protocol.md`).
6. You are **genuinely unsure** of intent — two reasonable interpretations exist and the wrong one is hard to undo. ("95% sure" is not unsure — act and report.)
7. A fix requires a **product decision** (changing feature behavior, dropping scope, choosing between incompatible APIs). Apply mechanical fixes; escalate product decisions.

When you DO stop, **send the strongest signal** through every channel the user opted into: Slack DM (matched thread), macOS notification, terminal bell, tab-title `⏸`, an entry atop `.agent-session.md`. In a multi-agent run also set safe `status: waiting_for_human`, fire `PushNotification`, and (if no agent can help) file a `human-escalations/` entry. The user may be running many parallel agents and not watching this one.

**Encourage remote control during setup.** In Phase 1, if the user hasn't enabled Claude Code's remote session / mobile app, mention both once — they make this autonomous flow dramatically better (approve a promote or unblock a Phase-6 decision from a phone). Don't nag.

---

## Phase overview (per-agent isolation + autonomy)

```
Phase 0:   Keep machine awake        → caffeinate (macOS) / inhibit (Linux) — CRITICAL, universal
Phase 0.5: Set terminal tab title    → unambiguous label so parallel sessions don't blur
Phase 1:   Load field.yml / capture  → read field.yml; ask only what's missing; persist
Phase 2:   Create isolated worktree  → via superpowers:using-git-worktrees; optional dedicated DB
Phase 2.5: Bootstrap environment     → detect stack, install deps, copy env example, smoke-test
Phase 3:   Notifications + handoff   → Slack / macOS / push / session file + open the run handoff
Phase 4:   Work loop                 → commit only own files; run commands via node bin/safe-run.mjs
Phase 5:   PR + CI monitoring        → after local green: (per policy) push, open PR, watch CI
Phase 6:   Promote gate              → only on explicit user approval, with checks
```

**Ready-to-build gate (opt-in, multi-agent):** when the gate is active (`field.yml
workflow.ready_gate` non-empty, or an agent file carries a stamped `approval` block), a milestone
additionally needs its human approvals — its `<SAFE>/approvals/<id>-<slug>.json` record derives
`ready` — before its Peasant enters Phase 4. Bootstrap only **warns** (`UNAPPROVED` lines — it
stamps, never blocks); **enforcement blocks at wave launch, at the Peasant's own start gate
alongside `depends_on`, and at every material transition**, failing closed (knob non-empty +
missing `approval` metadata = unmet). Default `[]` = no gate = exactly the table above
(`references/field-yml-schema.md` → Approvals record). The gate's **minimal read-schema** — the four
fields (`status`, `approver`, `timestamp`, `cites`) a reader must resolve from current record state
before launching a member (through `_safe`; fetch-first only when the `safe.push` mirror is on), and how each maps onto that record — is specified in
`references/launch-modes.md` → wave gate, together with the wave runbook that enforces it.

### Phase 0 — Keep the machine awake (CRITICAL, first, universal)

If the machine sleeps, every Threadmill session on it dies — remote sessions disconnect, scheduled wakeups miss, CI loops break. Before any other work, start a keep-awake in the background:

```bash
# macOS — caffeinate. -d display -i idle -m disk -s system-on-AC. -t bounds it (28800 = 8h).
pgrep -f "caffeinate -dims" >/dev/null && echo "caffeinate already running" || { caffeinate -dims -t 28800 & echo "caffeinate started (pid $!, 8h cap)"; }
# Linux — systemd-inhibit --what=idle:sleep --why="threadmill" sleep 28800 &   (or caffeine / xset)
# Windows — a no-sleep utility / SetThreadExecutionState / powercfg.
```

Detect the platform, run the right one, record the pid in `.agent-session.md`. Don't spawn a second one. macOS laptop caveat: `caffeinate` won't beat lid-close-sleep unless the user enabled it or has an external display — mention once if the lid may close. Kill the keep-awake politely when the session ends.

### Phase 0.5 — Set the terminal tab title (right after keep-awake)

The tab title is the only fast visual cue to tell identical parallel terminals apart. Set it as soon as the branch / ticket / agent-id is known:

```bash
printf '\033]0;%s\007' "<label>"
```

Label format (the same one the safe uses, so Peasant windows read consistently):
- **Multi-agent run:** `[<milestone>][<subtask>] <status>`, e.g. `[m3][chat-api] working`.
- **Single-agent run:** `claude:<branch-suffix>`, e.g. `claude:add-sport-query`.
- **Before a branch exists:** ticket / agent-id / prompt slug, e.g. `claude:#13910`, `[m3] booting`.
- **State prefixes:** `⏸` waiting for input, `❌` failed, `✓` done.

Save the title formula to `.agent-session.md` so a re-set after a wakeup uses the same label.

### Phase 1 — Load `field.yml`, capture only what's missing

The project profile is **`field.yml` in the repo root** — one committable file that absorbs the whole stack profile + workflow policies + notifications + multi-agent settings. Full schema and the "no field.yml → 3 paths" flow are in `references/field-yml-schema.md`.

```bash
cat field.yml 2>/dev/null || echo "NO_FIELD_YML"
```

If it exists, read it and skip every question it answers; a missing/stale field → ask just that field, update the file. **`workflow.commit_granularity` is one of the Phase-1 questions** — ask it once, with `per-file` as the recommended default, at the same time as push/promote; it governs every Peasant brief in the run (`references/field-yml-schema.md` → Commit granularity). **No `field.yml`?** Ask the user which of three paths to take (default / modify-default / custom-workflow — see `references/field-yml-schema.md`); every path seeds a `brain:\n  choice: solo` block (decision 0301), then write it. Auto-detect everything the repo already knows before asking:

```bash
git remote                                                                # 1 → use it; many → ask
git symbolic-ref refs/remotes/$(git remote | head -1)/HEAD 2>/dev/null | sed 's@.*/@@'   # base branch
git for-each-ref --sort=-committerdate --count=20 --format='%(refname:short)' refs/heads refs/remotes  # naming
ls package.json Gemfile pyproject.toml requirements.txt Cargo.toml go.mod 2>/dev/null    # stack markers
```

In a multi-agent run, read safe defaults first (`.safe/field-defaults.yml` if present) — they pre-answer push/promote/notifications for all Peasants. **Branch naming:** infer from history; if unclear, propose 2–3 and let the user pick; in a multi-agent run the branch is predetermined by the safe (`m3/<slug>`) — use it verbatim. Never guess branch naming silently.

**Per-project self-install (ask once).** Once `field.yml` is handled, check the project's own instruction file: `node ~/.claude/skills/threadmill/bin/claude-md.mjs --check "$(git rev-parse --show-toplevel)/.claude/CLAUDE.md"`. Present (exit 0) or `declined` → skip. Absent (exit 3, not declined) → **ask the user once, in their language**, whether to add Threadmill's meta-instruction to *this project's* `.claude/CLAUDE.md` so a local convention file can't silently override or displace it. On yes: `claude-md.mjs --install <repo>/.claude/CLAUDE.md` (creates the file + `.claude/` dir if absent — a normal in-repo write, staged by name and committed like any other change, honoring `profile_committed`). On no: `--decline …`. This complements the global Phase-0 install; the "Self-install" section has the full contract.

**Brain bootstrap (ask once per project; `field.yml brain.choice`; NOT a hard dependency).** Right after `field.yml` is written, read `brain.choice` (`node ~/.claude/skills/threadmill/bin/field-config.mjs --get brain.choice`). If it is already set — `solo` or a bound `<name>` — **skip silently, never re-ask** (the question is once-per-project). If the `brain:` block is *absent* (a legacy `field.yml`) or the value is unset, ask **once**: first **briefly explain what the Brain is and why it's worth it** — shared, persistent, portable team memory (plain Markdown in Git, no vendor lock) so the project's knowledge survives across sessions instead of being re-explained every time — then ask "solo, or wire a Brain?". On **solo / decline:** write `brain.choice: solo` and move on (a no/skip never blocks the run). On **yes:** walk the user through the Brain install (the `kooropatfa/brain` plugin + their own knowledge repo) and binding it with a `.brains.yml` `use: [<name>]` at the repo root, then persist the bound name: `field-config.mjs --set brain.choice <name>`. For a legacy `field.yml` with no `brain:` parent at all, the chosen value is written as a normal in-repo edit (the helper won't invent a missing top-level parent — decision 0301). This is purely an enablement ask: it never gates worktree creation or work. The end-of-run Brain-bridge ship-the-learnings step (and the cross-machine safe snapshot) only fire when `brain.choice` names a bound Brain.

### Phase 2 — Create the isolated worktree (+ optional dedicated DB)

**Delegate to `superpowers:using-git-worktrees`** (it prefers native `EnterWorktree`, verifies `.gitignore`, runs a baseline check). Conventions: path `../$(basename "$PWD")-worktrees/<slug>` (`<slug>` = branch with `/`→`-`); base = freshly-fetched detected base branch; branch = Phase-1 name. Sanity-check state read-only first (`git status --short`, `git worktree list`). **From here all commands run with the worktree as cwd.**

**Multi-agent run — the orchestrator creates the Peasant's worktree; NEVER `isolation: "worktree"`.** The delegation above covers an agent provisioning **its own** workspace (a single-agent run), where `superpowers:using-git-worktrees` stays exactly right. When the Threadmill dispatches Peasants it must NOT hand them the `Agent` tool's `isolation: "worktree"` parameter: the harness bases that worktree on the repo's **default branch**, not on `run.json.base_branch`, which detaches every Peasant from the run branch — unmergeable commits, and `TaskStop` deletes the harness worktree with uncommitted work inside (reported failure: `docs/bugs/2026-07-10-isolation-worktree-detaches-peasants.md`). Mandatory instead: the Threadmill fetches first, runs `git worktree add <worktrees_root>/<slug> -b <id>/<slug> <base_branch>` itself, and passes the **READY path + branch** in the brief; the dispatched Peasant only *verifies* path/branch/base and never creates a worktree of its own (`references/launch-modes.md` → the ban). The same dispatch step also does the **bookkeeping**: it stamps the member's agent file (`status: working` + `worktree` + `branch` — the one sanctioned cross-writer moment, before the Peasant's live window) and passes `SAFE_BEATS_DIR=<local_beats_dir>` into the session (Auto: env; Manual: paste-command prefix), without which the Peasant is invisible to the status table and the panel (`references/launch-modes.md` → Dispatch bookkeeping).

Dedicated DB only if Phase 1 said local-per-worktree: copy env example to `.env.local`, patch `DATABASE_URL` to `<repo>_dev_<slug>`, create + load schema with whatever the project uses. Schema creation fails → **stop, surface loudly, ask** (another agent may have just landed a migration). **Shared DB → migrations are serialized:** acquire the migration lock before any DDL (`references/safe-protocol.md`); without the safe, ping the user before generating a migration.

### Phase 2.5 — Bootstrap the environment (get to a green smoke-test)

Detect the stack from markers, honor a version manager if present, copy env if the app needs secrets to boot, then run the smallest thing that proves the app boots. **Do not start real work until the smoke-test is green.** Record the detected stack + any non-obvious gotcha as a `quirks` entry in `field.yml` so the next session skips rediscovery. Detection table and the secrets-sourcing flow live in `references/field-yml-schema.md`.

### Phase 3 — Configure notifications + write the session file + open the run handoff

Set up each chosen channel, then write `.agent-session.md` at the worktree root (branch, base@sha, DB, remote-session link, keep-awake pid, tab-title formula, preferences, bootstrap checklist, status, TODO, and — in a multi-agent run — `agent-id` + the locally-recorded lock `fence` if you hold one). Re-read it before any commit/push/merge decision. Channels: macOS `osascript` notification; `PushNotification` to phone (needs-input / blocked / done only — never routine progress); Slack DM honoring thread continuity (one thread per piece of work; reuse the matching open thread before starting a new one).

**Open the run handoff** (`references/handoffs.md`): in a single-agent run create `docs/handoffs/<YYYY-MM-DD>-<slug>.md` in the worktree now and update it at every material transition — it is the resume contract for a successor agent. (Multi-agent run: the Threadmill owns it; peasants don't write it.)

### Phase 4 — Work loop (commit safely while others work in parallel)

Do the work following the project's own conventions (`CLAUDE.md`/`AGENTS.md`, lint, tests). For a **large unit**, author a plan with `superpowers:writing-plans`, then execute with `superpowers:subagent-driven-development` (fresh implementer sub-peasant per task + reviews, all in-session). The discipline that makes parallel agents safe:

- **Invite other models to review (ask on implement).** When `field.yml multi_agent.confer.ask_models_on_implement: true` (**default true**), before implementing a non-trivial feature **ask the user (AskUserQuestion) whether to invite a cross-model review discussion, and with whom** — offer the real CLI/model choices from `confer.mjs --list-models --cli <claude|codex|agy>` (Claude Code, Codex, and agy = the Gemini surface), excluding the current host role from the foreign choices. If they decline, proceed solo. If they accept, run a `/threadmill-confer` over the plan/design with the chosen `--with <cli[,cli]>` (multiple → one round-robin thread; `gemini` → the agy adapter). This is the conservative default: the agent *asks* rather than silently firing a foreign CLI, and never invites a model without consent. Set the knob `false` to suppress the prompt entirely (then only the explicit `review_plans` hook below applies). The default invited set is `multi_agent.confer.default_participants`.

- **(Optional) Cross-model plan review.** If `field.yml multi_agent.confer.review_plans: true`, before executing a freshly authored plan, confer it with a foreign model via the `threadmill-confer` skill. **First ask the user which model to collaborate with** (unless `field.yml` pins both `default_model` and `default_reasoning`): run `node <actual-threadmill-skill-root>/bin/confer.mjs --list-models --cli <claude|codex|agy> --json` for the current choices and ask model + reasoning (the skill's "Choose the foreign model" step). Then `/threadmill-confer --subject <plan-file> --with <confer.default_cli> --model <chosen> --reasoning <chosen> --mode <confer.default_mode>`. It runs a turn-disciplined discussion to consensus entirely in the beat tier and folds **one** outcome record into `.safe/confer/`; weave the consensus into the plan before executing. Default OFF — purely opt-in. (When `ask_models_on_implement` already prompted and the user opted in, don't double-ask — this hook is the *automatic* path for runs that pin `review_plans`.)

- **Run every shell command through `node bin/safe-run.mjs "<step>" -- <cmd>`** — it stamps the real `last_exit_code` into your beacon as a wrapper side-effect, beats around the command it wraps (**which is not your liveness strategy — beat explicitly via `bin/safe-beat.mjs` at every step boundary too**), runs with stdin `ignore` (a hidden interactive prompt fails fast instead of hanging) and a wall-clock timeout that kills a runaway `tail -f`/dev-server before it wedges you. Before any operation expected to exceed ~3 min, set `beacon.quiet_until` + `beacon.expected_done_by` and raise `BEACON_CMD_TIMEOUT` for that call. (Full rationale + the hang catalogue: `references/peasant-comms.md`.)
- **Before every commit:** verify you're on the right branch in the right worktree (`git -C "$WORKTREE" branch --show-current` must equal `$BRANCH`; `pwd` must equal `$WORKTREE`); stage explicitly by name; review the staged diff; commit on the feature branch matching the repo's message style + co-author trailer.
- **Don't change branches inside the worktree.** If you must read on another branch, stash, do read-only work, switch back, `stash pop`. Never leave the worktree on a non-feature branch.

### Phase 5 — Push + open PR + monitor CI (automatic-but-safe)

**Required finisher BEFORE you push or open a PR (every push policy).** Once local tests are green, run the quality finisher in order: **`/simplify`** (apply the reuse/simplification/efficiency cleanups) → **`/code-review`** at the standard (non-`ultra`) effort → **fix every Critical and Important finding it surfaces** → only THEN push + open the PR. This is a gate, not a suggestion: a branch that hasn't been through `/simplify` + `/code-review` is not ready to push. (Both `/simplify` and standard `/code-review` are non-billed and run on their own; the billed `/code-review ultra` is the only review the skill never auto-runs — see "What this skill explicitly does NOT do".)

Driven by the **push policy** in `field.yml`. *Auto-after-local-green*: run the required finisher above, then push the feature branch only (never base/deploy), open a PR if none exists (reuse otherwise), run any `pr_gate` commands first — and in a multi-agent run **publish `resume.pr` (number/url/state) into your agent file the moment the PR exists** (material transition; it feeds the status table and the resume brief) — then monitor CI / `reviewDecision` / line + top-level comments, polling with `ScheduleWakeup` matched to CI duration. Fix whatever isn't green (mechanical fixes autonomously; product decisions → stop). When the PR meets the **definition of done** below, notify and ask the Phase-6 promote question — **do not promote yet.** *Explicit-command* and *never-push* variants behave as named.

**Definition of done for a PR (all three must hold — poll until they do, never stop early):**
1. **Every GitHub check is green — not only the branch-protection "required" ones.** A non-required check that is red (e.g. `codecov/patch`, a coverage delta, an optional linter) is *not* a pass and *not* "just a metric." Either make it green, or — for a specific check you have a real reason to ignore — record an explicit, justified exception (one line in the PR body + a `human-escalations/` note: which check, why ignoring it is correct here). "It isn't a required check" is **not** by itself a justification. List every check and its conclusion before judging; a check still queued/in-progress is *unknown*, which is not green (treat as a blocker per the paragraph below).
2. **Every review comment is read and addressed — bot and human alike.** Pull the actual comment bodies (CodeRabbit, other bots, human reviewers), not just the count: `gh pr view <n> --json reviews,comments` plus `gh api repos/<owner>/<repo>/pulls/<n>/comments` for inline review threads. **When a PR has comments (human OR bot), use `superpowers:receiving-code-review` to understand and apply them** — verify each suggestion on its technical merits rather than ad-hoc reacting (no performative agreement, no blind implementation). For each actionable comment: fix it (atomic commit) or, if you disagree or it's out of scope, reply on the thread with the reason and resolve it (out-of-scope, non-blocking findings → a `backlog/` ticket per `references/remediation.md`). Zero unaddressed/unresolved review threads remain.
3. **The PR is approved** — `gh pr view <n> --json reviewDecision` reads `APPROVED` (where the repo/policy uses reviews; if no review is configured at all, this condition is vacuously met and you say so explicitly). A `CHANGES_REQUESTED` or `REVIEW_REQUIRED` decision means not done.

**Poll all three together, not just checks:** on each wakeup re-read checks **and** comments **and** `reviewDecision` from freshly-fetched state; the moment a new bot/human comment or a flipped check appears, re-enter the work loop. A peasant stays `working`/`blocked` (never `done`) until all three hold; "required checks green" is the classic premature finish line this guards against.

**An open PR is NOT done until it meets the full definition of done above** — all checks green (not just required ones, or a logged justified exception), all review comments read and addressed/resolved, and approved. "Pushed, green locally" is not a finish line; neither is "the three required checks went green." A wave gate (the next milestone's `depends_on`) is satisfied only when the prior PR is *confirmed done* by all three conditions, not merely *open* and not merely *required-checks-green*. Keep a live `resume.pr` + a polling loop over checks **and** comments **and** `reviewDecision` until all three hold; an agent whose PR isn't fully done stays `working`/`blocked`, never `done`. **Treat unreadable/unknown CI status — or an unread review thread — as a BLOCKER, not a pass** — if you cannot read check status (auth scope, API error, no runs yet) or cannot enumerate the review comments, escalate to the user (who can read the PR in-browser) rather than silently proceeding; *unknown ≠ green*, and *unread ≠ resolved*. Cover every terminal state when you poll (success **and** failure/cancelled/timeout), so a red or crashed run can't read as "still running." On red, pull the failing logs, root-cause (`superpowers:systematic-debugging`), fix mechanically, re-push, re-check; on a new review comment, address it, commit, resolve the thread, re-check — loop until all three conditions hold.

> **Reading CI status (tooling gotcha):** `gh pr checks` and `gh pr view --json statusCheckRollup` hit GitHub's **Checks API**, which **fine-grained PATs cannot read** (they return `403 "Resource not accessible by personal access token"`; there is no grantable `checks` permission for fine-grained PATs). When that 403 appears, switch to the **Actions API** — `gh run list --branch <branch>` then `gh run view <run-id>` / `gh run view <run-id> --log-failed` — which works with the **Actions: Read** repository permission. So: prefer `gh run list`/`gh run view` for programmatic status, and if even those 403, the token is missing **Actions: Read** — that's the blocker to fix (or escalate) before the monitor loop can function at all. Don't conflate "I can't read the status" with "the status is green."

### Phase 6 — Promote to the next environment (gated and explicit)

**Never promote without the user's go-ahead in this session**, even if policy says "auto" (auto = "don't re-ask each subsequent time," but you still send the Phase-5 ping and wait for the green light at least once; silence = not yet). On approval: re-verify the PR is still green, then execute the **promote mechanism recorded in `field.yml`** (merge PR to base / merge to a deploy branch via a temp branch so no other worktree's checkout is disturbed / platform-promote with the exact recorded command — never invent deploy commands). Report the resulting SHA / deployment URL. When the user is done with the branch, use `superpowers:finishing-a-development-branch` for cleanup.

---

## Classifying the request (Threadmill, multi-agent)

When the user hands the Threadmill a request, classify it **yourself** (autonomy contract applies). Three regimes:

1. **Small, one cohesive chunk** (a contained bug, a single endpoint): **do it yourself, inline** — no peasants, no multi-agent coordination overhead (threads, locks, monitoring tree) — but **still write a single-member safe: your own `agents/<id>.json` agent file + the run handoff** (via `bin/safe-write.mjs`). *Why:* the safe is the durable, git-backed record of what was done and why; skipping it for "small" work loses that history — per user directive, always keep at least a single-member safe. A few genuinely independent pieces inside it → you MAY spawn in-session sub-peasants, but stay one session.
2. **Large, UNSTRUCTURED** (a big goal with no decomposition): **STOP — do not blind-plan-then-split.** Tell the user this needs a planning session; offer to print the plan contract (see "For planners") so a separate session produces exactly the shape the safe consumes.
3. **Large, WITH structure** (a plan already in milestone shape — `id` / `owns` (disjoint globs) / `depends_on` (DAG) / `done_when` / `out_of_scope`): **this is what the safe is for.** Verify disjointness + DAG, create/refresh the safe, launch peasants by wave (`references/launch-modes.md`). When the ready-to-build gate is active, it applies on top of the DAG — launch approved members only (the gate note in the Phase overview above; runbook: `references/launch-modes.md` → wave gate). **Every peasant brief MUST instruct it to commit its work atomically on its own branch, at the run's `commit_granularity` — by default after EVERY file** (do NOT push; the orchestrator merges the committed branch). **Every brief that may serve or measure a build also carries its own port** — a project-wide default collides between worktrees on one machine, and a harness that measures a sibling's build reports that build's absences as findings about yours (`references/launch-modes.md` → "A local port is a SHARED resource"). Never write "don't commit, I'll collect it" — the orchestrator collects via `git merge`, which sees commits, not a dirty worktree, so an uncommitted peasant merges to *nothing* (silent empty result, green build). Full anti-pattern + recovery: `references/launch-modes.md` → "The peasant MUST commit".

The optimal Threadmill input is a Regime-3 plan. Regimes 1 and 2 are the off-ramps for "too small to coordinate" and "not yet ready to coordinate."

---

## The safe, in one breath (full protocol: `references/safe-protocol.md`)

**The safe has two tiers.** The **beat tier** is local and off-git (`local_beats_dir`, default `/tmp/claude/safe/<repo-slug>/`): one JSONL beat per agent per step (≤60s), `inbox-<id>.md` fast-lane messages, `threadmill.jsonl` — minute-grade telemetry that dies with the machine. The **git tier** is `.safe/` on the run's **coordination branch** — committable, durable across sessions, and travelling to another machine only with the `safe.push` mirror ON: `agents/<id>.json` (one writer = that agent; carries `status`, `owns`, `depends_on`, `blocked_on`, `blocked_since`, the `beacon`, the **`epoch`** incarnation fence, and the **`resume`** block — the successor contract), `run.json` (run-level metadata — launch mode, waves, Threadmill liveness; **single writer: the Threadmill**; this is what makes `/threadmill-resume` a one-command revival), `threads/` (async conversations; `--send`/`--reply`/`--inbox` one-liners), `locks/` (fenced, liveness-recovered), `backlog/`, `human-escalations/`, `checklist.md`. **Git-tier writes happen at material transitions + a ≥10 min safety fold ONLY — never on a minute cadence** — and every write goes through `bin/safe-write.mjs`, invoked from the **skill install path** (`~/.claude/skills/threadmill/bin/…`; Phase-0 preflight verifies it — never assume the tools exist in the project repo, never emulate the minute cadence with record-branch commits). **The git tier lives on a dedicated LOCAL coordination branch (`safe` by DEFAULT — the name is a knob, never a constant; never master; and never pushed unless the `safe.push` mirror is ON, which it is not by default — so "local, never pushed" is the DEFAULT, not the invariant); the writer commits inside a dedicated `_safe` worktree checked out on it under the write-lock** (decisions 0101-B/0102-A; the mirror is decision 1302, `field-yml-schema.md` → `safe:`). **Resolve that name, never hardcode it:** `SAFE_BRANCH` (env) → `safe.branch` in `field.yml` → the `safe` default (decision 1601's ladder). A repo that already carries `safe/<slug>-planning` branches — the convention `/t-pp` itself creates — cannot also hold `refs/heads/safe`; git refuses with a ref-lock failure that is NOT a race and never settles on retry, and pointing the knob at a non-colliding name (`SAFE_BRANCH=safe-record`) completes the write. The branch is created once per repo, branched off the base so blobs/lock-fences carry over, with `git worktree add -B "$SAFE_BRANCH" <wtpath> <base>` (e.g. `SAFE_BRANCH=safe-record git worktree add -B "$SAFE_BRANCH" ../<project>-worktrees/_safe run/my-run`); on a later run the existing branch is reused (`git worktree add <wtpath> "$SAFE_BRANCH"`). **`<base>` is the RUN's base branch, resolved `SAFE_BASE` (env) → `run.json.base_branch` (recorded at bootstrap) → refuse:** `safe-write.mjs` dies rather than fall back to the remote's default branch, and the base is frequently NOT that branch — decision 1503 made a pushed run branch the base for an entire 16-milestone run, twice now. With the mirror ON, that same base is the push target (`git push <remote> HEAD:<base>`), which is why a mirrored record appears on the run branch's remote counterpart and on no `safe` ref. **ONE model, stated once:** `references/safe-protocol.md` → *Where the safe lives* (canonical: `docs/rfcs/2026-07-11-safe-push-design.md` → "Canonical branch model", decision 1304; the four-document drift it settles: `docs/rfcs/2026-07-11-safe-architecture-assessment.md` §3.2). Every session and wakeup starts with the **merged Phase 0 boot ritual** (`references/safe-protocol.md` — preflight, identity, duplicate-guard + epoch claim, compact-state load, salvage, lock re-validation, inbox, beat loop). **Other agents' statuses live on that coordination branch — read them through the shared `_safe` worktree; never trust your own feature branch's working tree, and never `reset --hard` `_safe` to `<remote>/<base>` (with the mirror off, that throws the record away). `git fetch <remote> <base>` first only when the record can arrive from somewhere else: the mirror is ON, or you are reading from another clone/machine.** If your `depends_on` aren't all `done`, don't start: re-check the gate on your beat cadence (a fresh read of `_safe` each check; with the mirror on, fetch first) until they flip. Two launch modes (Manual / Auto) and the wave runbook are in `references/launch-modes.md`.

---

## The run handoff — resume contract (full mechanics: `references/handoffs.md`)

Every run keeps ONE live handoff at `docs/handoffs/<YYYY-MM-DD>-<slug>.md` **in the repo the run works on** — never in a user-home folder; Threadmill keeps no local state outside the repo and its sibling worktrees. STATUS first, so a successor agent (restart, context reset, account switch) continues cold from this file + the Phase 0 boot ritual. **A Threadmill session starting where `.safe/` already exists (a run in flight) reads the newest handoff FIRST, then `run.json`, and then performs the CAS takeover write (`safe-write.mjs --run --takeover --predecessor <label>`) as its FIRST safe write — the takeover write IS the act of becoming the Threadmill, command or no command.** Never re-plan a run that already has a handoff. The sibling skill **`threadmill-resume`** automates the whole revival (classify live/dead from the beat tier + git, takeover, resume briefs for dead Peasants); the sibling skill **`threadmill-report`** renders the status table read-only from any session; the sibling skill **`threadmill-confer`** runs a host-neutral cross-model design discussion with Claude Code, Codex, Gemini via agy, or a custom CLI to consensus, off-git, folding one outcome record to `.safe/confer/`. **Single writer:** the Threadmill in a multi-agent run (on the coordination branch via `bin/safe-write.mjs`, updated at every material transition); the agent itself in a single-agent run. When the run is verifiably green: the handoff cleanup and the safe cleanup are **one combined end-of-run ask** (`references/safe-protocol.md` → End-of-run ritual) — ask the user, then delete (git history keeps the record); boot-triage sweeps `docs/handoffs/` for stale handoffs and proposes cleanup. **At run-end, before that cleanup, if a Brain is bound (`field.yml brain.choice != solo`), run the distillate-to-Brain ship** (`skills/threadmill-save/references/distillate-to-brain.md`) — the ask-once-per-run, default-yes "ship this run's learnings to `<brain>` as a capture PR?" gate (decision 0203); skip silently when `brain.choice` is `solo`.

---

## Three status clocks (full mechanics: `references/peasant-comms.md`)

Don't conflate "am I alive" with "I need you" with "what am I doing." Three clocks, three purposes:

- **Liveness** ("am I alive") — every **~1 min** the agent's own loop appends a **beat line** to `<local_beats_dir>/<id>.jsonl` (the local beat tier — off-git, minute-grade) at step boundaries, via `bin/safe-run.mjs` / `bin/safe-beat.mjs`. The beat file's tail/mtime IS the liveness clock (it supersedes the old `.agent-heartbeat`). **Emitted by the agent's loop, never a detached `while sleep; do touch`** — a detached toucher would keep the file fresh while the loop is wedged, hiding every real hang. Each beat also glances the local `inbox-<id>.md` and checks `threadmill.jsonl` staleness. **A Peasant dispatched as an in-session agent has no implicit pulse — it beats explicitly via `bin/safe-beat.mjs` at every step boundary, command or no command; `safe-run.mjs` beats only around what it wraps.** No beat for ~10 min (`T_liveness`) not covered by `quiet_until` ⇒ presumed not-alive **ONLY when the branch's commit clock is stale in the same window: branch-commit recency (`git log -1 <branch>`) is the second liveness input, not a cross-machine substitute, and no verdict may call a member dead while it is fresh** (`peasant-comms.md` → R4's commit conjunct). A stale beat over a fresh commit is an **under-beating in-session member, not a corpse** — nudge-shaped, never restart-shaped; death is never declared on a single clock (`references/safe-protocol.md` → *Detect — who, and what proves death (not slowness)*).
- **Progress beacon** ("what am I doing right now") — a structured `beacon` object inside `agents/<id>.json`, updated locally every step but **published to the git safe only at material transitions + a ≥10 min safety fold** (`safety_fold`) — minute-cadence commits on the coordination branch are field-proven spam; the minute-grade view lives in the beat tier. `bin/safe-run.mjs` keeps `last_exit_code` honest. The fold also folds the **`resume` block** and enforces the **epoch fence** (a zombie session's fold dies instead of committing). **Context fill rides this clock too:** a Peasant's context-window fill reaches the panel two ways (decision 1404). **Automatic, off-model, ~zero model tokens:** a beat whose harness exposes a fill figure in the environment appends a series point by itself — a beat with NO such signal appends nothing, because an unknown fill is the absence of a point, not a zero (a `{context_fill: 0, estimated: true}` row is discarded by every consumer, so writing it only costs a Node startup per beat and an unpruned file). **Explicit, and not optional when you hold a real figure:** run `bin/panel-metrics.mjs --report --id <id> --fill <0..1>` at fold boundaries and immediately on crossing ~75%/~95% — the thresholds are inert until a real value arrives, so this is the whole alerting surface. Then the panel draws the per-Peasant fill chart and offers the save baton; at ~75%/~95% the disciplined move is `/threadmill-scr` (save→`/clear`→resume). Detail: `references/peasant-comms.md`.
- **Attention** ("I need the user") — instant, event-driven: `PushNotification` + safe `status` + the beat `attention` field (a file watcher picks it up in seconds) + (Manual) `⏸` tab title, the moment a peasant needs input / is blocked / is done. Never waits for a clock.

The Threadmill runs an ordered **"peasant is silent" decision tree** over these signals (first match wins: quiet → wait; failed-command-frozen → nudge; liveness gone AND the commit clock stale → presumed dead; blocked on a live peer → deadlock-check then wait/escalate; blocked on a dead peer → lock-reclaim/retarget; frozen-but-clean → suspect nudge → confirmed hung → restart/escalate). **Monitoring is the Threadmill's default activity, event-driven first: arm a file watcher over `local_beats_dir`** (attention flags + beat staleness wake it ≤60s after a change; time-based wakeups are the fallback, only where the harness allows them — some reserve `ScheduleWakeup` for `/loop`). Each wakeup: append the Threadmill's own beat via `bin/safe-beat.mjs threadmill "<step>"` (never a hand-rolled append), which grows `threadmill.jsonl` — and `threadmill.metrics.jsonl` too on any wakeup where an off-model fill figure is in the environment, which is what feeds the dashboard's orchestrator fill meter; with no such figure nothing is appended, so report your own real fill the way a Peasant does (`panel-metrics.mjs --report --id threadmill --fill <0..1>`) or the meter stays honestly empty (decision 1404) — run the tree, and **render the status table via `bin/safe-table.mjs` — on EVERY wakeup** (dot / id / task / PR / status / help / ETA / beat / commit / worktree-size / diff / exit / attention; the alive-dot is the tree's verdict class: green = working/announced, yellow = suspect, red = presumed dead or hung — and **red needs `beat` AND `commit` both stale**, so a stale beat beside a fresh commit is never red; `I` = never dispatched — no launch evidence, so never dead, and not live either). Full tree, table format, the A/B/C/D hang catalogue, and sub-peasant aggregation: `references/peasant-comms.md`.

---

## Going down — broadcast-save the fleet (full mechanics: `references/safe-protocol.md` → Broadcast-save)

When the **Threadmill itself** is going down — a `/threadmill-scr` save→`/clear`→resume, a usage-limit re-login, or a manual checkpoint — it must shed its own context, but every **live Peasant** mid-step is holding unsaved context too. Before it clears, the Threadmill **broadcasts the save signal** so a restart re-enters the whole fleet cheaply and losslessly, not just the orchestrator. The wire (f8, `safe-write.mjs --broadcast-save`) fans the signal; the **Threadmill owns the wait loop and the fallback** (decisions 0401-0404):

1. **Fan the signal.** `AGENT_ID=threadmill node ~/.claude/skills/threadmill/bin/safe-write.mjs --broadcast-save` — it enumerates the **live Peasants** (decision 0403: beat-fresh AND status non-terminal, excluding ephemeral in-session subagents), opens one durable `save` thread per target carrying the exact `/threadmill-scr` command, drops the same line into each `inbox-<id>.md` fast lane (≤60s pickup via the attention/file-watcher path), and writes the durable record `broadcast-save/<ts>-broadcast-save.json`. It returns `BROADCAST-SAVE <id> targets=<id,…>`. **No live Peasant → a no-op:** clear immediately, nobody to wait for.
2. **Bounded-block wait (decision 0401).** Poll acks for **one beat window (~60-90s)** — a target is **acked** when its `save` thread is `resolved` OR its beat carries `ack: <its inbox_hash>`. Do **NOT** block unbounded: the orchestrator is going down precisely because it is already constrained (context full / usage limit), so a single wedged Peasant must never hang it forever.
3. **No-ack fallback (decision 0404).** On timeout, update the broadcast record (`status: "timed-out"`, `unacked: [<still-unacked ids>]`), write `human-escalations/<ts>-broadcast-save-unacked.md` so the miss is visible, **then clear regardless** — never silently lose context, never hang. On the next **`/threadmill-resume`** the revived Threadmill re-issues `--broadcast-save --targets <unacked>` for those Peasants from the newest record (idempotent — it appends to the still-open `save` threads). The panel's fleet baton (f2) is the UI trigger for the same fan.

A Peasant's side of this — receive → run `/threadmill-scr` → ack both lanes — is the **broadcast-save receive contract** in `references/peasant-comms.md`.

---

## Deadlock & dead-held-lock recovery (full mechanics: `references/safe-protocol.md`)

**Invariant:** only the **Threadmill** does cross-agent reasoning and irreversible acts (breaking a cycle, taking over a lock). Peasants only write their own `blocked_on`/beacon truthfully and **flag** suspicions. One writer per irreversible act + re-validation against fresh `<remote>/main` inside the flock → deterministic and corruption-safe despite the eventually-consistent safe.

- **Deadlock (4a):** the Threadmill builds a wait-for graph from `blocked_on` edges and runs DFS for a cycle. On a cycle it **auto-breaks** (policy `deadlock_policy: auto-break`, knob in `field.yml`): deterministic victim = newest block (`max blocked_since`, tie-break highest id), told via its blocking thread to stop waiting and re-plan; always logged to `human-escalations/`. Prevention rules peasants follow (lock ordering, never block on a thread while holding a lock) are in `references/safe-protocol.md`.
- **Dead-held lock (4b):** death of a lock holder requires **all three clocks to agree** (missed liveness + no branch commit + frozen beacon past its announced ETA) plus a grace deadline — never a single clock, so a legitimately-long migration isn't falsely reclaimed. Takeover is Threadmill-only, bumps a **fencing token**; a revived holder re-checks the fence before any DDL and aborts if it lost the lock. TTL is only a backstop for "even the Threadmill is gone."

---

## Self-remediation — fix what you detect (full loop: `references/remediation.md`)

**By default, an agent fixes everything it detects** — bugs, errors, problems in any role, not only its own workflow. On any detected error (`last_exit_code != 0`, a failing test/CI, a `human-escalations/` entry, a caught hang, an inconsistency in another module), decide in order:

1. **Is it a flaw in MY workflow?** (ran an interactive command in the foreground; skipped `safe-run.mjs` and missed a failure; blocked on a thread while holding a lock; forgot `quiet_until` before a long build; skipped the fence-check before DDL) → root-cause (`superpowers:systematic-debugging`), fix it now, **and persist the fix so it can't recur**: repo gotcha → `quirks` in `field.yml`; a contract gap → propose a SKILL/`references` change as a `human-escalation` (don't edit the shared skill yourself — that's user-facing; pairs with `superpowers:writing-skills`); a cross-session pattern → project memory; plus durable knowledge → the Brain. **A bug in the tooling itself escalates as a PR against the tool's own repo carrying the writeup + the fix + a regression test** — not only a `human-escalations/` note, and not only when asked: the note records that it happened, the PR is what makes the fix durable and reviewable, and the regression test is what stops the next agent from rediscovering it. The agent opens that PR in the same step it confirmed the bug (durable-capture reflex, autonomy contract item 7); a human lands it. This branch is classic self-improvement.
2. **Any other detected bug/error:** **in scope of the current ticket** → just fix it now (atomic commit). **Out of scope but it BLOCKS finishing the current task** → the fix becomes part of the (shared) task, same branch/PR, noted in the PR as necessary. **Out of scope and non-blocking** → **file a new safe-ready ticket** at `.safe/backlog/<ts>-<slug>.md` (`id/slug/scope/owns/done_when/out_of_scope` + **Repro** + **Proposed fix**) instead of quietly folding it into the current commit — this protects atomic commits and scope cleanliness. The deterministic test for "blocks vs not": *can my `done_when` be met without this fix?* yes → ticket; no → shared task.
3. **Stop-and-ask boundary** (the only exceptions to "fix it yourself"): a product decision / behavior change / irreversible act / editing the shared skill or `field.yml` / a fix that touches another agent's `owns` glob → escalate or open a thread. Everything else, fix.
4. **Document everything:** durable knowledge → the Brain (a PR against the Brain repo, decoupled from the code PR — the Brain is mounted read-only); operational audit → `human-escalations/`; ticket → `backlog/`; repo gotcha → `quirks`; cross-session pattern → memory.

The Threadmill additionally treats a **repeated** hang pattern across peasants (e.g. three caught on the same cause) as a flaw in the brief it issues — it fixes the brief for the next wave and logs the improvement.

---

## What this skill explicitly does NOT do

- Peasants do not start or stop other agents — only the **Threadmill** launches (Auto mode), or the human does (Manual mode). In-session sub-peasants don't count as launches.
- Does not edit another agent's `agents/*.json`, ever; does not bypass `bin/safe-write.mjs`; does not poll the user (escalations are file-based + one push).
- Does not auto-run **billed** review tools — specifically `/code-review ultra` (the deep multi-agent cloud review) — on its own; that one stays user-invoked. It **does** run the non-billed quality finisher — `/simplify` then standard `/code-review` (fix Critical/Important) — as a **required** pre-push gate (Phase 5). Does not skip pre-commit hooks (`--no-verify`).
- Does not reimplement worktree setup, plan authoring, debugging, branch finishing, or skill editing — it delegates to the corresponding `superpowers:*` skills.
- Does not reinvent what Agent Teams or an external launcher already provides — it defers (`references/launch-modes.md`) and keeps only the coordination protocol.
- Does not write to the user's `~/home` silently or for runtime state — the **only** home write is the consented, idempotent CLAUDE.md self-install via `bin/claude-md.mjs` (asks first; `--decline` recorded so it never re-asks; reversed by `/threadmill-uninstall`).

---

# For planners — writing roadmaps that work with this safe

A roadmap is "safe-ready" when each milestone can be picked up by a single agent that has, from the milestone document alone, everything it needs to fill its `agents/<id>.json` and start. Per-milestone document must contain (and only contain): `id` + `slug`; a ≤80-word scope paragraph (written from the perspective of *what the agent owns*); `owns:` glob patterns (disjoint across milestones); `depends_on:` hard dependencies only (a DAG); a one-sentence testable `done_when:`; an `out_of_scope:` bullet list (≥3 bullets — without it agents gold-plate); optional `expected_coordination:` notes; plus the two optional keys below.

**Three optional frontmatter keys** (all default-absent — a plan without them means exactly today's behavior; both are flat keys today's bootstrap parser accepts, unknown-key-safe):

- **`approval:`** — the complexity flag (decision 0502). `approval: product` marks the milestone as needing the product green-tick on top of the engineer approval; read only when the run enables the ready-to-build gate (`field.yml workflow.ready_gate` non-empty — `references/field-yml-schema.md` → Approvals record). Tiers only ever add — the engineer approver may escalate any milestone to product at approval time; the AI never removes a tier or approves anything itself.
- **`integrates_with:`** — the milestones this one must **merge as a single unit** with. Deliberately
  NOT `depends_on`: that orders **starts** (*I need your output before I can begin*); this orders
  **integration** (*I break you, so we must land together or the branch is red in between*). A
  milestone that changes a shared interface names its consumers here; the wave planner keeps the set
  in one integration unit, and the orchestrator merges them together and runs the suite on the
  **merged** result rather than per branch — which is the only place a 100% gate is honestly met for
  a breaking change. Without it, a producer is scheduled ahead of its consumers, is individually
  "done", and is individually unmergeable; the orchestrator's only remedies are a multi-wave red
  integration branch (which destroys its ability to tell a real regression from the expected
  redness) or holding the branch back by hand and remembering why. The set is symmetric — every
  member names the others — and it never introduces an ordering, so it cannot create a cycle.
  Motivating failure: `docs/bugs/2026-09-17-done-when-testable-but-unattainable.md`.
- **`cites:`** — provenance (decision 0602): a list of free-form refs, each naming a section/anchor of the plan's bound source-of-truth document (e.g. `"§3.2 — Ready gate"`) or a confirmed decision id (e.g. `"decision:0502"`). **Required iff the plan is anchored**; unanchored plans omit it, unchanged. A plan is **anchored** when its `source_of_truth` binding is non-empty — the planning index's `source_of_truth` frontmatter (per-plan, decision 0601), seeded from the optional `field.yml project.source_of_truth` default.

**Planners must NOT:** decompose milestones into per-day/per-PR tasks (that's the executing agent's job); write code in the milestone document; reference other milestones' implementation details (say "needs event subscription from m2 — open a thread for the shape", not "use `events.ts` from m2"); sequence within a milestone; pre-name files (`owns: app/api/ai/**` is fine; "create `app/api/ai/chat/route.ts`" is over-specified); **plan out-of-doc work into a milestone** — in an anchored plan, work not traceable to the source-of-truth document is NEVER silently planned or built: raise it as ONE decision-queue entry (default disposition: defer to the backlog) and plan on without it (decision 0603).

**The `UNVERIFIED:` no-guess clause (anchored plans):** every claim about the source-of-truth document carries a citation to it; a claim the planner cannot verify against the doc is written with the literal marker `UNVERIFIED:` and queued as a decision — never asserted from recollection (decision 0605). Enforcement hook: the sanity gate's point 8 spot-check.

**Sanity gate before declaring safe-ready** (points 1–7 and 9 always; point 8 only when the plan is anchored):

1. every milestone has a unique `id`/`slug`;
2. `owns:` globs are disjoint;
3. `depends_on:` is acyclic;
4. at least one milestone has `depends_on: []` (Wave 1);
5. every `done_when:` is externally testable;
6. every `out_of_scope:` has ≥3 bullets;
7. for each `m_a depends_on m_b`, `m_a`'s `expected_coordination` mentions `m_b`;
8. **citation coverage + no-guess spot-check (anchored plans only, decisions 0604/0605):** when `source_of_truth` is non-empty, every milestone's `cites:` is non-empty and each cite names a section of the bound doc or a confirmed decision id; any scope sentence not covered by a cite → decision queue/backlog before declaring safe-ready; and `rg "UNVERIFIED:"` over the milestone docs returns no unresolved marker — every hit is queued as a decision first.

9. **attainability — every `done_when:` must be satisfiable from the milestone's OWN authority**,
   i.e. by files in its `owns` plus the outputs of its `depends_on`. Point 5 asks whether a predicate
   is *testable*; this asks whether the agent holding those files can *make it true*, and the two
   come apart constantly. `rg -il <word>` over the tree is trivially testable and ranges over files
   another milestone owns. A bare "the full suite is green" is trivially testable and is FALSE BY
   CONSTRUCTION on a milestone that changes a shared interface whose consumers convert later.
   So: refuse a `done_when` quantified over the whole repo unless it is scoped to the milestone's own
   files (`rg -il <word>` **across this milestone's own files**), and refuse a whole-suite predicate
   on a breaking change unless the breaking set is declared via `integrates_with:` — at which point
   the gate is met on the merged unit, not on the lone branch. A contract that is well-formed,
   checkable and impossible is worse than a missing one: the Peasant discovers it only after doing
   the work, and then has to choose between its own gate and the one-owner rule
   (`docs/bugs/2026-09-17-done-when-testable-but-unattainable.md`).

Pass → drop the milestone documents where the safe bootstrap reads them (`references/safe-protocol.md` → `bin/bootstrap-agents.mjs`).

**Emit the plan contract:** when the user wants to plan a large effort in a separate session (Regime 2), on a trigger like *"print the Threadmill plan contract"* the Threadmill outputs, ready to paste: the per-milestone required fields, the "must NOT" rules, the milestone-document template, the sanity gate, and a one-line instruction to produce one document per milestone and hand the set back.
