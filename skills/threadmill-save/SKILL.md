---
name: threadmill-save-clear-resume
description: Use to safely shed a bloated context WITHOUT losing the run — the save→/clear→resume move. While the agent still holds full context it writes a complete, resume-ready handoff to the safe in EXACTLY the shape /threadmill-resume consumes (docs/handoffs/<date>-<slug>.md + agents/<id>.json resume.next_step + its checklist section), then runs /clear (the free, lossless context wipe — NOT /compact), then the SAME agent re-reads its own fresh handoff and continues from next_step. Triggers on "/threadmill-save-clear-resume", "/threadmill-scr", "/threadmill-save", "/threadmill-s", "/t-scr", "/t-save", "/t-s", "/traktor-save", "/traktor-scr", "save and clear", "checkpoint and clear", "I'm running low on context", "context is getting full", "save the run before I clear". Writes only the invoking agent's own safe files; never another agent's.
---

# /threadmill-save-clear-resume — save → /clear → resume (the safe context shed)

A long session bloats. The honest fix is to **drop the context entirely** — but only after the
run is written down somewhere durable, or you have just thrown the work away. This skill is that
move, done safely: **while you still hold full context**, write a complete handoff to the safe in
the exact shape `/threadmill-resume` reads; then `/clear`; then re-read your own fresh handoff and
carry on from where you left off. One agent, no context loss, a fraction of the tokens.

This is a **hard contract**, not a suggestion. Run the three steps in order. Skipping step 1 and
clearing first is the one unrecoverable mistake — `/clear` is irreversible, so the handoff MUST
land first. (The safe is the run record; on disk it is `.safe/` on the default branch, with a
legacy `.ledger/` fallback — the rename is done, `.ledger/` is kept as a backup. The writer shim
is `bin/ledger-write.mjs` — leave that bin name as-is.)

## Why /clear, not /compact

