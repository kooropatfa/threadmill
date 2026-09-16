# Safe architecture assessment — original intent vs current state vs §7 asks

Area F (`plan-safe-architecture`) deliverable per spec §7.1. Anchored to
`docs/superpowers/specs/2026-07-10-comprehensive-repair.md` §7; consensus record
`.safe/confer/2026-07-10-2202-comprehensive-repair-approach.md` (LOCKED items not re-litigated).
Evidence cited as `file:line` at run-branch HEAD (`repair/comprehensive`, base e0289c7) or as
commit hashes. Inferences carry `UNVERIFIED:` markers per decision 0605.

**SUPERSEDED (2026-08-07, milestone rf3):** published and verified as
`docs/rfcs/2026-07-11-safe-architecture-assessment.md`, where all five markers below are
resolved. Read the RFC; this artifact is kept unmodified as the run-branch planning record.

## 1. What the safe was SUPPOSED to guarantee (original design, June 2026)

Source: earliest commits (`6d71bf9`, `e48aed7`), the original hub protocol
(`git show 53a982e:skills/traktor/references/hub-protocol.md`), README design sections.

1. **Durability = remote git.** The hub/ledger lived **on the default branch** and every write was
   **pushed to the remote** — "re-validation against fresh `<remote>/main` inside the
   `hub-write.sh` flock right before committing" (hub-protocol invariant). A run survived not just
   a session crash but a dead machine, because the record was on the remote.
2. **Single-writer per file.** One `agents/<id>.json` per agent, sole writer = that agent;
   `run.json` sole writer = the Threadmill; threads sole writer = opener (replies excepted); one
   writer per irreversible act (lock takeover, cycle break). Serialization = cross-OS write-lock +
   in-lock re-validation against fresh committed state.
3. **Branch model: the default branch.** "The hub lives on the default branch (check
   `git symbolic-ref refs/remotes/<remote>/HEAD`)"; a `_hub` worktree gave every agent a read view
   without leaving its own branch.
4. **Liveness = committed beacons.** Original rule: publish a beacon every ~60s (to the git
   record). Explicitly superseded later — `references/ledger-protocol.md` ("Two tiers"): "This
   replaces the old 'publish a beacon every ~60s' rule. Field-proven: minute-cadence folds are
   default-branch spam."
5. **Backlog as a first-class directory from day one.** The ORIGINAL hub tree already contains
   `backlog/<ts>-<slug>.md` ("discovered-but-out-of-scope tickets, see remediation.md"). §7.3's
   "embryo already exists" is in fact the oldest surviving element of the design.

## 2. How it evolved (timeline with evidence)

| step | change | evidence |
|------|--------|----------|
| 1 | `.agents-hub/` → `.ledger/` → `.safe/` renames; `--migrate-legacy` / `--migrate-ledger` modes preserve blobs (lock fences) via `git mv` | `safe-write.mjs:84-89, 1177-1231` |
| 2 | Default branch → **run branch**: base resolution moved to `run.json.base_branch`, never-guess-default after the hooper-api §B clobber incident | `safe-write.mjs:183-231` ("that silent fallback is exactly what made peasants clobber master on hooper-api §B"); branch `fix/ledger-base-no-silent-master-fallback` |
| 3 | **Two-tier split**: beat tier off-git (`/tmp/claude/ledger/<slug>/`, ≤60s beats, inbox fast lane, confer turns) vs git tier (material transitions + ≥10-min safety fold only) | `ledger-protocol.md` "Two tiers"; `field-yml-schema.md:418-441`; README:118-133 |
| 4 | **Decisions 0101-B/0102-A** (meeting-controls run, ~2026-07-01): git tier moves to a dedicated **LOCAL `safe` branch, never pushed**; `_safe` worktree via `git worktree add -B safe <path> <base>`; fetch/reset/push apparatus removed entirely | commit `bbfe53a` "refactor(safe-write): write the safe on a never-pushed local `safe` branch" + `cb902e7`, both on branch `f1/safe-write-local-branch` |
| 5 | Rebrand ledger→safe in docs/bins (in progress; Area D owns the purge) | `SKILL.md`, README, `safe-*.mjs` + `ledger-*.mjs` symlinks |

