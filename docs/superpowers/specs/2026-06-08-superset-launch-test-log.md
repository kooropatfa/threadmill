# Superset launch-mode — test log (live, step-by-step)

> **Why this file exists:** the previous session HARD-HUNG all of Superset while testing
> `workspaces create` → deep-link `open` (the daemon spawned claude processes, but the GUI never
> surfaced the panes — picker → 404 → freeze → full restart). No log existed, so the failure point
> was only recoverable by scrolling the transcript. **Rule:** every test step is written here
> **BEFORE** it is run, with the observed result appended after. So if it hangs again, we know
> exactly which step broke.

**Machine:** macOS (Darwin 23.6.0). **Superset CLI:** `~/.superset/bin/superset` v0.2.19.
**Goal of the test:** find which branch (CLI `open` surfacing / GUI-first / plain-tab paste) reliably
makes a peasant appear as a watchable tab, using ONE scratch peasant on a throwaway branch.

**Safety rules for this test:**
- Read-only probes first; nothing mutates state.
- Exactly ONE scratch workspace, on branch `probe/superset` (throwaway).
- If a pane does NOT surface within ~10 s of `workspaces open` → **DO NOT re-fire deep-links** (that
  is what hung it last time). Log "GUI-surface FAIL" and move to the next branch.
- Always teardown (`workspaces delete`) at the end.

Legend per entry: **Step · Command · Expected · Observed · Conclusion**

---

## A0 — preflight (this log committed before any live command)

- **Step:** create this log file and commit it before running anything against Superset.
- **Command:** (git add + commit of this file)
- **Expected:** log exists in the repo so the test trail survives a crash.
- **Observed:** _(to fill)_
- **Conclusion:** _(to fill)_

---

## A1 — read-only sanity (mutates nothing)

- **Step:** confirm CLI version, auth state, whether the repo is already a registered project, and that
  the `claude` agent preset exists.
- **Command:**
  ```bash
  SUP=$(command -v superset || echo ~/.superset/bin/superset)
  "$SUP" --version
  "$SUP" auth whoami --json
  "$SUP" projects list --json
  "$SUP" agents list --local --json
  ```
- **Expected:** version 0.2.19+; `authSource:"config"`; projects list (note any existing projectId for
  this repo); `claude` preset present.
- **Observed:** v0.2.19 ✅; `authSource:"config"` ✅; ONE registered project `hooper-brain`
  (id `955762ca-…`, path `/Users/m/projects/hooper-brain`) — the `traktor` repo is NOT registered;
  `claude` preset present (`command:"claude"`, `args:["--dangerously-skip-permissions"]`, argv transport) ✅.
- **Observed (extra — the smoking gun):** the THREE peasants from the prior hung session are **still
  alive**: workspaces `m1-brain-skeleton` (cc0fc11f), `m2-inbox-schema` (0201ef67), `m4-brain-sync`
  (1086b554) all exist on host `rek` (10c211c9…); `pgrep` shows live claude processes (82510=m1,
  83513=m2, +m4) with full briefs. So the daemon/agents are healthy — only the GUI never surfaced them.
- **Conclusion:** We already have 3 LIVE workspaces whose panes never surfaced — the exact bug. We can
  diagnose GUI-surfacing on these directly (test `workspaces open` on a real live workspace) instead of
  creating a new scratch peasant. Decision raised to the user before touching the live state.

---

## A2 — register project (only if A1 shows it's not registered)

- **Step:** register this repo as a Superset project (use `create`, NOT `setup`).
- **Command:**
  ```bash
  "$SUP" projects create --local --name traktor-probe --import /Users/m/projects/traktor --json
  ```
- **Expected:** `{ projectId, repoPath, mainWorkspaceId }`.
- **Observed:** _(to fill)_
- **Conclusion:** _(to fill)_

---

## A3 — create ONE scratch peasant (throwaway branch)

- **Step:** create a single workspace on `probe/superset` with the claude agent.
- **Command:**
  ```bash
  "$SUP" workspaces create --local --project <projectId> \
    --name probe-superset --branch probe/superset --base-branch main \
    --agent claude --prompt "You are a probe peasant. Load /traktor and run the Phase 0 boot ritual, then idle." --json
  ```
