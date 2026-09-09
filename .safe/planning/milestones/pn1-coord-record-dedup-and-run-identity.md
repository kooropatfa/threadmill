---
id: pn1
slug: coord-record-dedup-and-run-identity
area: panel
owns:
  - skills/threadmill/bin/threadmill-panel.mjs
  - skills/threadmill/bin/panel-selftest.mjs
depends_on:
  - ca1
done_when: node skills/threadmill/bin/panel-selftest.mjs exits 0 (run it with the Bash sandbox disabled — it cannot bind a port otherwise) with added assertions proving that a fixture repo carrying TWO coordination records yields TWO /api/runs rows with distinct keys, that each row is identified by a non-key field and resolves to itself through the run-targeting resolver, that BOTH rows read state active with counts.working 1 off the shared beat tier, that a row whose ownership verdict or agent rows came from a fallback says so in its payload, and that a confer opened --participants codex,claude renders codex as the main participant.
cites:
  - "§3.3 — #39: the panel collapses every run of a repo into one; the fix seeds the key with the record's own location, and two comments claiming a `base_branch` discriminator are corrected"
  - "§7.5 — a panel regression proving two coordination records of one repo yield two rows (#39's missing test)"
  - "§4.4 — the 'this repo has no test suite' claim is false; `panel-selftest.mjs` is where this gate belongs"
  - "§4.5 — a green suite over a masked or degraded path is not evidence; the fallback must be able to go red"
  - "§3.1 — #43's panel half: the ownership seam degraded silently to the panel's local mirror"
  - "§8.2-7 — beats attach first-match-wins at threadmill-panel.mjs:495, so rows 2..N keep beats_dir: null and read dead with a fresh beat; #39 must not land without its beats-attachment companion"
  - "§8.2-8 — after #39 two rows are identical but for `key`, so pickRun resolves a repo basename to matches[0] at 14 route call sites, including three writes and one delete (§8.2-8 as corrected)"
  - "decision:1700"
  - "decision:1701"
  - "decision:1703"
  - "decision:1705 — #37's panel change is proven only by a text assertion, never by rendering a non-Claude host (§3.4 does not say this; 1705 is the source)"
---

## Scope

Own run identity in the panel server and the harness that gates it: land #39's record-seeded `runKey` and its two comment corrections, then finish what un-collapsing exposes — the shared beat tier must attach to every row of a repo rather than the first, each row must carry something a human and the run-targeting resolver can tell apart, and both silent fallbacks must announce themselves. Prove all of it in `panel-selftest.mjs` against a second coordination record.

Land #39 by **merging** `gh/fix/panel-coord-record-dedup` — do not retype it; its author keeps the
commit, and the audit proves it auto-merges with the #43 already on `main` (§4.2). Everything after
that merge is this milestone's own work, and every part of it has been reproduced hermetically —
read `.safe/planning/areas/panel/artifacts/run-identity-probe.md` before starting, it names the exact
lines and saves the rediscovery.

Four things follow the merge:

1. **Liveness (decision 1700).** `discoverRunsUncached` attaches the beat tier first-match-wins, so
   rows 2..N of a repo keep `beats_dir: null` and read `dead` with a fresh beat on disk. Prefer the
   run record's own `local_beats_dir` (the precedence every other reader already uses), else attach the
   repo-keyed shared dir to every `origin: "safe"` row of that repo.
2. **Identity (decision 1701).** After #39 two rows differ only in `key`, which also makes repo-basename
   run targeting arbitrary across 14 route call sites — including three writes and one delete. Put a
   human-meaningful discriminator on the row and make the resolver prefer it, reporting ambiguity
   rather than silently picking.
3. **Honest signalling (decision 1703).** The ownership fallback and the run-detail fallback both
   answer plausibly and say nothing. Mark them, on the payload and on stderr, in the shape the
   degraded send path already uses here.
4. **One incoming gate (decision 1705).** `plan-confer-adapter` hands over the behavioural
   confer-host assertion that #37 could only assert as source text; the fixture recipe is spelled out
   in their thread.

## Out of scope

- The client render of any of this — `bin/panel/**` is pn2's. pn1 stops at the payload.
- Extracting the ownership classifier into `bin/lib/` and deleting the panel's mirror or its
  duplicated coordination-worktree set — decision 1702, threaded to `plan-record-location`. Keep the
  import #43 shipped exactly as it is; only make its fallback loud.
- The beat tier's own per-repo key — concurrent runs of one repo share one dir and same-named agents
  interleave in one file. Decision 1704, deferred: the derivation lives in the writers and in
  `run.json`, neither of which this area owns.
- Re-typing, re-reasoning or "improving" #39. Merge it; add on top.
- Rewriting the assertion #37 adds to this harness. It arrives as a hunk to accept (§4.2 proves it
  auto-merges); the behavioural gate in item 4 replaces it as *evidence*, not as text.
- Renaming or restructuring the `_safe`/`_ledger`/`_hub` convention, the `safe/<slug>-planning` branch
  convention, or anything about `SAFE_WORKTREE` — explicit non-goals of this plan.
- Naming an absolute assertion count anywhere. The baseline is 41, not the 42 the audit says
  (measured twice; see the probe artifact), and #37 and #43 both add to the same file.
- Repeating, in any commit message or PR body, that this repo has no test suite (§4.4).

## Expected coordination

- **Wave 0 is orchestrator-owned and lands #43 alone first.** Start from a tree where
  `ownership.source === "safe-ownership"` is already asserted; do not re-land #43, and do not
  "fix" its copied helper.
- **`plan-record-location`** — thread `ownership-classifier-lib` (decision 1702). If their
  lib-extraction milestone takes `bin/lib/ownership.mjs`, the panel's import target and its duplicated
  coordination-worktree set become theirs to switch; until then pn1 changes neither.
- **`plan-record-location`** — thread `beat-tier-slug-collapse` (decision 1704), FYI: `local_beats_dir`
  is the per-run escape hatch their declared record-location key should sit beside.
- **`plan-confer-adapter`** — thread
  `2026-09-08-2307-plan-confer-adapter-asks-broadcast-panel-confer-host-assertion`, already open and
  answered: the file `bin/panel/confer.js` is theirs, the gate is pn1's. Their fixture recipe is
  authoritative; do not invent a different one.
- **pn2** consumes the discriminator field and the degraded marker. Agree both names in a thread
  before freezing the payload — pn2 cannot render a field it cannot predict.
- The harness spawns a real server on an ephemeral port, never 4317, and **cannot bind under the
  default Bash sandbox** (`listen EPERM`). A run that reports "could not start the panel server on any
  ephemeral port" is a sandbox result, not a red suite.
