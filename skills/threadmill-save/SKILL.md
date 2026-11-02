---
name: threadmill-save-clear-resume
description: Use to safely shed a bloated context WITHOUT losing the run — the save→/clear→resume move. While the agent still holds full context it writes a complete, resume-ready handoff to the safe in EXACTLY the shape /threadmill-resume consumes (docs/handoffs/<date>-<slug>.md + agents/<id>.json resume.next_step + its checklist section), then hands the operator a paste-block and the OPERATOR types /clear (the free, lossless context wipe — NOT /compact; the agent never runs it), then the SAME agent re-reads its own fresh handoff and continues from next_step. Triggers on "/threadmill-save-clear-resume", "/threadmill-scr", "/threadmill-save", "/threadmill-s", "/t-scr", "/t-save", "/t-s", "/traktor-save", "/traktor-scr", "save and clear", "checkpoint and clear", "I'm running low on context", "context is getting full", "save the run before I clear". Writes only the invoking agent's own safe files; never another agent's.
---

# /threadmill-save-clear-resume — save → /clear → resume (the safe context shed)

A long session bloats. The honest fix is to **drop the context entirely** — but only after the
run is written down somewhere durable, or you have just thrown the work away. This skill is that
move, done safely: **while you still hold full context**, write a complete handoff to the safe in
the exact shape `/threadmill-resume` reads; then **the operator** types `/clear` (you never run it
yourself — it is the operator's command); then you re-read your own fresh handoff and carry on from
where you left off. One agent, no context loss, a fraction of the tokens.

**What this is for today.** With 1M-token windows and auto-compaction, routine context hygiene is
rarely the reason to save. The save's real value is **recovery and handover**: surviving a crash, a
usage-limit stop, a machine restart or an account switch, and handing the run to **another agent**
(another session, another harness, another person's agent) with nothing lost. Run it before any of
those can bite, and whenever you are about to hand off. A bloated context is still a valid reason,
just no longer the main one.

**Harness note** (`[cap:context_clear]`, `threadmill` skill `$THREADMILL_SKILL_ROOT/references/agent-runtime-adapters.md`):
`/clear` is Claude Code's name. Codex's equivalent is `/new`; on a harness with neither, the operator
restarts the session. In every case the operator does it, and the save below is identical.

This is a **hard contract**, not a suggestion. Run the three steps in order. Skipping step 1 and
clearing first is the one unrecoverable mistake — `/clear` is irreversible, so the handoff MUST
land first. (The safe is the run record; on disk it is the record dir — `.safe/` by default — on the
run's **coordination branch**. That model is stated once, in the `threadmill` skill's
`$THREADMILL_SKILL_ROOT/references/safe-protocol.md` → *Where the safe lives*; resolve it, never retype it
(`safe-resolve.mjs --print dir` / `--print branch`). The rename
is done, and a legacy record dir is no longer read: it is a hard error carrying a one-command
migrate hint. The writer bin is `bin/safe-write.mjs`.)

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
All safe writes go through the install-path helper — `node "$THREADMILL_SKILL_ROOT/bin/safe-write.mjs" …`
(never assumed to exist in the project repo; resolve `THREADMILL_SKILL_ROOT` per the `threadmill`
skill's `$THREADMILL_SKILL_ROOT/references/agent-runtime-adapters.md` §1, and write the resolved absolute path into the
handoff). Three writes, exactly the files the resume runbook
reads:

**Pre-write checklist — run this BEFORE writing anything:**

1. **Enumerate every agentId + task-id you currently hold** — list them here; they are unreachable after `/clear`.
2. **Resolve every path you will mention to an ABSOLUTE path** — `git rev-parse --show-toplevel`, then build every path from that; no `../<slug>`, no `~`.
3. **`ls` your scratchpad / `$TMPDIR`** — identify every artifact that lives only in your local temp dir; fold any needed content verbatim into the handoff before clearing.
4. **Dump per-PR review verdicts + open backlog** — what was found, fixed, or deferred; which items are blocking vs non-blocking. A successor who re-reviews wastes a full wave.
5. **Enumerate every deliverable you PROMISED this session** — backlog tickets, coordination notes, startup prompts, decisions, findings. Each one MUST become a **real committed + pushed file**, not a handoff line saying "to do". A promise left as prose is an **incomplete save**, not a nit: `/clear` deletes the only place that promise existed. (Cross-ref `$THREADMILL_SKILL_ROOT/references/handoffs.md` → "Completeness is MANDATORY", Rule 1 — a handoff is REAL, COMMITTED, and PUSHED files.)
6. **Write down the per-CLI + external-access facts a successor needs.** If the handoff may be picked up by a *different* harness (Codex, Antigravity, another CLI), include the **action→tool mapping** — which local tool name performs each action there (`$THREADMILL_SKILL_ROOT/references/handoffs.md` Rule 2). And **flag every source that lives OUTSIDE the repo** (e.g. `~/Downloads` assets, a sibling checkout, a mounted share) as **requiring read access**: a sandboxed successor that cannot read it is blocked before it starts. Both were confirmed real blockers by a cross-model reviewer (2026-07-11).

**Verify before moving to the three writes:** Re-read your handoff as if you have zero memory of this session — could you name every worktree, every PR, the scratchpad, the exact next action, **and is every deliverable you promised a real pushed file rather than a "todo"?** If not, it's not done.

---

1. **The handoff story** — `docs/handoffs/<YYYY-MM-DD>-<slug>.md`, **`## Filesystem context` FIRST,
   `## STATUS` second**, in the canonical shape (`threadmill` skill, `$THREADMILL_SKILL_ROOT/references/handoffs.md`):
   `## Filesystem context`, `## STATUS` (last-updated, phase/wave, Orchestra line, blocked-on,
   **Next step**), `## Work in public` (the five lines below), `## The ask`, `## Task list`,
   `## Decisions made`, `## Notes for a successor`, `## Outbox`, `## Run distillate`. The single most
   important line is **Next step** — write the one concrete action you'd take next, not a vague
   summary. Update the existing handoff if one already exists for this run/slug; do not spawn a second.

   **Work-in-public fields — write these exactly** (`threadmill` skill, `$THREADMILL_SKILL_ROOT/references/work-in-public.md`;
   under their own `## Work in public` heading right after `## STATUS`, never above `## Filesystem context`):

   ```markdown
   - **Work item:** <issue/ticket URL or key | none (<reason>)>
   - **Origin:** <slack:<channel>/<thread_ts> | issue:<url> | pr:<url> | chat (no external origin)>
   - **Stakeholders:** <@handle (role) · @handle (role) | none>
   - **Contract tier:** full | lite
   - **Model plan:** threadmill <m>/<effort> · peasants <m>/<effort> · finisher <m>/<effort> · order <simplify→review | review→simplify>
   ```

   Copy them from the run's existing handoff or `.agent-session.md`; never invent a stakeholder. A
   successor reports to the same origin and pings the same people only because these lines survive.

   **`## Outbox`** — every outward message that could not be posted (no `post_to_chat` connector,
   tracker unreachable, `gh` not authenticated), **already signed**, each with its destination:

   ```markdown
   ## Outbox
   - to: slack:<channel>/<thread_ts> — "<exact message> — <Name>'s Claude"
   ```

   Nothing pending → the section holds the single line `- none`. Never drop a pending message: a
   message that lived only in this context is lost on `/clear`.

   **The handoff MUST OPEN with `## Filesystem context` — no section above it.** This is the one
   ordering `/clear` makes load-bearing: `/clear` resets the shell to the session's *original* cwd,
   which is very often **not** the repo this run works on, and a successor that acts before it
   re-anchors writes real work into the wrong checkout. An anchor placed mid-file is read *after* the
   damage. Copy the block verbatim from `$THREADMILL_SKILL_ROOT/references/handoffs.md` → "Filesystem context — MANDATORY,
   and it comes FIRST" and fill it; its three hard requirements are non-negotiable:
   1. **Repo (ABS) + HEAD + branch** — from `git rev-parse --show-toplevel`. **Absolute only:
      never `~`, never `../`, never "the same repo as before".** A tilde is not an absolute path —
      `/threadmill-resume`'s repo-anchor guard cannot resolve it and degrades to a warning instead of
      catching a real mismatch (observed live, 2026-08-08).
   2. **A hard `cd <ABS_REPO_ROOT>` as the FIRST instruction of `Next step`** — the `Next step:` line
      literally begins with the `cd`, and only then names the action.
   3. **The sibling checkouts that MUST NOT be written** — one absolute path per line.

   **Accumulate the `## Run distillate` section (every scr).** Append this scr's learnings to the
   handoff's `## Run distillate` (three buckets — What broke / How fixed / Not-yet-recorded; format
   per `$THREADMILL_SKILL_ROOT/references/handoffs.md`). It is **clear-safe**: never reset it, only add to it, so it grows
   across the whole run and survives each `/clear`. This is what later ships to the bound Brain
   **once at run end** (it does NOT ship per-scr) — see Step 1's "Run-end Brain ship" note below.

   ```sh
   AGENT_ID=<your-id> node "$THREADMILL_SKILL_ROOT/bin/safe-write.mjs" \
     --stage "docs/handoffs/<date>-<slug>.md" \
     --edit-cmd "<shell that writes the handoff content>" \
     --message "safe(<your-id>): handoff — checkpoint before /clear"
   ```

   **After confirming this write is committed and pushed, emit the full copy-paste resume block.**
   Fill EVERY `<…>` with this run's real values before printing — the block must be self-contained
   so the user (and the post-`/clear` agent) needs zero recall:

   > Saved a durable handoff to the safe:
   > **`<ABS_REPO_ROOT>/docs/handoffs/<YYYY-MM-DD>-<slug>.md`** (committed `<short-sha>`, pushed).
   >
   > To continue losslessly: **copy the block below, type `/clear` yourself, then paste it.**
   > (I do not run `/clear` — that is your command.)
   >
   > ```
   > cd <ABS_REPO_ROOT>
   > /threadmill-resume
   > Resume this run. Repo (ABS): <ABS_REPO_ROOT> (branch <branch>) — `cd` there FIRST, before any
   > other command. I am agent <agent-id> in worktree <ABS_WORKTREE_PATH>. Read the newest handoff
   > docs/handoffs/<YYYY-MM-DD>-<slug>.md FIRST — its `## Filesystem context` is its first section —
   > then agents/<agent-id>.json resume.next_step and my checklist.md section. Next step:
   > cd <ABS_REPO_ROOT> && <one concrete next action — identical to the handoff's "Next step" and
   > resume.next_step>.
   > Open PR(s): <#/url/state or "none">. Scratchpad folded into the handoff: <yes/no>.
   > Outbox: <N pending — surface them to the operator first | none>.
   > Resume from next_step; do not re-plan, do not re-review what the handoff records as done.
   > ```

   **The paste-block's FIRST line is the hard `cd <ABS_REPO_ROOT>`** — an absolute path, never `~`,
   never relative. The block is pasted into a *freshly cleared* session whose cwd is the session's
   original one, not this run's repo; anything before the `cd` runs in the wrong checkout. The same
   `cd` opens the `Next step:` clause inside the block, so re-anchoring survives even if the first
   line is eaten by a paste.

   The resume context inline in that block must AGREE with the handoff's **Next step** and the
   `agents/<id>.json` `resume.next_step` (all three say the same concrete action, and all three open
   with the same `cd <ABS_REPO_ROOT>`). If this is a single-agent run you are your own orchestrator —
   fill `<agent-id>` / `<ABS_WORKTREE_PATH>` with your own. Then, and only then — **and only after
   Step 1.5's audit exits 0** — the move is: the operator copies → types `/clear` → pastes.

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
   AGENT_ID=<your-id> node "$THREADMILL_SKILL_ROOT/bin/safe-write.mjs" --beacon \
     --message "safe(<your-id>): resume.next_step before /clear"
   ```

   - Set `resume.next_step` to the same concrete next action as the handoff's **Next step** — the
     two must agree. **`resume.next_step` STARTS with the hard `cd <ABS_REPO_ROOT>`**, exactly like
     the handoff's `Next step:` line and the paste-block above: `cd /abs/path/to/repo && <action>`.
     A `next_step` that names an action without re-anchoring is the same defect as a buried
     `## Filesystem context` — it is read by an agent that may be sitting in the wrong checkout.
     **Git is truth, `resume` is a hint:** the resume runbook treats commits newer
     than `resume.updated` as making `next_step` stale, so commit your in-flight work (or note it
     in the handoff) *before* you clear, and stamp `resume.updated` here.

3. **Your checklist section** — tick what is done and leave the next box unchecked in your own
   section of `.safe/checklist.md`, via the same
   `--stage`/`--edit-cmd` helper. The resume brief prints your checklist section verbatim, so an
   unchecked next box is a second, redundant pointer at the next step.

## Verify before clearing (the completeness gate — hard)

**Do NOT print "type `/clear`" until ALL FIVE hold.** This is the gate, not a checklist to feel good
about; `$THREADMILL_SKILL_ROOT/references/handoffs.md` Rule 3 states the same gate on the standard's side, and the two must
never diverge.

1. **`git status --porcelain` is empty.** An untracked deliverable — a brief, a note, a decision
   file — vanishes on `/clear`. That is a completeness failure, not a nit.
2. **Everything is committed — and PUSHED wherever pushing applies** (`$THREADMILL_SKILL_ROOT/references/handoffs.md`
   Rule 3 item 2: the `safe.push` mirror is on, or a single-agent feature branch whose
   `workflow.push` policy pushes). Where it applies, check against the EXPLICIT remote ref, not
   `@{u}`: `git rev-parse HEAD` must equal `git rev-parse <remote>/<branch>`:

   ```sh
   git fetch <remote> <branch> --quiet
   [ "$(git rev-parse HEAD)" = "$(git rev-parse <remote>/<branch>)" ] || echo "NOT PUSHED — STOP"
   ```

   **Do not rely on `git rev-list @{u}..HEAD` alone.** With no upstream configured, `@{u}` errors,
   the command prints nothing, and empty output reads as a **FALSE PASS**. Real trap, hit 2026-07-11:
   `git push gh <branch>` succeeded but never set upstream, so the `@{u}` check silently lied.
   Local-only commits are invisible to a successor on another machine or account — **push is
   mandatory, not just commit** (`$THREADMILL_SKILL_ROOT/references/handoffs.md` Rule 1). Safe writes are mirrored for you
   by the safe-write helper **only when the `safe.push` mirror is ON**; with it off (the default)
   the record never leaves this machine and the local commit IS the durable save — so this gate has
   nothing to check on the record's own branch (`threadmill` skill, `$THREADMILL_SKILL_ROOT/references/safe-protocol.md` →
   *Where the safe lives*). A solo-run handoff on a feature branch you push explicitly, then confirm
   `HEAD == <remote>/<branch>` **by sha**.
