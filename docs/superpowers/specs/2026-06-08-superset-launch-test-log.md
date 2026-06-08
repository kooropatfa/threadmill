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
- **Observed:** _(to fill)_
- **Conclusion:** _(to fill)_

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

## A4 — surfacing branch 1: CLI `workspaces open` (Option-3 primary path)

- **Step:** fire `workspaces open <id>` ONCE; wait ~10 s; ask the user if the tab appeared.
- **Command:** `"$SUP" workspaces open <workspaceId>`
- **Expected:** a new watchable pane for `probe-superset` appears in the Superset window.
- **Observed:** _(to fill — user confirms)_
- **Conclusion:** _(if FAIL: do NOT re-fire; go to A5)_

---

## A5 — surfacing branch 2: GUI-first hypothesis (only if A4 failed)

- **Step:** with the Superset window already open on the project, test whether a freshly-created
  workspace auto-surfaces (reverse order), or whether the in-app `+` / project list lists `probe-superset`
  for the user to click.
- **Command:** _(determined live based on A4 outcome)_
- **Expected:** tab surfaces without firing deep-links.
- **Observed:** _(to fill)_
- **Conclusion:** _(to fill)_

---

## A6 — surfacing branch 3: plain-tab paste (guaranteed fallback)

- **Step:** user opens a new tab in Superset and pastes the plain launch command for the same worktree.
- **Command (user pastes):** `cd <worktree-path> && claude` then the brief.
- **Expected:** tab visible immediately; session alive; hub unaffected.
- **Observed:** _(to fill)_
- **Conclusion:** _(to fill)_

---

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
