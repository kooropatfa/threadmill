# Machine sweep of live `.ledger/` records

**Status:** audit of record, milestone `rd2b` (run `comprehensive-repair`, 2026-08-11).
**Scope:** USER-NARROWED — see "Scope" below. Decision 1502 approved a machine-wide sweep; that
approval predated the measured numbers, and once measured the user narrowed it.

This note enumerates every `.ledger/` directory on this machine, classifies each one with the run's
own normative ownership classifier (decision 1001, `safe-ownership.mjs`), and records what was done
to it — including, explicitly, the ones deliberately left alone and why.

---

## Headline

| | |
|---|---|
| Live `.ledger/` directories found | **58** |
| In scope | **22** |
| Out of scope (user-narrowed: work repos) | **36** |
| `.ledger.bak/` directories (never touched, decision 1203) | **33** |
| Repo edits made by this milestone | **0** beyond this report — the one sanctioned move was already landed earlier in the run |
| Off-repo mutations made | **0** — all are gated; see "Escalations" |

**The sweep did not migrate anything.** That is the finding, not a shortfall: every remaining
in-scope record turned out to be either (a) committed content on an unmerged foreign branch, (b)
protected by decision 1202/1203, or (c) blocked by a repo's own stated policy or by the permission
gate. The actionable output is the remediation queue in "Escalations", plus a reproducible bug in
the migration path itself.

---

## Method, and a tooling trap worth recording

`fd` is **not installed on this machine** (nor `bat`, `eza`, `sd`, `delta`, `tokei`, `fzf`; only
`rg` and `jq` are). The failure is silent inside a pipeline — `fd … | wc -l` prints `0` because
"command not found" goes to stderr and `wc` counts empty stdin. An earlier pass reported "zero live
`.ledger` directories" from exactly that.

Enumeration therefore used `find`, and every "nothing found" was cross-checked with a second method.

```sh
find /Users/m/projects /Users/m/.superset/worktrees -type d -name '.ledger' -not -path '*/.git/*'
```

This returned **58**. The committed baseline `.safe/rd2b-baseline-live-ledger.txt` listed **52** —
it missed 6 records under `.claude/worktrees/` (4 in `ejajowanie`, in scope; 2 in `hooper-api`, out
of scope). A separate bounded scan of `$HOME` outside the two known roots returned **zero
stragglers**, so the two roots are the whole picture.

Each record was then classified read-only with the run's own classifier, rather than by judgement:

```sh
node skills/threadmill/bin/safe-ownership.mjs --safe-root <…/.ledger> --cwd <checkout> --json
```

---

## Scope

**IN SCOPE** — `/Users/m/projects/threadmill`, `/Users/m/projects/threadmill-worktrees/**`,
`/Users/m/projects/traktor-worktrees/**`, `/Users/m/projects/ejajowanie`,
`/Users/m/projects/scrapy-scrapers`, `/Users/m/.superset/worktrees/threadmill/**`,
`/Users/m/.superset/worktrees/ejajowanie/**`.

**OUT OF SCOPE** — anything under `hooper-api`, `hooper`, `tonsser-api`, in both
`/Users/m/projects/**` and `/Users/m/.superset/worktrees/**`. These are the user's WORK repos. They
were seen, counted and consciously left alone; they are enumerated in full below so the record shows
they were not merely missed.

---

## In-scope inventory (22)

`tracked` = files in the record that are under version control in that checkout.

### Class A — half-migrated, BOTH `.safe/` and `.ledger/` present (11) — **NOT TOUCHED**

Every one of these is **hard-broken today**. The real resolver refuses:

```
safe-ownership: both .safe and .ledger exist (half-migrated) — resolve manually
```

