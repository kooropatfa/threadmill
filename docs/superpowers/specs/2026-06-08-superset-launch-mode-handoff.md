# HANDOFF — add Superset as a launch mode for the Threadmill skill

> **For the implementer agent.** This is a self-contained spec to add **Superset** (`superset.sh`, the
> macOS terminal-multiplexer / agent manager) as a launch option in the `threadmill` skill. It is the
> **first / recommended** option — NOT a forced default. Everything below was verified end-to-end on
> 2026-06-08 by launching three real peasants (m1/m2/m4 of the Hooper Brain build) through it. Where a
> path was tried and failed, that's recorded too, so you don't re-discover it.
>
> **Skill files are user-facing — the user must approve the edits.** Per the Threadmill self-remediation
> rule, an agent does not silently edit the shared skill. Propose the diffs, get the go-ahead, then apply
> with `superpowers:writing-skills`.

---

## What to build (scope)

Add a **third launch mode** to `references/launch-modes.md` (alongside Manual and Auto), called
**Superset mode**, plus a one-line mention in `SKILL.md`'s launch section and the
`references/launch-modes.md` "External launchers" paragraph (which already name-drops paseo/conductor —
Superset is the same category and should be listed as the concrete, supported one on macOS).

**Framing (the user was explicit):** Superset is the **recommended first option** the Threadmill offers
when it detects Superset is installed — but it is **not** the silent default. The Threadmill still asks the
one-line launch-mode question; "Superset (recommended)" is simply the first choice. If Superset isn't
installed or auth fails, fall back to Manual/Auto exactly as today.

---

## The proven recipe (this is the part to make "simple and easy for every user")

### 0. Detect Superset
```bash
SUP=$(command -v superset || echo ~/.superset/bin/superset)
[ -x "$SUP" ] && "$SUP" --version    # e.g. 0.2.19 → Superset available
```
The CLI binary the desktop app bundles lives at `~/.superset/bin/superset`. Top-level commands:
`agents · auth · automations · hosts · organization · projects · start · status · stop · tasks ·
terminals · workspaces`. Global flags: `--json` (auto-on under agent/CI envs), `--quiet` (IDs only),
`--api-key`.

### 1. Authenticate — USE THE API KEY, NOT THE OAUTH BROWSER FLOW  ⭐ (the load-bearing lesson)
```bash
"$SUP" auth login --api-key sk_live_XXXXXXXX      # non-interactive; writes ~/.superset/config.json
"$SUP" auth whoami --json                          # confirm: {email, organizationName, authSource:"config"}
```
The user creates an `sk_live_…` key in the Superset desktop app (Settings → API keys) and pastes it once.
That's the entire auth step. Make the skill instruct exactly this.

**WHY not the OAuth browser flow (do NOT use it from inside an agent harness):** `superset auth login`
with no key runs an interactive OAuth flow that (a) opens a browser to
`api.superset.sh/api/auth/oauth2/authorize?...` and (b) then **waits at a `Paste code here` TTY prompt**
for the authorization code. Inside the Claude Code harness this is unworkable:
- Background commands get a **detached stdin** (`/dev/null` on FD 0), so the agent **cannot deliver the
  pasted code** to the waiting process. Verified via `lsof -p <pid>` → `0r CHR /dev/null`.
- Each `superset auth login` invocation mints a **fresh PKCE `code_challenge` + `state`**. If the agent
  starts one flow and the user (or a retry) starts another, the code from flow B will not satisfy flow
  A's challenge — you get "missing the code" / mismatch errors. We burned several rounds on exactly this.
- Piping `head` onto the login command **buffers** the URL so it never surfaces; running it
  unbuffered to a file (`>/tmp/x 2>&1 &`) surfaces the URL but still can't satisfy the stdin prompt.

So: **API key is the only clean programmatic path.** (If a human truly wants OAuth, they run
`superset auth login` in *their own* real terminal — real stdin — complete it, then tell the agent
"done"; the agent only verifies `whoami`. Document this as the human-runs-it fallback, not the agent path.)

### 2. Register the repo as a Superset project (once per repo)
```bash
# import an EXISTING local clone (what we used):
"$SUP" projects create --local --name <repo> --import /abs/path/to/repo --json
#   → { projectId, repoPath, mainWorkspaceId }
# OR clone fresh:
"$SUP" projects create --local --name <repo> --clone <git-url> --parent-dir /abs/parent --json
```
Gotcha: `projects setup` is for adopting an *already-registered* project by ID — it errors
("Project ID required") on a brand-new repo. Use `projects create` to register a new one.
List/verify: `"$SUP" projects list --json`.

### 3. Confirm the `claude` agent preset exists
```bash
"$SUP" agents list --local --json     # NOTE: agents list REQUIRES --local (or --host); without it: "Target host required"
```
Ships with presets `claude` (`command: "claude", args: ["--dangerously-skip-permissions"],
promptTransport: argv`), `amp`, `codex`, `gemini`. Use `--agent claude`.

### 4. Launch one peasant per milestone (one worktree + agent)
```bash
"$SUP" workspaces create --local --project <projectId> \
  --name "<id>-<slug>" --branch "<id>/<slug>" --base-branch main \
  --agent claude --prompt "<the peasant boot brief, id/slug substituted>" --json
#   → { workspace:{id,branch,type:"worktree"}, agents:[{ok:true,sessionId,label:"Claude"}] }
```
Each workspace **is a git worktree** on its own branch (verified on disk at
`~/.superset/worktrees/<projectId>/<id>/<slug>/`). Loop over the wave's milestones. `--prompt` is
REQUIRED when `--agent` is set; it's the agent's first message — pass the Threadmill peasant boot brief
(load `/threadmill`, run Phase 0, read milestone brief + config + specs, work with atomic commits, hub
writes via `hub-write.mjs`, never merge to main).

