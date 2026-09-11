# RFC — `safe.push`: the opt-in remote mirror of the local-first safe

- **Status:** accepted design (confer-locked shape; this document is the normative source)
- **Date:** 2026-07-11
- **Author:** rf1 (area F, run `comprehensive-repair`)
- **Implements:** spec §7.2 (`docs/superpowers/specs/2026-07-10-comprehensive-repair.md`)
- **Consumers:** Area B implements (`rb4-safe-push-impl`, `safe-write.mjs`); rb5 proves (selftest
  S-cases); Area G builds the dashboard toggle from the contract below
- **Decisions:** 1302 (knob default), 1303 (substrate), 1304 (canonical branch model)
- **Locked by:** confer record `.safe/confer/2026-07-10-2202-comprehensive-repair-approach.md`
  (planning-index stamp a600899) — the conflict shape below restates it and is not re-openable here
- **Companion:** the `safe.*` schema section in
  `skills/threadmill/references/field-yml-schema.md`; assessment
  `.safe/planning/areas/safe-architecture/artifacts/safe-architecture-assessment.md` (§7.1)

## Summary

The safe (the run record, `.safe/`) is **local-first**: every git-tier write commits on a local,
never-pushed branch, and a run never blocks on the network. `safe.push` is a single opt-in boolean
that adds a **remote mirror step** to every existing git-tier fold: after each successful local
commit — fetch; if behind, re-run JSON CAS transforms against remote HEAD and rebase plain-content
stages; then plain push, never `--force`. Network failures are **SOFT** (one-line warning, retried
on the next write); local failures stay **hard**. The knob defaults **OFF**. **Multi-machine runs
REQUIRE `safe.push: true`** — without it, cross-machine liveness clocks do not exist at all.

## Context — the two historical models this reconciles

The safe has had two contradictory durability models (full audit: the §7.1 assessment):

1. **Original (June 2026): remote-pushed.** Every write revalidated against the fresh remote and
   pushed; durability meant "survives a dead machine". Network-coupled: an unreachable remote
   hard-killed every write.
2. **Local-first (decisions 0101-B/0102-A, meeting-controls run): never pushed.** The git tier
   moved to a dedicated local `safe` branch written through the `_safe` worktree; the
   fetch/reset/push apparatus was removed. Network-free — and single-machine: nothing ever reaches
   a remote, so a second machine sees nothing.

At `repair/comprehensive` HEAD the *contract* (SKILL.md) promises model 2 while `safe-write.mjs`
still implements model 1 — the largest divergence the audit found. This design keeps model 2 as
the substrate and reintroduces model 1's proven conflict machinery as the **optional** mirror
layer. Neither historical model is discarded; they become the OFF and ON positions of one knob.

## Canonical branch model (decision 1304)

This paragraph is the ONE normative statement of where the safe lives; every other document
defers to it, and known drift elsewhere is routed for correction, not silently honored.

> The safe's git tier is written on a **dedicated local branch (`safe`)**, through the `_safe`
> worktree, forked from the run's base branch — `run.json.base_branch`, the **run branch**, which
> is recorded at bootstrap and never guessed (and is not necessarily the repository's default
> branch). With `safe.push: false` (the default) **nothing is ever pushed**: the record is
> durable across sessions via local git and visible only on this machine. With
> `safe.push: true`, after every successful local commit the record is **mirrored by plain push
> to `<remote>/<base_branch>`** — the run branch's remote counterpart — restoring the original
> design's cross-machine durability. The mirror is written with a plain push, never `--force`,
> and never rewrites remote history.

Known drift this supersedes (correction routed per decision 1304 — rf3 tickets whatever area C's
SKILL.md milestone and area D's wording sweep don't absorb): `README.md:123` and
`references/safe-protocol.md` ("Two tiers" section; `ledger-protocol.md` before the D1 rename)
say "default branch"; `SKILL.md:234` self-contradicts within one paragraph;
`docs/feature-catalog.md:113` says "default branch".

## Substrate (decision 1303)

Area B builds on the local-first implementation from branch `f1/safe-write-local-branch`
(`bbfe53a` — the local `safe` branch + `_safe` worktree model; `cb902e7` — race-safe cold-start
worktree creation), as a **selective content-level port — never `git merge` of the branch**:

- the merge conflicts (~425 lines in `safe-write.mjs`), and f1 carries commit `f8ab6b9` with a
  **foreign `.safe/run.json`** (run `safe-brain-and-skill-fixes`) that would land cleanly and
  silently — the exact cross-branch leak this run repairs;
