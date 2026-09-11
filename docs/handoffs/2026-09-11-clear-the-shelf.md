# Handoff — run `clear-the-shelf`

## Filesystem context (READ FIRST — /clear may drop you in the wrong cwd)
- **Repo (ABS):** `/Users/m/projects/threadmill` — `cd` here before ANY command. HEAD `34a850f` on `main` (the orchestrator's checkout; it owns no worktree and writes no feature code).
- **This session's cwd is NOT the repo:** n/a — the orchestrator session runs in the repo itself.
- **Do NOT write these siblings:**
  - `/Users/m/.superset/worktrees/threadmill/learned-law`
  - `/Users/m/.superset/worktrees/threadmill/threadmill-repairs-and-solutions`
  - `/Users/m/.superset/worktrees/threadmill/threadmill-resume-confer-plan-panel-bootstrap-para/deferred-zezwalam-paralelizm-max-w-obrbie-fal-kro`
  - `/Users/m/.superset/worktrees/traktor/traktor-control-panel-budowa-wg-specyfikacji`
  - `/Users/m/projects/traktor-worktrees/improve-traktor-confer`
  - the seven `close-the-books` Peasant worktrees under `/Users/m/projects/threadmill-worktrees/` (`a-beat-that-cannot-fail-silently`, `beat-tier-keyed-per-run`, `one-schema-two-surfaces`, `the-last-loudness-and-the-stale-dispositions`, `the-branch-model-in-every-remaining-document`, `a-fallback-read-must-not-serve-divergent-content`, `collection-asserts-provenance-and-closes-its-tickets`)
  - older worktrees under the same root: `autonomy-owner-tests`, `both-harnesses-discoverable`, `comprehensive-repair`, `confer-claude-cli`, `pr-safe-resolver`, `rb4-safe-push-impl`
- safe dir: `/Users/m/projects/threadmill-worktrees/_safe/.safe` · coordination branch: `run/clear-the-shelf` (the `_safe` worktree's HEAD; `safe-resolve --print branch` answers the `safe` default because no knob is declared — the run branch IS the coordination branch here, as in the three runs before)
- peasant worktrees root: `/Users/m/projects/threadmill-worktrees/`
- main clone: `/Users/m/projects/threadmill` (on `main`; `~/.claude/skills/threadmill` is a symlink into it, so the LIVE skill changes only when `main` does)
- base_branch: `run/clear-the-shelf` (mirrored to `gh/run/clear-the-shelf` — `safe.push: true`) · code base for the final PR: `main`
- beat tier: `/tmp/claude/safe/threadmill` (ephemeral — wiped on reboot)

## STATUS

**WAVE 0 — opening.** Fourth run of the chain: `open-pr-repair` (PR #44) → `finish-the-class` (PR #47)
→ `close-the-books` (PR #48, merged, 7/7) → this. Anchored on `.safe/backlog/`. User directive
2026-09-11, verbatim: *"i merguj i samonaprawiaj sie do konca autonomicznie"* — drain the backlog and
merge without a per-PR ask (overrides `promote: ask-each-time` for this run only; recorded in
`run.json.promote_note`).

**Next step:** `cd /Users/m/projects/threadmill` — then seed agent files from
`.safe/planning/milestones/`, create the eight wave-1 worktrees off `run/clear-the-shelf`, stamp
dispatch, launch.

## Why this run exists — the backlog was a third bigger than its count

`close-the-books` reported *"17 fixed · 5 open · 1 withdrawn"*. The directory held **33** tickets. Ten
2026-08 tickets predate the frontmatter contract and render `status: ?`, so every count skipped them.
Wave 0 gave each a contract frontmatter and a triage verdict re-checked on `main@34a850f`: **nine
open, one written off** (`20260811-0400`: 142 local-only commits are now 6, all merges of `gh/*`
branches — no authored content exists only on this disk).

## Three gaps wave 0 found in the orchestrator's own path (all filed, all in scope)

1. **`20260911-1120` (high)** — `safe-write` cannot open a new run in a reused `_safe`: the
   `coordination-record` exemption keeps a FINISHED run's `base_branch` authoritative, so an explicit
   `SAFE_BASE` never wins, and unsetting it would mirror the new run onto the old run's remote branch.
   **This run's opening commit was therefore made by hand** (the fork ritual's own mechanics: `git mv`,
   one commit, no live writer to race). `cs1` builds the sanctioned opener.
2. **`20260911-1110` (medium)** — `close-the-books`' final handoff had no `## Filesystem context`, so
   the resume ran with its repo-anchor guard off. `cs4` makes the check runnable on any handoff.
3. **`20260911-1100` (low)** — `safe-table` printed `wave undefined/undefined`: the previous `run.json`
   used a non-canonical `waves` shape and the renderer interpolates raw. This `run.json` uses the
   canonical `{current,total,members,launched}`; `cs2` fixes the renderer.

## Plan — 10 milestones, 3 waves

| wave | id | takes |
|---|---|---|
| 1 | `cs1` | merge-window refusal + collection via throwaway worktree (0010, **high**) · run opener (1120, **high**) · reply receipts (0808-0600) · S91 |
| 1 | `cs2` | safe-table: same rows from a Peasant worktree (0811-0230) · metrics on rows (0808-0400) · header (1100) |
| 1 | `cs3` | bootstrap approvals path (0808-0300) · safe-ownership entrypoint guard (0808-0500) |
| 1 | `cs4` | scr-audit knows the orchestrator (0811-0200) · fs-context check on any handoff (1110) · proposals doc |
| 1 | `cs5` | alias farm cannot point at a temp dir (0808-0700) |
| 1 | `cs6` | reference shelf defers to one branch model (2210) · `$TMPDIR` (2230) · purge allowlist |
| 1 | `cs7` | fill chain: `estimated` end to end, hasFillSignal, `traktor` beat, baton wording, run-level alert |
| 1 | `cs10` | subtree-scoped safe — an RFC and ONE decision, **no code** (collides with a locked stance) |
| 2 | `cs8` | one definition each (0812-0100) + three safe-write correctness items |
| 3 | `cs9` | auto-nudge, default OFF, one per crossing (0711-0200) |

Within a wave `owns` are disjoint; across waves a file passes only along a `depends_on` edge
(`run.json.handover_note`). **Collection never merges inside `_safe`** — throwaway worktree, gate,
fast-forward (`run.json.collection_note`) — the orchestrator applies `0010`'s fix to itself before
`cs1` lands it.

## Review & backlog

No PR yet. Deferred: nothing — every open ticket on the shelf is assigned. `20260807-2245` ends in a
user decision (cs10's RFC), not a diff.
