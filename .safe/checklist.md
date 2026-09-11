# Checklist — run `traktor-zero`

Base: `run/traktor-zero` (forked from `main@098b481`) · opened 2026-09-11T22:53:41Z with `safe-write --run --open`
— the first use of cs1's sanctioned opener. Predecessor `clear-the-shelf` archived as
`planning/archive/v12-clear-the-shelf` (its run.json and this checklist's predecessor restored there by
hand — see backlog `20260911-2250`).

**What this run is:** the operator reversed the area-R R5 split and asked for the old name to be
removed everywhere, including the dated records. Four milestones, two waves.

## Wave 0 — orchestrator
- [x] run opened with the new opener (archived the predecessor, closed 2 threads its members left open)
- [x] the mirror created `gh/run/traktor-zero` by itself — cs1's 1130 fix, no hand push
- [x] four milestones installed, agents seeded by `bootstrap-agents` (flow-style deps parsed — cs3's fix)
- [x] panel baseline measured BEFORE any change: panel-selftest 93/93, live boot 200, zero `traktor` in the served page
- [x] the codex farm's `traktor` shim removed (the operator's decision; every farm on this machine is now clean)

## Wave 1
### tz1 — the-typed-surface-dies
- [ ] worktree + branch created by the orchestrator BEFORE the brief
- [ ] milestone work complete (atomic commits, NO push)
- [ ] `done_when` verified on the collected tree
- [ ] collected into the run branch (throwaway worktree + ff)
### tz2 — the-panel-forgets-the-old-name
- [x] worktree + branch created by the orchestrator BEFORE the brief
- [x] milestone work complete (5 atomic commits, NO push)
- [x] `done_when` verified on the collected tree — panel-selftest 102/102; LIVE boot from the collected tree: `/` 200 (7473B, byte-identical to baseline), `/styles.css` 200 (51606B, smaller by exactly the removed aliases), `/app.js` `/chat.js` `/api/runs` 200; ZERO `traktor` in the served page AND in the served CSS; `--brand` unchanged
- [x] collected into the run branch — a59b0c7 (throwaway worktree + ff; provenance asserted)
### tz4 — the-dated-record-is-rewritten
- [ ] worktree + branch created by the orchestrator BEFORE the brief
- [ ] milestone work complete (atomic commits, NO push)
- [ ] `done_when` verified on the collected tree
- [ ] collected into the run branch (throwaway worktree + ff)

## Wave 2
### tz3 — the-code-forgets-how-to-read-it
- [ ] worktree + branch created by the orchestrator BEFORE the brief
- [ ] inventory of what still speaks the old name ON DISK, reported before any deletion
- [ ] one-time migration run, with its output recorded
- [ ] read paths deleted; `git grep -i -a traktor -- skills/` clean but for named survivors
- [ ] collected into the run branch (throwaway worktree + ff)

## Run end
- [ ] `.safe/` prose swept by the orchestrator through safe-write (never by a member from a worktree)
- [ ] aggregate selftest exit 0 + a LIVE panel boot on the run branch
- [ ] `/simplify` → `/code-review` finisher over the run's diff
- [ ] final handoff passes `scr-audit --fs-context`
- [ ] run PR opened, definition of done stated, merged; main checkout synced