## 3. Current state vs intent — the drift matrix

**3.1 THE core finding: contract and code diverged at HEAD.**

- `skills/threadmill/SKILL.md:234` (the live orchestrator contract) states: "The git tier lives on
  a dedicated LOCAL `safe` branch (never master, never pushed); the writer commits inside a
  dedicated `_safe` worktree … (decisions 0101/0102)".
- `skills/threadmill/bin/safe-write.mjs` at HEAD still implements the ORIGINAL remote-push model:
  hard-dies without a remote (`:182`), `refreshToBase()` fetch+reset to `remote/base` (`:459-462`),
  unconditional `git push remote HEAD:<base>` with rebase-replay for `--stage` (`:464-476`) and the
  I3 reset-and-rerun CAS loop for JSON mutations (`:1233-1257`) — push failure after 5 attempts is
  a **hard die**.
- The local-branch implementation matching SKILL.md exists ONLY on the **unmerged** branch
  `f1/safe-write-local-branch` (`bbfe53a`, `cb902e7`). The e0289c7 meeting-controls integration was
  "skills-only — run records stay on their run branches" and did not carry it.

Consequences at HEAD: (a) a run whose remote is unreachable hard-dies on every safe write —
exactly the fail-SOFT violation §7.2 targets; (b) a run with a reachable remote would silently
**create/push the run branch on the remote** on the first safe write — violating the "never
pushed" contract. No `safe` branch exists on this repo's `gh` remote (checked `git branch -r`),
consistent with recent runs NOT using HEAD's write path. UNVERIFIED: which code recent live runs
actually executed (likely the f1-branch build in that run's own worktree/symlink state); no field
evidence either way of an accidental remote push.

**3.2 The same paragraph self-contradicts.** `SKILL.md:234` opens with "`.ledger/` on the default
branch", middle says "dedicated LOCAL `safe` branch (never pushed)", and ends "Other agents'
statuses live on the default branch — `git fetch <remote> <base>` BEFORE reading them".
README:123 says "Lives in `.safe/` on the default branch"; `ledger-protocol.md` ("What the safe
is") says default branch; `feature-catalog.md:113` says default branch; actual practice (this run,
spec §10.1) = the RUN branch via `run.json.base_branch`. Four documents, three different branch
models, one code path implementing a fourth combination. (Decision 1304 queues the doc
reconciliation; the canonical statement lands in the rf1 design doc.)

**3.3 Guarantee-by-guarantee verdict.**

| guarantee | original | today (HEAD) | verdict |
|---|---|---|---|
| single-writer per file | write-lock + fresh-state revalidation | intact, STRENGTHENED: epoch fences (I2, `safe-write.mjs:539-545`), fenced locks, run.json CAS takeover (I1), one-decision-per-file planning tier | **held** — the strongest surviving invariant |
| durability | remote-pushed default branch | local commits on run branch (docs: local `safe` branch); nothing reaches a remote by design | **weakened deliberately** (0101/0102) but never reconciled with the original durability promise — this is precisely the §7.2 gap |
| branch model | default branch | contradictory docs; code = `run.json.base_branch`; contract = local `safe` branch | **drifted, undocumented** (decisions 1303/1304) |
| beat/liveness tiers | 60s committed beacons | two tiers: ≤60s off-git beats + material-transition/≥10-min-fold git tier; cross-machine view ≤10 min stale | **held as redesigned**; with the local model, cross-machine view is not "stale" but NONEXISTENT — safe.push must restore it opt-in |
| conflict safety (CAS) | reset-and-rerun on non-FF push; rebase-replay for content | present at HEAD (`:1233-1257`, `:464-476`); REMOVED on the f1 branch (correct for local-only) | **prior art for safe.push** — the locked confer conflict path IS this code; B should resurrect it as the optional push layer, not re-derive it |
| backlog | `backlog/<ts>-<slug>.md` + remediation template (`id/slug/scope/owns/done_when/out_of_scope` + Repro + Proposed fix, `remediation.md:125`) | same embryo, old naming `YYYY-MM-DD-HHMM`, no frontmatter contract, no read/render contract | **stagnant** — §7.3 formalization supersedes the remediation template (must reconcile, not duplicate) |

**3.4 Smaller notes.** Beat-tier default path still `/tmp/claude/ledger/<repo-slug>/` (cosmetic
legacy naming — Area D's call whether the default string is swept; env compat locked). The
`_ledger`/`_safe` read-worktree guess in `safe-write.mjs:196-201` already reads both. The
approvals record and ready-gate are consistent between docs and `bootstrap-agents.mjs`.

## 4. Mapping to §7 asks

- **§7.1 (this assessment):** delivered here; published/verified as an RFC by milestone rf3.
- **§7.2 (optional remote push):** the design must reconcile the TWO historical models — original
  remote-push (multi-machine, network-coupled) and 0101/0102 local-first (network-free,
  single-machine). Shape (LOCKED by confer, not re-opened): local-first substrate + opt-in
  `safe.push` mirror; after each successful local commit — fetch; if behind, re-run JSON CAS
  transforms against remote HEAD, rebase plain-content stages; plain push, no force; fail-SOFT
  network (warn + retry next write), hard local. Milestone rf1 writes the design +
  `field-yml-schema.md` `safe.*` section; Area B implements; Area G wires the dashboard toggle.
  Multi-machine runs REQUIRE `safe.push: true` — with it off, cross-machine liveness clocks
  (`run.json.last_monitor_pass` observation) simply do not exist; the design doc must say so.
- **§7.3 (backlog):** milestone rf2 writes `references/backlog.md` (format LOCKED: per-ticket
  `YYYYMMDD-HHMM-slug.md`, frontmatter `id/title/status/type/origin/priority/created/updated/cites`,
  Repro mandatory only for defects, panel sorts by timestamp prefix) and reconciles the
  remediation template. First ticket seeded: `.safe/backlog/20260711-0200-defer-auto-nudge.md`
  (the §8.4 deferral, per confer "Unresolved / deferred").

## 5. UNVERIFIED register

- UNVERIFIED: exact texts of decisions 0101-B/0102-A (they live on the meeting-controls run
  branch, not on this base) — inferred from `bbfe53a`'s commit message and `SKILL.md:234`.
- UNVERIFIED: which safe-write build recent live runs executed (HEAD vs f1-branch) and whether any
  run ever accidentally pushed a record branch to a remote under HEAD code.
- UNVERIFIED: spec §7.2's "today: commits on the run branch, local-only" as a description of
  HEAD-code behavior — it matches the 0101/0102 contract and observed practice, not HEAD's
  `safe-write.mjs`, which pushes.
- All four are queued for resolution in rf3 (verify against the meeting-controls run branch and
  panel/bin call sites) or carried as decisions 1303/1304.

## 6. Recommendations (feeding rf1..rf3 + threads)

1. Treat `f1/safe-write-local-branch` as the substrate for §7.2; B absorbs it, then layers
   `safe.push` using HEAD's existing I3/rebase machinery as the optional sync layer (decision 1303).
2. `safe.push` defaults OFF — §7.2 says "OPTIONALLY push"; local-first is the documented contract
   (decision 1302). Dashboard toggle = runtime override, never a silent field.yml edit.
3. One canonical branch-model paragraph, stated once in the rf1 design doc; doc-drift fixes routed
   to owners (C: SKILL.md; D2: wording sweep) or ticketed by rf3 (decision 1304).
4. Backlog contract in a NEW `references/backlog.md`, born safe-named, so D's rename/purge never
   touches it (decision 1301).
