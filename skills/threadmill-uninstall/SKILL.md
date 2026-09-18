---
name: threadmill-uninstall
description: Reverse Threadmill's self-install — remove the THREADMILL-META meta-instruction block (and any decline sentinel) from the user's global ~/.claude/CLAUDE.md and from the current project's .claude/CLAUDE.md, then print the symlink-teardown commands that fully remove the skills. Triggers on "/threadmill-uninstall", "uninstall threadmill", "remove the threadmill instruction", "turn threadmill off", or the Polish "odinstaluj threadmilla". Idempotent and read-back-verified; never deletes anything else. Speaks in the user's language.
---

# /threadmill-uninstall — take Threadmill's meta-instruction back out

Reverses what the `threadmill` skill's "Self-install" puts in. Two parts: the **meta-instruction**
(text Threadmill manages in CLAUDE.md files — this skill removes it) and the **skills themselves**
(symlinks the user created — this skill prints the exact teardown commands for the user to run,
because removing files the user installed is a filesystem action they own).

**All messages in the user's language** (PL when they write Polish). The user asked; respect it.

## The pass

1. **Confirm intent, briefly.** One line in the user's language, e.g. (PL) *"No dobra — odpinam się. Na pewno? Mogę zostawić samą mechanikę, a wyłączyć tylko wymuszanie."* / (EN) *"Alright. Sure? I can keep the skills and only drop the forced instruction."* If the
   user only wants to stop the *forcing* (not remove the skills), do steps 2–3 and skip step 4.

2. **Remove the meta-instruction from the GLOBAL CLAUDE.md.** Idempotent, via the same tested helper
   that installed it:
   ```sh
   node ~/.claude/skills/threadmill/bin/claude-md.mjs --uninstall ~/.claude/CLAUDE.md
   ```
   This strips the managed fenced block — canonical **or** pre-rebrand, and either fence left orphaned
   by a half-finished hand edit — **and** any `declined-by-user` sentinel of either vintage. Apart from
   the file's blank-line **edges** — leading blank lines go, a run of two or more blank lines collapses
   to one, trailing whitespace becomes exactly one final newline — it leaves the user's own text alone,
   with **one known exception: the unpaired-fence case in the edge cases below. Read it before running
   this on a file you have not looked at.** So install→uninstall is byte-for-byte for a file already in
   that shape and **not** for one that is not — don't promise the user an exact round trip. Already
   gone → it prints `nothing to remove` and exits 0.

3. **Remove it from the CURRENT PROJECT's CLAUDE.md**, if one exists:
   ```sh
   node ~/.claude/skills/threadmill/bin/claude-md.mjs --uninstall "$(git rev-parse --show-toplevel)/.claude/CLAUDE.md"
   ```
   Same idempotent removal. If the project file ends up effectively empty, leave it; do not delete a
   file the user may want. In a git repo, stage `.claude/CLAUDE.md` by name and commit the removal
   like any other edit (don't `git add -A`); mention the commit. **Other projects** keep their own
   block until `/threadmill-uninstall` is run there too — say so (this skill only sees the current
   repo + the global file).

4. **Print the skill teardown for the user to run.** Removing the symlinks is the user's call —
   print the commands, don't run them silently:
   ```sh
   rm ~/.claude/skills/threadmill ~/.claude/skills/threadmill-resume ~/.claude/skills/threadmill-report \
      ~/.claude/skills/threadmill-parallel-planning ~/.claude/skills/threadmill-confer \
      ~/.claude/skills/threadmill-uninstall
   ```
   Note that this is the symlink-install layout from the repo `README.md`; if the user installed a
   subset, only those symlinks exist. The source repo is untouched — re-symlink any time to reinstall.

5. **Read back + confirm.** Re-run `claude-md.mjs --check` on both files (expect exit 3 / `ABSENT`)
   and report what was removed, in the user's language.

## Edge cases

- **Block already absent / never installed** → say so plainly; nothing to undo. Still offer the
  symlink teardown if the user wants the skills gone too.
- **`bin/claude-md.mjs` missing** (skills already partly removed) → this is the one case with no tool
  to run. **Prefer re-symlinking the `threadmill` skill and re-running this**; offer the hand edit only
  if they'd rather not. The meta-block is plain Markdown fenced by `<!-- THREADMILL-META v1 … -->` /
  `<!-- /THREADMILL-META -->`, and the edit is **both fence lines and every `>` line between them, in
  one go** — deleting one fence and stopping leaves an orphan that `--check` still reads as `PRESENT`.
  If that already happened, re-symlink and run `--uninstall`: it does remove a lone fence, but the
  quoted prose is left as the plain Markdown it now is (where an orphan's prose ends is unknowable), so
  say that the `>` lines still need deleting by hand.
- **A block from a pre-rebrand install** (its stem is the old orchestrator name, not `THREADMILL-META`)
  → **step 2 already removed it — there is nothing to tell the user to do by hand.** `claude-md.mjs`
  reads the pre-rebrand stem as well as the canonical one, so `--uninstall` strips that block, and a
  pre-rebrand `declined-by-user` sentinel with it; the step-5 read-back then reports `ABSENT` / exit 3
  like any other. Report it as removed, in the user's language. (The detection was retired for a month
  on an inventory of a single machine — this skill ships to others, where its loss left the old block
  behind and let a re-install append a second one beside it. It is back as a one-way migration read:
  the old stem is *read* so the block can be removed or replaced, and is never written.)
- **An UNPAIRED fence sitting above another block** — **check for this before step 2.** The shape is a
  hand edit that removed one fence line and stopped, followed by a re-install that added a block below
  it. `claude-md.mjs` pairs that orphaned opener with the **next block's closing fence** and deletes
  everything in between, the user's own paragraphs included — printing `uninstalled` and exiting 0
  while it does, so nothing in the output warns you. Reproduced on a fixture; it is a `claude-md.mjs`
  defect, routed to the run rather than patched here (this skill owns no bin). **Until it is fixed:**
  `grep -c 'THREADMILL-META\|/THREADMILL-META' <file>` — if the openers and closers don't pair up, copy
  the file aside first, or have the user delete the stray fence line, and only then run step 2.
- **Mid-run safe present** (`.safe/` with live agents) → uninstalling the *instruction* doesn't
  touch a running safe; warn that removing the skill symlinks would strip the `bin/` tools the run
  depends on, and suggest finishing or `/threadmill-resume`-ing the run first.
- **Never delete** anything beyond the fenced block + sentinel; never `git add -A`; never remove the
  source repo. Symlink removal is printed, not executed.

## Cite, don't re-derive

The marker shape, the install behavior, and the home-write exception are defined in the `threadmill`
skill's "Self-install" section and `references/safe-protocol.md` (Phase 0, step 1a). This skill
only reverses them via `bin/claude-md.mjs --uninstall`; it duplicates no mechanics.
