# B1 artifacts — plan-mode guard replacement + copy-paste resume block

Pre-drafted EXACT text for milestone **m-sf1** (`skills/threadmill-save/SKILL.md`). Apply verbatim,
adjusting only path/line drift. Both pieces are written to drop into the file's current structure
(verified against `skills/threadmill-save/SKILL.md` at planning time).

---

## Artifact 1 — Plan-mode guard (REPLACES the current SKILL.md:104-112 block)

### Current text (the broken two-option guard to be DELETED)

```md
## Plan-mode guard (check BEFORE Step 1's writes)

If you are in **plan mode**, the only file you can write is the plan file — `ledger-write.mjs --stage`
to the safe will fail or be blocked. The save→`/clear`→resume contract REQUIRES a durable handoff in
the safe; a handoff stranded in `~/.claude/plans/` is **not** durable and `/threadmill-resume` will not
find it. So in plan mode: do NOT `/clear`. Either (a) exit plan mode first, then run this skill, or
(b) tell the user plainly: "I'm in plan mode — the handoff can only go to the plan file, which is not
the durable safe; clearing now would risk the run." Only proceed to Step 2 once the Step-1 writes are
confirmed committed+pushed to the safe (the existing "Verify before clearing" check).
```

### Replacement text (paste in place — single rule, no false "plan file is fine" option)

```md
## Plan-mode guard (check BEFORE Step 1's writes)

`/t-save` **always runs** — plan mode does not disable it; it changes only ONE thing: in plan mode
you cannot write to the safe yet (`ledger-write.mjs --stage` is blocked), and a handoff stranded in
`~/.claude/plans/` is **not** durable — `/threadmill-resume` will never find it, so a plan-file
"handoff" does not satisfy this contract.

So in plan mode, do this and only this:

1. **Ask the user for permission to EXIT plan mode** — state plainly that the save→`/clear`→resume
   move needs a durable `.safe/` handoff and that the plan file cannot serve as one.
2. **On yes:** exit plan mode, then run Step 1's writes normally, verify committed (and pushed),
   and only THEN continue to Step 2.
3. **On no / cannot exit:** **STOP. Do NOT `/clear`.** There is no durable handoff, so there is
   nothing safe to clear back into. Escalate to the user and wait — never degrade to writing the
   plan file and never clear "anyway."

**Hard invariant (the one rule this skill exists to enforce):** no path through this skill reaches
`/clear` without a `.safe/` handoff that is confirmed committed (and pushed). "Cannot persist
permanently" → **do not clear, escalate** — never a softer fallback, never a "good enough" location.
This subsumes the "Verify before clearing" check at the end of Step 1: that verification is the gate,
and plan mode is just the case where the gate is closed until you exit plan mode.
```

### Notes for the executor
- This removes the false option (b) ("the handoff can only go to the plan file") that implied a
  plan-file handoff is an acceptable degraded outcome — it is not.
- The phrase "exit plan mode" maps to the harness's ExitPlanMode flow; the skill asks the user, it
  does not silently flip modes.
- Keep the cross-reference to Step 1's "Verify before clearing" intact (the invariant restates it).

---

## Artifact 2 — Copy-paste resume block (Step 3 final output / Step 1 user-facing message)

`/t-save`'s last user-facing output must be a SELF-CONTAINED block the user can copy, `/clear`, and
paste — not a vague "now resume." It replaces / upgrades the current Step-1 user message at
`skills/threadmill-save/SKILL.md:66-71`:

### Current text (SKILL.md:66-71 — the minimal message to be UPGRADED)

```md
   **After confirming this write is committed and pushed, tell the user:**

   > "Saved a detailed handoff to the safe (`docs/handoffs/<file>`). Now type `/clear`, then paste
   > `/threadmill-resume` to continue losslessly from where we stopped."

   Give the user the literal commands to copy-paste: `/clear` first, then `/threadmill-resume`.
```

### Replacement text (emit the FULL copy-paste block, filled with this run's real values)

```md
   **After confirming this write is committed and pushed, emit the full copy-paste resume block.**
   Fill EVERY `<…>` with this run's real values before printing — the block must be self-contained
   so the user (and the post-`/clear` agent) needs zero recall:

   > Saved a durable handoff to the safe:
   > **`<ABS_REPO_ROOT>/docs/handoffs/<YYYY-MM-DD>-<slug>.md`** (committed `<short-sha>`, pushed).
   >
   > To continue losslessly: **copy the line below, type `/clear`, then paste it.**
   >
   > ```
   > /threadmill-resume
   > Resume this run. Repo: <ABS_REPO_ROOT> (branch <branch>). I am agent <agent-id> in worktree
   > <ABS_WORKTREE_PATH>. Read the newest handoff docs/handoffs/<YYYY-MM-DD>-<slug>.md FIRST, then
   > agents/<agent-id>.json resume.next_step and my checklist.md section. Next step:
   > <one concrete next action — identical to the handoff's "Next step" and resume.next_step>.
   > Open PR(s): <#/url/state or "none">. Scratchpad folded into the handoff: <yes/no>.
   > Resume from next_step; do not re-plan, do not re-review what the handoff records as done.
   > ```

   The resume context inline in that block must AGREE with the handoff's **Next step** and the
   `agents/<id>.json` `resume.next_step` (all three say the same concrete action). If this is a
   single-agent run you are your own orchestrator — fill `<agent-id>` / `<ABS_WORKTREE_PATH>` with
   your own. Then, and only then, the move is: copy → `/clear` → paste.
```

### Notes for the executor
- All paths ABSOLUTE (the pre-write checklist item 2 already resolves them) — no `~`, no `../<slug>`.
- The `<one concrete next action>` is the same string the handoff's **Next step** and
  `resume.next_step` carry; the symmetry table (SKILL.md:130-143) is the contract this preserves.
- `/threadmill-resume` already detects the worktree from `.agent-session.md`; the inline context is a
  belt-and-suspenders pointer so a resume works even if that file is unreadable.