- commits `59fc9d6`/`e0ff412` are contained in BOTH histories, which diverge elsewhere —
  **reconciliation is content-level, never ancestry-based**;
- selftests S63/S64 stay green throughout the port.

The mirror layer resurrects the prior art already at HEAD — the I3 reset-and-rerun CAS loop
(`safe-write.mjs:1233-1257`), the rebase-replay for content (`:464-476`), and
`refreshToBase()` (`:459-462`) — retargeted from "the substrate" to "the optional sync layer",
with the hard-die endings replaced per the failure matrix below.

## Knob — path, values, default (decision 1302)

- **Path:** top-level `safe:` block in `field.yml`, key `safe.push`. A dedicated block — **never
  `workflow.push`** (locked by confer: `workflow.push` governs CODE branches; overloading it was
  rejected). Schema row: `references/field-yml-schema.md` → `safe:`.
- **Values:** boolean `true | false`. (YAML 1.1 boolean literals such as `on`/`off` normalize to
  the same values under the standard parser and are acceptable, e.g. in selftest fixtures.)
- **Default:** `false`. **Absent block or absent key means OFF.** A fresh repo never touches the
  network on a safe write. This supersedes decision 1002's compat default per that decision's own
  supersession clause.
- **Malformed value** (non-boolean string): warn on every write, treat as `false` — fail closed
  to no-network, never to an accidental push.
- **Read path:** via `field-config.mjs` (the canonical reader; `FIELD_YML` env respected),
  evaluated **per write with the override precedence** in "Dashboard toggle contract" below — no
  cross-write caching, so a toggle takes effect on the very next write.
- **Remote resolution:** the existing chain — `run.json.remote` → `project.remote` → the sole
  remote. **No sub-knobs in v1**: no `safe.remote`, no `safe.branch`, no retry tuning; retry
  bounds are design constants (below). Future safe-scoped keys are reserved under `safe.`.
- **Env override:** `SAFE_PUSH=1|0|true|false` outranks everything (selftests, one-shot ops). A
  new, safe-named variable — no `LEDGER_*` twin is introduced; existing `LEDGER_*` aliases
  (e.g. `LEDGER_BASE`, with `SAFE_BASE` as the new name) remain silently accepted per decision
  1201.

## Locked consensus shape (normative restatement)

From the confer record, restated here as this design's spine (not re-openable):

> After each successful **local** safe commit — fetch; **if behind**, re-run the JSON state
> transform against remote HEAD for CAS mutations (beacon/run/lock/thread) and rebase
> plain-content stages; **plain push, no force**; **fail-SOFT on network** (warn + retry next
> write) while local commit/lock failures stay **hard**. A generic `pull --rebase` is rejected —
> it silently breaks the reset-and-rerun CAS semantics.

## Conflict path per write mode

Write-mode inventory (all modes of `safe-write.mjs`), grouped by machinery:

| group | modes | local step (always, knob-independent) | mirror conflict path (push on, remote ahead) |
|---|---|---|---|
| JSON CAS mutations | `--beacon`, `--acquire-lock`, `--release-lock`, `--suspect-lock`, `--reclaim-lock`, `--send`, `--reply`, `--claim`, `--run`, `--broadcast-save` | in-lock: validate against fresh local state → stage by name → commit on local `safe` | **reset-and-rerun (I3):** reset the reconcile state to fetched remote HEAD, RE-RUN the mutation — transform AND validation — against it, commit, plain push. Never a textual replay of the JSON write: a rebased mutation would land state whose validation ran against a stale world (stale takeover, double lock) |
| plain-content stages | `--stage` (+`--edit-cmd`), `--migrate-legacy`, `--migrate-ledger` | in-lock: run edit-cmd / rename → stage by name → commit on local `safe` | **rebase-replay:** rebase the content commit onto fetched remote HEAD, plain push. Textual replay is correct for content; an unresolvable rebase conflict aborts (`rebase --abort`) and soft-fails with `MIRROR-DIVERGED` |
| read-only | `--inbox`, `--check-lock` | none (served from `git show`) | no conflict path — but with push on they perform one bounded **soft fetch** before reading, so cross-machine losses (e.g. `--check-lock` → `LOST`) are detectable |

Rules that hold across both write groups:

- **The local commit is truth and lands first.** The mirror phase runs strictly after a
  successful local commit and can never un-commit, rewrite, or block it.
- **"Behind" is decided by a successful fetch only** (see the fetch-failure section): remote has
  commits not in local `safe`. Remote advance includes non-record commits on the run branch
  (e.g. promoted milestone merges) — both conflict paths absorb them by construction.
