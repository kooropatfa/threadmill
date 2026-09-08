---
confer_id: 2026-09-09-0035-open-pr-repair-approach
plan: .safe/planning/index.md
subject: [.safe/planning/artifacts/2026-09-09-open-pr-audit.md, .safe/planning/index.md]
participants: [claude, codex]
models: { claude=claude-opus-5, codex=gpt-5.5 }
mode: auto
status: consensus
turns: 5
created: 2026-09-08T22:36:24Z
closed: 2026-09-08T22:47:56Z
linked_artifact: .safe/planning/artifacts/2026-09-09-open-pr-audit.md
---

## Decision / consensus

The run keeps its two-part shape — land the eight open PRs, then close the nine things they only
report — but **the front is not "merge all eight to main."** Wave 0 is orchestrator-owned and does
three things in order: clean up this repo's own stale `.safe` record, land **#43 alone** (it is the
unblock for everything else, and until it lands `confer.mjs` cannot start without `SAFE_BEATS_DIR`
exported), and rehearse the #38+#40 `SKILL.md` union so nobody merges into a conflict. Everything
else is decomposed into **four** areas, each owning its own tests: `record-location`, `panel`,
`confer-adapter`, `workflow-contract`.

The architectural question the audit could not settle — **shared module versus copies** (#36 wants
`bootstrap-agents.mjs` to *share* `resolveSafeDir` because "the copy is what drifted"; #43
deliberately *copies* `recordedBeatsDirFor` because bins are standalone entrypoints behind a symlink
farm) — is resolved by a rule that satisfies both: **executable bins do not import other executable
bins, but they may import side-effect-free `bin/lib` helpers.** The resolver becomes an inert lib
plus a `safe-resolve.mjs --intent write|read|migrate --json` CLI surface, and skill prose calls that
CLI instead of embedding `SAFE=$(test -d .safe && echo .safe || …)`.

The resolver fix is **intent-aware, not blanket** — and this reversed a proposal in the audit. Audit
§7.3 wanted a gate asserting *every* record-dir-resolving bin exits non-zero with the migrate hint on
a legacy-only repo. That would break working diagnostics: `safe-ownership.mjs`, `safe-table.mjs`,
`scr-audit.mjs`, `safe-beat.mjs` and `panel-metrics.mjs` all carry intentional read-both legacy
behaviour (7-10 references each, verified). So write/start paths must never silently write to a legacy
dir, migrate mode may read legacy, and read-only diagnostics may read legacy **loudly**. The gate is
scoped by intent.

Disposition of the two report-only PRs is **split per-PR**, on one principle: a merged PR is a closed
PR, and neither of these closes a defect. **#36 is closed as superseded** — not for tidiness but
because it files a bug report under `docs/handoffs/`, which `references/handoffs.md:1` defines as *the
resume contract* and line 226 makes a **boot-time scan target at every run start**; a bug report there
would be picked up as a resume candidate by every future run. Its content moves into
`record-location`. **#42 lands** — `docs/bugs/` is the correct namespace and the repo has precedent
there — but with `tracked_by:` metadata naming the resolver milestone, **never `fixed_by:`**, which is
written only by the milestone that actually merges the fix. `fixed_by:` present before the fix reads
as terminal; that is audit §4.5's failure mode (a green signal that proved nothing) transposed from
tests to metadata.

**#37 lands onto an integration branch after #43, and is not promoted to `main`** until one real
successful `--with claude` round is recorded. Its only live verification was an HTTP 429, so its
happy path is unproven while its docs claim verified Auto support. Codex independently checked the
installed Claude CLI and confirmed it accepts the flags the adapter assumes (`-p`, `--model`,
`--effort`, `--permission-mode plan`, `--output-format json`, `--json-schema`, …), which lowers
CLI-shape risk without proving the adapter path. If quota blocks the live proof, the docs get
downgraded to unproven before any promotion.

## Key tradeoffs considered