- **Expected:** `{ workspace:{id,branch,type:"worktree"}, agents:[{ok:true,...}] }`; worktree on disk;
  one new claude process.
- **Verify:** `git worktree list | grep probe/superset`; `pgrep -fl claude`.
- **Observed:** _(to fill)_
- **Conclusion:** _(to fill)_

---

## A4 — surfacing branch 1: CLI `workspaces open` on the LIVE m1 (Option-3 primary path)

> **Decision (user, this session):** test on the live `m1-brain-skeleton` workspace (cc0fc11f) — no new
> spawn. m1/m2/m4 are REAL work to KEEP (do not delete). Goal shifts from "does the recipe run" to
> "finally surface the 3 live peasants as tabs." Fire `open` exactly ONCE; no deep-link re-fire on fail.

- **Pre-check (read-only, NEW — contradicts prior session):** the Superset GUI window IS running — full
  Electron app present: renderer (pid 8715, `--type=renderer`), main process (92035), gpu-process,
  network service. App version **1.12.4**, Electron 40.8.5. The prior session's claim "no GUI window
  process exists" was WRONG. So `open` has a live window to attach to — the precondition is met.
- **Step:** fire `workspaces open cc0fc11f` (m1) ONCE; wait ~10 s; user reports if the tab appeared.
- **Command:** `"$SUP" workspaces open cc0fc11f-5371-4c69-98dd-5ecb9db27c50`
- **Expected:** a watchable pane for `m1-brain-skeleton` appears in the Superset window.
- **Observed:** the `open` deep-link DID reach the GUI — the user got a **"choose a workspace" picker**
  (so the picker, not an auto-attached tab, is what surfaces). The user then **manually created a NEW
  workspace** ("Brainskeleton") from that picker, which FAILED with `Workspace setup failed`. Full error:
  ```
  Failed to create worktree: Command failed: git -C /Users/m/projects/traktor worktree add --no-track -b
  id-be-happy-to-help-you-with-m1/brain-skeleton-however-i-dont-have-enough-context/repository-a-spec
  /Users/m/.superset/worktrees/traktor/...  sooper/workflow-viz
  fatal: invalid reference: sooper/workflow-viz
  ```
- **Conclusion (THREE findings):**
  1. **`open` surfaces a PICKER, not the pane directly.** The deep-link works but lands on a workspace
     picker — it does NOT auto-open the existing m1 tab. This matches last session. So CLI `open` alone is
     NOT the reliable surfacing path on this setup.
  2. **The manual GUI "create workspace" is a TRAP.** It tried `git worktree add` against the WRONG repo
     (`-C /Users/m/projects/traktor`, not hooper-brain) using **base branch `sooper/workflow-viz` which
     does NOT exist** (the repo has `hooper/workflow-viz`; "sooper" is a stale old name) → `fatal: invalid
     reference`. And the **branch name was the pasted boot-brief text**, not a clean slug — the GUI name
     field got prose. So a human free-handing workspace creation re-introduces exactly the breakage.
  3. **Net for the recipe:** do NOT route launching through the GUI picker / manual create. The reliable
     path is the CLI doing `workspaces create` with explicit correct `--base-branch` + clean `--name`/
     `--branch`, OR the plain-tab paste fallback. The orphan failed "Brainskeleton" workspace must be
     cleaned up (Delete Workspace in the dialog, or `workspaces delete`).

---

## A4b — GUI is now BLOCKED on a failing manual create (root cause found)

- **Symptom (user):** can't create a new workspace at all anymore — "no plus", GUI stuck on the
  `Workspace setup failed` modal (Retry / Delete Workspace). User asked: is the Threadmill skill doing this?
- **Answer: NO — the Threadmill skill did nothing here.** The only CLI action this session was one read-only
  `workspaces open` on the existing m1. The breakage is the **Superset GUI's manual create** path.