3. **Every promised deliverable is a real pushed file** (pre-write item 5). Grep the handoff for
   `TODO` / `to do` / `szkielet` / `_Fill from` / `<placeholder>` / `_(…)_`; **any promise still
   living in prose = not done**.
4. **`scr-audit.mjs` exits 0** — Step 1.5 below. The machine check behind this prose: it refuses the
   save when the fields are not actually filled.
5. **The beacon epoch fence did not reject your write.** If `--beacon` reports a rejection you are
   not the live holder of this id — stop and resolve that first. A failed save means there is
   nothing safe to clear back into.

**Any fail → STOP, fix, re-verify from the top.** A failed or partial save means there is nothing
safe to clear back into. "Cannot persist completely" → **do not clear, escalate** — never a softer
fallback, never a "good enough" location.

## Step 1.5 — the machine check (`scr-audit.mjs`): "type /clear" only after exit 0

Points 1-3 and 5 above are things an agent must *remember* to do. Point 4 is the one that does not
depend on memory, and it is why this step exists: completeness moves from **"the agent remembered"**
to **"the tool refused."** Run it after Step 1's three writes are committed and pushed, and before
anything prints the `/clear` instruction:

```sh
AGENT_ID=<your-id> node "$THREADMILL_SKILL_ROOT/bin/scr-audit.mjs"
```