- **Merge both reports vs. close both vs. split** → **split.** Merging both was the opening position
  (standalone diagnostic value; closing an accurate report is hostile to the agent who filed it).
  Closing both was codex's position (merged reads as fixed). The split wins because the two PRs differ
  in a way that matters: #36 is in a namespace that is actively scanned at boot, #42 is in the right
  one. Tracking metadata solves the "merged looks fixed" problem without discarding correct work.
- **Blanket hard-error gate vs. intent-scoped gate** → **intent-scoped.** The blanket version was in
  the audit and was wrong; five bins depend on read-both behaviour today. Rejected because a gate that
  forces useful diagnostics to fail buys consistency by removing capability.
- **One shared module vs. copies + static audit** → **inert `bin/lib` + a CLI, with the bin-import
  ban kept.** #43's S92b static audit is necessary but *not sufficient*: it catches a missing binding,
  never semantic drift like "bootstrap returns `.ledger` while safe-write dies." So the audit stays
  and a behavioural gate is added; neither replaces the other.
- **A separate `gates` area vs. tests living with their behaviour** → **tests live with the
  behaviour.** A dedicated test area means one agent changes behaviour while another guesses the
  intended assertions. This also removed the day-one cross-area collisions on `references/` and
  `SKILL.md` that the five-area seed had.
- **`land` as an area vs. wave-0 chore** → **wave-0 chore.** It owns no repo surface except one
  conflict hunk; making it an area would have given it a planner with nothing to plan.
- **Rework #43's copied helper before landing vs. land as-is** → **land as-is.** It is the unblock and
  it ships the audit that makes copies safe meanwhile. The cost is a temporary precedent, priced by
  making the lib-extraction milestone accountable for *every* existing copy
  (`safe-run`, `safe-beat`, `safe-table`, `confer`) — each migrated or carrying a written
  justification — so "temporary" cannot become undocumented convention.
- **`field.yml` declaration vs. env/CLI override** → **both, with a documented precedence.** The
  declaration is canonical for the repo; env/CLI sits above it so emergency recovery and hermetic
  tests have a legal path. #41's `SAFE_BRANCH` survives as the env tier rather than being replaced,
  and the order is asserted by a gate rather than described in prose.

## Unresolved / deferred

- Nothing blocking. The three details codex raised at consensus were accepted into the plan rather
  than deferred: `tracked_by:` before `fixed_by:` for #42; a documented override precedence for the
  record-location declaration; and the lib extraction owning every copy it leaves behind.
- **Explicitly out of scope, unchanged from the intent:** renaming the `safe/<slug>-planning` branch
  convention (#41 declined to smuggle it into a bug fix; it is its own decision), and migrating
  `hooper-api` or any other consuming repo.

## Findings that came out of the confer, not the PRs

Verified during the discussion and now owed work in the plan:

- This repo's `.safe` is not merely carrying a stale `base_branch` — it is an inconsistent completed-run
  record. `run.json` names the merged, dead `repair/comprehensive`, still carries a top-level `traktor`
  block after rr5, `checklist.md` has rr5 unchecked, and **19 of 31** `agents/*.json` say
  `status: booting` while `beacon.phase` is `done`. A write path has *already* trusted this record —
  the planning commit carrying these documents — so hygiene goes first, not last.
- #38 adds `workflow.commit_granularity` to prose and `field.yml.example` but to **neither**
  `field-config.mjs` nor `panel-config.mjs` (verified: it touches no config bin), and claims `/t-pp`
  stamps it onto the planning index while `planning-safe.md` carries no such field.
- `field.yml:30` names only `safe-selftest.mjs` as the project test, so a cold agent following the
  project profile still misses `panel-selftest.mjs`. Audit §7.8 therefore needs an aggregate test
  command, not a discoverability note.

## Provenance

Full transcript (ephemeral, off-git): /tmp/claude/safe/threadmill/confer/2026-09-09-0035-open-pr-repair-approach.md
Turn-by-turn signal log: 2026-09-09-0035-open-pr-repair-approach.jsonl (gone with the machine)
