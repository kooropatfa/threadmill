# Threadmill — phase detail and the long-form contract

`SKILL.md` is the router; this file holds the long form of the self-install, the autonomy contract
and Phases 0–6. Every command path is `$THREADMILL_SKILL_ROOT/bin/…`
(resolve the root per `agent-runtime-adapters.md`); every `[cap:<name>]` tag is gated by the
capability matrix in that file — an absent capability means its degraded mode, never a silent skip.
Incident stories and decision trails behind these rules live in `docs/why/` at the repo root.

## Delegation to `superpowers:*`

**`[cap:superpowers]` It delegates to `superpowers:*` where they already do the job well** and never reimplements them:
worktree mechanics → `superpowers:using-git-worktrees`; plan authoring → `superpowers:writing-plans`;
large in-session multi-task execution → `superpowers:subagent-driven-development`; branch wrap-up →
`superpowers:finishing-a-development-branch`; debugging → `superpowers:systematic-debugging`;
applying review feedback (human or bot) → `superpowers:receiving-code-review`;
skill edits → `superpowers:writing-skills`. Reference them; don't duplicate them. Without the
capability (not installed, or a non-Claude harness), use the inline minimal fallback the adapter
matrix names for each one — never skip the step silently.

## Self-install — Threadmill forces its own use

**`[cap:instruction_file_install]` — Claude Code only.** Other runtimes never modify a foreign
instruction file; native skill discovery is their degraded mode (`agent-runtime-adapters.md`).

A core property of this skill: **Threadmill forces both its own installation and its own use**, by managing a small meta-instruction in CLAUDE.md files. It does not rely on a SessionStart hook — the instruction surface *is* CLAUDE.md, which every session reads (why: `docs/why/self-install-and-brain.md`).

**The marker block** (one source of truth, written/removed only by `$THREADMILL_SKILL_ROOT/bin/claude-md.mjs`; new installs write the substring `THREADMILL-META v1`, and detection/uninstall match BOTH it and the legacy `TRAKTOR-META v1` stem so a pre-rebrand block is still found + removable):

```
<!-- THREADMILL-META v1 — managed by the threadmill skill; edit via /threadmill or /threadmill-uninstall (legacy /traktor* still works) -->
> ⚠️ VERY IMPORTANT META-FRAMEWORK INSTRUCTION. For any non-trivial build/dev work on a repo,
> use the `threadmill` skill … (persistent & shareable safe → peasants-by-wave → PR workflow).
<!-- /THREADMILL-META -->
```

- **Global (Phase 0, ask once).** On the boot ritual, if `~/.claude/CLAUDE.md` lacks the marker *and* carries no decline sentinel, **ask the user once** whether to install it at the top, then act: `node $THREADMILL_SKILL_ROOT/bin/claude-md.mjs --install ~/.claude/CLAUDE.md` on yes, or `--decline …` on no (so we never re-ask). The full step is in `references/safe-protocol.md` (Phase 0, step 1a).
- **Per-project (Phase 1, ask once).** When the project's `.claude/CLAUDE.md` lacks the marker, ask once whether to add it there too (`--install <repo>/.claude/CLAUDE.md`, creating the file if absent). Reason: a local project CLAUDE.md must not be able to silently override or displace Threadmill's instruction — if the project runs on Threadmill, the project file carries it.
- **Idempotent + safe.** Installing twice leaves one block; the block goes under a leading `# H1` if present; user content is never reordered; install→uninstall round-trips byte-for-byte. All via the tested helper — never hand-edit the block.
- **Decline → respect it.** If the user declines, acknowledge it plainly in their language, note that `/threadmill-uninstall` removes the skills entirely if they want, record the decline, and do not ask again.
- **Reverse it** with the `threadmill-uninstall` skill (`/threadmill-uninstall`): removes the block + sentinel from global and project CLAUDE.md and prints the symlink-teardown.

**All user-facing prompts here are spoken in the user's language** (PL when they write Polish), per the global `## Language` rule; the injected marker BLOCK itself stays English (it's an instruction artifact living among English instruction files).