- **Convergence:** after a successful reconcile + push, local `safe` is reset to the pushed
  result, so local history now contains the remote commits (foreign machines' folds become
  locally readable) plus this write. With push off, local `safe` simply grows from its fork
  point and no fetch ever happens.
- **Plain push only. `--force` and `--force-with-lease` are banned** (spec §7.2 asked for the
  consideration; the answer is: never). Reconciliation always produces a descendant of the
  fetched remote HEAD, so a fast-forward push suffices; if the remote moves mid-flight the push
  is rejected harmlessly and the loop retries. Any forced variant could discard another
  machine's committed record — the one thing a mirror must never do. `--force-with-lease` only
  bounds *which* history gets replaced; the mirror replaces none.
- **Rejected alternative (locked):** generic `pull --rebase` — corrupts CAS mutation semantics
  (the I3 rationale above).

### Catch-up — more than one local-only commit

A backlog accumulates only during soft-failure periods (network out) or when the knob flips on
mid-run. The current write can re-run only its OWN mutation, so catch-up is a **state
reconciliation, not a history replay**. The implementation (rb4) may choose mechanics freely as
long as these invariants hold:

1. **Single-writer state is preserved exactly.** The mirrored result carries the current local
   file state for every single-writer path this machine's agents own (`agents/<id>.json`, own
   handoffs, planning files, own checklist sections).
2. **No multi-writer JSON state lands without re-validation.** Locks (`locks/*.lock.json`),
   `run.json`, and epoch fields are never blind-replayed onto a diverged remote — their
   invariants (fence values, epoch CAS, Threadmill session label) are re-checked against the
   fetched remote HEAD, exactly the I3 rule generalized to the backlog.
3. **A re-validation failure is a coordination loss, not a network failure** — see the failure
   matrix: hard exit naming the protocol (`EPOCH-MOVED`, lock `LOST`, run takeover); the local
   record stays intact; the mirror stays behind.
4. **Foreign record commits are never lost** (no force, no rewrite — as above).
5. **History fidelity is best-effort.** The common online case mirrors 1:1 (one commit behind →
   one re-run/rebased commit). A backlog MAY be consolidated into fewer commits; a consolidation
   commit message enumerates the folded local commit subjects (audit breadcrumb).

## Failure matrix — network vs local, per write mode

Exit-code contract: **soft = exit 0** with a grep-able one-line marker on stderr; **hard =
existing non-zero die**. Markers: `MIRROR-PENDING` (mirror unconfirmed — network),
`MIRROR-BEHIND` (contention retries exhausted; next write will retry), `MIRROR-DIVERGED`
(unresolvable content conflict; operator attention), `PROVISIONAL` (cross-machine-critical op
confirmed locally only).

| failure | applies to | knob state | outcome |
|---|---|---|---|
| write-lock acquisition timeout | all writes | any | **hard** (existing) |
| validation refusal against LOCAL state (epoch moved, double lock, fence lost, base-branch guard) | JSON CAS mutations | any | **hard** (existing; network-independent) |
| local `git add`/`commit` failure (hook, identity, disk) | all writes | any | **hard** (existing — a silently dropped safe write is corruption) |
| fetch failure or fetch timeout | all writes | on | **SOFT**: skip the mirror phase entirely, warn `MIRROR-PENDING: mirror unreachable — committed locally; retrying on next write`, exit 0 |
| push rejected (non-fast-forward) after retry bounds exhausted | all writes | on | **SOFT**: warn `MIRROR-BEHIND`, exit 0; the next write retries |
| content rebase conflict during reconcile | `--stage`, `--migrate-*` | on | **SOFT**: `rebase --abort`, warn `MIRROR-DIVERGED — local record intact; mirror needs operator reconciliation`, exit 0 |
| mutation re-run REFUSED against remote HEAD (remote shows our lock taken over, epoch advanced, run taken over) | JSON CAS mutations | on | **HARD**, naming the protocol loss (`EPOCH-MOVED` / `LOST` / takeover). This is a coordination failure surfacing through the mirror, not a network failure — proceeding as if the local claim held would corrupt the run. Local commit stays; mirror stays behind |
| mirror wall-clock budget exhausted | all writes | on | **SOFT**: warn `MIRROR-PENDING`, exit 0 |
| any network condition | all writes | **off / absent** | not reachable — no network path exists; all failures are the local classes above |

**Cross-machine-critical modes get a marker, not a different exit.** `--acquire-lock`,
`--reclaim-lock`, `--claim`, and `--run` (incl. `--takeover`) remain fail-SOFT on network (locked
shape — no exception), but on any soft mirror outcome they print `PROVISIONAL (local-only —
cross-machine fence NOT established)`. A caller gating cross-machine-serialized work (e.g. shared
DDL) on such a lock must treat `PROVISIONAL` as "same-machine fence only" and may wait/retry; the
fence becomes cross-machine-valid only once the acquire commit is confirmed on the remote.

