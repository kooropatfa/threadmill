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

## Provenance / cross-refs
- Familyhub session handoff (fully worked example of this standard applied):
  `interesin/familyhub` → `docs/handoffs/2026-07-11-safety-fixes-and-big-block.md` (branch
  `laser-foundation`), which itself passed an adversarial completeness review (11 gaps fixed).
- Related engine work already in flight: PR #21 (bootstrap SAFE_WORKTREE), PR #22 (t-scr audit),
  PR #24 (peasant must commit); run `repair/comprehensive` areas A/F/G.
- Brain capture of the same principle: `kooropatfa/muzg-knowledge` PR #16.
