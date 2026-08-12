# Absorption note — PRs #25/#26 → run `comprehensive-repair` (spec §12)

**Written by:** ra0 (`absorb-pr25-pr26-completeness`), run `comprehensive-repair`.
**Status:** absorption record. PRs #25 (`docs/handoff-completeness-standard`, tip `cfd8456`) and
#26 (`fix/tscr-completeness-impl`, tip `3f127ea`) are absorbed into this run per spec
`docs/superpowers/specs/2026-07-10-comprehensive-repair.md` §12. Both PRs' merge-base with the run
branch is `e0289c7`.

## What was landed here, and what deliberately was NOT

Landed verbatim (byte-identical to the PR tips, via `git show`, commit `518f32d`):

- `docs/proposals/2026-07-11-handoff-completeness-and-escalation.md` ← `git show pr/25:docs/proposals/2026-07-11-handoff-completeness-and-escalation.md`
- `docs/proposals/2026-07-11-tscr-completeness-impl.md` ← `git show pr/26:docs/proposals/2026-07-11-tscr-completeness-impl.md`

Deliberately NOT landed by ra0 (regardless of merge cleanliness — owns discipline plus the PRs' own
"merging agent distills/unifies; do not fork; do not drop detail" instruction):

- pr/25's hunks in `skills/threadmill/references/handoffs.md` (+78 lines: the two normative
  sections) — **ra1's file.** ra1 reads them as distillation input via
  `git show pr/25:skills/threadmill/references/handoffs.md`.
- pr/26's hunks in `skills/threadmill-save/SKILL.md` (pre-write items 5–6, tightened verify line,
  5-point hard gate) — **ra4's file.** ra4 reads them via
  `git show pr/26:skills/threadmill-save/SKILL.md`.