| checkout | branch | tracked | classifier |
|---|---|---|---|
| `projects/threadmill-worktrees/f1-safe-write-local-branch` | `f1/safe-write-local-branch` | 55 | INHERITED |
| `projects/threadmill-worktrees/f2-panel-reads-and-fleet-baton` | `f2/panel-reads-and-fleet-baton` | 55 | INHERITED |
| `projects/threadmill-worktrees/f3-safe-selftest-local-model` | `f3/safe-selftest-local-model` | 55 | INHERITED |
| `projects/threadmill-worktrees/f4-safe-readboth-compat` | `f4/safe-readboth-compat` | 55 | INHERITED |
| `projects/threadmill-worktrees/f5-skill-md-orchestrator` | `f5/skill-md-orchestrator` | 55 | INHERITED |
| `projects/threadmill-worktrees/f6-save-skill-and-distillate` | `f6/save-skill-and-distillate` | 55 | INHERITED |
| `projects/threadmill-worktrees/f7-field-config-brain-key` | `f7/field-config-brain-key` | 55 | INHERITED |
| `projects/threadmill-worktrees/f8-broadcast-wire` | `f8/broadcast-wire` | 55 | INHERITED |
| `projects/threadmill-worktrees/f9-brain-automation-learnings-pr` | `f9/brain-automation-learnings-pr` | 55 | INHERITED |
| `projects/threadmill-worktrees/f10-aliases-frontmatter-order` | `f10/aliases-frontmatter-order` | 55 | INHERITED |
| `.superset/worktrees/threadmill/threadmill-resume-…/deferred-zezwalam-…` | `threadmill-resume-…/deferred-…` | 55 | INHERITED |

**Why not touched.** All eleven carry the *same* dead record — `base_branch:
traktor-v7-smooth-chat-rebrand` — carried onto branches that moved on. Three independent reasons to
leave them:

1. **They are committed content on UNMERGED branches.** `f1` is 13 commits ahead of `gh/main`,
   `f5` is 23 ahead, `f10` is 13. Archiving means an unrequested commit on each of eleven live
   feature branches, and a rename/rename conflict surface against this run's own promote.
2. **Decision 1202 protects them.** The purge's own out-of-scope list names "the committed prior-run
   `.ledger/` record" — a dated record that is retroactively edited is no longer a record.
3. **The toolchain itself says don't.** The write-side leak guard (decision 1004) refuses any write
   from an INHERITED checkout and prints a `cd_hint` pointing at the canonical checkout instead. The
   canonical checkout for this record is the threadmill repo, and this run already archived it
   there (see "The one sanctioned repo edit").

The last row is additionally **the live session's own worktree** — the checkout this run's operator
is working from. It is skipped for live-state reasons regardless of the above.

### Class B — legacy-only, OWNED and operative (3) — **ESCALATED, not migrated**

| checkout | tracked | classifier | verdict |
|---|---|---|---|
| `projects/ejajowanie` | 287 | OWNED (`base-branch`, base=`main`) | escalated |
| `.superset/worktrees/ejajowanie/…-worktrees/_ledger` | 287 | OWNED (`coordination-record`, base=`main`) | escalated |
| `projects/ejajowanie/.claude/worktrees/agent-a5ecb325113dd66ba` | 139 | OWNED (`agent-branch`, base=`main`) | escalated |

This is one dormant `ejajowanie` run (nothing in the record modified since before 2026-08-01). It is
the only genuinely *operative* legacy record in scope, and it will hard-error on the next threadmill
invocation there.

**Why not migrated.** `ejajowanie/field.yml` states its own policy:

```yaml
workflow:
  push_policy: explicit-command   # push only when Marek says so
  promote_policy: explicit        # never merge to main without go-ahead
```

The repo is checked out on `main`, and `--migrate-legacy` **commits**. Migrating would put an
unrequested commit on `ejajowanie`'s `main`, against that repo's own stated gate. This needs the
user's go-ahead, not a peasant's initiative. (`safe.push` is absent → push is OFF per decision 1302,
so the commit would stay local — but the policy line is about `main`, not about the remote.)

### Class C — legacy-only, no `run.json` (5) — **BLOCKED / ESCALATED**

| checkout | tracked | files | classifier |
|---|---|---|---|
| `projects/scrapy-scrapers` | 0 | 10 | UNCLASSIFIED (`no-run-json`) |
| `projects/traktor-worktrees/improve-traktor-confer` | 0 | 2 | UNCLASSIFIED (`no-run-json`) |
| `projects/ejajowanie/.claude/worktrees/agent-a0e969c419e801f09` | 76 | 76 | UNCLASSIFIED |
| `projects/ejajowanie/.claude/worktrees/agent-a4ec97c04d4e26670` | 76 | 76 | UNCLASSIFIED |
| `projects/ejajowanie/.claude/worktrees/agent-af46c8ae585a37376` | 76 | 76 | UNCLASSIFIED |

The first two are fully **untracked** partial records — the only records in scope that could be
migrated without committing to anyone's branch. The migration was attempted and **failed with a real
bug** (next section). The three `ejajowanie` agent worktrees are tracked content on their own
transient branches — same argument as Class A.

### Class D — the threadmill main checkout — **IMPOSSIBLE AS SPECIFIED**