(Canonical invocation path — decision 0901. Inside a live Threadmill run the symlink farm still
resolves to the main checkout until promote, so invoke the **run-worktree real path** instead:
`node <ABS_REPO_ROOT>/skills/threadmill/bin/scr-audit.mjs` — §11.4.)

**Exit codes — the gate reads only these:**

| exit | meaning | what you do |
|---|---|---|
| `0` | pass (including heuristic findings bypassed via `--force --reason`, each logged) | print "type `/clear`" — and only now |
| `1` | **structural FAIL** — the resume contract itself is broken; `/clear` would lose the run | **STOP. Fix. Re-run.** Not bypassable by anything |
| `2` | heuristic findings, not bypassed | fix them, or bypass deliberately (below) and re-run |
| `3` | usage / environment error (e.g. `--force` without `--reason`, no safe dir resolvable) | fix the invocation |

**The severity split is LOCKED (confer consensus `a600899`) — do not soften it in either direction:**

- **structural — NEVER bypassable, no flag rescues it.** The handoff exists, has a concrete
  `Next step:` line and a non-empty `## Filesystem context` section; `agents/<id>.json`
  `resume.next_step` is non-empty and concrete; your `checklist.md` section exists and is non-empty.
  `--force` on a structural finding is *ignored*, exit stays `1`, and **nothing is logged** — a
  refused bypass is not a bypass.
