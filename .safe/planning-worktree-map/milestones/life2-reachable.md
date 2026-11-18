---
id: life2
slug: reachable
owns:
  - skills/threadmill-worktrees/**
  - skills/t-w/**
  - skills/_aliases/generate-aliases.mjs
  - skills/threadmill/SKILL.md
  - skills/threadmill/bin/safe-selftest.mjs
  - README.md
  - docs/feature-catalog.md
  - docs/farm-contract.md
  - docs/bugs/2026-09-15-worktrees-fill-the-disk.md
depends_on: [life1]
done_when: `node skills/_aliases/generate-aliases.mjs`, `node skills/threadmill/bin/safe-selftest.mjs` and the aggregate `node skills/threadmill/bin/selftest.mjs` pass every check listed under `## Gate`.
out_of_scope:
  - Any code under `skills/threadmill/bin/lib/wtmap/**` or `bin/worktree-map.mjs` - the four other areas own it; a red there goes back to its owner by thread.
  - The `worktree-map` entry in `bin/selftest.mjs` - inv1 registers it with the harness and owns its patterns; nothing here copies them.
  - The contract text of the tool (inventory JSON, allowlist grammar, journal shapes, how `roots` relate to the panel's discovery roots) - `references/worktree-map.md`, owned by inv1; this milestone links to it.
  - The End-of-run section of `references/safe-protocol.md` - life1.
  - `references/launch-modes.md` - prov3 (the Phase 2 sentence here only points at it).
  - The uninstall skill's teardown list - it already omits `threadmill-save` and all eleven aliases; fixing it is its own backlog ticket, not this plan.
  - The panel tab itself (view3), a Polish user guide, and any change to `install.sh` (it already links every `skills/*` directory).
  - The planning-skill files (P7 of `threadmill-parallel-planning/SKILL.md`, its `references/planning-safe.md`, the regenerated `skills/t-pp/`) - cut to a backlog note, because open PR #60 edits them.
expected_coordination:
  - life1 - hands over the final verb and flag spellings of the end-of-run command (`run-end`, `--checkout`, `--member`, `--apply <id>` are working names). SKILL.md and the `/t-w` skill quote them.
  - inv1 - registers the `worktree-map` harness in `bin/selftest.mjs` and writes the contract doc, including the paragraph on how the machine file's `roots` relate to the panel's discovery roots, which the skill links to. The machine file's keys (`roots`, `archive_dir`, `policy`, the allowlist section) are inv1's to document.
  - inv1, inv2, prov2 - each names its one record-lib import in its own `expected_coordination` and sends the importing module's path and reason by thread; S94 gets one exemption row per module (code-review C4): inv1's core (the name constants of `record-location.mjs` only), inv2's record reader under `bin/lib/wtmap/inventory/record/` (the same constants, no resolver), prov2's `liveness` (the path-building helper of `beats-dir.mjs` only, never its environment or working-directory fallback, code-review C5).
  - prov1 - its lock error names the lock path and the exact by-hand removal after checking that no such process runs (C14); the `/t-w` docs carry the same two lines, taken verbatim by thread.
  - act4, view2 and view3 are named in the docs only; the verbs (`table`, `map`, `plan`, `apply`, `slim`, `park`, `unpark`, `recover`) and the panel tab (decision 0001) are frozen in this plan. A spelling that changes is a thread to this milestone.
  - The home-write carve-out lists the machine file, the state directory (page, saved inventory, saved dry runs) and the archive (`archive_dir`). Decision 0002 gives the Phase 2 disk sentence and the Phase 6 member sentence: a finished member's folder is parked right after its PR lands, mid-run included.
  - Open PR #63 edits files listed in `owns` (#60 no longer does: the planning-skill files are cut). If #63 (SKILL.md as a router; phase detail moved to `references/phases.md`) lands first, find each sentence by content in its new home and claim that file by thread before editing it.
---
## Scope

You make the worktree map reachable and documented: the `threadmill-worktrees` skill and its `/t-w` alias, the `safe-selftest.mjs` changes the new files need (S90 on a closed list, S99 recursive, S94 at any import depth), the core skill's sentences the map makes false (home writes, worktree removal, the end-of-run ask), the README, the feature catalog, the farm contract, and PR #53's field report under `docs/bugs/`.

## Why this is last

The tool is unusable until the owner can reach it with one command, and every area's verb has to
exist before the skill can name it. Existing gates break or go blind as shipped: S90 half 2 fails
any canonical skill without a pre-rebrand trigger phrase, S99 imports only the top level of
`bin/lib/`, and S94's import pattern sees only `./` and `./lib/`. Three sentences in `SKILL.md`
stop being true the day the map writes its first file outside the repo. Milestone shape and sanity
gate: `skills/threadmill/SKILL.md` -> "For planners". Section-by-section table:
`areas/lifecycle/artifacts/end-of-run-sections.md`, sections 2 and 4 (section 3 is cut to the
backlog; the `selftest.mjs` row of section 4 is inv1's now).

## The `/t-w` skill (`skills/threadmill-worktrees/SKILL.md`)

What it does, in order. The tool runs only `git`; everything else is the skill's.

1. **First run.** No machine file: seed `roots` from the panel's discovery roots (its built-in
   defaults plus `panel-config.mjs --get panel.discovery_roots`), show them with `archive_dir`
   (the generic default, or the folder the owner already keeps archives in; on his machine
   `~/Archiwum-worktree`), ask, write on a yes. Never propose an allowlist or a discard entry, not
   even for Threadmill's own runtime files. Show the section's shape and say where it lives; the
   owner writes it.
2. **PR lists.** Per repo, `gh pr list --state all --search "updated:>=<date>" --limit <n> --json
   number,state,title,url,baseRefName,headRefName,headRefOid,mergedAt` into a file passed to
   `map`, where the date is that of the oldest local branch's last commit. A result exactly `<n>`
   long may be cut: say so loudly, pass no list for that repo, and offer a larger `--limit`. No
   `gh` or no login: say so and run without; rows then read "nie sprawdzano".
3. **The page.** Run `map`, print the path it reports, offer to open it. Inside an agent sandbox
   `open` is blocked; give the owner the command instead. `table` for a terminal answer.
4. **Acting.** The owner pastes the copied block, or runs it himself. The skill runs `plan -`,
   shows the dry run, and runs `apply <id>` only on the owner's yes in this session. `unpark` and
   `recover` the same way: show first, act on a yes.
5. **What runs outside the sandbox (code-review C9).** The skill says it plainly: `map`, the
   first-run machine-file write, `plan` and `apply`, `park`, `unpark`, `slim`, `recover` and
   `run-end` all run outside the Bash sandbox, like `git worktree add` - they write the registry
   in the repo's `.git`, refs, or files in the home directory. Only `table` on a saved inventory
   and `--help` run inside it.
6. **Docs it carries.** The allowlist section of the machine file with one example (decision
   0301, not raised: the machine file); where the archive goes (`archive_dir`), and plainly that
   rescue refs and the registry live in the repo's `.git`, so after a re-clone nothing can be
   unparked, while the archive copies survive; recovery by hand for the day the tool is not
   there: `git for-each-ref refs/wt-rescue/`, then `git worktree add <path> <ref>`; the archive
   is plain files with a manifest; a lock that stays held (C14): the same two lines prov1's error
   prints - the lock path, and its removal by hand after checking that no process with the
   recorded pid runs on the recorded host. Everything else links to `references/worktree-map.md`.
7. Names the panel tab in one line (decision 0001).
8. Speaks the owner's language; the tool's output stays English.

## The other files, in one line each

- `skills/_aliases/generate-aliases.mjs`: one `ALIASES` entry, `t-w`; then regenerate. Never edit
  `skills/t-w/` or `skills/t-pp/` by hand.
- `skills/threadmill/bin/safe-selftest.mjs`, three changes:
  - **S90 half 2** judges a closed list: the seven pre-rebrand canonical skills (`threadmill`,
    `threadmill-confer`, `threadmill-parallel-planning`, `threadmill-report`, `threadmill-resume`,
    `threadmill-save`, `threadmill-uninstall`), each of which must exist. A canonical skill born
    later needs no entry. Half 1 still reads every `SKILL.md` body.
  - **S99** imports every module under `bin/lib/**`, recursively (`references/bin-architecture.md`
    5.1 B), and asserts it reached at least one module under `bin/lib/wtmap/`.
  - **S94**'s import tell matches a relative import of `record-location.mjs` or `beats-dir.mjs` at
    any depth (`../` chains included), and gains one exemption row per worktree-map module that
    imports a record lib, each with its reason (code-review C4): inv1's core and inv2's record
    reader import the name constants of `record-location.mjs` and call no resolver; prov2's
    `liveness` imports the path-building helper of `beats-dir.mjs` only, never its environment
    or working-directory fallback. Key each row by the path relative to `bin/`, not by basename -
    module names such as `collect.mjs` repeat under `wtmap/`.
- `skills/threadmill/SKILL.md`: the rows of section 2 of the sketch - the Hard-rules carve-out,
  the "does NOT do" bullet, the handoff-section sentence "no local state outside the repo", the
  Phase 2 bookkeeping list (provenance's half sentence) and disk sentence, the Phase 6 removal
  sentence with `run-end --member <id>` (decision 0002), the end-of-run ask sentence. No other line.
- `README.md`, `docs/feature-catalog.md`, `docs/farm-contract.md`: the rows of section 4 of the
  sketch. Both self-test lists already omit `farm-guard`; add it with the new name and drop the
  count.
- `docs/bugs/2026-09-15-worktrees-fill-the-disk.md`: the field report of PR #53, which this plan
  supersedes (decision 0002), copied byte for byte from the planning record:
  `git show safe/worktree-map-planning:.safe/planning-worktree-map/artifacts/pr53/2026-09-15-worktrees-fill-the-disk.md`
  (taken from #53's head `f39f192`, owner's ask 2026-11-18). Its numbers stay as written. The
  Phase 2 disk sentence and the Phase 6 removal sentence in `SKILL.md` link to it, as #53's own
  sentences did.
- **Cut to a backlog note:** the planning-skill files - open PR #60 edits them. The map already
  offers an idle planning checkout once no run uses it (decision 0101). The orchestrator files the
  backlog note.

## Engineering choices made here

- One canonical name, `threadmill-worktrees`, one alias, `t-w`. No `threadmill-w`: the owner asked
  for `/t-w`.
- No new harness file. Every area's cases run under the one `worktree-map.mjs --selftest`, which
  inv1 registers in the aggregate.
- The carve-out names the files - the machine file, the state directory (page, saved inventory,
  saved dry runs) and the archive - and points at `references/worktree-map.md` for locations, so
  a later move of a location does not edit `SKILL.md`.
- The aggregate run is last: this milestone's full run must follow every area's last milestone.

## Pitfalls

- **S90 half 1:** the new skill's body must not name the pre-rebrand orchestrator.
- **The widened S94 and S99 see every new worktree-map module.** The three listed imports are not
  findings. An UNLISTED module that imports a record lib, a shebang or an executable bit under
  `bin/lib/wtmap/` is a finding for its owner by thread - never an extra exemption row without
  the orchestrator's reason, never a blanket `wtmap/**` row.
- **The generator overwrites hand edits** in alias directories. Edit the canonical, regenerate.
- **A cut PR list is worse than none.** A missing merged PR keeps a row (the safe side), but the
  page would say "checked"; hence the loud stop at the limit.
- **After the merge `/t-w` does not exist on the owner's machine** until `./install.sh --claude`
  is run: the skill farm is machine state (`docs/farm-contract.md`). Put that one command in the
  PR body and the final handoff, with the line "Supersedes #53; its field report is carried in
  `docs/bugs/2026-09-15-worktrees-fill-the-disk.md`." The owner closes #53; agents do not.

## Gate

1. From a clean checkout, `node skills/_aliases/generate-aliases.mjs` leaves
   `git status --porcelain skills/` empty with `skills/t-w/SKILL.md` present (both mirrors).
2. `node skills/threadmill/bin/safe-selftest.mjs` reports 0 FAIL while
   `skills/threadmill-worktrees/SKILL.md` exists with no legacy activation phrase in its
   frontmatter; S99 has imported modules under `bin/lib/wtmap/`; S94 has found all three listed
   modules (inv1's core, inv2's record reader, prov2's `liveness`) through the widened tell, each
   exempted by its own row with its reason, and an exemption row that matches no file fails (new:
   today only a stale S93 table row does).
3. `skills/threadmill-worktrees/SKILL.md` contains the literal `git for-each-ref refs/wt-rescue/` -
   the one doc item that matters when the tool is gone (quote `git grep -nF` of it in the handoff).
4. `node skills/threadmill/bin/selftest.mjs` exits 0 with a `worktree-map` row among the harnesses
   it ran.
5. `git show safe/worktree-map-planning:.safe/planning-worktree-map/artifacts/pr53/2026-09-15-worktrees-fill-the-disk.md | cmp - docs/bugs/2026-09-15-worktrees-fill-the-disk.md`
   exits 0, and `git grep -nF 2026-09-15-worktrees-fill-the-disk skills/threadmill/SKILL.md` finds
   the link (quote both in the handoff).

Not gated, and said so: whether the skill and the amended sentences read well. That is review.

## Cut

The uninstall teardown list (backlog ticket). A user guide outside the skill. Opening the browser
from the tool. A third milestone in this area. A per-skill exemption map for S90.
