# Handoff — comprehensive-repair run (planning P4 COMPLETE + PRs #25/#26 absorbed; next = P5 batch review)

## Filesystem context (READ FIRST — /clear may drop you in the wrong cwd)
- **Repo worktree (ABS):** `/Users/m/projects/threadmill-worktrees/comprehensive-repair` —
  `cd` here before ANY command. Branch `repair/comprehensive` (base gh/main @ e0289c7), PUSHED to gh.
  - ↳ DETAIL: verify with `git rev-parse --show-toplevel` == that path AND
    `git rev-parse --abbrev-ref HEAD` == `repair/comprehensive`; mismatch → print the cd and STOP.
- **Main checkout:** `/Users/m/projects/threadmill` is on `main` — the panel runs FROM there;
  never plan/build there.
- **Do NOT write these siblings:** `/Users/m/projects/threadmill-worktrees/f1-*…f10-*` (old runs),
  `/Users/m/.superset/worktrees/threadmill/*` (other sessions' checkouts), any `.ledger.bak/`.
- **Session shell resets to a superset worktree after /clear** — always hard-`cd` first (this
  handoff format is spec §1.1+§12 dogfooded).

## STATUS
- Last updated: 2026-07-11 by planner (scr checkpoint per §12 — after PR #25/#26 absorption)
- Phase: pp **P4 COMPLETE** (all 6 areas persisted; 25 milestone drafts; 17 decisions) →
  **next = P5 batch review** (13 to-confirm) → P6 synthesis → P7 bootstrap → execution (Regime 3)
- Orchestra: planner (single-agent planning orchestrator). NO agents/planner.json and NO
  checklist.md yet — they are CREATED BY BOOTSTRAP at P7; until then THIS handoff is the resume
  state (precedent: confer-plan-panel run).
- Branch: `repair/comprehensive` @ see git log; record `.safe/` (plain `--no-verify` commits +
  trailers; §12.6: branch pushed to gh for handoff durability; full safe.push lands via rb4/rf1)
- Blocked on: user answers in P5 (13 decisions — the batch is prepared below).
- **Next step:** run P5 — AskUserQuestion batch over the 13 to-confirm decisions (list + recs
  below), patch answers into `.safe/planning/decisions/*.md` (status/chosen/confirmed_by/at),
  then P6 synthesis into `.safe/planning/milestones/` (synthesis worklist below), finisher
  (/simplify → /code-review), P7 `node skills/threadmill/bin/bootstrap-agents.mjs
  /Users/m/projects/threadmill-worktrees/comprehensive-repair/.safe/planning/milestones`
  (invoke bins via REAL worktree path — §11 workaround), then execution.

## The ask (original, unchanged)
Comprehensive repair per anchor spec `docs/superpowers/specs/2026-07-10-comprehensive-repair.md`
(§1-§12): 3 live bugs (A /clear-cwd, B inherited run.json, C isolation:worktree) + Fix D (§11
entrypoint guard), absorb PRs #21/#22/#24 + #25/#26, ledger→safe purge (§5), safe architecture +
optional push + backlog (§7), comms + context-fill + panel surfacing (§8), durable capture (§9),
handoff completeness + escalation (§12). Confer consensus a600899 stamped (confer_id on index.md).

## Task list — P5 batch review input (13 decisions, recs first; 4 already confirmed: 1201-1204)
- 0901 scr-audit location — rec: skills/threadmill/bin/ (single bin dir, install path resolves)
- 1001 classifier single-source — rec: new bin safe-ownership.mjs (normative predicate INSIDE the decision file)
- 1002 safe.push absent-knob — rec: absent preserves today's behavior (F design may supersede)
- 1003 half-migrated+inherited — rec: keep die + SAFE_WORKTREE escape; defer auto-resolve to backlog
- 1101 approvals minimal schema — rec: view-mapping over the live PR #23 record (no breaking change)
- 1301 backlog reference location — rec: NEW references/backlog.md (born safe-named)
- 1302 safe.push default — rec: default OFF (opt-in mirror; dashboard toggle = runtime override)
- 1303 safe-write substrate — rec: absorb unmerged f1/safe-write-local-branch, layer push on top
- 1304 branch-model doc drift — rec: defer-to-backlog-with-routing (C absorbs SKILL.md:234 fix, D2 wording)
- 1401 clear-vs-tscr recommendation rule — rec: A (default /t-scr; /clear only with fresh resume record)
- 1402 inherited presentation — rec: A (badge + demote, never hide)
- 1403 backlog placement — rec: A (own Backlog tab)
- 1404 real-fill sourcing — rec: A (two-tier contract + render unknown as "no data")
  - ↳ DETAIL: after answers, patch each decisions/*.md (status: confirmed, chosen, confirmed_by:
    marek, confirmed_at) + commit; contradictions re-open only affects_milestones + re-run gate.

## Synthesis worklist (P6 — do AFTER P5)
- Copy area drafts → final `.safe/planning/milestones/` (bootstrap parses ONLY that dir).
- Reconcile placeholder depends_on: `AREA-D-d1-renames`→rd1 (in rb3), `AREA-F-safe-push-design`→rf1
  (in rb4); wire rd2a depends_on to the FINAL milestone of A(ra4) B(rb5) C(rc4) F(rf3) G(rg4).
- Resolve owns overlap: rf1↔rc3 both cite references/field-yml-schema.md (rf1 owns the file;
  rc3 documents in launch-modes.md only — verify rc3 owns don't list field-yml-schema.md: they don't).
- rc chain owns overlap (rc1-rc4 same files, serialized) — sanity gate: accept chain precedent (m-safe-binmv).
- ra0→ra1/ra4 chain new since PR absorption; ra3 unaffected.
- Frontmatter normalization: A/F use out_of_scope/expected_coordination IN frontmatter, B/C/D/G as
  ## sections — normalize to the bootstrap parser contract (flat YAML; scope first line under ## Scope).
- Lint vs parser: `node skills/threadmill/bin/bootstrap-agents.mjs` dry expectations (id, slug,
  depends_on, owns disjoint, done_when scalar); 7-point sanity gate from threadmill SKILL.md.
- Finisher: /simplify then /code-review over final milestones; fold findings.
- DAG sketch: wave0 = rd0 + rd1 + ra0 + rb1 + rc1 + rf1 + rf2 + rg3 (all no-dep after reconcile);
  then ra1/ra3, rb2, rc2, rg1; then ra2/ra4, rb3/rb4, rc3, rg2/rg4, rf3; then rb5, rc4; LAST rd2a → rd2b.

## Decisions made (this scr period)
- PRs #25/#26 absorbed as spec §12 + ra0 (+ ra1/ra4 carry) — user-ordered 2026-07-11; PR branches
  fetched as pr/25, pr/26 (merge-tree: CONFLICTS vs run branch → ra0 lands proposal docs verbatim,
  normative hunks distilled by ra1/ra4 from `git show pr/25:...`).
- muzg-knowledge#16 = Brain capture; NO repo action (human merges Brain PRs).
- §12.6: this run's handoffs must be PUSHED — branch repair/comprehensive now has upstream gh.

## Notes for a successor (CRITICAL constraints — all still true)
- **§11 live bug workaround:** invoke ALL bins via the REAL worktree path
  `/Users/m/projects/threadmill-worktrees/comprehensive-repair/skills/threadmill/bin/<bin>.mjs`
  — the `~/.claude/skills/...` symlink farm silently NO-OPS confer.mjs (exit 0, no output) until rd0 lands.
- Repo writes sandbox-blocked → `dangerouslyDisableSandbox: true` on write/commit/push/network.
- Commits: plain `git commit --no-verify` + Claude trailers; push branch after safe-relevant commits (§12.6).
- agy CLI outside sandbox only (binds localhost port). codex gpt-5.5:high turns take 5-9 min → background + BEACON_CMD_TIMEOUT=540.
- Beats: `SAFE_BEATS_DIR=/tmp/claude/safe/threadmill` on every safe-beat/confer call; panel
  http://127.0.0.1:4317 runs from MAIN checkout (restart: `kill $(lsof -ti:4317); cd
  /Users/m/projects/threadmill && nohup node skills/threadmill/bin/threadmill-panel.mjs > /tmp/threadmill-panel.log 2>&1 &`).
- Execution MUST follow the live meeting-controls contract: ready-to-build approvals in
  `.safe/approvals/` before ANY Peasant starts; dispatch per Fix C pattern (orchestrator creates
  worktree from run branch `repair/comprehensive`, NEVER Agent isolation:worktree), brief says
  "commit atomically, do NOT push" (#24), SAFE_BEATS_DIR + status=working at dispatch.
- PR branches local: pr/21, pr/24 (clean merges), pr/25, pr/26 (conflict → distill). PR #22 implement-only.
- Per-CLI action→tool mapping (§12.2, for a foreign successor): Claude Code — skills via Skill
  tool, files via Read/Write/Edit, shell via Bash, subagents via Agent; Codex CLI — no Skill tool:
  read runbooks as files, shell via its exec, no subagents (work inline); Antigravity (agy) — no
  Skill: load runbooks via view_file, edits via write_to_file/replace_file_content, subagents via
  invoke_subagent. All runbooks live under `skills/` in this repo — path-addressable for every CLI.
- Out-of-repo sources a successor needs (§12.4): NONE — everything referenced is in-repo, on the
  pushed branch, or in `/tmp/claude/safe/threadmill/` (ephemeral, distilled into committed records).
- Dispatched agents: NONE live (all 6 planners returned + persisted; their outputs are the
  committed area files — agent handles are dead and not needed).

## Run distillate (clear-safe — APPEND only)
### What broke
- Fix D (§11): confer.mjs entrypoint guard silently no-ops via symlink farm (realpath mismatch) —
  found live when P1.5 --open "succeeded" with no output; worst failure mode = silent exit 0.
- All 6 P3 planners killed simultaneously by the account usage limit (2026-07-10 ~23:00) with no
  deliverables; F+G had also each stalled once (600s watchdog) and were revived via SendMessage.
- Panel initially watched the wrong beats bucket (started from a sibling worktree — bucket is
  basename(git-toplevel)); restarted from the main checkout to watch /tmp/claude/safe/threadmill.
- merge-tree: pr/25 + pr/26 conflict with the run branch (based on older handoffs.md/SKILL.md).
### How fixed
- §11 workaround: real-path invocation; spec §11 committed same-step (durable capture); rd0 fixes.
- Usage-limit: resume-ready handoff BEFORE death was already the practice; briefs re-dispatchable
  verbatim proved themselves — second dispatch (leaner prompts, "work efficiently") succeeded.
- Beats: SAFE_BEATS_DIR pinned explicitly on every call; panel restart recipe recorded above.
- pr/25+26: ra0 lands proposal docs verbatim; ra1/ra4 distill normative hunks (PRs' own instruction).
### Insights
- Three-way confer materially improved the plan (ownership classifier, D-split, CAS-aware push) —
  ~25 min well spent; consensus needs one confirmation round per foreign model (judge wants ALL
  latest turns resolved:true).
- Plan-agents' independent findings CONVERGED (B and F both found the safe-write contract-vs-code
  divergence) — good sign the findings are real, not hallucinated.
- Leaner re-dispatch prompts ("timebox reading", "lean milestone count") produced BETTER outputs
  than the original verbose ones — planners self-limited and still covered everything.
### Not-yet-recorded
- The 13 P5 decisions + synthesis worklist above are recorded HERE (this handoff) — nothing else
  pending outside git. Confer transcript /tmp (ephemeral by design; record committed a600899).
