# Artifact — the panel's run-identity collapse, probed hermetically (baseline vs #39)

- **Area:** `panel` · **raised_by:** `plan-panel` · **date:** 2026-09-09
- **Baseline:** `gh/main` @ `797a3ae`, `skills/` working tree clean (`git status --porcelain -- skills/` empty)
- **Anchor sections this grounds:** §3.3, §7.5, §4.4, §4.5, §3.1
- **Why it exists:** the brief tells this area to verify before claiming, and to know exactly what
  `panel-selftest.mjs` fixtures can build today. Everything below was executed, not recalled.

---

## The probe

A stripped-down twin of `panel-selftest.mjs`'s `buildFixture()` — same seams, one extra worktree:

- hermetic scratch dir; `GIT_CONFIG_GLOBAL` + `GIT_CONFIG_NOSYSTEM`; `CLAUDE_TMP_ROOT` and
  `SAFE_DISCOVERY_ROOTS` pinned at it (the two documented panel test seams);
- one main clone `root/probe` on branch `base-x`, one commit;
- **two coordination worktrees of that ONE clone, both basename `_safe`** — the discriminator
  `COORD_WORKTREE_BASES` (panel:346) matches on:
  - `root/probe-worktrees/_safe`     branch `safe-a`, record `.safe/run.json` `run_id: run-alpha`, agent `a1` `status: working`
  - `root/probe-alt-worktrees/_safe` branch `safe-b`, record `.safe/run.json` `run_id: run-beta`,  agent `b1` `status: working`
- ONE shared beat tier `<CLAUDE_TMP_ROOT>/safe/probe/` with a fresh beat line for **both** `a1` and
  `b1`. This is not a convenience: absent `run.json.local_beats_dir` the writers derive the beats dir
  as `basename(<git-common-dir>/..)` — the *repo* name — so concurrent runs of one repo genuinely
  share one dir (`safe-run.mjs:84-90`, mirrored in `safe-beat.mjs:86-110`, `safe-write.mjs:431-441`,
  `safe-table.mjs:130`);
- run the panel bin with `--port <ephemeral>`, `cwd` = the main clone, then `GET /api/runs`.

The `#39` side ran the PR's own bin, extracted read-only with
`git archive gh/fix/panel-coord-record-dedup skills/threadmill/bin | tar -x -C <scratch>` — nothing
was checked out and the main clone's working tree was never touched.

## Result