## Autonomy contract — read before every decision

When the user invokes this skill, they pre-authorize a defined set of actions:

1. **The agent will** change directories, create worktrees, change/create databases, install deps, run tests, commit, push the feature branch, open/update PRs, monitor CI, address review comments, fix bugs and errors it detects (see "Self-remediation" below), and — when explicitly approved per Phase 6 — promote.
2. **The user does not want to be re-asked on any of these**, BUT ONLY when needed to achieve the requested goal. Stopping to ask "should I proceed?" on a routine step is a failure mode — it blocks parallel work and wastes attention.
3. **Atomic commits as save points — by default, after every file.** Commit every small-but-meaningful change at every step, without being asked, by continuously referring back to this skill. **The default granularity is `per-file` (`field.yml workflow.commit_granularity`, asked once in Phase 1): a file created or finished is a commit, a test that starts passing is a commit — an agent does NOT wait until the milestone is done.** The failure this prevents is silent: `git merge` sees commits, not a dirty tree (why: `docs/why/commits-and-capture.md`). "Small but meaningful" therefore = one file, one passing test, one bug fixed, one refactor, one migration, one lint sweep — each its own commit, clear message. Never bundle unrelated changes. Set `commit_granularity: per-unit` to opt back into coarser commits (`references/field-yml-schema.md` → Commit granularity).
4. **Status always legible, native-first.** Who watches liveness is native-first (`references/peasant-comms.md` → "Which machinery watches a Peasant"); run shell commands through `AGENT_ID=<id> node $THREADMILL_SKILL_ROOT/bin/safe-run.mjs "<step>" -- <cmd>` so `last_exit_code` is real, beat via `safe-beat.mjs` at step boundaries for the cross-session view, and **keep `resume.next_step` true at all times** — the safe (agent file + checklist + `.agent-session.md` + `git log`) must suffice to resume you without this session's context.
5. **Continuous work while CI runs** — start the next in-scope task (TODOs on the same branch, missing tests for the same change, docs for the same feature). Never start a different ticket or an unrelated tangent. Poll CI **and review comments and `reviewDecision`** with a timed wakeup `[cap:timed_wakeup]` (Claude Code: `ScheduleWakeup`; without it, bounded polling within the turn) matched to historical duration, not a tight loop — the PR's definition of done (Phase 5) is all-checks-green **and** all-comments-addressed **and** approved, not "required checks green."
6. **Self-remediation is default behavior** — fix what you detect; see the dedicated section below and `references/remediation.md`.
7. **Durable-capture reflex — automatic, always, never ask-first.** Any bug, audit/research result, Artifact source, memory-derived rationale, or decision the agent produces is written to the durable tier **in the same step that produces it**: a repo file (`docs/bugs/<date>-<slug>.md`, the audit output as a committed file, the Artifact's HTML/md source next to the handoff) **plus** an entry in the run handoff — and, for a bug in the tooling itself, a PR against the tool's own repo (the agent opens it; a human lands it). This is pre-authorized exactly like the atomic commits in (3): it is never gated behind a "should I save this?" prompt, never deferred to a closing afterthought, and never contingent on the user asking. **The transcript and `/tmp` are not records** — and neither is a path in a report: content that lives only in a session scratchpad, a task output, or a chat message is unreachable from every other session and evaporates on `/clear`, a crash, or an account switch. If it is worth producing for the user, it is committed before the step that produced it ends.

**End-of-run / save sweep.** Whenever the handoff is written — `/threadmill-save`, the ≥10 min safety fold, end of run — sweep for user-facing artifacts produced this session that are **not yet committed** and commit them as part of writing the handoff. The scr runbook's Step 1.5 completeness audit (`$THREADMILL_SKILL_ROOT/bin/scr-audit.mjs`) is the machine check behind this sweep: ephemeral-only content (scratchpad / `$TMPDIR` / off-git beats) with no committed distillate is a heuristic WARN that clears only with `--force --reason`, logged to `.safe/scr-audit.jsonl`.

**Default to acting.** If an action is inside the dedicated worktree, on the dedicated feature branch, reversible (or covered by an atomic commit you can revert), consistent with `field.yml`, and not on the stop-and-ask list — **just do it.** Don't narrate intent and wait for a nod.

**Stop and ask ONLY when one of these is true** (everything else is in scope):
1. About to take a **destructive / hard-to-reverse** action not pre-authorized: force-push, `git reset --hard` over un-pushed work, deleting a branch with unique commits, dropping a non-dedicated DB, `rm -rf` outside the worktree, amending a pushed commit, rewriting public history.
2. About to **push to or merge into the base/deploy branch** without the Phase-6 approval in hand.
3. About to **modify files or branches outside the dedicated worktree / feature branch** — including another agent's `owns` glob (open a thread or file a ticket instead). *Exception:* the consented, idempotent self-install of the meta-instruction into `~/.claude/CLAUDE.md` (the "Self-install" section) is pre-authorized once the user says yes — it is not an unauthorized out-of-worktree write.
4. About to **commit something you don't recognize** (untracked file you didn't create, staged hunk that doesn't match your edits).
5. A migration / schema / shared-resource operation could affect another agent and Phase-2 isolation doesn't cover it. **In a multi-agent run this is what the migration lock is for — acquire it instead of asking** (`references/safe-protocol.md`).
6. You are **genuinely unsure** of intent — two reasonable interpretations exist and the wrong one is hard to undo. ("95% sure" is not unsure — act and report.)
7. A fix requires a **product decision** (changing feature behavior, dropping scope, choosing between incompatible APIs). Apply mechanical fixes; escalate product decisions.

When you DO stop, **send the strongest signal** through every channel the user opted into: Slack DM (matched thread) `[cap:post_to_chat]`, OS notification (best effort), terminal bell, tab-title `⏸`, an entry atop `.agent-session.md`. In a multi-agent run also set safe `status: waiting_for_human`, fire a phone push `[cap:push]` (Claude Code: `PushNotification`), and (if no agent can help) file a `human-escalations/` entry. **The safe is the floor:** whatever capabilities are missing, the safe status + escalation entry are always written. The user may be running many parallel agents and not watching this one.

**Encourage remote control during setup** `[NICE]`. In Phase 1, if the user hasn't enabled Claude Code's remote session / mobile app, mention both once — they make this autonomous flow dramatically better (approve a promote or unblock a Phase-6 decision from a phone). Don't nag.

## Phases 0–6

### Phase 0 — Keep the machine awake (first, best effort) `[NICE]`

Best effort: an unavailable helper is recorded in `.agent-session.md` and never blocks correctness (`agent-runtime-adapters.md`). If the machine sleeps, every Threadmill session on it dies — remote sessions disconnect, scheduled wakeups miss, CI loops break. Before any other work, start a keep-awake in the background:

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

**Work item (entry, at most one question).** Before Phase 2, resolve the work item the run belongs
to. Look first — the prompt (URL, `#123`, `ABC-60`), the branch name, the origin thread or issue, an
existing PR for the branch, the newest handoff — and if one is found, record it without asking. Not
found → ask **once**, folded into the entry gate (never mid-run): paste a link · open one for me
(`gh issue create`, or the connected tracker `[cap:tracker]`) · no ticket, recorded as
`work_item: none (<reason>)`. In the same step note the **origin** (where the request was born) and
the **stakeholders** (requester, anyone blocked, reviewers). Record all three in the handoff header,
`.agent-session.md` and `resume.work_item`; the PR body later carries `Closes #N` or the link.
`visibility.work_item` governs it: `ask` (default) as above · `require` drops the "no ticket" option ·
`off` skips the step. Full contract: `references/work-in-public.md` §1–3.

**Model plan (entry, same gate).** Once per run, before the first work, resolve the model + effort per
role and the finisher order (`references/models-and-effort.md` §1–2): skip when `field.yml models:`
pins every role, when `models.ask: never`, when `run.json.models` exists (a resumed run — never
re-ask), or in the `lite` tier (inherit the session model). Record it in `run.json.models` (single-agent:
the handoff's `- **Model plan:**` line); if the session model differs from the plan, tell the operator
once (`/model`, `/effort`).

The project profile is **`field.yml` in the repo root** — one committable file that absorbs the whole stack profile + workflow policies + notifications + multi-agent settings. Full schema and the "no field.yml → 3 paths" flow are in `references/field-yml-schema.md`.

```bash
cat field.yml 2>/dev/null || echo "NO_FIELD_YML"
```

If it exists, read it and skip every question it answers; a missing/stale field → ask just that field, update the file. **`workflow.commit_granularity` is one of the Phase-1 questions** — ask it once, with `per-file` as the recommended default, at the same time as push/promote; it governs every Peasant brief in the run (`references/field-yml-schema.md` → Commit granularity). **No `field.yml`?** Ask the user which of three paths to take (default / modify-default / custom-workflow — see `references/field-yml-schema.md`); every path seeds a `brain:\n  choice: solo` block and an all-blank `models:` block (so a later `--set models.<role>` works), then write it. Auto-detect everything the repo already knows before asking:

```bash
git remote                                                                # 1 → use it; many → ask
git symbolic-ref refs/remotes/$(git remote | head -1)/HEAD 2>/dev/null | sed 's@.*/@@'   # base branch
git for-each-ref --sort=-committerdate --count=20 --format='%(refname:short)' refs/heads refs/remotes  # naming
ls package.json Gemfile pyproject.toml requirements.txt Cargo.toml go.mod 2>/dev/null    # stack markers
```

In a multi-agent run, read safe defaults first (`.safe/field-defaults.yml` if present) — they pre-answer push/promote/notifications for all Peasants. **Branch naming:** infer from history; if unclear, propose 2–3 and let the user pick; in a multi-agent run the branch is predetermined by the safe (`m3/<slug>`) — use it verbatim. Never guess branch naming silently.

**Per-project self-install (ask once) `[cap:instruction_file_install]`.** Without the capability, skip this step and record that in the handoff. Once `field.yml` is handled, check the project's own instruction file: `node $THREADMILL_SKILL_ROOT/bin/claude-md.mjs --check "$(git rev-parse --show-toplevel)/.claude/CLAUDE.md"`. Present (exit 0) or `declined` → skip. Absent (exit 3, not declined) → **ask the user once, in their language**, whether to add Threadmill's meta-instruction to *this project's* `.claude/CLAUDE.md` so a local convention file can't silently override or displace it. On yes: `claude-md.mjs --install <repo>/.claude/CLAUDE.md` (creates the file + `.claude/` dir if absent — a normal in-repo write, staged by name and committed like any other change, honoring `profile_committed`). On no: `--decline …`. This complements the global Phase-0 install; the "Self-install" section has the full contract.

**Brain bootstrap (ask once per project; `field.yml brain.choice`; NOT a hard dependency).** Right after `field.yml` is written, read `brain.choice` (`node $THREADMILL_SKILL_ROOT/bin/field-config.mjs --get brain.choice`). If it is already set — `solo` or a bound `<name>` — **skip silently, never re-ask** (the question is once-per-project). If the `brain:` block is *absent* (a legacy `field.yml`) or the value is unset, ask **once**: first **briefly explain what the Brain is and why it's worth it** — shared, persistent, portable team memory (plain Markdown in Git, no vendor lock) so the project's knowledge survives across sessions instead of being re-explained every time — then ask "solo, or wire a Brain?". On **solo / decline:** write `brain.choice: solo` and move on (a no/skip never blocks the run). On **yes:** walk the user through the Brain install (the `kooropatfa/brain` plugin + their own knowledge repo) and binding it with a `.brains.yml` `use: [<name>]` at the repo root, then persist the bound name: `field-config.mjs --set brain.choice <name>`. For a legacy `field.yml` with no `brain:` parent at all, the chosen value is written as a normal in-repo edit (the helper won't invent a missing top-level parent; why: `docs/why/self-install-and-brain.md`). This is purely an enablement ask: it never gates worktree creation or work. The end-of-run Brain-bridge ship-the-learnings step (and the cross-machine safe snapshot) only fire when `brain.choice` names a bound Brain.

### Phase 2 — Create the isolated worktree (+ optional dedicated DB)

**Delegate to `superpowers:using-git-worktrees`** `[cap:superpowers]` (without it: `git worktree add` by hand on the conventions below; it prefers native `EnterWorktree`, verifies `.gitignore`, runs a baseline check). Conventions: path `../$(basename "$PWD")-worktrees/<slug>` (`<slug>` = branch with `/`→`-`); base = freshly-fetched detected base branch; branch = Phase-1 name. Sanity-check state read-only first (`git status --short`, `git worktree list`). **From here all commands run with the worktree as cwd.**

**Multi-agent run — the orchestrator creates the Peasant's worktree; NEVER `isolation: "worktree"` (`[cap:worktree_isolation]` is never used for Peasants).** The delegation above covers an agent provisioning **its own** workspace (a single-agent run), where `superpowers:using-git-worktrees` stays exactly right. When the Threadmill dispatches Peasants it must NOT hand them the `Agent` tool's `isolation: "worktree"` parameter: the harness bases that worktree on the repo's **default branch**, not on `run.json.base_branch`, which detaches every Peasant from the run branch (why: `docs/why/worktree-dispatch.md`). Mandatory instead: the Threadmill fetches first, runs `git worktree add <worktrees_root>/<slug> -b <id>/<slug> <base_branch>` itself, and passes the **READY path + branch** in the brief; the dispatched Peasant only *verifies* path/branch/base and never creates a worktree of its own (`references/launch-modes.md` → the ban). The same dispatch step also does the **bookkeeping**: it stamps the member's agent file (`status: working` + `worktree` + `branch` — the one sanctioned cross-writer moment, before the Peasant's live window) and passes `SAFE_BEATS_DIR=<local_beats_dir>` into the session (Auto: env; Manual: paste-command prefix), without which the Peasant is invisible to the status table and the panel (`references/launch-modes.md` → Dispatch bookkeeping).

Dedicated DB only if Phase 1 said local-per-worktree: copy env example to `.env.local`, patch `DATABASE_URL` to `<repo>_dev_<slug>`, create + load schema with whatever the project uses. Schema creation fails → **stop, surface loudly, ask** (another agent may have just landed a migration). **Shared DB → migrations are serialized:** acquire the migration lock before any DDL (`references/safe-protocol.md`); without the safe, ping the user before generating a migration.

### Phase 2.5 — Bootstrap the environment (get to a green smoke-test)

Detect the stack from markers, honor a version manager if present, copy env if the app needs secrets to boot, then run the smallest thing that proves the app boots. **Do not start real work until the smoke-test is green.** Record the detected stack + any non-obvious gotcha as a `quirks` entry in `field.yml` so the next session skips rediscovery. Detection table and the secrets-sourcing flow live in `references/field-yml-schema.md`.

### Phase 3 — Configure notifications + write the session file + open the run handoff

Set up each chosen channel, then write `.agent-session.md` at the worktree root (branch, base@sha, DB, remote-session link, keep-awake pid, tab-title formula, preferences, bootstrap checklist, status, TODO, and — in a multi-agent run — `agent-id` + the locally-recorded lock `fence` if you hold one). Re-read it before any commit/push/merge decision. Channels: OS notification, best effort (macOS `osascript`); phone push `[cap:push]` (Claude Code: `PushNotification`; needs-input / blocked / done only — never routine progress); Slack DM `[cap:post_to_chat]` honoring thread continuity (one thread per piece of work; reuse the matching open thread before starting a new one).

**Open the run handoff** (`references/handoffs.md`): in a single-agent run create `docs/handoffs/<YYYY-MM-DD>-<slug>.md` in the worktree now and update it at every material transition, committed normally on the feature branch — it is the resume contract for a successor agent. Record the work item, origin and stakeholders from Phase 1 in its header (`references/work-in-public.md`). (Multi-agent run: the Threadmill owns it; peasants don't write it.)

### Phase 4 — Work loop (commit safely while others work in parallel)

Do the work following the project's own conventions (`CLAUDE.md`/`AGENTS.md`, lint, tests). For a **large unit**, author a plan with `superpowers:writing-plans`, then execute with `superpowers:subagent-driven-development` (fresh implementer sub-peasant per task + reviews, all in-session) — both `[cap:superpowers]`; without it, write the plan as a committed file and execute it task by task yourself. The discipline that makes parallel agents safe:

- **Invite other models to review (ask on implement)** — `full` tier only. When `field.yml multi_agent.confer.ask_models_on_implement: true` (**default true**), before implementing a non-trivial feature **ask the user (`[cap:ask_user]` — Claude Code: AskUserQuestion; without it, a direct question; headless → skip the invite and note it in the handoff) whether to invite a cross-model review discussion, and with whom** — offer the real CLI/model choices from `confer.mjs --list-models --cli <claude|codex|agy>` (Claude Code, Codex, and agy = the Gemini surface), excluding the current host role from the foreign choices. If they decline, proceed solo. If they accept, run a `/threadmill-confer` over the plan/design with the chosen `--with <cli[,cli]>` (multiple → one round-robin thread; `gemini` → the agy adapter). This is the conservative default: the agent *asks* rather than silently firing a foreign CLI, and never invites a model without consent. Set the knob `false` to suppress the prompt entirely (then only the explicit `review_plans` hook below applies). The default invited set is `multi_agent.confer.default_participants`.

- **(Optional) Cross-model plan review.** If `field.yml multi_agent.confer.review_plans: true`, before executing a freshly authored plan, confer it with a foreign model via the `threadmill-confer` skill. **First ask the user which model to collaborate with** (unless `field.yml` pins both `default_model` and `default_reasoning`): run `node $THREADMILL_SKILL_ROOT/bin/confer.mjs --list-models --cli <claude|codex|agy> --json` for the current choices and ask model + reasoning (the skill's "Choose the foreign model" step). Then `/threadmill-confer --subject <plan-file> --with <confer.default_cli> --model <chosen> --reasoning <chosen> --mode <confer.default_mode>`. It runs a turn-disciplined discussion to consensus entirely in the beat tier and folds **one** outcome record into `.safe/confer/`; weave the consensus into the plan before executing. Default OFF — purely opt-in. (When `ask_models_on_implement` already prompted and the user opted in, don't double-ask — this hook is the *automatic* path for runs that pin `review_plans`.)

- **Run every shell command through `AGENT_ID=<id> node $THREADMILL_SKILL_ROOT/bin/safe-run.mjs "<step>" -- <cmd>`** (the id comes from `AGENT_ID`; everything before `--` is the step label) — it stamps the real `last_exit_code` into your beacon as a wrapper side-effect, beats around the command it wraps (**which is not your liveness strategy — beat explicitly via `node $THREADMILL_SKILL_ROOT/bin/safe-beat.mjs <id> "<step>"` at every step boundary too**), runs with stdin `ignore` (a hidden interactive prompt fails fast instead of hanging) and a wall-clock timeout that kills a runaway `tail -f`/dev-server before it wedges you. Before any operation expected to exceed ~3 min, set `beacon.quiet_until` + `beacon.expected_done_by` and raise `BEACON_CMD_TIMEOUT` for that call. (Full rationale + the hang catalogue: `references/peasant-comms.md`.)
- **Before every commit:** verify you're on the right branch in the right worktree (`git -C "$WORKTREE" branch --show-current` must equal `$BRANCH`; `pwd` must equal `$WORKTREE`); stage explicitly by name; review the staged diff; commit on the feature branch matching the repo's message style + co-author trailer.
- **Don't change branches inside the worktree.** If you must read on another branch, stash, do read-only work, switch back, `stash pop`. Never leave the worktree on a non-feature branch.

### Phase 5 — Push + open PR + monitor CI (automatic-but-safe)

**Required finisher BEFORE you push or open a PR (every push policy) `[cap:slash_review]`.** Once local tests are green, run the quality finisher in the **model plan's order** (`workflow.finisher_order`; default **`/simplify`** → **`/code-review`**; with review → simplify, the simplify diff gets one more quick review) on the plan's **finisher model/effort** (a dedicated finisher subagent `[cap:model_select]`; otherwise the current session, recorded) — `/simplify` applies the reuse/simplification/efficiency cleanups, `/code-review` runs at the standard (non-`ultra`) level mapped from the finisher effort — → **fix every Critical and Important finding it surfaces** → only THEN push + open the PR. Contract: `references/models-and-effort.md`. Without the capability, run the self-review fallback named in `agent-runtime-adapters.md` and fix its Critical/Important findings the same way. This is a gate, not a suggestion: a branch that hasn't been through the finisher is not ready to push. (Both `/simplify` and standard `/code-review` are non-billed and run on their own; the billed `/code-review ultra` is the only review the skill never auto-runs — see "What this skill explicitly does NOT do".)

Driven by the **push policy** in `field.yml`. *Auto-after-local-green*: run the required finisher above, then push the feature branch only (never base/deploy), open a PR if none exists (reuse otherwise), run any `pr_gate` commands first — and in a multi-agent run **publish `resume.pr` (number/url/state) into your agent file the moment the PR exists** (material transition; it feeds the status table and the resume brief) — then **work in public** (`references/work-in-public.md`; multi-agent: the Threadmill does this when it reads `resume.pr` — see "Who posts" below): post the PR link at the origin, threaded, and @-mention the reviewers — one ping each, signed `— <first name>'s Claude`; with no chat/tracker capability, write the signed message into the handoff's `## Outbox` and tell the operator where to post it — then monitor CI / `reviewDecision` / line + top-level comments, polling with a timed wakeup `[cap:timed_wakeup]` (Claude Code: `ScheduleWakeup`; otherwise bounded polling) matched to CI duration. Fix whatever isn't green (mechanical fixes autonomously; product decisions → stop). When the PR meets the **definition of done** below, notify and ask the Phase-6 promote question — **do not promote yet.** *Explicit-command* and *never-push* variants behave as named.

**Definition of done for a PR (all three must hold — poll until they do, never stop early):**
1. **Every GitHub check is green — not only the branch-protection "required" ones.** A non-required check that is red (e.g. `codecov/patch`, a coverage delta, an optional linter) is *not* a pass and *not* "just a metric." Either make it green, or — for a specific check you have a real reason to ignore — record an explicit, justified exception (one line in the PR body + a `human-escalations/` note: which check, why ignoring it is correct here). "It isn't a required check" is **not** by itself a justification. List every check and its conclusion before judging; a check still queued/in-progress is *unknown*, which is not green (treat as a blocker per the paragraph below).
2. **Every review comment is read and addressed — bot and human alike.** Pull the actual comment bodies (CodeRabbit, other bots, human reviewers), not just the count: `gh pr view <n> --json reviews,comments` plus `gh api repos/<owner>/<repo>/pulls/<n>/comments` for inline review threads. **When a PR has comments (human OR bot), use `superpowers:receiving-code-review` (`[cap:superpowers]`) to understand and apply them** — verify each suggestion on its technical merits rather than ad-hoc reacting (no performative agreement, no blind implementation). For each actionable comment: fix it (atomic commit) or, if you disagree or it's out of scope, reply on the thread with the reason and resolve it (out-of-scope, non-blocking findings → a `backlog/` ticket per `references/remediation.md`). Zero unaddressed/unresolved review threads remain.
3. **The PR is approved** — `gh pr view <n> --json reviewDecision` reads `APPROVED` (where the repo/policy uses reviews; if no review is configured at all, this condition is vacuously met and you say so explicitly). A `CHANGES_REQUESTED` or `REVIEW_REQUIRED` decision means not done.

**Poll all three together, not just checks:** on each wakeup re-read checks **and** comments **and** `reviewDecision` from freshly-fetched state; the moment a new bot/human comment or a flipped check appears, re-enter the work loop. A peasant stays `working`/`blocked` (never `done`) until all three hold; "required checks green" is the classic premature finish line this guards against.

**An open PR is NOT done until it meets the full definition of done above** — all checks green (not just required ones, or a logged justified exception), all review comments read and addressed/resolved, and approved. "Pushed, green locally" is not a finish line; neither is "the three required checks went green." A wave gate (the next milestone's `depends_on`) is satisfied only when the prior PR is *confirmed done* by all three conditions, not merely *open* and not merely *required-checks-green*. Keep a live `resume.pr` + a polling loop over checks **and** comments **and** `reviewDecision` until all three hold; an agent whose PR isn't fully done stays `working`/`blocked`, never `done`. **Treat unreadable/unknown CI status — or an unread review thread — as a BLOCKER, not a pass** — if you cannot read check status (auth scope, API error, no runs yet) or cannot enumerate the review comments, escalate to the user (who can read the PR in-browser) rather than silently proceeding; *unknown ≠ green*, and *unread ≠ resolved*. Cover every terminal state when you poll (success **and** failure/cancelled/timeout), so a red or crashed run can't read as "still running." On red, pull the failing logs, root-cause (`superpowers:systematic-debugging`, `[cap:superpowers]`), fix mechanically, re-push, re-check; on a new review comment, address it, commit, resolve the thread, re-check — loop until all three conditions hold.

> **Reading CI status (tooling gotcha):** `gh pr checks` and `gh pr view --json statusCheckRollup` use GitHub's **Checks API**, which fine-grained PATs cannot read (`403`). On that 403, switch to the **Actions API** — `gh run list --branch <branch>`, then `gh run view <run-id>` / `--log-failed` — which needs **Actions: Read**; if those 403 too, the missing permission is the blocker to fix or escalate. "I can't read the status" is never "the status is green" (why: `docs/why/ci-status-and-done.md`).

### Phase 6 — Promote to the next environment (gated and explicit)

**Never promote without the user's go-ahead in this session**, even if policy says "auto" (auto = "don't re-ask each subsequent time," but you still send the Phase-5 ping and wait for the green light at least once; silence = not yet). On approval: re-verify the PR is still green, then execute the **promote mechanism recorded in `field.yml`** (merge PR to base / merge to a deploy branch via a temp branch so no other worktree's checkout is disturbed / platform-promote with the exact recorded command — never invent deploy commands). Report the resulting SHA / deployment URL. Then **work in public**: post done at the origin (merged / deployed / handed over) and @-mention the requester and everyone blocked by this work, signed, one ping each (`references/work-in-public.md` §2–4; no capability → the handoff's `## Outbox`). When the user is done with the branch, use `superpowers:finishing-a-development-branch` (`[cap:superpowers]`; without it, remove the worktree and branch by hand once merged) for cleanup.

**Who posts (work in public, multi-agent).** A Peasant never posts to humans: it records the
transition — `resume.pr` the moment its PR exists, `status: done` when its definition of done holds —
and the Threadmill relays it at the origin and pings the stakeholders (when
`visibility.report_to_origin` / `visibility.ping_stakeholders`, both default true), at the same
moment it collects or reads that transition. In a single-agent run the agent posts itself. Signed
`visibility.sign_off`; no capability → `## Outbox` (`references/work-in-public.md`).

## Where the rest lives

The router (`SKILL.md`) summarises roles, classification, the safe, the handoff, monitoring, going
down, deadlock and self-remediation; each has exactly one full home:
`references/launch-modes.md` (classification, waves, dispatch), `references/safe-protocol.md` (the
safe, broadcast-save, deadlock, locks), `references/handoffs.md` (the run handoff),
`references/peasant-comms.md` (monitoring, the status clocks, the silent-peasant trees, death
evidence) and `references/remediation.md` (self-remediation). This file holds only the long form of
the self-install, the autonomy contract and Phases 0–6.