- **heuristic — bypassable ONLY with `--force --reason "<why the bypass is safe>"`.** Skeleton
  markers (`_Fill from` / `TODO` / `_(…)_` / `<placeholder>`) in the handoff or in safe `*.md` files
  touched this session; ephemeral-only content (scratchpad / `$TMPDIR` / off-git beats) holding
  recent files the handoff never mentions. `--force` **requires** `--reason` — without it the bin
  exits `3` and treats it as a usage error, never as a silent bypass.

**Every bypassed finding appends exactly ONE JSON line to `<safe>/scr-audit.jsonl`** — one log for
the whole safe, not one per file. The bypass is therefore *auditable, not invisible*: a reviewer can
read what was waved through and why. Bypass only when each finding is genuinely safe, and write a
`--reason` a stranger could evaluate.

Useful flags: `--handoff <path>` to audit a specific handoff instead of the newest,
`--since <hours>` to widen or narrow the "touched this session" window (default 24), `--json` for a
machine-readable report on stdout.

**Where Step 1.5 sits:** between the "Verify before clearing" gate above and the plan-mode guard's
hard invariant below. **No path through this skill reaches `/clear` without audit exit 0.**

## Plan-mode guard (check BEFORE Step 1's writes)

`/t-save` **always runs** — plan mode does not disable it; it changes only ONE thing: in plan mode
you cannot write to the safe yet (`safe-write.mjs --stage` is blocked), and a handoff stranded in
`~/.claude/plans/` is **not** durable — `/threadmill-resume` will never find it, so a plan-file
"handoff" does not satisfy this contract.