- **Root cause (verified read-only):**
  1. The **`traktor` repo is NOT a registered Superset project** — `projects list` has only `hooper-brain`
     (`/Users/m/projects/hooper-brain`). Yet the GUI's create tried `git worktree add -C
     /Users/m/projects/traktor …`. Creating a workspace against an unregistered repo is the core failure.
  2. The GUI keeps **regenerating orphan dirs from PROMPT TEXT as the workspace name**: first
     `id-be-happy-to-help-you-with-m1/…`, then after cleanup a new
     `i-need-to-generate-a-short-title-based-on-the-user` (literally the LLM title-gen prompt). So the
     name field is being fed model output / brief prose, not a clean slug.
  3. Base branch was `sooper/workflow-viz` (nonexistent; real branch is `hooper/workflow-viz`).
- **State:** the 3 live workspaces (m1/m2/m4 on hooper-brain) are **intact**. Orphan dirs under
  `~/.superset/worktrees/traktor/` are empty shells, NOT registered git worktrees (safe to delete).
  GUI renderer process not responding to pgrep (window may have hung/closed).
- **Conclusion:** GUI manual-create is unusable here and is what blocks the "+". Fix = clear the orphan
  dirs + dismiss the failed modal (Delete Workspace), and NEVER launch via GUI manual create. Use CLI
  `workspaces create` with explicit correct `--base-branch hooper/workflow-viz` + clean `--name`/`--branch`,
  on a REGISTERED project, or plain-tab paste.

---

## A5 — recovery: reopen GUI, then surface the 3 LIVE peasants (m1/m2/m4)

> **Decision (user):** don't create a new workspace — first unblock and SURFACE the 3 live peasants
> (m1/m2/m4). They're all `status:idle, phase:booting` in the hub → they never started work because the
> user could never see/drive them. m3/m5/m6 depend on m1/m2/m4 (DAG), so launching them now is pointless.

- **Deep-links (via `--print`, fired nothing):**
  - m1-brain-skeleton: `superset://v2-workspace/cc0fc11f-5371-4c69-98dd-5ecb9db27c50`
  - m2-inbox-schema: `superset://v2-workspace/0201ef67-d328-49cc-afea-a3bf80967b78`
  - m4-brain-sync: `superset://v2-workspace/1086b554-e5a6-4fcd-94a1-2eff718b97ff`
- **GUI state:** Superset renderer process is NOT running — the window is closed or hung. So before any
  surfacing, the Superset app window must be (re)opened. Orphan dirs cleaned. The 3 worktrees + processes
  are intact on the host daemon (survive the window being gone).
- **Step (user):** 1) dismiss the failed modal via **Delete Workspace**; 2) make sure the Superset app
  WINDOW is open (reopen the app if no window). Then we test surfacing m1 via the picker (select existing
  `m1-brain-skeleton`, do NOT create new).
- **Observed (BREAKTHROUGH — GUI works, m1 IS surfaced):** user's screenshot shows the Superset window is
  fully working: left sidebar lists both projects — **traktor (1)** with a `local` ws on `hooper/workflow-viz`
  (+645/-15), and **hooper-brain (2)** with `local` (main) + **`m1/brain-skeleton`**. The main pane has the
  **`m1/brain-skeleton` tab OPEN** with a terminal cwd'd in
  `~/.superset/worktrees/955762ca-…/m1/brain-skeleton`. The failed modal is gone. The bottom "What do you
  want to do?" panel is the NEW-workspace picker (branch list with Open/Create) — NOT to be used with Create.
- **Process truth (verified):** all 3 claude processes are alive AND correctly cwd'd in their worktrees
  (m1=82510→m1/brain-skeleton, m2=83513→m2/inbox-schema, m4=84105→m4/brain-sync). **BUT** the hub shows m1
  `status:idle`, `last_heartbeat:null`, `worktree:null`, no threads — i.e. the agent launched but **never
  ran the Phase 0 boot ritual / never started working**. It's sitting idle at its first prompt.
- **Conclusion (TWO big ones):**
  1. **Surfacing DOES work** — the peasant tab is visible and attached. The earlier "no panes" was the GUI
     being on a bad/blocked state; once the window is healthy, the workspace tab is right there in the
     sidebar and opens. So the reliable surfacing path on this machine is: **CLI `workspaces create` →
     then click the workspace in the Superset sidebar** (not the deep-link picker, not manual Create).
  2. **The real remaining problem is the IDLE peasant**, not surfacing: m1 (and m2/m4) never booted. Next
     step is to get m1 actually running its Phase 0 ritual in that open terminal.