`/Users/m/projects/threadmill` (branch `fix/safe-gitignore-coherence`, 2 commits ahead of `gh/main`)
holds `.ledger/` (55 files, tracked) **and already** a `.ledger.bak/` — but that `.ledger.bak/` is
**untracked and contains 1 file**: it is the *user's own* backup, which decision 1203 says is never
touched.

So `git mv .ledger .ledger.bak` cannot run here: the destination exists, and merging the historical
record into the user's backup directory would violate 1203. Escalated.

This checkout matters more than the others: it is what the `~/.claude/skills` farm resolves to, so
it serves every slash command machine-wide.

---

## A reproducible bug in the migration path

`--migrate-legacy` **cannot migrate an untracked legacy record.** Run verbatim (via a temp symlink
to this run's checkout) in `/Users/m/projects/scrapy-scrapers`:

```
$ node <symlink>/threadmill/bin/safe-write.mjs --migrate-legacy
safe-write: git mv .ledger .safe failed: fatal: source directory is empty, source=.ledger, destination=.safe
```

`git mv` reports "source directory is empty" because git sees no *tracked* files under `.ledger/`,
even though 10 files are on disk. The repository was left untouched (the bin dies before committing).

This matters because it is exactly the population the sweep exists to fix: a record that was never
committed is the most likely kind to be found stranded in a side repo, and the hard error introduced
by rd2a hands the user a command that then fails on it. Suggested fix: fall back to a plain
`fs.renameSync` when `git ls-files -- <from>` is empty, keeping the `git mv` path for tracked
records. Filed as an escalation below rather than fixed here — `safe-write.mjs` is rd2a's file, not
mine.

---

## The one sanctioned repo edit — already landed, verified

The milestone sanctions exactly one repo edit: `git mv .ledger .ledger.bak` at this repo's root. It
was **already performed earlier in this run**, at commit `8fb2224` *"safe(comprehensive-repair):
archive inherited .ledger -> .ledger.bak to unblock takeover"*. No second move was needed, and none
was made.

Verified here as a pure rename, content untouched (decision 1202):

| check | result |
|---|---|
| `gh/main:.ledger` file count | 55 |
| `HEAD:.ledger.bak` file count | 55 |
| path-set diff (after stripping the prefix) | identical |
| blob-hash-set (`git ls-tree -r … \| awk '{print $3}' \| sort \| md5`) | `ac0bda912eb3be707978615271e50e73` on **both** |

Byte-for-byte the same blobs — a rename and nothing else.

---

## Toolchain verification (post-purge, end-to-end)

Run through a **temporary symlink to THIS run's checkout**, deliberately *not* through
`~/.claude/skills` — that farm still resolves to `/Users/m/projects/threadmill/skills/threadmill`
(the pre-fix MAIN checkout) until promote, where an exit-0-with-no-output would false-positive on
the very bug rd0 fixed. The farm-path check re-runs at promote.

```
temp symlink -> /Users/m/projects/threadmill-worktrees/rd2b-machine-ledger-sweep/skills/threadmill
~/.claude/skills/threadmill -> /Users/m/projects/threadmill/skills/threadmill   (pre-fix, NOT used)
```

| check | result |
|---|---|
| `safe-selftest.mjs` via temp symlink | **77/77 PASS**, 0 FAIL, 0 SKIP |
| `panel-selftest.mjs` via temp symlink | **41/41 PASS** (port 38494, ephemeral) |
| `confer.mjs --emit-schema` via temp symlink | exit 0, **492 bytes**, valid JSON |
| same, `node --preserve-symlinks-main` | exit 0, 492 bytes, byte-identical |
| bare `import()` of `confer.mjs` | silent, no dispatch (rd0 invariant holds) |
| bad flag via temp symlink | exit 2 with a message — fails LOUD, not silently |

Both baselines match the wave-4 numbers. The relevant selftest scenarios pass by name: **S66**
(symlinked invocation still dispatches), **S71** (real command works, bad flag fails loud, import
stays silent), **S72** (no bin ships an unrealpathed entrypoint guard).

---

## Out-of-scope work repos — deliberately skipped (36)

Seen, counted, consciously left alone at the user's instruction. Not migrated, not renamed, not
opened.

**hooper family — 31**

`.superset/worktrees/hooper-api/`: `abyssinian-train`, `avatar-handoff`, `glory-hortensia`,
`verbena-august` (4).

`projects/hooper/hooper-api-worktrees/`: `_ledger`, `activity-dashboard`, `ai-review-required`,
`d1-card-deletion-gate`, `d4-legacy-shared-split`, `docs-sport-selection`, `f2-profile-position`,
`f4-rhythm-streak`, `f5-i18n-seam`, `fb1-team-generalization`, `fb2-football-app-sport-seeds`,
`fb3-football-datasets`, `fb4-second-app-verification`, `fb5-teams-read-endpoint`,
`fb7-admin-players-multi-app`, `fix-purge-count-evidence`, `mu2a-owner-scoped-variant-keys`,
`mu2b-storage-purge-contract`, `rn1-profile-picture-rename`, `sc1-composer-home`, `umbrella-v1`,
`upload-nonce-keys`, `w1-registrar-fix`, `w2-prep` (24).

`projects/hooper/hooper-api/`: `.ledger`, plus `.claude/worktrees/agent-a454c2975640c2396` and
`.claude/worktrees/agent-ab7fce9069f3b1bde` (3).

**tonsser family — 5**

`.superset/worktrees/tonsser-api/chivalrous-citrine`,
`projects/tonsser-api-worktrees/online-migrations-036`, `projects/tonsser-api`,
`projects/tonsser-api/tonsser-api-worktrees/_ledger`, `projects/tonsser-api/tonsser-api`.

**Reason.** These are the user's active WORK repos. A record rename there changes coordination state
under live feature work with real deadlines, on branches this run has no mandate over. The user was
given the measured count and narrowed the scope explicitly.

---

## `.ledger.bak/` — 33, never touched

Decision 1203: `.ledger.bak/` is a user backup and is never touched, anywhere, in or out of scope.
Confirmed untouched; the count is unchanged from the start of this milestone.

---

## Escalations — the remediation queue

None of these were executed. Each needs a decision the milestone does not authorize.

1. **`ejajowanie` (3 records)** — needs the user's go-ahead to commit on `main`, because
   `ejajowanie/field.yml` sets `promote_policy: explicit` ("never merge to main without go-ahead").
   Once given, the documented one-command migration applies at `/Users/m/projects/ejajowanie`.
2. **`/Users/m/projects/threadmill`** — the sanctioned `git mv .ledger .ledger.bak` is *impossible*
   here: `.ledger.bak/` already exists as the user's untracked 1-file backup (1203). Needs a target
   name decision (e.g. `.ledger.archive/`) or an explicit ruling to merge into the backup.
3. **`scrapy-scrapers`, `traktor-worktrees/improve-traktor-confer`** — untracked records; blocked by
   the `git mv` bug above. Fixing the bin fixes both. Both are also plain directory renames that a
   human can do in one command.
4. **`safe-write.mjs --migrate-legacy` untracked fallback** — the bug in "A reproducible bug"
   above. `safe-write.mjs` is rd2a's file; this is a patch request, not an edit made here.
5. **Class A's eleven half-migrated checkouts** — need a policy call: either accept that they stay
   broken until their branches rebase past this run's promote (recommended — they are unmerged
   feature branches and the record is dead), or authorize eleven archival commits.