So in plan mode, do this and only this:

1. **Ask the user for permission to EXIT plan mode** — state plainly that the save→`/clear`→resume
   move needs a durable `.safe/` handoff and that the plan file cannot serve as one.
2. **On yes:** exit plan mode, then run Step 1's writes normally, clear the five-point gate, get
   Step 1.5's audit to exit 0, and only THEN continue to Step 2.
3. **On no / cannot exit:** **STOP. Do NOT print the `/clear` instruction.** There is no durable handoff, so there is
   nothing safe to clear back into. Escalate to the user and wait — never degrade to writing the
   plan file and never clear "anyway."

**Hard invariant (the one rule this skill exists to enforce):** no path through this skill reaches
`/clear` without a `.safe/` handoff that is confirmed committed **and pushed** **and cleared by
`scr-audit.mjs` with exit 0** (Step 1.5). "Cannot persist permanently" → **do not clear, escalate** —
never a softer fallback, never a "good enough" location. This subsumes the five-point "Verify before
clearing" gate and Step 1.5: those are the gate, and plan mode is just the case where the gate is
closed until you exit plan mode.

## Step 2 — the operator types /clear

**Entry condition: Step 1.5 exited 0.** If it did not, you are not here — go back and fix.

Print the paste-block (Step 1) and **stop**. **The operator** types `/clear` and pastes the block;
you never run `/clear` yourself, and you never ask a tool to run it for you. The context is then
gone, for free. Nothing of value was in it that you did not just write to the safe. (Do not run
`/compact` — see "Why /clear, not /compact" above.) On a harness without `/clear` the operator uses
its equivalent (`/new` in Codex) or restarts the session; the paste-block is the same.

## Step 3 — resume (same agent, fresh context)

The same agent now re-reads its **own** fresh handoff from the safe and continues. This is exactly
what `/threadmill-resume` does when invoked inside a Peasant worktree — so the cleanest move is to
**run `/threadmill-resume` right after `/clear`**: it detects the worktree (`.agent-session.md`
`agent-id`), runs the merged Phase 0 boot ritual (`threadmill` skill, `$THREADMILL_SKILL_ROOT/references/safe-protocol.md`)
— fetch, load `agents/<id>.json` `resume.next_step` + your checklist section + `git log`, salvage
any dirty worktree, re-validate locks, triage the inbox — and continues from `resume.next_step`.
Read the newest `docs/handoffs/<date>-<slug>.md` first for the story, then `next_step` for the
action. **Resume, never re-plan:** a run with a handoff is never re-planned.