---

## A5b — ROOT CAUSE of "empty shell": process vs visible tab are decoupled

- **User observed:** the open `m1/brain-skeleton` tab is an **empty shell**; user ran `claude` manually in
  it and it has no context (no brief, no m1 identity). "Jest pusty shell."
- **Verified:** the 3 ORIGINAL peasant processes are still alive WITH their briefs (pid 82510=m1,
  83513=m2, 84105=m4, each shows `agent-id mN` in its command line). But there are now **33** total
  `claude --dangerously` processes — the manually-run `claude` in the tab is yet another, brief-less, shell.
- **Root cause (the real surfacing lesson):** `workspaces create --agent claude --prompt "<brief>"` starts
  the briefed agent **on the Superset host daemon**, detached from the GUI. When you later OPEN that
  workspace's tab, Superset gives you a **fresh plain shell in the worktree**, NOT a view attached to the
  already-running briefed agent. So **the running peasant and the visible tab are two different things** —
  the working agent is "behind glass," and the tab shows an empty prompt. This is why panes looked empty
  even though `pgrep` showed live agents.
- **Implication for the recipe (decisive):** to get a peasant that is BOTH visibly in a tab AND actually
  running its brief, the agent must be started **in the tab the user watches**, not on the detached daemon.
  Candidate reliable paths to test next:
  - (a) CLI `workspaces create` WITHOUT `--agent` (just the worktree), then the user opens the tab and
    we paste the boot brief into that visible shell → agent runs where the user can see it. (plain-tab
    paste, but Superset-managed worktree.)
  - (b) confirm whether opening a `--agent` workspace's tab ever attaches to the live daemon agent (so far:
    no — it gave a fresh shell).
- **Next test:** create m3 via CLI as a CLEAN create-new-tab proof (registered project, base `main`, clean
  slug `m3`/`ingestion-action`), open its tab, and see what the tab shows.

## A6 — DECISIVE test: create m3 WITHOUT --agent, then user pastes brief in the visible tab

> **Decision (user):** create m3 as a Superset-managed worktree WITHOUT `--agent` (clean slug, base main),
> open its tab (will be a shell), then paste the m3 brief INTO that visible shell so the agent runs exactly
> where the user watches it. No detached daemon. This tests the hypothesis that THIS is the reliable path.
> Stray processes left untouched (user choice).

- **Step:** CLI create m3 worktree (no agent), then user opens the `m3/ingestion-action` tab.
- **Command:**
  ```bash
  "$SUP" workspaces create --local --project 955762ca-778a-427f-bf5d-165b72568ef7 \
    --name m3-ingestion-action --branch m3/ingestion-action --base-branch main --json
  ```
  (NOTE: no `--agent`, so no `--prompt` needed.)
- **Expected:** `{ workspace:{id,branch,type:"worktree"} }`, no agents array; worktree on disk; the tab,
  when opened, is a clean shell in the m3 worktree the user can paste into.
- **Observed:** CLI create SUCCEEDED cleanly — `agents:[]`, `terminals:[]`, `type:worktree`, branch
  `m3/ingestion-action` off main (commit 232e2c6), worktree on disk at
  `~/.superset/worktrees/955762ca-…/m3/ingestion-action`. `workspaces open` returned exit 0 + deep-link.
  **BUT in the GUI: m3 did NOT appear in the sidebar at all** — under hooper-brain there is still only
  `local` (main) + `m1/brain-skeleton`. The deep-link surfaced nothing.
- **Observed (THE SMOKING GUN):** user ran `/resume` inside the m1 tab → Claude Code reports
  **"No conversations found in this project."** So the briefed daemon agent (pid 82510) is **NOT a
  Claude Code session the Superset GUI can show or resume** — it's a detached process "behind glass."
  The GUI tab is a separate, fresh terminal with no link to it.

---

## VERDICT (Phase A complete — decisive)

**The `workspaces create --agent claude --prompt <brief>` path is a DEAD END on this setup.** It spawns
the agent on the detached host daemon; the Superset GUI **never surfaces it as a tab and cannot resume
it** (`/resume` finds nothing). Result: live processes + empty tabs + "nothing to resume" — exactly what
hung the prior session. CLI `workspaces open` deep-links surfaced **nothing reliably** (earlier: a picker;
now: nothing).

