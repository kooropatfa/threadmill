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
5. **Enumerate every deliverable you PROMISED this session** — backlog tickets, coordination notes, startup prompts, decisions, findings. Each MUST become a real file (committed + pushed), NOT a handoff line saying "to do". A promise left as prose is an incomplete save (see `references/handoffs.md` → "Completeness is MANDATORY", Rule 1).
6. **Per-CLI + external-access facts a successor needs** — if the handoff may be picked up by another harness (Codex/Antigravity/other), include the action→tool mapping (`references/handoffs.md` Rule 2), and flag any source that lives OUTSIDE the repo (e.g. `~/Downloads` assets) as requiring read-access — a sandboxed successor that can't read it is blocked. (Verified real 2026-07-11: a cross-model reviewer flagged both as concrete blockers.)

**Verify before moving to the three writes:** Re-read your handoff as if you have zero memory of this session — could you name every worktree, every PR, the scratchpad, the exact next action, AND is every promised deliverable a real pushed file (not a "todo")? If not, it's not done.

---

1. **The handoff story** — `docs/handoffs/<YYYY-MM-DD>-<slug>.md`, STATUS-first, in the canonical
   shape (`threadmill` skill, `references/handoffs.md`): `## STATUS` (last-updated, phase/wave,
   Orchestra line, blocked-on, **Next step**), `## The ask`, `## Task list`, `## Decisions made`,
   `## Notes for a successor`, `## Run distillate`. The single most important line is **Next step** —
   write the one concrete action you'd take next, not a vague summary. Update the existing handoff if
   one already exists for this run/slug; do not spawn a second.

   **Accumulate the `## Run distillate` section (every scr).** Append this scr's learnings to the
   handoff's `## Run distillate` (three buckets — What broke / How fixed / Not-yet-recorded; format
   per `references/handoffs.md`). It is **clear-safe**: never reset it, only add to it, so it grows
   across the whole run and survives each `/clear`. This is what later ships to the bound Brain
   **once at run end** (it does NOT ship per-scr) — see Step 1's "Run-end Brain ship" note below.

   ```sh
   AGENT_ID=<your-id> node ~/.claude/skills/traktor/bin/ledger-write.mjs \
     --stage "docs/handoffs/<date>-<slug>.md" \
     --edit-cmd "<shell that writes the handoff content>" \
     --message "ledger(<your-id>): handoff — checkpoint before /clear"
   ```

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

**Verify before clearing (the completeness gate — hard).** Do NOT print "type /clear" until ALL of:
1. **`git status --porcelain` is empty** — nothing uncommitted or untracked from this run. An
   untracked deliverable (a brief, a note) vanishes on `/clear`; a completeness failure, not a nit.
2. **Branch is NOT ahead of its remote** — everything PUSHED. **Check against the EXPLICIT remote
   ref, not `@{u}`:** `git rev-parse HEAD` must equal `git rev-parse <remote>/<branch>` (e.g.
   `gh/laser-foundation`). Do NOT rely on `git rev-list @{u}..HEAD` alone — if no upstream is
   configured, `@{u}` errors to empty and reads as a FALSE PASS (a real trap hit 2026-07-11: push
   succeeded via `git push gh <branch>` but never set upstream, so the `@{u}` check silently lied).
   A local-only commit is invisible to a successor on another machine/account; push is mandatory,
   not just commit (`references/handoffs.md` Rule 1). For safe writes the `ledger-write.mjs` helper
   pushes; for a solo-run handoff on a feature branch, `git push gh <branch>` yourself, then confirm
   `HEAD == <remote>/<branch>` by sha.
3. **Every promised deliverable is a real pushed file** (pre-write checklist item 5) — grep the
   handoff for "TODO"/"szkielet"/"to do"/skeleton markers; any promise still in prose = not done.
4. If `bin/scr-audit.mjs` exists (PR #22 / this PR's proposal), it exits 0 — the machine check that
   fields are filled and no placeholders remain.
5. `--beacon` epoch fence not rejected (you are the live holder of this id).

If ANY fails: STOP, fix it, re-verify. A failed/partial save means there is nothing safe to clear
back into. "Cannot persist completely" → do not clear, escalate (never a softer fallback).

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

## Run-end Brain ship (gated, run-finish-only — NOT per scr)

The `## Run distillate` you accumulate on every scr (Step 1) is shipped to the bound Brain **once,
at run end** — never per scr. This is the self-improvement loop: a run's learnings (What broke / How
fixed / Not-yet-recorded) become durable team knowledge. It is **gated on a Brain being bound** and
is **not a hard dependency** — a `solo` run ships nothing and finishes exactly as before:

- Read the once-asked choice: `node ~/.claude/skills/traktor/bin/field-config.mjs --get brain.choice 2>/dev/null`
  — `solo` or absent (exit 3) → **skip silently** (no Brain bound); `<name>` → proceed.
- **Ask once, default yes** (`This run's learnings — ship to <name> as a capture PR? [Y/n]`); on yes,
  open a `source: other` / `hint: automation_learnings` capture into the Brain's `_inbox/` (never a
  direct dimension write), body = the distillate verbatim. Threadmill **opens** the PR; a human lands it.
- This fires inside the **run-end ritual** (`threadmill` skill `references/ledger-protocol.md`), not
  here on each scr. Full mechanism (gate / ask / capture shape / invariants):
  `references/distillate-to-brain.md`.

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
