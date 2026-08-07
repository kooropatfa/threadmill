# Proposal: handoff completeness is mandatory + obligation to escalate suspicions

**Status:** proposal (human merges). Origin: real familyhub session 2026-07-11 where the user
(Marek) repeatedly and emphatically demanded that handovers never be sloppy or incomplete, and that
`/t-scr` persist *everything* as real pushed files — plus a new standing obligation for any agent to
STOP-and-document when it smells a defect.

> Note for the merging agent: this proposal may overlap with PR #22 (t-scr completeness audit) and
> the `comprehensive-repair` run (area A scr-save: ra1-handoff-fscontext-template, ra3-scr-audit-bin).
> That is intentional — the user asked me to be *over*-thorough and let you distill/unify duplicates.
> Do not treat overlap as a reason to drop detail.

## Problem
1. `/t-scr` and handoffs relied on the agent MANUALLY deciding what to save. No machine gate before
   the irreversible `/clear`. Real failures observed: a confer record committed as an empty skeleton;
   a brief left untracked (would vanish on `/clear`); deliverables left as "TODO after clear" instead
   of real files; local commits never pushed (invisible to a successor on another machine/account).
2. No standard for handoff DETAIL LEVEL — a handoff written for a capable model is unexecutable by a
   simpler one; a multi-CLI pickup (Claude/Codex/Antigravity) had no tool-mapping guidance.
3. No obligation for an agent that NOTICES a defect (silent no-op, contradictory record, leaked safe,
   base mismatch, lossy /t-scr) to stop, document precisely, and file a PR — problems got swallowed.

## Fix (what this PR changes)

### A. `skills/threadmill/references/handoffs.md` — two new sections (the normative standard)
- **"Completeness is MANDATORY — the foundation"** with three enforced rules:
  - Rule 1: a handoff is REAL, COMMITTED, and PUSHED files. No TODO/skeleton/instruction deliverables.
    Push required (not just commit) — successor reads the remote.
  - Rule 2: every field FILLED verbatim (Filesystem context = ABS paths; Dispatched agents =
    worktree→branch→PR; ephemeral = recoverable yes/no + verbatim if no). Dual-level detail
    (`↳ DETAIL:` sub-bullets for the dumbest possible picker-upper). Per-CLI action→tool mapping.
    Recommended architecture: strong agent picks up + verifies + splits into cheaper peasants.
  - Rule 3: verify-before-clear gate — clean `git status`, branch not ahead of remote, completeness
    audit passes; don't print "type /clear" until then.
- **"Obligation to escalate suspicions (STOP-and-document)"** — any agent hitting something wrong/
  surprising/suspicious MUST: (1) STOP the risky action; (2) document the cause with completeness-
  level precision (file/line/command/repro); (3) open the most detailed possible PR to
  `kooropatfa/threadmill` (engine) or `kooropatfa/brain` (Brain); (4) tell the human plainly.
  Duplication is fine — the merging agent unifies; under-reporting is the failure.

### B. `skills/threadmill-save/SKILL.md` — Step 1 tightened
- Pre-write checklist gains: "enumerate every promised deliverable — each MUST be a real pushed file
  before /clear, not a handoff line saying 'to do'."
- "Verify before clearing" gains: (a) `git status` clean; (b) `git push` done, branch not ahead of
  `@{u}`; (c) `scr-audit.mjs` exit 0. The resume block is reaffirmed as MANDATORY and self-contained.

### C. `bin/scr-audit.mjs` (proposal / extension of PR #22) — additional machine checks
Beyond PR #22's skeleton-marker grep: FAIL on placeholder/`../`/`~`/empty in `## Filesystem context`;
FAIL on Dispatched-agents rows missing worktree-abs-path/branch; FAIL on ephemeral "recoverable: no"
without inlined content; FAIL on non-empty `git status --porcelain`; FAIL on unpushed commits
(`git rev-list @{u}..HEAD` non-empty); WARN+ack on scratchpad content with no committed distillate.
Hard gate: no "type /clear" until exit 0.