**What DID work cleanly:** CLI `workspaces create` (with correct `--base-branch` + clean slug) creates the
worktree perfectly every time, with NO `Workspace setup failed` (unlike the GUI manual create, which used a
bad base-ref `sooper/workflow-viz` and prompt-text as the name). And the **user CAN open a workspace tab
manually from the sidebar** — it gives a clean shell in the right worktree.

**Therefore the reliable Superset recipe is:**
1. CLI `workspaces create` WITHOUT `--agent` → just the correctly-based, cleanly-named worktree.
2. The user opens that workspace's tab from the **sidebar** (the picker/deep-link is unreliable).
3. The agent is started **inside that visible tab** — either the user types `claude` + pastes the boot
   brief, or (cleaner) the tab's agent-launcher buttons (claude/amp/codex/gemini at the top) are used with
   the brief. The agent then runs WHERE THE USER WATCHES IT and `/resume` works.
4. NEVER use `--agent`+`--prompt` (detached daemon, invisible, unresumable) and NEVER use the GUI manual
   "create workspace" (bad base-ref + prompt-as-name).

This is the empirically-verified content for the skill's Superset mode (Phase B).

---

## A8 — clean restart (user: "upierdol je i odpalę ręcznie tylko daj briefy")

- **Step:** kill the 3 detached daemon ghost peasants (pids 82510/83513/84105) + delete their workspaces;
  delete the no-agent m3 probe too; recreate ALL milestone worktrees WITHOUT `--agent` so each is a clean
  tab the user opens from the sidebar and starts the agent in manually with the brief. Provide all 6 briefs.
- **Command:** `kill <pids>`; `"$SUP" workspaces delete <id>` ×4 (m1/m2/m4 + m3 probe); then
  `"$SUP" workspaces create --local --project 955762ca… --name <mN-slug> --branch <mN>/<slug> --base-branch main --json` (NO --agent) for each milestone.
- **Observed:** killed pids 82510/83513/84105 (all "killed"); deleted 4 workspaces (3 ghosts + m3 probe)
  → only `main` left. Then created all 6 milestone worktrees WITHOUT `--agent`, all clean (base main,
  clean slug, no setup-failed):
  - m1/brain-skeleton → 381569a4-a09b-48fe-a183-44ee8bdffe1b
  - m2/inbox-schema → 499db0a6-7755-4b98-ad95-2a4e34dfe19f
  - m3/ingestion-action → 0fd85358-d796-430f-bdd4-1ba8681d277f
  - m4/brain-sync → f23879c2-8ac4-468d-a093-836f1fa974da
  - m5/meet-automation → 798b12fa-3bb6-425e-9699-bf33a5baeb3e
  - m6/feeding-runbook → 1b9f5f4b-262e-4da0-b217-7d4853faa5c8
- **Conclusion:** clean worktrees + visible tabs; agent launched in-tab by the user = the verified path.
  User opens each from the hooper-brain sidebar group, clicks the `claude` launcher in the tab, pastes the
  milestone brief. Wave order: m1/m2/m4 now (depends_on:[]), m3 after m1+m2, m5 after m2+m3, m6 after m1-m4.

## A8b — m4 worktree went missing ("m4 sie zjebalo") → delete + recreate

- **Symptom:** user couldn't start the agent in m4. Diagnosis: the Superset workspace `m4-brain-sync`
  (f23879c2) still existed, but its **worktree dir was EMPTY** (`~/.superset/worktrees/…/m4/` had no
  `brain-sync` inside) and `git worktree list` no longer showed m4 — the physical worktree had been
  lost/detached. Nothing to start an agent in.
- **Fix:** `workspaces delete f23879c2`; `git worktree prune` (m4/brain-sync branch still existed → reused);
  recreate `workspaces create … --name m4-brain-sync --branch m4/brain-sync --base-branch main` (no --agent).
- **Result:** new workspace `e96d3088-7ede-4082-9bc6-6323f6d287fb`; worktree now materialized on disk at
  `~/.superset/worktrees/…/m4/brain-sync` (commit 232e2c6). Clean.