At integration time, close #25/#26 on GitHub with an "absorbed in comprehensive-repair" comment
(like #22). Out of ra0's scope; recorded here so it is not dropped.

## Rule → carrier mapping (§12.1–§12.5), with the zero-drop detail inventory

Each rule below names its carrying milestone and enumerates every detail the carrier must land in
the normative file. Nothing in this inventory may be dropped at distillation; where pr/25's or
pr/26's later commits go BEYOND the spec's one-line summary, the stronger PR form is listed and
wins.

### §12.1 Completeness is MANDATORY → **ra1** (`skills/threadmill/references/handoffs.md`)

Source: pr/25 handoffs.md section "Completeness is MANDATORY — the foundation (not a suggestion)",
Rules 1–2 (field-fill half). Must carry:

- Framing: a handoff is worthless in proportion to what it silently omits; incompleteness at
  handover is the one failure the subsystem exists to prevent; rules are enforced, not aspirational.
- **Rule 1** — a handoff is REAL, COMMITTED, and **PUSHED** files, always. No deliverable may exist
  as "TODO after clear", skeleton, placeholder, or instruction-to-be-executed-later. Backlog
  tickets, coordination notes, startup prompts, decisions, findings — each is a file, committed AND
  pushed, before any `/clear`. A local commit is not durable: a successor on another
  machine/account/worktree reads only the remote. Promise ⇒ file on the remote before clearing, or
  the save is not finished. (Write-side of the `/threadmill-save` contract; Rule 3's audit enforces.)
- **Rule 2 (field-fill)** — every field FILLED, verbatim; nothing captured only in context survives
  by luck. Re-read as a stranger; each field concrete, not a stub:
  - `## Filesystem context`: every path ABSOLUTE (`git rev-parse --show-toplevel`, build from it);
    no `<placeholder>`, no `../`, no `~`, no empty field.
  - `## Dispatched agents`: every row carries **worktree abs-path → branch → PR** (agentId/task-id
    are unreachable after `/clear`; worktree→branch→PR is the durable identity).
  - `## Ephemeral state folded in`: every scratchpad/`$TMPDIR`/off-git artifact listed with
    "recoverable elsewhere: yes/no"; if no, content pasted verbatim into the handoff.

### §12.2 Dual-level detail + per-CLI mapping → **ra1** (`skills/threadmill/references/handoffs.md`)

Source: pr/25 handoffs.md, Rule 2's remaining three bullets (the last strengthened by pr/25 tip
commit `cfd8456`, which goes beyond the spec's §12.2 summary — carry the full form). Must carry:

- **Dual-level detail** — write for the dumbest reader who might pick it up: top level complete and
  precise for a capable agent; under any step whose exact command/string/line a simpler agent could
  get wrong, add sub-bullets (`↳ DETAIL:` convention) giving the exact path, command, or literal.
  Recommended architecture: a strong agent picks up the handoff, verifies, and (for large work)
  splits into cheaper peasants — never hand parallel-planning or migrations to the weakest model.
- **Per-CLI adaptation** — a handoff for more than one harness (Claude/Codex/Antigravity/any
  Threadmill- or Brain-integrated agent) carries an action→tool mapping; task content never
  changes, only tool names. Antigravity specifics: no `Skill` tool — loads a skill via `view_file`
  on SKILL.md; edits via `write_to_file`/`replace_file_content`; subagents via `invoke_subagent`.
- **Verify the mapping with the target CLI itself; never guess** (from `cfd8456`): a cross-model
  check (2026-07-11) caught that Codex has NO `run_command`/"edit tools" but
  `exec_command`/`apply_patch`/`view_image`/`update_plan`/`rg` — a guessed table would have misled
  the picker-upper. When possible, ask the foreign CLI to dry-run the first task from the handoff
  and report what blocks IT specifically; fold the answer back in.
- **Ingestion method per model** (from `cfd8456`): the reader's own stated method beats a guess.
  Confirmed for Antigravity (agy self-stated, 2026-07-11): read the WHOLE handoff in one
  `view_file` (~800 lines/call — a ~300-line handoff is one shot, full context before acting);
  execute ONE task block at a time and verify before moving on (do NOT parallelize `↳ DETAIL`
  sub-bullets); treat `- [ ]` checkboxes as state; for long workflows create a markdown artifact to
  track plan/progress; treat each `↳ DETAIL` as a verifiable acceptance criterion. This is why the
  standard mandates STATUS-first + numbered checkbox task blocks + verifiable sub-bullets — the
  shape a real foreign model asked for.

### §12.3 Hard 5-point verify-before-clear gate → **ra4** (`skills/threadmill-save/SKILL.md`)

Source: pr/26 SKILL.md "Verify before clearing (the completeness gate — hard)" (tip `3f127ea`
strengthens point 2 beyond the spec's `git rev-list @{u}..HEAD` formulation — carry the stronger
form). Do NOT print "type /clear" until ALL of:

1. `git status --porcelain` empty — an untracked deliverable (a brief, a note) vanishes on
   `/clear`; a completeness failure, not a nit.
2. Branch NOT ahead of its remote — everything PUSHED — **checked against the EXPLICIT remote ref,
   not `@{u}`**: `git rev-parse HEAD` must equal `git rev-parse <remote>/<branch>`. Do not rely on
   `git rev-list @{u}..HEAD` alone: with no upstream configured, `@{u}` errors to empty and reads
   as a FALSE PASS (real trap hit 2026-07-11: `git push gh <branch>` succeeded but never set
   upstream, so the `@{u}` check silently lied). Local-only commits are invisible to a successor on
   another machine/account; push is mandatory, not just commit (handoffs.md Rule 1). For safe
   writes the safe-write helper pushes; for a solo-run handoff on a feature branch, push the branch
   explicitly, then confirm `HEAD == <remote>/<branch>` by sha. (pr/26 says "the
   `ledger-write.mjs` helper" — legacy name; ra4 renders it as the safe-write helper per the run's
   naming directive, semantics unchanged.)
3. Every promised deliverable is a real pushed file (pre-write item 5) — grep the handoff for
   "TODO"/"szkielet"/"to do"/skeleton markers; any promise still in prose = not done.
4. `scr-audit.mjs` exits 0 if present (the machine check that fields are filled and no placeholders
   remain — ra3's bin, seeded by #22).
5. Beacon epoch fence not rejected (you are the live holder of this id).

Any fail → STOP, fix, re-verify. A failed/partial save means there is nothing safe to clear back
into. "Cannot persist completely" → do not clear, escalate — never a softer fallback.

Cross-consistency: pr/25's handoffs.md Rule 3 states the same gate on the standard side ("don't
print 'type /clear' until: git status clean, branch not ahead of remote, completeness audit passes
— no skeleton markers `_Fill from`/`TODO`/`_(…)_`, every Rule-2 field non-empty and
placeholder-free; machine-checkable via scr-audit.mjs — completeness moves from 'the agent
remembered' to 'the tool refused'"). ra1 carries that Rule-3 text in handoffs.md; ra4 carries the
operational gate in the runbook; the two must reference each other, not diverge.

### §12.4 Pre-write checklist additions → **ra4** (`skills/threadmill-save/SKILL.md`)

Source: pr/26 SKILL.md pre-write checklist items 5–6 + the tightened verify line. Must carry:

- **Item 5** — enumerate every deliverable PROMISED this session (backlog tickets, coordination
  notes, startup prompts, decisions, findings); each MUST become a real committed+pushed file, NOT
  a handoff line saying "to do"; a promise left as prose is an incomplete save (cross-ref
  handoffs.md "Completeness is MANDATORY" Rule 1).
- **Item 6** — per-CLI + external-access facts a successor needs: if the handoff may be picked up
  by another harness (Codex/Antigravity/other), include the action→tool mapping (handoffs.md
  Rule 2); flag any source OUTSIDE the repo (e.g. `~/Downloads` assets) as requiring read-access —
  a sandboxed successor that can't read it is blocked. (Verified real 2026-07-11: a cross-model
  reviewer flagged both as concrete blockers.)
- **Tightened verify line** ("Verify before moving to the three writes"): re-read with zero memory
  — every worktree, PR, scratchpad, exact next action, AND every promised deliverable a real pushed
  file (not a "todo").

### §12.5 STOP-and-document escalation obligation → **ra1** (`skills/threadmill/references/handoffs.md`), cross-ref **rc4**/§9

Source: pr/25 handoffs.md section "Obligation to escalate suspicions (STOP-and-document)". Must
carry:

- Trigger inventory (an OBLIGATION, not an option, for orchestrator, peasant, resumer, or
  reviewer): a tool that silently no-ops, a record contradicting the code, a base-branch mismatch,
  an inherited/leaked safe, a `/t-scr` that looks like it dropped context, a lint/parser that
  "passes" obviously-broken input, any "oho, something is off here".
- The four duties: (1) **STOP** the risky action (no clear, no pushing over it, no proceeding as if
  fine); (2) **document the cause** with completeness-level precision — what was observed, exact
  file/line/command, reproduction, why it looks wrong; vague "seemed broken" violates the rule as
  much as silence; (3) **open the most detailed possible PR** to the repo owning the defect —
  `kooropatfa/threadmill` (engine/mechanism) or `kooropatfa/brain` (Brain engine/knowledge
  pipeline); no fix-in-place-and-move-on — the fix lands reviewable, through a human; (4) **tell
  the human plainly** — not buried in a commit message.
- Duplication is fine — the merging agent distills and unifies overlapping reports; over-reporting
  a real defect is correct behavior; under-reporting is the failure; err on the side of too much
  detail.
- **Alignment thread to area C:** §12.5 overlaps rc4's durable-capture contract (spec §9.1 →
  `skills/threadmill/SKILL.md`). The handoffs.md section (ra1, area A) and the SKILL.md contract
  (rc4, area C) must cross-reference each other and keep wording aligned — same obligation, two
  surfaces (handoff-time vs. always-on reflex).
- Worked example (stays verbatim in the landed #25 proposal, provenance only — not a new carry):
  the proposal's "escalation rule IN ACTION" documents the `confer.mjs` silent-no-op defect with
  repro/impact/fix direction. The code fix is **rd0**'s milestone (spec §11 Fix D); nothing for
  ra1/ra4 to distill from that section beyond what §11 already scopes.

### ra3 (`scr-audit.mjs`) — mapping CONFIRMED, no new dependency

pr/25 proposal §C (audit extension of #22) lists the machine checks: FAIL on
placeholder/`../`/`~`/empty in `## Filesystem context`; FAIL on Dispatched-agents rows missing
worktree-abs-path/branch; FAIL on ephemeral "recoverable: no" without inlined content; FAIL on
non-empty `git status --porcelain`; FAIL on unpushed commits; WARN+ack on scratchpad content with
no committed distillate; hard gate — no "type /clear" until exit 0. All of this is already inside
ra3's scope via #22 (its own milestone); ra3 gains NO depends_on ra0 — this note merely confirms
the mapping. One cross-pollination detail ra3 should honor from pr/26 `3f127ea`: implement the
unpushed-commits check against the explicit remote ref (`HEAD` vs `<remote>/<branch>`), not `@{u}`
alone — the no-upstream false-PASS trap applies to the audit bin exactly as it does to the gate.

### §12.6 / §12.7 — no milestone carrier (recorded so nothing is silently dropped)

- **§12.6** (this run's own `/t-scr` follows §12, incl. pushing `repair/comprehensive` to the gh
  remote before `/clear`, superseding §10.5's "no remote push" for the handoff gate) — run
  discipline for the orchestrator, not a file change; no ra-carrier.
- **§12.7** (muzg-knowledge PR #16 Brain capture) — provenance only; Brain PRs are human-merged; NO
  repo action in this run.

## Dependency consequence (already reflected in planning)

ra1 and ra4 depend on ra0 (this milestone): their distillation inputs are the landed proposal docs
plus `git show pr/25:skills/threadmill/references/handoffs.md` and
`git show pr/26:skills/threadmill-save/SKILL.md`. ra3 has no ra0 dependency (above).
