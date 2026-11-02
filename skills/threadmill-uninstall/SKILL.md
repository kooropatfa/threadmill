---
name: threadmill-uninstall
description: Reverse Threadmill's self-install — remove the THREADMILL-META meta-instruction block (and a legacy TRAKTOR-META block, and any decline sentinel) from the user's global ~/.claude/CLAUDE.md and from the current project's .claude/CLAUDE.md, then print the symlink-teardown commands that fully remove the skills. Triggers on "/threadmill-uninstall", "/traktor-uninstall", "uninstall threadmill", "uninstall traktor", "remove the threadmill instruction", "remove the traktor instruction", "turn threadmill off", "turn traktor off", or the Polish "odinstaluj threadmilla", "odinstaluj traktora", "wyłącz traktora", "usuń instrukcję traktora". Idempotent and read-back-verified; never deletes anything else. Speaks in the user's language.
---

# /threadmill-uninstall — take Threadmill's meta-instruction back out

Reverses what the `threadmill` skill's "Self-install" puts in. Two parts: the **meta-instruction**
(text Threadmill manages in CLAUDE.md files — this skill removes it) and the **skills themselves**
(symlinks the user created — this skill prints the exact teardown commands for the user to run,
because removing files the user installed is a filesystem action they own).

**All messages in the user's language** (PL when they write Polish). The user asked; respect it.

Resolve `THREADMILL_SKILL_ROOT` first (the `threadmill` skill's `$THREADMILL_SKILL_ROOT/references/agent-runtime-adapters.md`
§1). The meta-instruction exists only where `[cap:instruction_file_install]` applies — Claude Code's
`CLAUDE.md` files. On Codex, OpenCode or another host nothing was ever written there: skip steps 2–3
and say so.

## The pass

1. **Confirm intent, briefly.** One line in the user's language, e.g. (PL) *"No dobra — odpinam się. Na pewno? Mogę zostawić samą mechanikę, a wyłączyć tylko wymuszanie."* / (EN) *"Alright. Sure? I can keep the skills and only drop the forced instruction."* If the
   user only wants to stop the *forcing* (not remove the skills), do steps 2–3 and skip step 4.

2. **Remove the meta-instruction from the GLOBAL CLAUDE.md.** Idempotent, via the same tested helper
   that installed it:
   ```sh
   node "$THREADMILL_SKILL_ROOT/bin/claude-md.mjs" --uninstall ~/.claude/CLAUDE.md
   ```
   This strips the `THREADMILL-META` fenced block (and the legacy `TRAKTOR-META` block from a
   pre-rebrand install — both stems are detected) **and** any `declined-by-user` sentinel, leaving the
   rest of the file byte-for-byte intact (install→uninstall round-trips exactly). Already gone → it
   prints `nothing to remove` and exits 0.

3. **Remove it from the CURRENT PROJECT's CLAUDE.md**, if one exists:
   ```sh
   node "$THREADMILL_SKILL_ROOT/bin/claude-md.mjs" --uninstall "$(git rev-parse --show-toplevel)/.claude/CLAUDE.md"
   ```
   Same idempotent removal. If the project file ends up effectively empty, leave it; do not delete a
   file the user may want. In a git repo, stage `.claude/CLAUDE.md` by name and commit the removal
   like any other edit (don't `git add -A`); mention the commit. **Other projects** keep their own
   block until `/threadmill-uninstall` is run there too — say so (this skill only sees the current
   repo + the global file).

4. **Print the skill teardown for the user to run.** Removing the symlinks is the user's call —
   print the commands, don't run them silently:
   ```sh
   # the skills dir ./install.sh linked into: ~/.claude/skills (--claude),
   # ${CODEX_HOME:-~/.codex}/skills (--codex), ~/.config/opencode/skills (--opencode), or a --target
   SKILLS_DIR=~/.claude/skills
   SRC=$(cd -P "$THREADMILL_SKILL_ROOT" && cd ../.. && pwd)   # the Threadmill checkout
   for d in "$SRC"/skills/*/; do
     n=$(basename "$d"); [ -L "$SKILLS_DIR/$n" ] && echo rm "$SKILLS_DIR/$n"
   done
   ```
   It only **prints** an `rm` per symlink that exists — every skill the installer links, the short
   aliases included (`t-*`, `threadmill-c`, `threadmill-r`, `threadmill-save`). Repeat with each
   skills dir the user installed into. The source repo is untouched — re-run `./install.sh` any time
   to reinstall.

5. **Read back + confirm.** Re-run `claude-md.mjs --check` on both files (expect exit 3 / `ABSENT`)
   and report what was removed, in the user's language.

## Edge cases

- **Block already absent / never installed** → say so plainly; nothing to undo. Still offer the
  symlink teardown if the user wants the skills gone too.
- **`bin/claude-md.mjs` missing** (skills already partly removed) → the meta-block is plain Markdown
  fenced by `<!-- THREADMILL-META v1 … -->` / `<!-- /THREADMILL-META -->` (or the legacy
  `<!-- TRAKTOR-META v1 … -->` / `<!-- /TRAKTOR-META -->` from a pre-rebrand install); tell the user they can delete
  those lines by hand, or re-symlink the `threadmill` skill first and re-run this.
- **Mid-run safe present** (`.safe/` with live agents) → uninstalling the *instruction* doesn't
  touch a running safe; warn that removing the skill symlinks would strip the `bin/` tools the run
  depends on, and suggest finishing or `/threadmill-resume`-ing the run first.
- **Never delete** anything beyond the fenced block + sentinel; never `git add -A`; never remove the
  source repo. Symlink removal is printed, not executed.

## Cite, don't re-derive

The marker shape, the install behavior, and the home-write exception are defined in the `threadmill`
skill's "Self-install" section and `$THREADMILL_SKILL_ROOT/references/safe-protocol.md` (Phase 0, step 1a). This skill
only reverses them via `bin/claude-md.mjs --uninstall`; it duplicates no mechanics.