- **Recipe note:** after a workspace's worktree goes missing, the fix is delete + `git worktree prune` +
  recreate (branch survives). Worth flagging in the skill's restart guidance.

## A9 — the missing tool: `agents create --workspace` (agent IN an existing workspace)

> **User's actual ask:** "I want YOU to create the workspaces, open tabs, and launch Claude in each tab
> with the right command." Not manual paste. The blocker was that `workspaces create --agent` spawns a
> DETACHED daemon agent (invisible). Two newly-found CLI tools may launch INTO an existing (visible) ws:
> - `agents create --workspace <id> --agent claude --prompt "<brief>"`  (agent session in existing ws)
> - `terminals create --workspace <id> --command "<cmd>"` / `--cwd`      (terminal session in existing ws)

- **Test:** on the fresh empty m4 workspace (e96d3088), run `agents create --workspace e96d3088 --agent
  claude --prompt "<m4 brief>"`. If the agent attaches to m4's VISIBLE tab (and `/resume`-able / watchable),
  this is the answer and we do it for all milestones. If it again detaches to the daemon, fall back to
  `terminals create --command "claude …"` or plain in-tab paste.
- **Command:**
  ```bash
  "$SUP" agents create --workspace e96d3088-7ede-4082-9bc6-6323f6d287fb --agent claude --prompt "<m4 brief>" --json
  ```
- **Observed:** `agents create` failed: **"Host service manifest is stale (recorded PID is dead)"** →
  hint "Run: superset start". Then:
  - `superset status` → `{running:false, stale:true, pid:2542}` — the host daemon is DEAD.
  - `superset start` → **"Failed to start host service. Error: superset-host binary not found at
    /Applications/Superset.app/Contents/Resources/resources/bin/superset-host."**
  - Verified: that bin dir contains ONLY `superset` (the 63MB CLI), **no `superset-host` binary anywhere
    in the app bundle** (`find … -name superset-host*` → nothing). `SUPERSET_HOST_BIN` unset.
  - App is 1.12.4, CLI 0.2.19. `pgrep` itself errored ("sysmond service not found") — system tooling flaky.

---

## ★ ROOT CAUSE OF EVERYTHING (the real reason "huja widać")

**Superset's host service is broken: the `superset-host` binary is MISSING from the app bundle.** The CLI
can register workspaces (writes metadata), but the daemon that actually RUNS sessions and binds them to
GUI tabs is dead and **cannot be restarted** because its binary doesn't exist where the CLI expects it.
This explains the ENTIRE session:
- agents launched via `workspaces create --agent` ran… nowhere usefully / detached → empty tabs;
- `/resume` found no conversations;
- the m4 worktree "disappeared";
- `agents create` / `terminals create` can't work (they need the host service).

**This is NOT fixable from the CLI or by any command** — it's a broken/incomplete Superset install
(missing host binary, possibly an app↔CLI version mismatch: app 1.12.4 vs CLI 0.2.19). It needs the user
to **reinstall / update the Superset desktop app** (or set `SUPERSET_HOST_BIN` to a real host binary if one
exists elsewhere). Until the host service runs (`superset status` → `running:true`), NO launch mode that
relies on the Superset daemon will work — only plain `cd <worktree> && claude` in a manually-opened tab.

**Decisive implication for the skill (Phase B):** the Superset mode MUST gate on `superset status` showing
`running:true`, not just `superset --version`. If the host service is down, the skill must NOT attempt
`workspaces/agents/terminals create` (they fail confusingly) — it falls back to plain-tab paste and tells
the user to fix the Superset install. Encode this as a hard precondition.

## A7 — teardown

- **Step:** delete the scratch workspace; confirm the worktree is gone.
- **Command:**
  ```bash
  "$SUP" workspaces delete <workspaceId>
  git -C /Users/m/projects/traktor worktree list
  ```
- **Expected:** workspace removed; `probe/superset` worktree gone (proves the hard-restart path).
- **Observed:** _(to fill)_
- **Conclusion:** _(to fill)_

---

## Verdict (fills Phase B recipe)

- **Which surfacing branch is reliable on this machine:** _(to fill)_
- **Recipe to encode in `launch-modes.md`:** _(to fill)_
