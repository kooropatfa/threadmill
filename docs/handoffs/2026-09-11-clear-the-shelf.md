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

**COMPLETE AND MERGED.** PR **#51** → `main` as `35f6d12`; the main checkout is synced, so
`~/.claude/skills/threadmill` (a symlink into it) now IS this run's tree, and the aggregate passes on
the live skill: five harnesses, exit 0. Definition of done stated rather than implied — this repo
configures no CI (0 workflows, so no check to be green), no review is required on this plan
(`reviewDecision` empty, as for #44/#47/#48), and the PR had zero comments, inline or otherwise; the
substantive review was cs14's pr_gate pass over the whole diff.

| | |
|---|---|
| milestones | 14 collected (5 waves; cs11–cs14 added mid-run from what the run itself found) |
| backlog | **50 fixed · 9 open · 2 rejected** of 62 — this run closed **33** tickets and filed **29**, every one of the 9 still open being `low` and carrying its own repro |
| gate | `selftest` exit 0, **five** harnesses (cs5 added the fifth): safe-selftest 150/150, panel-selftest 93, panel-config, scr-audit 61, farm-guard 43 |
| provenance | every milestone asserted an ancestor of the run branch — 14 merges, **zero reimplementations** |
| collection | ran in a throwaway worktree with a fast-forward into `_safe` under the write-lock, for all 14 — the fix from the run's own `high` ticket, applied to the orchestrator before cs1 shipped it |
| session limits | **three** deaths (wave 1's eight at once; cs8; cs14), every revival rebuilt from committed state alone |

(History below: wave 2 was parked once on a second session limit; the operator renewed the limit and
cs8 was revived at once.)

`cs8` died 07:47Z on `HTTP 429 — session limit · resets 1pm (Europe/Warsaw)` = **11:00Z**. Its FIRST
death (it was dispatched fresh in wave 2), so it has its one restart — but not before the reset, or the
restart itself is the second death. State at death, and it is the first member of this run whose
record was TRUE at death, because it followed mandate (d):
- branch `cs8/one-definition-each`: 1 commit — `7b2dc30` consolidation (one `beatsDir`, one
  `resolveSafeDir`, one identity parse), behaviour-neutral, 130/130;
- **uncommitted, salvage-only-by-cs8:** `bin/safe-write.mjs` + `bin/safe-selftest.mjs` (+589/-34) — the
  three correctness items and scenarios `S105-cs8`..`S110-cs8`, in progress;
- record `resume.next_step` (verbatim): *"fix safe-write item 1 (ownPaths refresh after reconcile
  re-run), item 2 (migrate write-lock re-point), item 3 (legacy MIRROR hint + --migrate-orch-key covers
  the mirror); then panel-config decision; then safe-selftest -cs8 block"*;
- its last words before the 429: *"Confirmed a significant finding. Let me fix both scenarios."* — the
  revival brief must ask it to re-find and report that finding, not assume it.

**After 11:00Z:** revive cs8 ALONE (epoch 2), collect it, then dispatch wave 3 (three members) — never
more than four concurrent Opus members again; eight burned a fresh budget in twenty minutes, and four
to five burned the next one in ninety.
Thirteen backlog tickets now read `fixed` with a `fixed_by` and evidence re-verified on the collected
tree. One decision is with the user (`human-escalations/2026-09-11-0720-subtree-scoped-safe-decision.md`).

(Wave 1 was revived in batches after a session limit killed it — see *Revival log*; the parked record
is kept as history.)

**WAVE 1 — PARKED ON A SESSION LIMIT (history).** All eight Peasants were launched 01:38:54Z and ALL EIGHT died
together between 01:57 and 02:00Z with the same external cause: `HTTP 429 — You've hit your session
limit · resets 8:10am (Europe/Warsaw)`. Not a bug in the run, not a hang: one cause, every member,
same minute — the machine-sleep signature. Worktrees, branches and 24 commits are intact.

**DO NOT re-dispatch before the reset** (08:10 local / 06:10Z). A relaunch now takes the same 429 on
arrival, which the restart-once rule counts as a second death on the milestone. After the reset, one
`/threadmill-resume` in `/Users/m/projects/threadmill` revives exactly what fell — the briefs are
generated from the safe, not from any session's memory.

**Uncommitted work exists in five worktrees and MUST NOT be discarded or committed by anyone but the
revived member** (Phase 0 step 5 — salvage, never discard):

| id | commits on branch | uncommitted | last step before death |
|---|---|---|---|
| cs1 | 4 | clean | committed mirror first-push fix + S101-cs1 (red->green) |
| cs2 | 1 | `bin/safe-table.mjs` +86/-19 | green-after 121/121; cs7 confirmed row shape; splitting the fix |
| cs3 | 3 | `bin/safe-ownership.mjs` +19/-2 | committed approvals-path fix; on the entrypoint guard |
| cs4 | 3 | `bin/scr-audit.mjs`, `references/handoffs.md` +50 | committed proposals-doc fix; editing handoffs.md end-of-run |
| cs5 | 1 | `skills/_aliases/farm-guard.mjs` (untracked) | farm-guard written; harness running, install.sh not wired yet |
| cs6 | 10 | clean | running the aggregate selftest |
| cs7 | 2 | `bin/panel-selftest.mjs` +82/-14 | committed 7cdbeee normalizeSeries; writing a production-shaped fixture |
| cs10 | 0 | clean | evidence gathered; collecting line refs before drafting the RFC |

Nothing has been collected yet: no member reached `status: done`, so the run branch carries only
record commits (threads, beacons, this handoff) plus wave 0.

(Launched 2026-09-11T01:38:54Z, Auto mode, eight background Peasants: cs1 cs2 cs3 cs4 cs5 cs6 cs7 cs10.) Fourth run of the chain: `open-pr-repair` (PR #44) → `finish-the-class` (PR #47)
→ `close-the-books` (PR #48, merged, 7/7) → this. Anchored on `.safe/backlog/`. User directive
2026-09-11, verbatim: *"i merguj i samonaprawiaj sie do konca autonomicznie"* — drain the backlog and
merge without a per-PR ask (overrides `promote: ask-each-time` for this run only; recorded in
`run.json.promote_note`).

## Epilogue — what the operator's two closing answers produced

- **Brain:** the run distillate was shipped to the bound Brain `muzg-knowledge` as a capture in
  `_inbox/` — PR **kooropatfa/muzg-knowledge#65**, opened and NOT merged (a human lands it). It is
  honest about itself: composed at run end from this record, because this handoff never carried a
  `## Run distillate` section to accumulate. `hint: technical`, not the contract's
  `automation_learnings` — that Brain's taxonomy has no such dimension.
- **Cleanup, scoped to this run's own worktrees on the operator's question ("only yours?"):** the 14
  `cs*` member worktrees and `_collect` were removed after each was verified clean AND its branch
  verified an ancestor of `main`; all 14 branches still exist, so nothing is lost. `_safe` stays (the
  record's home). **Eighteen worktrees from earlier runs and other tools were NOT touched** — they are
  not this run's to remove, and they are the bulk of the 21 that remain. Worth knowing for whoever
  prunes next: a machine carrying ~100 registered worktrees stops being able to spawn sandboxed Bash.
- The record itself was **not** deleted. `.safe/backlog/` is the next run's triage source, and cs1's
  new `--run --open` archives `run.json` + `agents/` on its own when the next run opens.

**Next step:** nothing is owed by this run. What is left is the end-of-run ritual's combined cleanup
ask — this handoff, the `.safe/` record and the 16 sibling worktrees — which is the operator's call;
git history keeps all of it either way. The nine open tickets are all `low`, all filed by this run,
each with its own repro, and the next run's triage starts from them.

**One thing the next run will meet immediately, by design:** `main` now carries this run's `.safe/`,
so a fresh fork of `main` inherits it — and that is no longer silent. `safe-table` leads with
`INHERITED`, its reason and the `cd_hint` (cs12), and `safe-write --run --open` archives the
predecessor and opens the new run in one sanctioned write (cs1). Those two are what the operator's
`close-superseded` decision on `20260807-2245` was conditioned on.

**Next step (history):** `cd /Users/m/projects/threadmill` — monitor batch A (cs6 cs1 cs3 cs4); collect each as
it reports done (throwaway worktree + ff, see *Collection procedure*); launch batch B (cs2 cs5 cs7 cs10)
as batch A drains; then cs8 once cs1+cs3+cs4 are collected, then cs9 once cs6+cs7+cs8 are.

## Collected so far

| collected | at | evidence re-verified ON THE COLLECTED TREE |
|---|---|---|
| `cs6` | `f14a160` | repro `rg 'default branch'` → zero hits; `$TMPDIR` line at `peasant-comms.md:199`; gate exit 0, safe-selftest 118/118 |
| `cs3` | `802fb9e` | safe-selftest 121/121; red-before 118/121 with exactly 3 FAIL (its own scenarios); `import.meta.main` guard at `safe-ownership.mjs:132`; `safeRootAbs` at `bootstrap-agents.mjs:106` |
| `cs4` | `802fb9e` | `--fs-context` on the two live handoffs → FAIL (close-the-books) / PASS (this run); `handoffs.md:259` names the invocation; scr-audit selftest 61 PASS |
| `cs1` | `b9cbe27` | opener/receipts/MID-MERGE re-read on the tree; safe-selftest 122/122; the collection procedure it documents is the one the orchestrator had already been running |
| `cs2` | `b9cbe27` | three-location live render identical (Peasant worktree, `_safe`, `/tmp`); four scenarios each proven red by committing one concern at a time |
| `cs5` | `b9cbe27` | aggregate now FIVE harnesses, exit 0; farm-guard 25/25 (red-before 13/25); `--doctor` present on the tree |
| `cs7` | `b9cbe27` | `safe-beat` refuses the legacy id on the tree; panel-selftest 82 → 90; the fixture is now written by production, which is what let the bug survive |
| `cs10` | `b9cbe27` | the RFC exists with all six sections and a paste-ready decision; `git diff --name-only` = exactly one file; zero UNVERIFIED markers |
| `cs8` | `ab7ac82` | safe-selftest 136/136; per-item red-before by reverting one fix at a time; its recovered finding (a raw NUL byte hid the panel from every grep) became 0720/0730 |
| `cs9` | `eb02fbd` | knob on both config surfaces + documented; S111–S114-cs9 the only four red before |
| `cs11` | `c23937b` | installers 0 `traktor`; count re-measured 27 = doc; **0 trigger-phrase lines changed vs main**; farm-guard 43/43 |
| `cs12` | `db86954` | cs10's repro from the main checkout now leads with `INHERITED`, `--dead` exits 10; 0 NUL bytes; the reader norm written |

Provenance asserted for each (`git merge-base --is-ancestor <branch> run/clear-the-shelf`): all three
are merges, no reimplementation. Collection ran in the throwaway `_collect` worktree with the
fast-forward into `_safe` under the write-lock — 0010's fix, applied to the orchestrator's own
procedure before cs1 lands it. It earned its keep on the first use: the run branch moved during cs6's
gate (a Peasant's beacon fold), the ff was refused, and the retry re-merged onto the new tip without
re-gating, because the only change was record-side.

### The one merge conflict, and what it taught

`docs/traktor-purge-allowlist.md` conflicted between `cs6` (collected) and `cs7` (which I had handed
that file). cs7 forked before cs6's rewrite, so it edited the old text. Resolved in the throwaway
worktree by keeping cs7's block — cs7's version already incorporates and CREDITS cs6's correction, so
nothing of cs6's was dropped, and cs6's other edits in the file (merged cleanly) were verified still
present. **The lesson is mine:** a mid-run `owns` handover must tell the receiving member to base the
edit on the collected tree, not on its fork point. It is stated here rather than filed, because the
contract is not wrong — I was.

### My own slip, recorded because the record should not flatter the orchestrator

I dispatched `cs8` BEFORE creating its worktree and writing its dispatch stamp, though
`launch-modes.md` → Dispatch bookkeeping says both writes happen in the same dispatch step, *before*
the session exists. I created them ~30s later and cs8 booted fine, so it cost nothing — this time. No
ticket: the contract already says the right thing.

### Three `owns` handovers decided at collection (deviations from the milestone docs, recorded here)

- **`docs/traktor-purge-allowlist.md` → `cs7`.** cs6 owned it, is collected, and flagged that its
  entry 3 and the rr5 survivors row describe `safe-beat` ACCEPTING `AGENT_ID=traktor` — true today,
  and stale the moment cs7's refusal merges. cs7's brief grants it that file for exactly that
  re-wording, nothing else.
- **`skills/threadmill/references/bin-architecture.md` → `cs8`** (wave 2, at dispatch). cs3 found
  `:89` quoting the `isMain` line `e81ec06` replaced and correctly did NOT touch a file outside its
  `owns` — it flagged it instead. Filed as backlog `20260911-0625`.

- **`README.md` + `docs/feature-catalog.md` → `cs5`.** Its fifth harness made two enumerations of
  four stale; README was in nobody's `owns` all run and the catalog was cs6's (collected).

None is concurrent with another writer, so the collision model is unchanged.

### The operator's farm decision, executed 2026-09-11T07:18Z

cs5's doctor, pointed read-only at the real `~/.claude/skills/`, found four DANGLING entries older
than this run: `traktor`, `traktor-parallel-planning`, `traktor-report`, `traktor-resume` — four
slash-commands silently dead while `SKILL.md` still advertised them. The operator chose **remove all
four and close the rebrand**. The orchestrator removed exactly those four (each verified to be a
dangling symlink first; farm now reports zero dangling, every canonical entry resolves). The
documentation half — no `/traktor*` promises, installers creating no `traktor` entry, and an install
that reconciles rather than only adds — is milestone **`cs11`**, added to wave 3.

## What the finisher did that is worth reading twice

cs14 ran the `pr_gate` over the whole run (`/simplify`, then standard `/code-review`), fixed what it
found — and then **reverted one of its own fixes**. `af222cb` had narrowed `--run --open` to refuse a
predecessor holding an `idle` member; an independent re-review found it overturned a contract cs1 had
published on a thread and cs10 had quoted into the RFC an operator escalation rests on (*"a second list
of statuses is a second truth about who is alive"*), and that it installed a refusal with no sanctioned
exit on a cross-machine-critical mode. So: `ead6cde` reverts it, the hazard it chased is filed as
`20260911-1720` with the fixture as its repro, and the decision goes to the opener's owner rather than
the finisher. `safe-selftest` reads 150 rather than 151 for that reason — a removed scenario, not a lost
test. Two of its three behaviour-changing fixes survived the re-review with proven red-befores; the
third is the only change on the branch with no red-before, stated as such in its own commit body.

## The operator's decisions this run (all recorded in the record, none inferred)

1. **"i merguj i samonaprawiaj się do końca autonomicznie"** — standing authorization to merge the run
   PR without a per-PR ask (`run.json.promote_note`).
2. **The farm:** remove the four dead `~/.claude/skills/traktor*` entries and close the rebrand —
   executed 07:18Z. **Corrected afterwards, by the orchestrator, before it reached code:** the question
   blurred SYMLINK SHIMS (R5: they die) with SKILL.md TRIGGER PHRASES (R5: matchable indefinitely, S90).
   The shims are gone, the installer no longer re-creates one (cs11), and zero trigger-phrase lines
   changed across the whole run. Whether to reverse R5 itself was put back to the operator; unanswered,
   so R5 stands. A working `~/.codex/skills/traktor` shim (Aug 21) is reported, not removed — outside
   the decision's scope.
3. **Subtree-scoped safe: `close-superseded`** — after asking for the orchestrator's own view (the
   0701 argument: its one unique capability, two live runs per checkout, was already declined). The
   condition it rests on is cs12's: `safe-table` asks the classifier, and the reader norm is written.

## Lessons recorded against the orchestrator (the record should not flatter it)

- **Wave 0 stamped a guessed clock** (12:00Z at ~01:35Z) — a future `takeover_at` would have blocked any
  successor's CAS for hours. Corrected in `b12a888`.
- **The first dispatch brief folded the beacon only at finish** — eight members sat at `booting`/
  `resume: null` for twenty minutes of real work. Filed against itself (`0220`), fixed by cs1 as
  mandate (d); the next death (cs8) left a TRUE `next_step`.
- **An owns handover sent cs7 at a file cs6 had already rewritten** — the run's one merge conflict.
- **cs8 was dispatched before its worktree existed.**
- **The collection stamper looked tickets up by PREFIX**; two tickets share `20260807-2245`, and one
  note landed on the wrong one. Restored byte-for-byte; every other stem audited; exact names since.
- **The dispatch briefs checked ancestry against the moving run branch**, not the fork sha (cs9).
- **Concurrency:** eight parallel Opus members burned a fresh session budget in ~20 min; four to five
  burned the next in ~90. Cap is four.

## Revival log

**2026-09-11T06:11Z — batch A revived: cs6, cs1, cs3, cs4.** The 429 reset at 06:10Z. Briefs were
generated from committed state only (branch tip + subject, the member's own commit list, its dirty
files, its beat tail's last step) — no session memory anywhere in them. Each claims **epoch 2**
(committed 1) and salvages its own dirty worktree as its first act.

**Deliberate change: four at a time, not eight.** Eight parallel Opus members exhausted the account's
session budget in ~20 minutes, which is what killed wave 1 — so the binding resource here is the
budget, not the plan. Batch A is cs6 (was in its final gate), plus cs1+cs3+cs4 — exactly cs8's
`depends_on`, so wave 2 unblocks as early as possible. Batch B (cs2, cs5, cs7, cs10) follows as
batch A drains. `owns` stay disjoint within each batch, so nothing about the collision model changes.

**Briefs now order the beacon fold at the FIRST material transition** (backlog `20260911-0220`, filed
against my own wave-1 brief: it folded only at finish, so eight members sat at `status: booting` /
`resume: null` while committing real work — the beat tier had the truth and the surviving tier had
the seed). cs1 carries the `launch-modes.md` half of that fix.

## Why this run exists — the backlog was a third bigger than its count

`close-the-books` reported *"17 fixed · 5 open · 1 withdrawn"*. The directory held **33** tickets. Ten
2026-08 tickets predate the frontmatter contract and render `status: ?`, so every count skipped them.
Wave 0 gave each a contract frontmatter and a triage verdict re-checked on `main@34a850f`: **nine
open, one written off** (`20260811-0400`: 142 local-only commits are now 6, all merges of `gh/*`
branches — no authored content exists only on this disk).

## Five gaps wave 0 found in the orchestrator's own path (all filed, all in scope)

1. **`20260911-1120` (high)** — `safe-write` cannot open a new run in a reused `_safe`: the
   `coordination-record` exemption keeps a FINISHED run's `base_branch` authoritative, so an explicit
   `SAFE_BASE` never wins, and unsetting it would mirror the new run onto the old run's remote branch.
   **This run's opening commit was therefore made by hand** (the fork ritual's own mechanics: `git mv`,
   one commit, no live writer to race). `cs1` builds the sanctioned opener.
2. **`20260911-1110` (medium)** — `close-the-books`' final handoff had no `## Filesystem context`, so
   the resume ran with its repo-anchor guard off. `cs4` makes the check runnable on any handoff.
3. **`20260911-1130` (high)** — the `safe.push` mirror fetches `<base>` before pushing and reads
   "couldn't find remote ref" as unreachable, so a NEW run branch is never created on the remote and
   every write soft-fails blaming the network. Wave 0 created `gh/run/clear-the-shelf` once by hand;
   `cs1` fixes it.
4. **`20260911-0140` (high)** — `bootstrap-agents` seeded `cs8`'s flow-style `depends_on: [cs1, cs3, cs4]`
   as `[]`: cs8 would have passed the wave gate in wave 1 and edited `safe-write.mjs` concurrently
   with cs1. Caught by reading the seeded file before committing; cs8/cs9 rewritten block-style; `cs3`
   fixes the parser.
5. **`20260911-1100` (low)** — `safe-table` printed `wave undefined/undefined`: the previous `run.json`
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

## Collection procedure (applies 0010's fix before cs1 lands it)

`scratchpad`-free copy committed beside this handoff would be record noise; the procedure is:
merge the Peasant branch in the throwaway worktree `/Users/m/projects/threadmill-worktrees/_collect`
(detached at the run tip), run the aggregate selftest THERE (unsandboxed), then take
`_safe/.safe/.write-lock` (the same atomic mkdir safe-write uses), confirm `_safe` HEAD is still the tip
and clean, `git merge --ff-only` it, release. Tip moved during the gate → re-merge; re-gate only if
code (not `.safe/`, not `docs/handoffs/`) moved. Then assert provenance
(`git merge-base --is-ancestor <peasant-branch> run/clear-the-shelf`) and stamp the member's tickets +
tick the checklist in ONE safe-write commit.

Also: wave 0 stamped a GUESSED `12:00Z` before reading the clock (real: ~01:35Z); corrected in
`b12a888`. The four `20260911-11x0` ticket ids keep their names (filenames are immutable) with an
`id_note`.

## Review & backlog

No PR yet. Deferred: nothing — every open ticket on the shelf is assigned. `20260807-2245` ends in a
user decision (cs10's RFC), not a diff.