`/compact` asks the model to summarize the conversation into fewer tokens. That summary **costs
tokens to produce, is lossy** (it drops exactly the detail you didn't think to flag), and leaves
you trusting a machine paraphrase of your own work.

`/clear` zeroes the context for free — no summarization pass, nothing to pay for. It is only safe
because **step 1 has already written a better summary than `/compact` ever could**: a hand-made,
resume-ready handoff in the safe, authored while you still remembered everything, in the precise
shape the resume runbook knows how to consume. The safe handoff **replaces** the model summary, so
the restart is cheap *and* lossless. That is the whole trick: you are not compacting context, you
are externalizing it to the same durable record a successor would read, then reloading only the
part you need.

## Step 1 — save (while you STILL hold full context)

Write everything `/threadmill-resume` will look for, so the next start needs **zero re-analysis**.
All safe writes go through the install-path helper — `node ~/.claude/skills/traktor/bin/ledger-write.mjs …`
(never assumed to exist in the project repo). Three writes, exactly the files the resume runbook
reads:

**Pre-write checklist — run this BEFORE writing anything:**

1. **Enumerate every agentId + task-id you currently hold** — list them here; they are unreachable after `/clear`.
2. **Resolve every path you will mention to an ABSOLUTE path** — `git rev-parse --show-toplevel`, then build every path from that; no `../<slug>`, no `~`.
3. **`ls` your scratchpad / `$TMPDIR`** — identify every artifact that lives only in your local temp dir; fold any needed content verbatim into the handoff before clearing.
4. **Dump per-PR review verdicts + open backlog** — what was found, fixed, or deferred; which items are blocking vs non-blocking. A successor who re-reviews wastes a full wave.

**Verify before moving to the three writes:** Re-read your handoff as if you have zero memory of this session — could you name every worktree, every PR, the scratchpad, and the exact next action? If not, it's not done.

---

1. **The handoff story** — `docs/handoffs/<YYYY-MM-DD>-<slug>.md`, STATUS-first, in the canonical
   shape (`threadmill` skill, `references/handoffs.md`): `## STATUS` (last-updated, phase/wave,
   Orchestra line, blocked-on, **Next step**), `## The ask`, `## Task list`, `## Decisions made`,
   `## Notes for a successor`. The single most important line is **Next step** — write the one
   concrete action you'd take next, not a vague summary. Update the existing handoff if one already
   exists for this run/slug; do not spawn a second.

   ```sh
   AGENT_ID=<your-id> node ~/.claude/skills/traktor/bin/ledger-write.mjs \
     --stage "docs/handoffs/<date>-<slug>.md" \
     --edit-cmd "<shell that writes the handoff content>" \
     --message "ledger(<your-id>): handoff — checkpoint before /clear"
   ```

   **After confirming this write is committed and pushed, tell the user:**

   > "Saved a detailed handoff to the safe (`docs/handoffs/<file>`). Now type `/clear`, then paste
   > `/threadmill-resume` to continue losslessly from where we stopped."

   Give the user the literal commands to copy-paste: `/clear` first, then `/threadmill-resume`.

   - **Multi-agent run:** in a true multi-agent run the run handoff is the threadmill orchestrator's
     single document; a Peasant does NOT fork a second run handoff. A Peasant shedding context
     records its own state in step 2 + step 3 below (its `resume` block and checklist section —
     that is what *its* resume reads), and asks the orchestrator (via a thread) to fold anything a
     successor needs into the run handoff. **Single-agent run (single-member safe):** you are your
     own orchestrator — you write the handoff, on your branch, exactly as above.

2. **Your resume block** — fold your local `.agent-resume.local.json` into `agents/<id>.json` so
   `resume.next_step` (and the rest of `resume.*`: `updated`, `assumptions`, `pr`,
   `milestone_eta`, `locks_held`) is current. This is the compact state every resume loads.

   ```sh
   AGENT_ID=<your-id> node ~/.claude/skills/traktor/bin/ledger-write.mjs --beacon \
     --message "ledger(<your-id>): resume.next_step before /clear"
   ```

   - Set `resume.next_step` to the same concrete next action as the handoff's **Next step** — the
     two must agree. **Git is truth, `resume` is a hint:** the resume runbook treats commits newer
     than `resume.updated` as making `next_step` stale, so commit your in-flight work (or note it
     in the handoff) *before* you clear, and stamp `resume.updated` here.

3. **Your checklist section** — tick what is done and leave the next box unchecked in your own
   section of `.safe/checklist.md` (fallback: `.ledger/checklist.md`), via the same
   `--stage`/`--edit-cmd` helper. The resume brief prints your checklist section verbatim, so an
   unchecked next box is a second, redundant pointer at the next step.

**Verify before clearing.** Confirm the three writes pushed (the helper commits + pushes through
the safe write-lock). If `--beacon` reports the epoch fence rejected your write, you are not the
live holder of this id — stop and resolve that first; do NOT `/clear`. A failed save means there
is nothing safe to clear back into.

## Plan-mode guard (check BEFORE Step 1's writes)

If you are in **plan mode**, the only file you can write is the plan file — `ledger-write.mjs --stage`
to the safe will fail or be blocked. The save→`/clear`→resume contract REQUIRES a durable handoff in
the safe; a handoff stranded in `~/.claude/plans/` is **not** durable and `/threadmill-resume` will not
find it. So in plan mode: do NOT `/clear`. Either (a) exit plan mode first, then run this skill, or
(b) tell the user plainly: "I'm in plan mode — the handoff can only go to the plan file, which is not
the durable safe; clearing now would risk the run." Only proceed to Step 2 once the Step-1 writes are
confirmed committed+pushed to the safe (the existing "Verify before clearing" check).

## Step 2 — /clear

Run `/clear`. The context is gone, for free. Nothing of value was in it that you did not just
write to the safe. (Do not run `/compact` — see "Why /clear, not /compact" above.)

## Step 3 — resume (same agent, fresh context)

The same agent now re-reads its **own** fresh handoff from the safe and continues. This is exactly
what `/threadmill-resume` does when invoked inside a Peasant worktree — so the cleanest move is to
**run `/threadmill-resume` right after `/clear`**: it detects the worktree (`.agent-session.md`
`agent-id`), runs the merged Phase 0 boot ritual (`threadmill` skill, `references/ledger-protocol.md`)
— fetch, load `agents/<id>.json` `resume.next_step` + your checklist section + `git log`, salvage
any dirty worktree, re-validate locks, triage the inbox — and continues from `resume.next_step`.
Read the newest `docs/handoffs/<date>-<slug>.md` first for the story, then `next_step` for the
action. **Resume, never re-plan:** a run with a handoff is never re-planned.

## Symmetry check (the contract that makes /clear safe)

`/threadmill-scr` writes exactly what `/threadmill-resume` reads — same files, both sides:

| What | `/threadmill-scr` writes (step) | `/threadmill-resume` reads |
|---|---|---|
| The story | `docs/handoffs/<date>-<slug>.md` — STATUS + Next step (1) | newest `docs/handoffs/*.md`, FIRST |
| The action | `agents/<id>.json` `resume.next_step` (+ `resume.*`) (2) | `resume.next_step` / `resume.*` |
| The boxes | `.safe/checklist.md` your section (3) | your `checklist.md` section |
| Who/where | unchanged `.agent-session.md`; `git log` on your branch | `.agent-session.md`, `git log` |

If a field exists on the read side and `/threadmill-scr` did not write it, the resume falls back to
re-deriving from `git log` (git is truth) — but the point of this skill is that it never has to:
write all four and the restart is genuinely zero-loss.

## What this skill does NOT do

- Never runs `/compact` — the whole design is `/clear` + a hand-written safe handoff instead.
- Never clears before the save is written and verified pushed — that order is the only thing
  keeping the move safe.
- Never edits another agent's files — only your own handoff (solo run), your `agents/<id>.json`,
  and your `checklist.md` section. In a multi-agent run, the run handoff is the orchestrator's;
  ask via a thread, don't write it.
- Never launches a successor agent — the **same** agent resumes. Reviving a *different*, fallen
  agent is `/threadmill-resume`'s job.
- Duplicates no protocol mechanics — the handoff shape lives in `references/handoffs.md`, the boot
  ritual and the safe write helper in `references/ledger-protocol.md`.
