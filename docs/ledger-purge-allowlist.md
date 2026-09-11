# The `ledger` functional-compat allowlist

**Status:** living reference. Written by milestone `rd2a` (comprehensive-repair, 2026-08-10) as the
audit note its `done_when` requires.

The record this toolchain coordinates through was renamed `.ledger/` → `.safe/`, and its bins
`ledger-*.mjs` → `safe-*.mjs`. The §5 purge removed the old word from every LIVE surface. It did not
reach zero, and it was never supposed to: a set of occurrences are **load-bearing** and deleting them
would break real repos. This note is the enumeration of that set, so a future reader greps `ledger`,
finds hits, and can tell instantly whether each one is a straggler or a survivor with a job.

**The rule of thumb:** the word may survive where the CODE MUST STILL RECOGNIZE the old name. It may
not survive where the DOCS TEACH it. Reads stay, instructions go.

## Scope of the purge grep

```sh
git grep -il ledger -- skills/ README.md field.yml docs/feature-catalog.md docs/system-demo.html
```

51 files before, **33 after**. Explicitly out of scope (decision 1202): dated handoffs, archives,
`docs/superpowers/specs/**`, the committed prior-run `.ledger/` record, and `.ledger.bak/`
(decision 1203 — a user backup, never touched). Those keep the old word verbatim on purpose; a dated
record that gets retroactively edited is no longer a record.

## The allowlist

### 1. `LEDGER_*` environment READS (decision 1201)

Every `LEDGER_*` variable is read as a silent fallback behind its `SAFE_*` name:
`SAFE_REMOTE`/`LEDGER_REMOTE`, `SAFE_BASE`/`LEDGER_BASE`, `SAFE_WORKTREE`/`LEDGER_WORKTREE`,
`SAFE_BEATS_DIR`/`LEDGER_BEATS_DIR`, `SAFE_LOCK_TTL_MIN`, `SAFE_TAKEOVER_GRACE`,
`SAFE_THREADMILL_DEAD_MIN`, `SAFE_LIVENESS_MIN` (each also falls back further to a legacy `HUB_*`
name).

The orchestrator-liveness knob is the one crooked rung in that ladder, and it is crooked for the
OTHER rename, not this one: its `LEDGER_*` and `HUB_*` fallbacks exist only under the orchestrator's
pre-rebrand name, so the real chain is `SAFE_THREADMILL_DEAD_MIN` first and three pre-rebrand
spellings behind it. Read paths, exactly like everything else in this entry; `docs/traktor-removal.md`
is where they are tracked, and the milestone that deletes them deletes this sentence with them.

The `SAFE_*` name always wins. Existing shells, scripts and running sessions that still export the
old name keep working, and nothing warns — 1201 chose silence deliberately, because a deprecation
line on every invocation pollutes output that agents parse.

**Documentation, however, names only the `SAFE_*` forms.** An instruction that tells a human or an
agent to *export* or *set* a `LEDGER_*` name was a purge target, not a survivor. That distinction is
the whole of 1201: reads stay in code, exports leave the docs.

### 2. Legacy record-dir DETECTION and MIGRATION code, and the messages it prints

`resolveSafeDir()` and its siblings in `bootstrap-agents.mjs`, `safe-ownership.mjs`, `safe-table.mjs`,
`scr-audit.mjs`, `threadmill-panel.mjs` still test for `.ledger/` and `.agents-hub/` — they have to,
because that is how a legacy repo is RECOGNIZED so it can be refused and migrated. Under decision
1204 finding one with no `.safe/` alongside is now a **hard error**, not a silent fallback; the error
text necessarily names the directory it found.

The half-migrated guards (`.safe` + `.ledger`, `.ledger` + `.agents-hub`) are in this class too.

### 3. The `--migrate-ledger` flag

`--migrate-legacy` is the single canonical migration and the one the hard error prints; it
auto-detects whichever legacy dir is present and lands on `.safe/` in one run. `--migrate-ledger` is
kept as an accepted alias for the `.ledger/ → .safe/` direction so a half-typed command or an older
runbook still works. It is never advertised in prose.

### 4. Legacy TRIGGER phrases in SKILL.md frontmatter `description:`