## Retry bounds

Design constants — **not knobs** in v1; rb5 pins them observationally, rb4 defines them in one
place:

| constant | value | meaning |
|---|---|---|
| `MAX_PUSH_ATTEMPTS` | 5 | fetch → reconcile → push cycles per write (both groups; matches the resurrected I3 loop) |
| backoff | 500 ms, ×2 per rejected attempt | 500/1000/2000/4000 ms between attempts (~7.5 s worst-case sleep) |
| `FETCH_TIMEOUT` | 15 s | per fetch attempt — a hung network must never hang the agent's write loop |
| `MIRROR_BUDGET` | 60 s | wall-clock cap on one write's entire mirror phase; exhaustion → soft `MIRROR-PENDING` |

After exhaustion the write is **soft** (exit 0 + marker), never hard, never queued to a daemon:
**the next write is the retry** (locked shape). There is no cross-write retry state beyond the
status file (toggle contract below); no background process ever pushes the safe.

## Fetch failure — does it count as "behind"?

**No.** "Behind" is a positive determination available only from a **successful** fetch (remote
commits exist that local `safe` lacks). A failed or timed-out fetch yields **UNKNOWN**, which:

- short-circuits the whole mirror phase for this write — no reconcile is attempted against stale
  remote-tracking refs, and no blind push is attempted on the already-failing network (one
  network gate per write; the budget isn't burned on a dead link);
- is treated as **not mirrored**: soft `MIRROR-PENDING` warning, and the `PROVISIONAL` marker
  for the cross-machine-critical modes;
- is NOT treated as "in sync" — the status file (below) records `pending`, so the panel and the
  operator can see the mirror is dark even though every write keeps exiting 0.

Rationale: reconciling against a stale snapshot is semantically safe (plain push would reject),
but it converts every outage into spurious reconcile work and muddies "behind" as a signal; the
clean rule is fetch-success-or-skip.

## Multi-machine liveness and fold semantics

**With `safe.push: false`, cross-machine liveness clocks DO NOT EXIST.** This is the sentence
the knob's default makes true and every operator must know: `run.json.threadmill.last_monitor_pass`
(the cross-machine Threadmill-death clock, `timeouts.T_threadmill_dead`), `agents/<id>.json`
`last_heartbeat` folds, thread updates, lock states — none of it is visible from another
machine. A resume or monitor elsewhere sees a record frozen at the last mirrored commit, or no
record at all. **Multi-machine runs therefore REQUIRE `safe.push: true`.** Flipping it on is not
an optimization for such runs; it is the existence condition for their coordination substrate.

With `safe.push: true`:

- **Fold semantics are unchanged.** The two-tier rule stands exactly as written
  (`references/safe-protocol.md` → Two tiers): beats stay off-git and machine-local; git-tier
  folds happen on material transitions plus the `safety_fold` cadence (≤10 min). The mirror adds
  a push step **to every existing fold** and introduces **no new fold triggers**. Beat-tier
  conflicts (spec §7.2's "beat conflicts") are structurally impossible: beats are never
  committed, and each machine has its own `local_beats_dir`.
- **Cross-machine staleness** of the record = `safety_fold` cadence + mirror latency (zero on a
  healthy network; unbounded during an outage — the `MIRROR-PENDING`/`pending` status is the
  operator's signal that the remote view is going stale).
- **Observers read the remote run branch.** Cross-machine liveness verdicts (peasant-comms
  clocks `T_liveness`, `T_threadmill_dead`) are computed from `<remote>/<base_branch>` after a
  fetch. Same-machine verdicts keep using the beat tier — unchanged. An observer must treat an
  outage conservatively: a dark mirror is indistinguishable from a dead run; check
  `MIRROR-PENDING` markers/status on the machine before declaring death, when reachable.
- **Code branches are a separate channel.** Milestone branches push under `workflow.push` (a
  different knob, untouched by this design). A run can have live code branches on the remote
  while its record mirror is off or dark — observers must not infer record liveness from code
  pushes, nor vice versa.
- **Joining machine bootstrap:** a second machine fetches `<remote>/<base_branch>` (the record
  rides it), creates its local `safe` branch from that remote ref, and writes normally — its
  first write reconciles like any other. Its beat tier starts empty and machine-local.
- **Cross-machine CAS becomes real.** With push on, the run.json CAS takeover and the epoch
  claim re-run against remote HEAD in the mirror phase — a genuine cross-machine
  compare-and-swap. With push off, cross-machine takeover is impossible by construction (no
  shared state); resume flows requiring it must run on the record's machine.
- **Read modes freshen.** `--inbox` / `--check-lock` perform one bounded soft fetch before
  reading when push is on (failure → read local, warn), so a lock lost to a remote takeover is
  detectable from the losing machine.

## Dashboard toggle contract

The toggle is a **machine-local RUNTIME override**. It never edits `field.yml` (decision 1302 —
a silent config edit is banned; an *explicit* persist action is fine). Area G builds the UI; the
contract is deliberately file-level so the panel and `safe-write.mjs` stay decoupled:

- **Override file:** `<local_beats_dir>/safe-push.override.json` —
  `{"push": true|false, "set_at": "<utc>", "by": "panel|cli"}`. Written atomically
  (tmp+rename) by the panel server on toggle; deleted to clear the override. Beat-tier =
  ephemeral by design: an override dies with the machine; the durable setting is `field.yml`.
- **Precedence (effective value, evaluated per write):**
  `SAFE_PUSH` env → override file → `field.yml safe.push` → absent = `false`.
- **Status file:** after every write's mirror phase, `safe-write.mjs` writes
  `<local_beats_dir>/safe-push.status.json` —
  `{"state": "off|in-sync|pending|diverged", "last_attempt": "<utc>|null",
  "last_success": "<utc>|null", "pending_commits": <n>, "detail": "<one line>"}`.
  The panel renders its mirror chip from this file only; it never inspects git itself.
- **Panel duties (Area G):** render the chip (OFF / ON in-sync / ON pending / ON diverged); show
  a "runtime override" badge whenever the override file disagrees with `field.yml`, with the
  persist hint (`node skills/threadmill/bin/field-config.mjs --set safe.push true`); toggle =
  write/delete the override file via the panel server. The panel never writes `field.yml` and
  never writes the safe record.
- **Toggle-on takes effect on the next write** — no daemon, no immediate catch-up push. The
  `safety_fold` cadence (≤10 min) bounds the wait while a run is active; an operator wanting an
  immediate mirror triggers any fold (e.g. a `--beacon` write). Toggle-off stops mirroring at
  the next write; the local record continues unaffected.

## rb4 thread-asks — where each is answered

| # | ask (thread to area F) | answered in |
|---|---|---|
| 1 | knob path/values | Knob — path, values, default (decision 1302) |
| 2 | default-when-absent | Knob — path, values, default (decision 1302): absent = `false` (off); decision 1002 superseded per its own clause |
| 3 | retry bounds | Retry bounds |
| 4 | does fetch-failure count as "behind"? | Fetch failure — does it count as "behind"?: no — UNKNOWN, skip mirror phase, soft `MIRROR-PENDING` |

## Ownership and out of scope

- **Area B (rb4):** all `safe-write.mjs` changes — the f1 substrate port and the mirror layer per
  this document (the single source; rb4 does not re-derive semantics). **rb5:** selftest S-cases
  for the four observable push modes (off/absent → no remote movement; on → push lands; on +
  armed race → reset-and-rerun preserved; on + unreachable → exit 0 with warning).
- **Area G:** the toggle UI/SSE per the contract above.
- **Out of scope here:** any implementation code; the beat tier (off-git, untouched);
  `workflow.push` (code-branch policy, unrelated); evaluating/merging
  `f1/safe-write-local-branch` (rb4, decision 1303 — selective port only); ledger-name sweeps
  (area D).

## References

- Spec §7.2 — `docs/superpowers/specs/2026-07-10-comprehensive-repair.md`
- Confer record — `.safe/confer/2026-07-10-2202-comprehensive-repair-approach.md`
- §7.1 assessment — `.safe/planning/areas/safe-architecture/artifacts/safe-architecture-assessment.md`
- Decisions — `.safe/planning/decisions/1302-*.md`, `1303-*.md`, `1304-*.md`
- Prior art — `skills/threadmill/bin/safe-write.mjs` (I3 loop `:1233-1257`, rebase-replay
  `:464-476`, `refreshToBase` `:459-462`); branch `f1/safe-write-local-branch` (`bbfe53a`,
  `cb902e7`)
- Protocol — `skills/threadmill/references/safe-protocol.md` (Two tiers; `ledger-protocol.md`
  before the D1 rename); `skills/threadmill/references/peasant-comms.md` (liveness clocks)
- Schema — `skills/threadmill/references/field-yml-schema.md` (`safe:` block)
