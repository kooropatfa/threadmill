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

2. **Remove the meta-instruction from the GLOBAL CLAUDE.md.** Copy the file aside first — one cheap
   command before mutating a file the user owns, and what step 5 compares against:
   ```sh
   cp ~/.claude/CLAUDE.md{,.pre-uninstall}
   node ~/.claude/skills/threadmill/bin/claude-md.mjs --uninstall ~/.claude/CLAUDE.md
   ```
   Strips the managed block — canonical **or** pre-rebrand — and any `declined-by-user` sentinel of
   either vintage. It rewrites none of the user's own words, but it does normalize the file's
   blank-line edges (`threadmill` SKILL.md → *Self-install*), so **don't promise an exact round trip**.
   Already gone → prints `nothing to remove`, exits 0.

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

5. **Read back + confirm.** Re-run `claude-md.mjs --check` on both files (expect exit 3 / `ABSENT`),
   then `diff -B ~/.claude/CLAUDE.md{.pre-uninstall,}` and read it. Every removed line must be one of
   exactly four things: **blank**, a **fence** line, a **`declined-by-user` sentinel**, or a **`>` line**
   — those four are all the tool ever writes, plus the blank-line normalization step 2 describes.
   **Any other removed line is the user's, and that is data loss — restore from the copy and stop.**
   Judge lines by that list, never by "it sat between two fences": the failure this catches put the
   user's own paragraph between an opening and a closing fence. Then report what was removed, in the
   user's language, and delete the `.pre-uninstall` copy.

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
  → step 2 already removed it, its `declined-by-user` sentinel included, and step 5 reports `ABSENT`
  like any other. Nothing for the user to do by hand — report it as removed. The old stem is *read* so
  such a block can be removed or replaced, and is never written back (`threadmill` SKILL.md →
  *Self-install*).
- **An UNPAIRED fence** (a hand edit deleted one fence line and stopped) → handled: `--uninstall`
  removes the lone fence, and an orphan opener is no longer paired with the **next** block's closing
  fence, so a second block and the user's prose between them both survive. The orphan's quoted `>`
  lines stay, as the plain Markdown they now are — where an orphan's prose ends is unknowable — so
  tell the user those lines still need deleting by hand.
- **Mid-run safe present** (`.safe/` with live agents) → uninstalling the *instruction* doesn't
  touch a running safe; warn that removing the skill symlinks would strip the `bin/` tools the run
  depends on, and suggest finishing or `/threadmill-resume`-ing the run first.
- **Never delete** anything beyond the fenced block + sentinel; never `git add -A`; never remove the
  source repo. Symlink removal is printed, not executed.

## Cite, don't re-derive

The marker shape, the install behavior, and the home-write exception are defined in the `threadmill`
skill's "Self-install" section and `references/safe-protocol.md` (Phase 0, step 1a). This skill
only reverses them via `bin/claude-md.mjs --uninstall`; it duplicates no mechanics.