## `done_when` — how it was satisfied, and where it could not be

The clause asks for a committed report enumerating every repo scanned **and** "zero repos left with
a live unmigrated `.ledger/` (non-`.bak`)".

The enumeration half is satisfied in full: all 58 records are listed, classified and dispositioned.

The "zero left" half is **not satisfiable as literally worded under the narrowed scope**, and would
not have been satisfiable even machine-wide:

- 36 records are out of scope by the user's own narrowing — they remain by instruction.
- 20 of the 22 in-scope records are *committed content on branches this milestone does not own*;
  reaching zero means unrequested commits on eleven unmerged feature branches and on a foreign
  repo's `main`.
- The 2 records that could have been migrated without committing to anyone's branch are blocked by a
  genuine bug in the migration path.
- The dev repo's own record — the one case the milestone explicitly carves out — *is* archived, at
  `8fb2224`, verified above as a pure rename.

Reported rather than widened back to the machine, per the milestone's instruction to say so plainly
instead of quietly re-widening.

---

# ADDENDUM (2026-08-11, later the same night) — the narrowing was LIFTED

**The user reversed the scope narrowing: "rr4 wchodzi normalnie" — rr4 executes the full decision
1502 machine-wide mandate, including the work repos.** The "Out-of-scope work repos" section above
records the state under the *previous* instruction and stays as written (it is a dated record). This
addendum supersedes its disposition: those 36 records are now **in scope for rr4**.