## Boundary
Agent AUTHORS the handoff + deliverables; the audit only VERIFIES. Human merges. Resume side
unchanged. This is the write-side + gate; PR #22 is the seed of the audit bin — unify, don't fork.

## The escalation rule IN ACTION — a live defect found while writing this PR

Applying rule "Obligation to escalate suspicions" to itself: while trying to run `/threadmill-confer`
(to cross-model-review the familyhub handoff with codex + agy), I hit a defect and am documenting it
here per the rule rather than swallowing it.

**Defect: `confer.mjs` is a silent no-op — exit 0, zero output, zero side effects, on EVERY mode.**
- Repro (verified 2026-07-11, node v25.8.0, `~/.claude/skills/traktor/bin/confer.mjs`):
  - `confer.mjs --open <id> --subject <p> --participants claude,codex --repo-root <abs>` → exit 0,
    prints nothing, creates NO `<beats>/confer/<id>.md` / `.jsonl`.
  - `confer.mjs --status <existing-id> --json` (on a real prior confer `2026-07-10-1330-two-rooms-calendar`
    whose files exist on disk) → exit 0, empty stdout+stderr.
  - `confer.mjs --list-models --cli codex --json` and `--emit-schema` → exit 0, empty.
  - Shebang `#!/usr/bin/env node` is fine; the file is 42 KB and present. The main/entrypoint simply
    does not run (or throws and is swallowed). Foreign CLIs themselves are healthy: `codex`
    (`/Users/m/.superset/bin/codex`) and `agy` (`/Users/m/.local/bin/agy`) both run directly and
    `~/.codex/models_cache.json` + `agy models` return real models. So ONLY the orchestrator is dead.
- **Impact:** `/threadmill-confer` (and any confer-driven review, incl. the P1.5 confer-first gate in
  `/threadmill-parallel-planning`) is currently unusable — it "succeeds" silently while doing nothing,
  which is the worst failure mode (looks green, is dead).
- **Likely already tracked:** `repair/comprehensive` spec §11 "Fix D — confer.mjs entrypoint guard
  silently no-ops via symlink farm" (commit 6fbfe56) describes exactly this class — the entrypoint
  guard (probably an `import.meta.url === process.argv[1]` check) fails when the bin is invoked
  through the skills symlink farm, so `main()` never fires. Per the escalation rule I report it
  anyway (over-reporting a real defect is correct; the merging agent unifies with §11 Fix D).
- **Suggested fix direction (for whoever lands §11 Fix D):** make the entrypoint guard robust to
  symlink invocation (resolve `realpath` on both sides, or drop the guard and always run main for a
  bin that has no library use), AND make a no-op impossible to mistake for success — if no mode flag
  matched, exit non-zero with a usage error to stderr (silent exit 0 is itself a bug).

## `/threadmill-save-clear-resume` follow-up (from the cross-model review)
This PR's sibling deliverable: after the codex+agy review of the familyhub handoff, a SECOND PR to
this repo carries the concrete `/threadmill-save-clear-resume` (`/t-scr`) edits that make the command
enforce everything above (persist+push-all, fill-every-field, dual-level, per-CLI, escalation). Its
exact `skills/threadmill-save/SKILL.md` + `bin/scr-audit.mjs` diffs are informed by what the two
foreign models said would block THEM from continuing a handoff — so the audit checks the real gaps,
not guessed ones. (Filed separately so the standard-doc PR and the command-impl PR review cleanly.)

## Provenance / cross-refs
- Familyhub session handoff (fully worked example of this standard applied):
  `interesin/familyhub` → `docs/handoffs/2026-07-11-safety-fixes-and-big-block.md` (branch
  `laser-foundation`), which itself passed an adversarial completeness review (11 gaps fixed).
- Related engine work already in flight: PR #21 (bootstrap SAFE_WORKTREE), PR #22 (t-scr audit),
  PR #24 (peasant must commit); run `repair/comprehensive` areas A/F/G.
- Brain capture of the same principle: `kooropatfa/muzg-knowledge` PR #16.