## Symmetry check (the contract that makes /clear safe)

`/threadmill-scr` writes exactly what `/threadmill-resume` reads — same files, both sides:

| What | `/threadmill-scr` writes (step) | `/threadmill-resume` reads |
|---|---|---|
| The anchor | `docs/handoffs/<date>-<slug>.md` — `## Filesystem context`, FIRST section (1) | `- **Repo (ABS):**` — the repo-anchor guard, before the branch guard |
| The story | `docs/handoffs/<date>-<slug>.md` — STATUS + Next step (1) | newest `docs/handoffs/*.md`, FIRST |
| The action | `agents/<id>.json` `resume.next_step` (+ `resume.*`, opening with `cd <ABS_REPO_ROOT>`) (2) | `resume.next_step` / `resume.*` |
| The boxes | `.safe/checklist.md` your section (3) | your `checklist.md` section |
| Work in public | `- **Work item:**` / `- **Origin:**` / `- **Stakeholders:**` / `- **Contract tier:**` / `- **Model plan:**` under `## Work in public` (1) | the same five lines — carried into its brief |
| Pending messages | `## Outbox` — signed, with destination, or `- none` (1) | `## Outbox` — surfaced to the operator FIRST when non-empty |
| Who/where | unchanged `.agent-session.md`; `git log` on your branch | `.agent-session.md`, `git log` |

If a field exists on the read side and `/threadmill-scr` did not write it, the resume falls back to
re-deriving from `git log` (git is truth) — but the point of this skill is that it never has to:
write all of them and the restart is genuinely zero-loss.

## Run-end Brain ship (gated, run-finish-only — NOT per scr)

The `## Run distillate` you accumulate on every scr (Step 1) is shipped to the bound Brain **once,
at run end** — never per scr. This is the self-improvement loop: a run's learnings (What broke / How
fixed / Not-yet-recorded) become durable team knowledge. It is **gated on a Brain being bound** and
is **not a hard dependency** — a `solo` run ships nothing and finishes exactly as before:

- Read the once-asked choice: `node "$THREADMILL_SKILL_ROOT/bin/field-config.mjs" --get brain.choice 2>/dev/null`
  — `solo` or absent (exit 3) → **skip silently** (no Brain bound); `<name>` → proceed.
- **Ask once, default yes** (`This run's learnings — ship to <name> as a capture PR? [Y/n]`); on yes,
  open a `source: other` / `hint: automation_learnings` capture into the Brain's `_inbox/` (never a
  direct dimension write), body = the distillate verbatim. Threadmill **opens** the PR; a human lands it.
- This fires inside the **run-end ritual** (`threadmill` skill `$THREADMILL_SKILL_ROOT/references/safe-protocol.md`), not
  here on each scr. Full mechanism (gate / ask / capture shape / invariants):
  `references/distillate-to-brain.md`.

## What this skill does NOT do

- Never runs `/compact` — the whole design is `/clear` + a hand-written safe handoff instead.
- Never runs `/clear` itself — the operator types it, after the agent prints the paste-block.
- Never clears before the save is written, verified pushed, and cleared by `scr-audit.mjs` (exit 0,
  Step 1.5) — that order is the only thing keeping the move safe.
- Never bypasses a structural audit finding. `--force --reason` exists for heuristic findings only,
  and every use of it is logged to `<safe>/scr-audit.jsonl`.
- Never edits another agent's files — only your own handoff (solo run), your `agents/<id>.json`,
  and your `checklist.md` section. In a multi-agent run, the run handoff is the orchestrator's;
  ask via a thread, don't write it.
- Never launches a successor agent — the **same** agent resumes. Reviving a *different*, fallen
  agent is `/threadmill-resume`'s job.
- Duplicates no protocol mechanics — the handoff shape lives in `$THREADMILL_SKILL_ROOT/references/handoffs.md`, the boot
  ritual and the safe write helper in `$THREADMILL_SKILL_ROOT/references/safe-protocol.md`.