So that rr4 does not have to re-derive any of it, the 36 were re-analyzed here with the same method
— read-only, `find` for enumeration, the decision-1001 classifier for the verdict, and an explicit
tracked-vs-on-disk reconciliation per repo.

## Inventory of the 36 (all in `hooper` / `tonsser`)

| property | finding |
|---|---|
| records | **36** |
| carrying a `.safe/` alongside | **0** |
| OWNED (operative) | **13** |
| INHERITED (ghosts) | **22** |
| UNCLASSIFIED, fully untracked | **1** |

**This set is structurally simpler than the threadmill family.** Not one of the 36 has a `.safe/`
next to its `.ledger/`, so there are **zero half-migrated cases** here — no `both .safe and .ledger`
refusals to resolve by hand. Every one is plain legacy-only, i.e. the straightforward
`--migrate-legacy` path.

The 13 OWNED: `.superset/…/hooper-api/avatar-handoff`; `hooper-api-worktrees/` → `_ledger`,
`ai-review-required`, `fb1-team-generalization`, `fb2-football-app-sport-seeds`,
`fb3-football-datasets`, `fb4-second-app-verification`, `fb5-teams-read-endpoint`,
`fb7-admin-players-multi-app`, `mu2b-storage-purge-contract`, `rn1-profile-picture-rename`,
`sc1-composer-home`; `projects/tonsser-api`; `projects/tonsser-api/tonsser-api-worktrees/_ledger`.

## The one thing rr4 must not get wrong

`git mv` moves **only tracked files**. A record that is *partly* tracked therefore strands its
untracked files in a leftover `.ledger/`, leaving the repo half-migrated and hard-erroring — the
exact state the migration exists to prevent — while burying hand-written content in there. This
already almost happened: the `ejajowanie` migration was authorized and then **stopped** at
`d37a111`, because its `.ledger/` held 287 tracked files plus **one untracked thread the user had
written by hand**.

Across the 36, the reconciliation finds exactly **one** repo with the same shape:

> **`projects/hooper/hooper-api-worktrees/ai-review-required`** — 77 tracked, 78 on disk. The extra
> file is `.ledger/threads/20260629T155152Z-user-asks-m4b-ai-review-required-chat.md`, an untracked
> **user-authored thread**, the same `user-asks-…-chat.md` shape as the `ejajowanie` one. Migrating
> this repo with a plain `git mv` **will strand it.**

And exactly one repo that looks like the trap but is not:

> **`projects/hooper/hooper-api`** — 404 tracked, 409 on disk. The five extra files are all
> `.DS_Store`, gitignored via `.gitignore:2`. macOS junk, no user content, safe to leave behind.
> `git status --porcelain` shows nothing because they are ignored, not untracked — which is why the
> reconciliation must compare `git ls-files` against `find`, **not** rely on `git status` alone.

And one that takes the untracked path wholesale:

> **`projects/tonsser-api/tonsser-api`** — 0 tracked, 2 on disk. Fully untracked, so it uses the
> `fs.renameSync` fallback added at `b08d66d` (the fix for the bug this milestone found). No commit
> is produced on anyone's branch.

## Pre-flight check rr4 should run in every repo, before migrating it

```sh
# real strand risk = on-disk files that are neither tracked NOR ignored
comm -13 <(git ls-files -- .ledger | sort) <(find .ledger -type f | sort) \
  | while read -r f; do git check-ignore -q "$f" || echo "STRAND RISK: $f"; done
```

Empty output ⇒ safe to `--migrate-legacy`. Any line ⇒ commit or relocate those files first, then
migrate. Do not rely on `git status --porcelain -- .ledger`: it is silent for ignored files, and it
was silent for all five `.DS_Store` hits above.

## Standing constraints that still apply to rr4

- **`.ledger.bak/` (33 on this machine) is never touched** — decision 1203, unchanged by the lift.
- **`fd` is not installed** and fails silently inside a pipeline (`fd … | wc -l` prints `0`). Use
  `find`, and cross-check any "nothing found" with a second method.
- 22 of the 36 classify INHERITED. The write-side leak guard refuses writes from an inherited
  checkout, so rr4 should expect to migrate those from their canonical checkout or with an explicit
  base, not by driving each ghost worktree.
- These are the user's **active work repos**. Coordination state changes under live feature work, so
  the 1502 breadcrumb (`MIGRATED.md` inside each created `.ledger.bak/`) matters most here: a
  returning agent that finds its record renamed must be able to read why.
