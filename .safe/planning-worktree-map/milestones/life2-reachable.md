---
id: life2
slug: reachable
area: lifecycle
owns:
  - skills/threadmill-worktrees/**
  - skills/t-w/**
  - skills/_aliases/generate-aliases.mjs
  - skills/threadmill/SKILL.md
  - skills/threadmill/bin/selftest.mjs
  - skills/threadmill/bin/safe-selftest.mjs
  - README.md
  - docs/feature-catalog.md
  - docs/farm-contract.md
depends_on:
  - life1
  - act4
  - view3
done_when: From a clean checkout, `node skills/_aliases/generate-aliases.mjs` leaves `git status --porcelain skills/` empty with `skills/t-w/SKILL.md` present, `node skills/threadmill/bin/safe-selftest.mjs` reports 0 FAIL while `skills/threadmill-worktrees/SKILL.md` exists with no legacy activation phrase in its frontmatter and contains the literal `git for-each-ref refs/wt-rescue/`, and `node skills/threadmill/bin/selftest.mjs` exits 0 with a `worktree-map` row among the harnesses it ran.
out_of_scope:
  - Any code under `skills/threadmill/bin/lib/wtmap/**` or `bin/worktree-map.mjs` - the four other areas own it; a red there goes back to its owner by thread.
  - The contract text of the tool (inventory JSON, allowlist grammar, journal shapes) - it lives in `references/worktree-map.md`, owned by inv1; this milestone links to it.
  - The End-of-run section of `references/safe-protocol.md` - life1.
  - `references/launch-modes.md` - prov3 (the Phase 2 sentence here only points at it).
  - The uninstall skill's teardown list - it already omits `threadmill-save` and all eleven aliases; fixing it is its own backlog ticket, not this plan.
  - The panel tab itself (view3), a Polish user guide, and any change to `install.sh` (it already links every `skills/*` directory).
  - The planning-skill files (P7 of `threadmill-parallel-planning/SKILL.md`, its `references/planning-safe.md`, the regenerated `skills/t-pp/`) - cut to a backlog note, because open PR #60 edits them.
  - The owner's `note` verb - decision 0202 is in the backlog.
expected_coordination:
  - life1 - hands over the final verb and flag spellings of the end-of-run command (`run-end`, `--checkout`, `--member`, the apply flag are working names). SKILL.md and the `/t-w` skill quote them.
  - inv1 and inv3 - the machine file's `roots`, `archive_dir` and policy keys and the contract document the skill links to (inv1), the disk figures the skill reads out (inv3); the harness line's spelling is inv1's, copied verbatim (orchestrator ruling 5) - green `/^worktree-map-selftest: \d+\/\d+ PASS, 0 FAIL/m`, cannot-run `/^worktree-map-selftest: COULD NOT RUN/m`, env exit 2.
  - act4 - the verbs the skill drives (`plan`, `apply`, `unpark`, `recover`), the allowlist section (decision 0301, not raised: the machine file), the archive location (`archive_dir`, decision 0302 withdrawn as engineering: `home-archive`) and the by-hand recovery commands. The tool's own output carries the C2/C3 statements; the skill does not paraphrase them away.
  - view2 - `map` writes the page and the saved inventory into the state directory and prints the page's path; the skill offers to open it. Where they land is view's.
  - view3 - the panel tab (decision 0001 confirmed `both`); the skill and the catalog name it in one line each.
  - The home-write carve-out lists the machine file, the state directory (page, saved inventory, saved dry runs) and the archive (`archive_dir`). Decisions 0303 and 0502, merged and still asked of the owner, decide the Phase 2 disk sentence and the Phase 6 member sentence; built under the recommendation (right after the member's PR lands).
  - Open PR #63 edits files listed in `owns` (#60 no longer does: the planning-skill files are cut). If #63 (SKILL.md as a router; phase detail moved to `references/phases.md`) lands first, find each sentence by content in its new home and claim that file by thread before editing it.
---
## Scope

You make the worktree map reachable and documented: the `threadmill-worktrees` skill and its `/t-w` alias, one harness line in the selftest aggregate, a written S90 exemption for skills born after the rebrand, the core skill's sentences the map makes false (home writes, worktree removal, the end-of-run ask), the README, the feature catalog and the farm contract.

## Why this is last

The tool is unusable until the owner can reach it with one command, and every area's verb has to
exist before the skill can name it. Two existing gates break as shipped: S90 half 2 fails any
canonical skill without a pre-rebrand trigger phrase in its frontmatter, and the aggregate never
runs a harness it does not list. Three sentences in `SKILL.md` stop being true the day the map
writes its first file outside the repo. Milestone shape and sanity gate: `skills/threadmill/SKILL.md`
-> "For planners". Section-by-section table: `areas/lifecycle/artifacts/end-of-run-sections.md`,
sections 2 and 4 (section 3 is cut to the backlog).

## The `/t-w` skill (`skills/threadmill-worktrees/SKILL.md`)

What it does, in order. The tool runs only `git`; everything else is the skill's.

1. **First run.** No machine file: show what would be written - the worktree roots found and
   `archive_dir` (the generic default, or the folder the owner already keeps archives in; on his
   machine `~/Archiwum-worktree`) - ask, write on a yes. Never propose an allowlist or a discard entry, not even for Threadmill's own
   runtime files. Show the section's shape and say where it lives; the owner writes it.
2. **PR lists.** Per repo, `gh pr list --state all --json
   number,state,title,url,baseRefName,headRefName,headRefOid,mergedAt` into a file, passed to
   `map`. No `gh` or no login: say so and run without; rows then read "nie sprawdzano".
3. **The page.** Run `map`, print the path it reports, offer to open it. Inside an agent sandbox
   `open` is blocked; give the owner the command instead. `table` for a terminal answer.
4. **Acting.** The owner pastes the copied block, or runs it himself. The skill runs `plan -`,
   shows the dry run, and runs `apply <id>` only on the owner's yes in this session. `unpark` and
   `recover` the same way: show first, act on a yes. These run outside the Bash sandbox, like
   `git worktree add`, because they remove worktrees and write refs.
5. **Docs it carries.** The allowlist section of the machine file with one example (decision
   0301); where the archive goes (`archive_dir`), and plainly that rescue refs and the registry live in the
   repo's `.git`, so after a re-clone nothing can be unparked, while the archive copies survive; recovery by hand for the day the tool is not
   there: `git for-each-ref refs/wt-rescue/`, then `git worktree add <path> <ref>`; the archive
   is plain files with a manifest. Everything else links to `references/worktree-map.md`.
6. Names the panel tab in one line (decision 0001, `view3`).
7. Speaks the owner's language; the tool's output stays English.

## The other files, in one line each

- `skills/_aliases/generate-aliases.mjs`: one `ALIASES` entry, `t-w`; then regenerate. Never edit
  `skills/t-w/` or `skills/t-pp/` by hand.
- `skills/threadmill/bin/selftest.mjs`: one `HARNESSES` entry (`name: "worktree-map"`, file
  `worktree-map.mjs`, args `["--selftest"]`, the patterns above with inventory's `why` ("the
  hermetic fixture could not be built"), `env_exits: [2]`) and one line in the "WHAT IT RUNS" header comment.
- `skills/threadmill/bin/safe-selftest.mjs`, S90 half 2 only: a named exemption map for canonical
  skills born after the rebrand (today `threadmill-worktrees`), each with its reason, in the style
  of S94's map. An exempted path that does not exist fails, so the list cannot go stale.
- `skills/threadmill/SKILL.md`: the rows of section 2 of the sketch - the Hard-rules carve-out,
  the "does NOT do" bullet, the handoff-section sentence "no local state outside the repo", the
  Phase 2 bookkeeping list (provenance's half sentence) and disk sentence, the Phase 6 removal
  sentence, the end-of-run ask sentence. No other line.
- `README.md`, `docs/feature-catalog.md`, `docs/farm-contract.md`: the rows of section 4 of the
  sketch. Both self-test lists already omit `farm-guard`; add it with the new name and drop the
  count.
- **Cut to a backlog note:** the planning-skill files (P7 in `threadmill-parallel-planning/SKILL.md`,
  its `references/planning-safe.md`, the regenerated `skills/t-pp/`) - open PR #60 edits them. The
  map already offers an idle planning checkout once no run uses it (decision 0101). The
  orchestrator files the backlog note.

## The gate and its reach

`done_when` names three commands that read these files: the generator's idempotence covers both
mirrors, S90 reads every `SKILL.md` and sees the new canonical, and the aggregate proves the line
was registered. The literal `git for-each-ref refs/wt-rescue/` pins the one doc item that matters
when the tool is gone. Not gated, and said so: whether the skill and the amended sentences read
well. That is review.

## Engineering choices made here

- One canonical name, `threadmill-worktrees`, one alias, `t-w`. No `threadmill-w`: the owner asked
  for `/t-w`.
- No new harness file. Every area's cases run under the one `worktree-map.mjs --selftest`.
- The carve-out names the files - the machine file, the state directory (page, saved inventory,
  saved dry runs) and the archive - and points at `references/worktree-map.md` for locations, so
  a later move of a location does not edit `SKILL.md`.
- The aggregate run is last. The harness line may land any time after inv1; only this
  milestone's own full run must follow every area's last milestone.

## Pitfalls

- **S90 half 1:** the new skill's body must not name the pre-rebrand orchestrator.
- **The generator overwrites hand edits** in alias directories. Edit the canonical, regenerate.
- **Digit runs in harness patterns are `\d+`.** Pin the shape, never a count.
- **After the merge `/t-w` does not exist on the owner's machine** until `./install.sh --claude`
  is run: the skill farm is machine state (`docs/farm-contract.md`). Put that one command in the
  PR body and the final handoff.

## Cut

The uninstall teardown list (backlog ticket). A user guide outside the skill. Opening the browser
from the tool. A third milestone in this area.