### 5. SURFACE each pane in the GUI — `workspaces open` (DON'T SKIP — verified-necessary) ⭐
```bash
"$SUP" workspaces open <workspaceId>     # fires a superset://v2-workspace/<id> deep link into the desktop app
```
**Critical lesson, verified this session:** `workspaces create` spawns the `claude` process on the
Superset **host daemon** (a background service) — the agent starts running immediately (confirmed via
`pgrep -fl claude`), **but it does NOT auto-appear as a tab in an already-open Superset window.** The
user saw zero new panes despite three live agents. You MUST call `workspaces open <id>` for each
workspace to surface it as a watchable pane in the GUI. So the full launch is **create → open**, once per
peasant. (Re-attaching after a restart is also `open`.) `--print` returns the deep-link URL instead of
opening, if you want to hand the user a clickable link.

### Remote control note
There is **no `--remote-control` flag** on Superset — remote control is a *Claude Code* session feature.
Put `enable remote control (/remote-control)` as a step in the peasant boot brief instead.

### Remote control note
There is **no `--remote-control` flag** on Superset — remote control is a *Claude Code* session feature.
Put `enable remote control (/remote-control)` as a step in the peasant boot brief instead.

---

## How Superset mode maps onto the existing launch-modes contract

Superset is an **external launcher** (the doc's last section). It OWNS: spawning sessions, worktree-
per-pane plumbing, the live visual dashboard, cross-device viewing. The **Threadmill + hub still OWN**:
`scope`/`owns`/`depends_on`, threads, locks, escalations, recovery, the autonomy contract. Nothing in the
coordination protocol changes.

Where Superset sits **between** Manual and Auto on the control axis:
- **vs Manual:** the Threadmill (not the human) presses start via the CLI, and each peasant comes up in its
  own watchable pane — best of both. Restart/kill is via `superset workspaces delete` + re-`create`, or
  the GUI, rather than `TaskStop`.
- **vs Auto:** unlike Auto background sessions (no visible UI, owned by the Threadmill task), Superset panes
  are real visible terminals the user can read and type into directly — much more interactive.
- **Nudge/restart semantics:** the Threadmill reaches a peasant in-band via a **hub thread** (Manual-style —
  the Threadmill doesn't own the pane's process). Hard restart = `workspaces delete <id>` then `workspaces
  create` again with the same branch/brief (the branch + hub state survive, so nothing is lost — same
  "commit before suspect step" robustness as Auto). Document this.
- **Mobile:** Superset's own app/views replace the per-peasant `PushNotification`-to-phone story; mention
  that the launcher's UI is the mobile surface in this mode.

---

## Concrete edits to propose

1. **`references/launch-modes.md`** — new `## Superset mode` section after Auto, before "The wave
   runbook" (or right after it), containing: the detect → API-key-auth → project-create → workspaces-
   **create → open** recipe above (trimmed; the create→open two-step is non-negotiable — `create` runs
   the agent on the host daemon, `open` is what makes it a visible pane), the "API key not OAuth, and
   why" caveat as a short note, and the nudge/restart mapping. Update the existing "External launchers"
   paragraph to name Superset as the concrete supported macOS launcher (it currently says "paseo.sh,
   conductor.build, etc.").
2. **`SKILL.md`** — in the one-line launch-mode ask, list Superset first: *"Launching through Superset
   (recommended, macOS — I spawn each peasant as its own watchable worktree pane), Manual paste-commands,
   or Auto background sessions?"* Keep it a question, not a default.
3. **Optionally `references/field-yml-schema.md`** — a `launcher:` hint under a new optional key so a repo
   can record "this team uses Superset" and skip the ask. Low priority; the per-run ask is fine.

## Sanity checks before declaring done
- `superset --version` gates the whole mode; absent → never offer it, fall back silently to Manual/Auto.
- The recipe must use **`--api-key`**; the OAuth path must appear only as the "human runs it in their own
  terminal" fallback, with the stdin/PKCE rationale.
- The mode must not change any hub/coordination behavior — only *launching* and *reaching* a peasant.
- Keep it a recommended-first **option**, never a silent default (explicit user instruction, 2026-06-08).

## Provenance (verified commands, this session)
```
~/.superset/bin/superset auth login --api-key sk_live_…            # ✅ logged in, authSource:"config"
~/.superset/bin/superset projects create --local --name hooper-brain --import ~/projects/hooper-brain
   # ✅ projectId 955762ca-778a-427f-bf5d-165b72568ef7
~/.superset/bin/superset agents list --local --json               # ✅ claude preset present
~/.superset/bin/superset workspaces create --local --project <prj> --name m1-brain-skeleton \
   --branch m1/brain-skeleton --base-branch main --agent claude --prompt "<brief>" --json   # ✅ x3 (m1,m2,m4)
git -C ~/projects/hooper-brain worktree list                      # ✅ 3 worktrees materialized
pgrep -fl claude                                                  # ✅ 3 claude peasant processes running on the host daemon
~/.superset/bin/superset workspaces open <workspaceId>            # ✅ REQUIRED to surface each pane in the GUI (create alone doesn't)
```
Superset CLI version at time of writing: **0.2.19**. Re-verify flag spellings with `--help` on the
installed version, as the product is in active 2.x beta.
