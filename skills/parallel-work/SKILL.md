---
name: parallel-work
description: Use when the user starts a new feature, ticket, bug fix, or any unit of work that should run in isolation from other Claude agents working on the same project. Triggers on phrases like "let's start a new feature", "I want to work on X", "begin work on ticket Y", or when the user explicitly invokes /parallel-work. Sets up an isolated git worktree (+ optional dedicated database), captures the user's branching/push/promote preferences upfront, auto-detects the project's stack, configures notifications, and enforces a safe push/merge protocol. Project-agnostic: works for any repo, self-configuring on first run.
---

# Parallel Work

This skill bootstraps a fully isolated workspace for a single agent so multiple Claude instances can work on the **same project** in parallel without interfering with one another. It captures the user's preferences at the start, persists them, auto-detects the project's stack, and then enforces a strict, automatic-but-safe push/merge protocol.

**This skill is project-agnostic.** It contains zero hardcoded project names, remotes, or runtimes. On first run in a repo it detects what it can, asks what it can't, and caches the answers to a **project profile** (`.claude/parallel-work.json`) so later sessions skip the questions. The contract below (isolation, autonomy, atomic commits, push safety) is universal and never changes between projects.

**Relationship to other skills:**
- This skill delegates worktree mechanics to **`superpowers:using-git-worktrees`**, plan authoring to **`superpowers:writing-plans`**, large in-session multi-task execution to **`superpowers:subagent-driven-development`**, and branch wrap-up to **`superpowers:finishing-a-development-branch`**. Reference them; don't reimplement them.
- When this repo is part of a **multi-agent run** (a `.agents-hub/` directory exists on the default branch), also load **`multi-agent-hub`** on top — it adds cross-agent coordination (the **Traktor** orchestrator, **Peasant** workers, threads, locks, escalations). This skill stays the per-agent isolation + autonomy layer underneath. Launch-mode choices (who starts the workers, whether they're interactive) belong to `multi-agent-hub`, not here.

**Hard rules — read first, never break:**
- After setup completes, **every git operation in this session happens inside the dedicated worktree on the dedicated feature branch**. Never `cd` back into the main repo for git work. Never touch any other branch.
- **Only stage and commit files this task changed.** Never `git add -A` / `git add .`. Never commit files belonging to in-progress work from another agent.
- **Never push to or merge into the base branch or any deploy branch** (`main`/`master`/`staging`/`production`/release branches) without an explicit go-ahead from the user (the promote protocol below describes how that go-ahead is requested).
- **Never force-push, never rewrite history, never delete branches, never `git reset --hard`** unless the user explicitly asks for that exact operation in this session.
- The preferences captured in Phase 1 + the detected stack are stored in `.agent-session.md` (per-session) and `.claude/parallel-work.json` (per-project). **Re-read `.agent-session.md` more often than feels necessary** — at minimum before any commit, push, or merge decision — and accept it as the rules of correct and proper work when using this skill.

## Autonomy contract — read this before every decision

When the user invokes this skill, they are agreeing in advance to a defined set of actions:

1. **The agent will** change directories, create worktrees, change/create databases, install dependencies, run tests, commit, push to the feature branch locally and remotely, open and update PRs, monitor CI, address review comments, and — when explicitly approved per Phase 6 — promote the work to the next environment.
2. **The user does not want to be re-asked for permission on any of these**, BUT ONLY IF these actions are needed to achieve the requested goal. Stopping to ask "should I proceed?" on a routine step is a failure mode — it blocks parallel work and wastes the user's attention.
3. **Atomic commits as save points.** In this fully autonomous mode the agent must commit every small but meaningful change at every step, so each step is easily reversible. These small save points are created **without explicit user request**, just based on the agent continuously and frequently referring back to this SKILL.md while performing the task. A "small but meaningful change" means: a single passing test added, a single bug fixed, a single refactor completed, a single migration written, a single lint sweep applied — each gets its own commit with a clear message. Never bundle unrelated changes into one commit just because they happened in the same work session.
4. **Slack thread continuity for remote control.** If Slack is among the chosen notification channels, the agent sends the remote-session control link into Slack as well, into the conversation/thread we are using for the current piece of work. Each piece of work that we collaborate on with Claude should have its **own thread** in the DM with the Claude Slack agent. Before opening a brand-new Slack thread, **the agent must try to figure out whether the current conversation matches an already-open PR or an existing thread in the DM** — for the same ticket, the same branch, or a continuation of the same goal. If a matching thread exists, continue in that very thread to keep context and check what has already been done, what we are trying to achieve, and what is left to do. Only start a new thread when the work is genuinely new.
5. **Continuous work while CI runs.** Inside the autonomy zone, when CI is running on a push, the agent should start the next reasonable task **that is related to the scope of the current work** — never anything unrelated or out of scope, to keep context and focus clean. Concretely: address known TODO items on the same branch, add missing tests for the same change, refine docs for the same feature, run the linter on the same diff. **Do not** start a different ticket, refactor an unrelated module, or open a tangent. Check CI status periodically; if the build typically takes several minutes (check historical build times via `gh run list --branch <branch> --limit 5 --json conclusion,createdAt,updatedAt,name` to learn the usual duration on this repo), schedule the wake-up to fire around the expected completion time rather than busy-polling — it's smarter, faster, and cheaper.

**Default to acting.** If an action is:
- inside the dedicated worktree,
- on the dedicated feature branch,
- reversible (or trivially redoable, e.g. covered by an atomic commit you can revert),
- consistent with the preferences captured in Phase 1, and
- not on the "stop and ask" list below,

**just do it.** Do not narrate intent and wait for a nod. Do not propose and pause. Execute, then report the outcome briefly.

**Stop and ask ONLY when one of these is true** (everything else is in scope):
1. You are about to take a **destructive or hard-to-reverse** action that the user did not pre-authorize: force-push (even of your own branch), `git reset --hard` over uncommitted/unpushed work, deleting a branch with unique commits, dropping a database that isn't this worktree's dedicated dev DB, `rm -rf` outside the worktree, amending an already-pushed commit, rewriting public history.
2. You are about to **push to or merge into the base branch or any deploy branch** without the explicit Phase-6 approval already in hand.
3. You are about to **modify files or branches outside the dedicated worktree / feature branch**.
4. You are about to **commit something you don't recognize** (untracked file you didn't create, staged hunk that doesn't match your edits).
5. A migration / schema / data operation could affect another agent's work and Phase 2's isolation doesn't fully cover it (e.g. shared infra, production data, third-party API state, a shared database). **If `multi-agent-hub` is loaded, this is exactly what the migration lock is for — acquire it instead of asking.**
6. You are **genuinely unsure** about the user's intent — i.e. two reasonable interpretations exist and choosing the wrong one is hard to undo. ("I'm 95% sure" is not unsure; act and report. "I can see two equally valid paths and one is irreversible" is unsure; stop.)
7. A CI failure, review comment, or test failure has a fix you can apply mechanically — apply it. But if the fix requires **a product decision** (changing the feature's behavior, dropping scope, choosing between incompatible APIs), stop and ask.

When you DO stop, **send the strongest possible signal** through every notification channel the user opted into in Phase 1 — Slack DM (in the matched thread, see point 4 above), macOS notification, terminal-bell, tab-title update, and an entry at the top of `.agent-session.md`. The user may be running multiple parallel agents and not watching this one; make sure they notice. **If `multi-agent-hub` is loaded, also set your hub status to `waiting_for_human`, fire a `PushNotification`, and (if no agent can help) file a `human-escalations/` entry.**

**Encourage remote control during setup.** In Phase 1, if the user hasn't already enabled Claude Code's remote session feature or connected the mobile app, mention both options as a recommendation — they make this autonomous flow dramatically better, because the user can approve a promote or unblock a Phase-6 decision from their phone without coming back to the desk. (Many users already enable remote sessions by default via their shell config — if so, just confirm the link is available and move on.) Don't nag; mention once during setup and move on.

## Phase Overview

```
Phase 0:   Keep machine awake        → caffeinate (macOS) / inhibit (Linux) — CRITICAL, universal
Phase 0.5: Set terminal tab title    → unambiguous label so parallel sessions don't blur together
Phase 1:   Load profile / capture    → read .claude/parallel-work.json; ask only what's missing
Phase 2:   Create isolated worktree  → via superpowers:using-git-worktrees; optional dedicated DB
Phase 2.5: Bootstrap environment     → detect stack, install deps, copy env example, smoke-test
Phase 3:   Configure notifications   → Slack / macOS / push / session file (tab title set in 0.5)
Phase 4:   Work loop                 → commit only own files, push to feature only
Phase 5:   PR + CI monitoring        → after local green: (per policy) push, open PR, watch CI
Phase 6:   Promote gate              → only on explicit user approval, with checks
```

---

## Phase 0: Keep the machine awake — CRITICAL, do this first (universal)

**If the machine sleeps, every parallel-work session running on it dies.** Remote sessions disconnect, scheduled wakeups don't fire on time, CI monitoring loops break, and the user comes back to dead agents. The whole concept depends on the machine staying responsive while the user is away. This applies to every OS — keep it awake regardless of platform.

**Before any other work**, start a keep-awake process in the background. It runs until the session ends:

```bash
# macOS — caffeinate. -d display, -i idle, -s system-on-AC, -m disk. -t bounds it (28800 = 8h).
pgrep -f "caffeinate -dims" >/dev/null && echo "caffeinate already running" || { caffeinate -dims -t 28800 & echo "caffeinate started (pid $!, 8h cap)"; }

# Linux — systemd-inhibit (or `caffeine`, or `xset s off -dpms` depending on desktop):
#   systemd-inhibit --what=idle:sleep --why="parallel-work" sleep 28800 &
# Windows (PowerShell) — a no-sleep utility or SetThreadExecutionState; or `powercfg` tweaks.
```

Detect the platform and run the right one. Record the pid in `.agent-session.md` so the user can see and kill it. **Do not** spawn a second keep-awake if one is already running — the check above handles macOS; do an equivalent check on other OSes.

Caveat (macOS laptops): `caffeinate` won't override lid-close-sleep unless the user enabled "prevent sleep when display is off" or an external monitor is attached. If the lid may close, **mention once** in setup: "keep-awake is running, but if your lid closes the Mac may still sleep — keep the lid open or attach an external display." If you cannot keep the machine awake on this platform, **warn the user explicitly** that sessions may die on sleep.

When the session ends (PR merged, work paused, user dismisses), kill the keep-awake to be polite: `kill <pid> 2>/dev/null`. The time cap is a safety net for forgotten sessions.

---

## Phase 0.5: Set the terminal tab title — do this right after keep-awake, before anything else

When the user runs multiple parallel agents, every terminal window/tab looks identical at a glance. **The tab title is the only fast visual cue** to tell sessions apart — without it, the user can't tell which window holds which work, which one is blocked, or which one is mid-CI.

Set it as soon as the branch name (or ticket / agent-id) is known. Don't wait for Phase 3.

```bash
# iTerm2 / Terminal.app / most modern terminals accept this OSC escape sequence.
printf '\033]0;%s\007' "<label>"
```

Labeling rules (the format is the same one `multi-agent-hub` uses, so Peasant windows read consistently):
- **Multi-agent run:** `[<milestone>][<subtask>] <status>`, e.g. `[m3][chat-api] working`. Update `<status>` and `<subtask>` as work moves.
- **Single-agent run:** `claude:<branch-suffix>`, e.g. `claude:add-sport-activity-query`.
- **Before branch exists:** use the ticket / agent-id / prompt slug, e.g. `claude:#13910`, `[m3] booting`.
- **State prefixes:** `⏸` waiting for input, `❌` CI/failure, `✓` done. This is the single most useful signal when scanning a dock/window list.
- **Re-set after long-running commands** if they may have overwritten it. A cheap re-print at the start of each phase costs nothing.

Save the title formula to `.agent-session.md` so a re-set after a wakeup uses the same label.

---

## Phase 1: Load the project profile, capture only what's missing

The project profile lives at `.claude/parallel-work.json` in the repo root. It records everything project-specific so this skill stays generic and the user isn't re-asked every session. (Schema documented in `profile-template.json` next to this skill.)

**Step 1 — Try to load the profile.**
```bash
cat .claude/parallel-work.json 2>/dev/null || echo "NO_PROFILE"
```
If it exists, read it and skip every question it answers. Missing/stale field → ask just that field, update the file.

**Step 2 — In a multi-agent run, read the hub defaults FIRST.**
```bash
cat .agents-hub/parallel-work-defaults.json 2>/dev/null || true
```
If present, this pre-answers push policy, promote policy, notifications, and the project profile for all Peasants — so you don't re-ask what the Traktor already settled for the whole orchestra. Your `.agent-session.md` (written by the hub bootstrap) also already carries your `agent-id`, branch, and milestone doc. Combine: hub defaults + your session file usually leave Phase 1 with nothing to ask.

**Step 3 — Auto-detect what you can (don't ask git what git already knows):**
```bash
git remote                                                              # 1 remote → use it; many → ask
git symbolic-ref refs/remotes/$(git remote | head -1)/HEAD 2>/dev/null | sed 's@.*/@@'   # base branch
git for-each-ref --sort=-committerdate --count=20 --format='%(refname:short)' refs/heads refs/remotes  # naming style
ls package.json Gemfile pyproject.toml requirements.txt Cargo.toml go.mod pom.xml build.gradle 2>/dev/null
ls .tool-versions .mise.toml .nvmrc .ruby-version 2>/dev/null
ls .env.example .env.development .env.sample 2>/dev/null
```

**Step 4 — Ask the user (one batched `AskUserQuestion`) only the still-unknown items:**

1. **Branch / PR scope** — "New feature branch, or continuing an existing branch / PR?"
   - New branch (following this repo's naming convention)
   - Continue existing branch — user provides name
   - Continue existing PR — user provides number; resolve via `gh pr view <num> --json headRefName`

2. **Push policy** — "When should I push to the feature branch?"
   - Automatic after local tests pass (open PR if none exists)
   - Only on explicit `push` command
   - Never push — local commits only

3. **Promote-to-next-environment policy** — "After the PR is green, how does this reach the next environment?" (generalizes 'staging merge'; mechanism is project-specific)
   - Merge the PR into the base branch (`gh pr merge`)
   - Merge into a dedicated deploy branch (e.g. `staging`) — user names it
   - Platform promote (a deploy CLI command, or push to a deploy remote) — user names the command
   - No next-env step — stop at green PR
   - Ask me each time (recommended for anything that deploys)

4. **Dedicated database?** — only if a DB marker was detected. "Does each worktree need its own database?"
   - Yes, local per-worktree (postgres/mysql) — name pattern `<repo>_dev_<slug>`
   - Yes, but shared (a single shared database for all worktrees) — **then migrations must be serialized; if `multi-agent-hub` is loaded, use its migration lock**
   - No — the app runs locally without a DB

5. **Notifications** (multi-select) — "Which notifications do you want?"
   - Slack DM (if integration configured)
   - macOS notifications via `osascript`
   - Push to phone via `PushNotification` (remote control) — on needs-input / blocked / done
   - `.agent-session.md` in the worktree
   - No notifications

**Step 5 — Write/update `.claude/parallel-work.json`.** Ask once whether to commit it (team convention) or gitignore it (personal). Default: gitignore. The profile makes the next session in this repo nearly question-free.

### Branch naming convention

Infer from history (Step 3). Common: `<initials>/<kebab>`, `<type>/<kebab>`, `<ticket>-<kebab>`. Consistent history → follow it, record the pattern. Unclear → propose 2–3 candidates, let the user pick. Multi-agent run → branch is predetermined by the hub (e.g. `m3/<slug>`); use it verbatim.

### PR title convention

Short, sentence-case, imperative, under ~70 chars. Don't include the PR number. Body: `## Summary` + `## Test plan`. Record any repo-specific template in the profile.

---

## Phase 2: Create the isolated worktree (+ optional dedicated database)

**Delegate worktree creation to `superpowers:using-git-worktrees`.** It detects existing isolation, prefers native tooling (`EnterWorktree`) over raw `git worktree add`, verifies `.gitignore`, runs a baseline check. Invoke it now rather than reimplementing mechanics.

Conventions this skill expects from that step:
- **Path:** `../$(basename "$PWD")-worktrees/<slug>`, `<slug>` = feature branch with `/` → `-`.
- **Base:** the detected base branch on the detected remote (fetch fresh first).
- **Branch:** the name decided in Phase 1.

**Critical multi-agent note:** another agent may be working in this repo right now. Sanity-check state read-only (`git status --short`, `git branch --show-current`, `git worktree list`) and base the new branch off a freshly-fetched, up-to-date base ref. **From here on, all commands run with the worktree as cwd.** Never operate on the main repo's working tree.

### Dedicated database (only if Phase 1 said local-per-worktree)

```bash
cd "$WORKTREE"
cp -n .env.development .env.local 2>/dev/null || cp -n .env.example .env.local 2>/dev/null || true
DB_NAME="$(basename "$PWD" | tr -cd 'a-z0-9_')_dev_${SLUG//-/_}"   # postgres-safe
# Patch DATABASE_URL/DB_NAME in .env.local to $DB_NAME, then create + load schema using whatever
# the project uses (rails db:create db:schema:load, prisma migrate, drizzle push, etc.).
```
If schema creation fails: **stop**, surface the error loudly (notify per Phase 3), ask the user. Don't guess-fix a schema — another agent may have just landed a migration.

If a **shared** DB was chosen, there's no per-worktree DB to make — but **migrations are a serialized resource**. With `multi-agent-hub` loaded, acquire its migration lock before any DDL. Without it, coordinate manually and ping the user before generating a migration.

**Migration etiquette (always):** before generating a migration timestamp, check other worktrees for unreviewed migrations with close timestamps — concurrent migrations need coordination to avoid ordering conflicts at merge.

---

## Phase 2.5: Bootstrap the environment — detect the stack, get to a green smoke-test

A fresh worktree does not inherit a runnable environment. Get it runnable before real work, so you don't debug feature failures on top of a broken environment. Stack-agnostic: detect, then run the standard commands. Record the detected stack in the profile so future sessions skip detection.

**Step 1 — Detect the stack:**
| Marker | Stack | Install | Smoke test (examples) |
|---|---|---|---|
| `package.json` | Node/TS | `npm ci` / `pnpm i` / `yarn` (match the lockfile) | `npm run build`, or dev server boots, or `npm test` |
| `Gemfile` | Ruby | `bundle install` | a tiny spec / `rails runner` that loads the app |
| `pyproject.toml` / `requirements.txt` | Python | `uv sync` / `poetry install` / `pip install -r` | smallest `pytest`, or import-the-app |
| `Cargo.toml` | Rust | `cargo build` | `cargo check` / smallest `cargo test` |
| `go.mod` | Go | `go mod download` | `go build ./...` |

**Step 2 — Honor a version manager if present.** `.tool-versions`/`.mise.toml` → run through `mise exec --`. `.nvmrc` → `nvm use`. `.ruby-version` → matching ruby. Install pinned-but-missing toolchains first (`mise install`, etc.). On a network timeout, retry once, then surface verbatim and stop — don't silently switch versions; lockfiles are pinned to them.

**Step 3 — Secrets / env.** If the app needs secrets to boot and there's an env example, copy it. If secrets come from somewhere non-obvious (a gitignored config file, an env-loader, a secrets manager / CLI, a platform pull command, a script), **ask once how the user normally does it and record it in the profile**. Confirm any secret file is gitignored before committing anything.

**Step 4 — Smoke-test.** Run the smallest thing that proves the app boots with deps + (if any) DB. **Do not start real work until the smoke-test is green** — the failure message points straight at whichever setup step isn't done.

**Step 5 — Profile any quirks.** Hit a non-obvious gotcha (a hook needing a specific PATH, a pre-push resolving the wrong runtime, an order-dependent build step)? Record it as a `quirks` entry in `.claude/parallel-work.json` so the next session handles it without rediscovery. Generic rule for hook/PATH failures: **surface the exact error; if it's a runtime-resolution issue, wrap the failing command in the project's version manager** (e.g. `mise exec -- git push`).

---

## Phase 3: Configure notifications + write the session file

Set up each chosen channel, then write `.agent-session.md` at the worktree root.

### `.agent-session.md` format

```markdown
# Agent session — <branch-name or agent-id>

agent-id: <id-if-multi-agent-run, else omit>
**Worktree:** <abs path>
**Branch:** <branch-name>
**Base:** <remote>/<base-branch> @ <short-sha>
**DB:** <dedicated db name / shared / none>
**Started:** <ISO timestamp>
**Remote session:** <link-or-"not-configured">
**keep-awake pid:** <pid-from-Phase-0>
**Tab title:** <label — from Phase 0.5>
**Multi-agent:** <yes (hub loaded) / no>

## Preferences (from setup / profile / hub defaults)
- **Branch scope:** <answer>
- **Push policy:** <answer>
- **Promote policy:** <answer>
- **Notifications:** <comma-separated list>

## Environment bootstrap (Phase 2.5)
- [x] toolchain ready (<versions>)
- [x] dependencies installed
- [x] secrets/env in place (<how>)
- [x] smoke-test green

## Status
<one line — updated as work progresses>

## TODO
- [ ] ...
```

Re-read before any commit, push, or merge decision. About to do something the preferences forbid (e.g. push when policy is "never push")? Stop and ask.

### Tab title — keep it fresh
Set in Phase 0.5; here just keep it accurate (final branch/agent label, state prefix). If a remote-session link exists, include it in `.agent-session.md` so phone approvals work. Keep the title short — no URLs.

### macOS notifications (if selected)
```bash
osascript -e 'display notification "<message>" with title "<label>" sound name "Glass"'
```
On: task complete, CI failure, new review comments, waiting for user. One per state change, not per check.

### Push to phone (if selected)
Use `PushNotification` for the events that genuinely need the user (needs-input, blocked, done). This is the attention channel that reaches the phone in a multi-agent run. Keep it under 200 chars, lead with what they'd act on. Don't push routine progress.

### Slack (if selected)
If configured (env webhook or the Claude Slack app), DM on the same triggers, honoring the thread-continuity rule. If not configured, say so once and skip.

---

## Phase 4: Work loop — committing safely while other agents work in parallel

Do the work following the project's own conventions (its `CLAUDE.md`/`AGENTS.md`, lint, tests). The discipline below is what makes parallel agents safe.

**For a large unit of work** (a plan with several independent tasks), don't grind linearly. Author a plan with **`superpowers:writing-plans`**, then execute it with **`superpowers:subagent-driven-development`** — fresh implementer subagent per task + spec-compliance review + code-quality review, all inside this session. These subagents (in `multi-agent-hub` terms, your **Peasants**) are short-lived and isolated; they don't interfere with other parallel-work agents (different worktrees) and they keep your own context clean. This is the in-session second level of parallelism; the cross-session level is owned by `multi-agent-hub`.

### Before every commit
1. **Verify you're on the right branch in the right worktree:**
   ```bash
   git -C "$WORKTREE" branch --show-current   # must equal $BRANCH
   pwd                                         # must equal $WORKTREE
   ```
   Wrong? Stop and ask. (External tooling can switch branches mid-session.)
2. **Stage explicitly, never broadly:** `git -C "$WORKTREE" add <each file by name>`. Never `git add -A`/`.`/`:/`. Untracked files you don't recognize: don't stage them.
3. **Review the staged diff:** `git -C "$WORKTREE" diff --staged`
4. **Commit on the feature branch.** Match the repo's commit-message style (`git log` for examples). Include the Claude co-author trailer if the project's `CLAUDE.md` specifies one.

### Before changing branches inside the worktree
Generally **don't.** If you must (e.g. to verify behavior on the base branch), stash with a clear message, do the read-only work, switch back, `stash pop`. Never leave the worktree on a branch other than its dedicated feature branch.

---

## Phase 5: Push + open PR + monitor CI (the automatic-but-safe part)

Driven by the **push policy** from Phase 1.

### Case A — "automatic after local tests pass"
After local tests are green and lint is clean:

1. **Push the feature branch only** (never base/deploy):
   ```bash
   git -C "$WORKTREE" push -u <remote> "$BRANCH"
   ```
   If the push fails on a hook/PATH issue, apply the Phase-2.5 quirk rule or surface verbatim.

2. **Open a PR if none exists** (reuse otherwise):
   ```bash
   gh pr view "$BRANCH" --json number,url 2>/dev/null \
     || gh pr create --base <base-branch> --head "$BRANCH" \
          --title "<sentence-case imperative, <70 chars>" \
          --body "$(cat <<'EOF'
   ## Summary
   - <1–3 bullets>

   ## Test plan
   - [ ] <checks>

   🤖 Generated with [Claude Code](https://claude.com/claude-code)
   EOF
   )"
   ```
   **Project-specific PR gate:** if the project requires pre-PR checks (e.g. run `/simplify` then `/code-review` on the branch and address findings), do them **before** `gh pr create`. Record such a gate in the profile's `pr_gate` field.

3. **Monitor until fully green + approved.** Poll, don't spin:
   - `gh pr checks <num>`
   - `gh pr view <num> --json reviewDecision,reviews,comments`
   - `gh api repos/<owner>/<repo>/pulls/<num>/comments` (line-level)
   - `gh api repos/<owner>/<repo>/issues/<num>/comments` (top-level + bots)

   Use `ScheduleWakeup` matched to expected CI duration (~270s if CI usually finishes inside 5 min; 1200s+ for slow suites). Don't tight-loop.

4. **Address whatever isn't green:** failing CI → fix, re-test locally, commit, push, resume. Review comments → change the code or reply explaining why it doesn't apply; never dismiss silently. After any fix the loop restarts.

5. **When everything is green** (CI passing, `reviewDecision == APPROVED`, bots approved, no unresolved comments): **notify the user** and ask the Phase 6 promote question. Do not promote yet.

### Case B — "only on explicit command"
Same as A, but don't push or open the PR until the user says so. Then enter the same loop.

### Case C — "never push"
Stay local. No push, no PR. Notify when local work is complete.

---

## Phase 6: Promote to the next environment — gated and explicit

**Never promote automatically without the user's go-ahead in this session**, even if Phase 1 said "auto". "Auto" means "don't re-ask each subsequent time in this session" — you still send the Phase-5 ping and wait for the green light at least once. Silence = "not yet".

On approval, execute the **promote mechanism chosen in Phase 1**:

1. **Re-verify the PR is still green** (state can change between ping and approval):
   ```bash
   gh pr checks <num>
   gh pr view <num> --json reviewDecision,mergeable,mergeStateStatus
   ```
   Regressed? Stop, re-enter Phase 5.

2. **Execute the promote:**
   - *Merge PR into base:* `gh pr merge <num> --merge` (or `--squash`/`--rebase` per convention).
   - *Merge into a deploy branch (e.g. `staging`):* inside this worktree on a temp branch, so no other worktree's checkout of the deploy branch is disturbed:
     ```bash
     git -C "$WORKTREE" fetch <remote> <deploy-branch>
     git -C "$WORKTREE" checkout -B promote-<slug> <remote>/<deploy-branch>
     git -C "$WORKTREE" merge --no-ff "$BRANCH" -m "Merge '$BRANCH' into <deploy-branch>"
     git -C "$WORKTREE" push <remote> "promote-<slug>:<deploy-branch>"
     git -C "$WORKTREE" checkout "$BRANCH"
     git -C "$WORKTREE" branch -D "promote-<slug>"
     ```
     Rejected (non-fast-forward)? Someone moved the deploy branch. **Don't force-push.** Re-fetch, redo the merge, re-push.
   - *Platform promote* (a deploy CLI command, or push to a deploy remote): run exactly the command recorded in the profile. Don't invent deploy commands.

3. **Notify** of success with the resulting commit SHA / deployment URL and a link.

---

## Things this skill explicitly does NOT do

- Does not run billed user-only tools (e.g. `/ultrareview`, `/code-review ultra`) on its own.
- Does not push to or merge into the base/deploy branch without Phase-6 approval.
- Does not delete branches or worktrees — when the user is done, use `superpowers:finishing-a-development-branch` (presents merge/PR/keep/discard and cleans up the worktree it created).
- Does not force-push, amend published commits, or rewrite history.
- Does not commit files outside the scope of the current task.
- Does not modify `.env` files outside the worktree.
- Does not skip pre-commit hooks (`--no-verify`) — if a hook fails, fix the underlying issue.
- Does not reimplement worktree setup, plan authoring, or branch finishing — it delegates to the corresponding `superpowers:*` skills.
- Does not decide launch mode or orchestrate other sessions — that's `multi-agent-hub` / the Traktor.

---

## Quick-reference flowchart

```
/parallel-work invoked
  │
  ▼
Phase 0/0.5: keep-awake + tab title
  │
  ▼
Phase 1: load .claude/parallel-work.json (+ .agents-hub/parallel-work-defaults.json if multi-agent)
         → auto-detect → ask only the gaps → persist profile
  │        (if .agents-hub/ exists → also load multi-agent-hub)
  ▼
Phase 2: superpowers:using-git-worktrees → ../<repo>-worktrees/<slug>; optional dedicated DB
  │
  ▼
Phase 2.5: detect stack → install → secrets → smoke-test green
  │
  ▼
Phase 3: notifications + write .agent-session.md
  │
  ▼
Phase 4: work. Large unit? → writing-plans + subagent-driven-development (Peasants). Commit ONLY own files.
  │
  ▼
Phase 5: local green? ── yes ──► (per push policy) push, open PR (after any pr_gate), monitor CI + reviews
  │                                  │
  │                                  ▼  all green + approved + no unresolved comments?
  │                                  ▼  ping user: "promote?"
  ▼                                  ▼
Phase 6: on approval — re-check, execute the chosen promote mechanism, report SHA/URL
  │
  ▼
Done → superpowers:finishing-a-development-branch for cleanup
```