| panel under test | rows for repo `probe` | row 1 | row 2 |
|---|---|---|---|
| baseline `797a3ae` | **1** | `state: active`, `counts.working: 1` | *(absent — dropped with no trace)* |
| `gh/fix/panel-coord-record-dedup` (#39) | **2** | `state: active`, `counts.working: 1` | **`state: dead`, `counts.working: 0`, `counts.dead: 1`** |

## Five verified findings

1. **§3.3 reproduces hermetically.** Two coordination records of one repo collapse to one row on
   baseline. The surviving key was `8ab837b0c5b5`; the other record produced no row at all.

2. **#39 fixes the collapse.** Two rows, distinct keys (`6efd05173279`, `1dd93d02e5ee`). The fix is
   real and minimal, exactly as §3.3 says.

3. **#39 alone converts an invisible run into a visibly DEAD one.** Row 2's peasant `b1` has a beat
   as fresh as row 1's `a1`, and row 2 still reports `working: 0, dead: 1, state: "dead"`. Cause,
   read line by line: `discoverRunsUncached` attaches the beat tier with
   `runs.find((r) => r.origin === "safe" && r.repo === slug && !r.beats_dir)` (panel:495) — **first
   match wins**, and `seenSlugs` guarantees each slug is offered exactly once, so rows 2..N keep
   `beats_dir: null`. A null `beats_dir` is load-bearing: `scanAgents` gives no beat credit
   (panel:1252, 1090 — statuses tally *dead*), `needs_you` is empty (1419), the SSE hub neither
   watches nor tails the run (2812, 2843), and `/api/confer/list` (1741), `/api/agent/beats` (2472)
   and the inbox read (2555) all skip it. This is why the follow-through is not cosmetic: a dead-looking
   row invites `POST /api/runs/archive`, which deletes the beat tier the *live* run is still writing.
   The panel **never reads `run.json.local_beats_dir`** — zero occurrences in `threadmill-panel.mjs`,
   `panel-metrics.mjs`, `panel-selftest.mjs` — while `safe-table.mjs:130`, `safe-beat.mjs:79`,
   `safe-run.mjs:58` and `safe-write.mjs:427` all honour it. That key is the one per-run answer the
   panel is throwing away.

4. **After #39 the two rows are indistinguishable in every field a human sees.** `/api/runs` rows
   carry exactly `key, project, repo, branch, worktree, origin, state, counts, inherited, ownership,
   agent_pids` (`computeRunsList`, panel:1241-1265). In the probe both rows read
   `project: "probe", repo: "probe", branch: "base-x", worktree: "<root>/probe", origin: "safe"` —
   only `key` differs. `run_id` is never read by the panel (zero occurrences). Consequence with teeth:
   `pickRun(keyOrRepo)` (panel:534-553) resolves a repo basename by preferring the row whose
   `worktree` matches the server's own cwd — but after #39 **all** rows of a repo carry the same
   `worktree`, so it falls through to `matches[0]`, i.e. an arbitrary run. Seventeen route call sites
   go through `pickRun`, including `safe-write --send`/`--reply` (2010, 2117), `--broadcast-save`
   (2417) and `POST /api/runs/archive` (2225). So `?repo=<slug>` targeting becomes non-deterministic
   for writes and for a delete.

5. **#43's panel half is confirmed independently.** On baseline *and* on #39, both rows report
   `ownership.source: "panel-mirror"` with `matched_predicate: "coordination-record"` — the seam is
   dead exactly as §3.1 describes, and it flips to `safe-ownership` only once #43's import lands.

## Harness facts (what `panel-selftest.mjs` can build today)

- **Baseline assertion count is 41, not 42.** `node skills/threadmill/bin/panel-selftest.mjs` on a
  clean `797a3ae` printed `ALL 41 assertions passed`, twice, on different ephemeral ports. Audit §4.4
  and this area's brief both say 42; that number is off by one. It is *consistent* with the audit's
  other two counts, which is why it went unnoticed: §3.1's "#43 alone → panel-selftest: 42/42" is
  41 + #43's one `ownership.source` assertion, and §5's "ALL 43 assertions" is 41 + #43 + #37's one
  confer-tab assertion. Nothing in the audit's reasoning depends on the baseline being 42, so this is
  a correction, not a contradiction. **Milestone `done_when` clauses must not name an absolute count.**
- **The harness cannot bind a port under Claude Code's default Bash sandbox.** It fails as
  `threadmill-panel: server error: listen EPERM: operation not permitted 127.0.0.1:<port>`, five
  times, then `FAIL could not start the panel server on any ephemeral port`. It is not a code defect
  and it is not flakiness — run the harness with the sandbox disabled. An executing agent that does
  not know this will read a green-looking repo as broken.
- **The regression §7.5 asks for is buildable in this harness today.** `buildFixture()` already
  creates the main clone, a `_safe` coordination worktree (`panel-selftest.mjs:142`), a committed
  `.safe/` record and a fresh beat; a second coordination worktree with its own record is the same
  ~15 lines this probe used. No new harness, no new seam.
- **The regression forces a selector change.** Existing assertions pick fixture rows with
  `runs.json.find((r) => r.repo === "threadfix")` (panel-selftest:334-335). With two rows of one repo
  that selector is ambiguous and would silently assert about whichever row sorted first — the same
  class of bug as the one under test. The regression must select by `key`, and something other than
  `key` must make the rows legible; that is why the discriminator (decision 1701) belongs in the same
  milestone as the fix.

## Reproduction

```sh
# baseline (sandbox disabled — see the port note above)
node skills/threadmill/bin/panel-selftest.mjs

# the A/B: same fixture recipe, two coordination worktrees, baseline bin vs the PR's bin
git archive gh/fix/panel-coord-record-dedup skills/threadmill/bin | tar -x -C <scratch>/pr39
node <probe>.mjs skills/threadmill/bin/threadmill-panel.mjs               # → 1 row
node <probe>.mjs <scratch>/pr39/skills/threadmill/bin/threadmill-panel.mjs # → 2 rows, second dead
```

The probe script itself is throwaway scaffolding and is deliberately **not** committed: its durable
form is the regression pn1 adds to `panel-selftest.mjs`, which is the same fixture with one more
worktree and real assertions.