Phrases like "start the ledger", "resume from ledger", "the ledger", "make this Ledger-ready", and
`.ledger/` named as a directory that activates a skill. These are matched against what a USER types.
A user whose muscle memory still says "ledger" must still reach the skill. Purging these would break
activation for exactly the people the rename inconveniences most.

Descriptive prose in the same `description:` field was NOT protected — only the activation strings.

### 5. `_ledger` (and `_hub`) as coordination-worktree BASENAMES

`COORD_WORKTREE_BASES = new Set(["_safe", "_ledger", "_hub"])` in `safe-ownership.mjs` is live
classifier behavior: a worktree named `_ledger` is still recognized as a coordination worktree and
still resolves, with a "rename it to `_safe` when convenient" warning. New worktrees default to
`_safe`.

Text asserting that the coordination worktree simply *is* `_ledger` was a purge target — that is a
stale default, not a recognized basename.

### 6. The beat tier's read-both

`/tmp/claude/safe/<slug>/` is the default; `/tmp/claude/ledger/<slug>/` is still read when it exists
and `/tmp/claude/safe/` does not, so a run already mid-flight under the legacy path keeps appending
there instead of being orphaned into a fresh parallel dir. `confer.mjs`, `safe-beat.mjs`,
`safe-run.mjs`, `safe-table.mjs`, `safe-write.mjs`, `panel-metrics.mjs` and `threadmill-panel.mjs`
all share this idiom.

### 7. Legacy-named API route aliases

`/api/ledger/run` and friends are kept beside the safe-named routes so an already-open Control Panel
tab does not 404 mid-session. `panel-selftest.mjs` asserts the alias serves byte-identical output to
its canonical `/api/safe/run` twin — that test is the reason the alias can be trusted, so its
`ledger` occurrences are load-bearing.

### 8. Test fixtures that deliberately BUILD a legacy repo

`safe-selftest.mjs` carries the largest surviving count, and nearly all of it is fixture code whose
entire purpose is to construct a `.ledger/` or `.agents-hub/` repo and assert the toolchain does the
right thing with it: **S28** (`.agents-hub` → `.safe` migration), **S59** (`--migrate-ledger`),
**S60** (`.ledger`-only is a hard error, `.safe` seen first), **S63** (worktree-root derivation via a
legacy `_ledger` worktree), **S59b** (beat-tier read-both), and **S73**, which asserts a brand-new
repo never mints a `.ledger` path anywhere. Plus **S76–S78**, added by this milestone.

A purge that touched these would delete the proof that the compatibility works.

### 9. Historical quotations

`docs/system-demo.html` quotes real commit subjects from the rename itself
(`refactor: git mv hub-write → ledger-write + internal Ledger naming`). Decision 1202: a quoted
historical record is not rewritten.

## What this milestone changed on the code side

- **The resolver hard-errors** on a legacy-only record dir (both `.ledger/` and `.agents-hub/`),
  printing a one-command migrate hint. Previously it returned the legacy dir and kept writing into
  it, which is why legacy repos never converged.
- **`--migrate-legacy` was retargeted** from `.agents-hub → .ledger` to "whichever legacy dir exists
  → `.safe`". Its old direction would have migrated a repo straight INTO the newly-dead state, and
  1204 requires the hint to be a real ONE-command migration to `.safe`.
- **The five `ledger-*.mjs` bin symlinks were deleted**, with every caller updated. One was a genuine
  runtime dependency: `threadmill-panel.mjs` spawned `runBinAsync("ledger-write", …)` for
  `--broadcast-save`, which would have started failing the moment the symlink went.
- **rd1's two compatibility stubs** (`references/ledger-protocol.md`,
  `references/planning-ledger.md`) were removed and every citation of them updated.
- **Emitted commit prefixes** `ledger(…)` became `safe(…)`.

## Keeping this honest

`S76`, `S77` and `S78` pin the 1204 contract. **S78 is the one that matters most**: it does not
hardcode the flag name — it parses the `--migrate-*` token out of the error message the resolver
actually printed, runs exactly that, and requires the repo to be fully converged afterwards. If
anyone edits the hint to name a flag that does not exist, the selftest fails instead of shipping an
error that strands the operator with no way forward.
