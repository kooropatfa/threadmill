---
id: rb2
slug: ownership-classifier
depends_on:
  - rb1
owns:
  - skills/threadmill/bin/bootstrap-agents.mjs
  - skills/threadmill/bin/safe-ownership.mjs
done_when: In a fixture repo whose committed run.json carries base_branch ≠ the current branch with no agents/*.json branch/worktree match and no .agent-session.md mapping, `bootstrap-agents.mjs <milestones-dir>` exits 0 having first renamed run.json → run-<base-sanitized>-INHERITED.json and agents/ → agents-<base-sanitized>-INHERITED/ and then seeded fresh agent files, while the same invocation in a checkout satisfying ANY of the three locked OWNED predicates leaves the existing record untouched; and `safe-ownership.mjs --json` emits the full decision-1001 CLI shape {verdict, reason, matched_predicate, base_branch, current_branch, cd_hint} — cd_hint included (rb4's write guard prints it verbatim; ra2/rb3 align resume wording on it).
cites:
  - "§2.1 — detect-on-read: INHERITED → archive + continue"
  - "§2.3 — safe-write base_branch defenses extended, not replaced"
  - "decision:1001"
  - "decision:1003"
  - "decision:1004"
---
## Scope
Implement the LOCKED ownership classifier (confer record a600899) plus bootstrap-side archival of INHERITED records. OWNED iff current branch == `run.json.base_branch`, OR the current branch / canonical cwd matches an `agents/*.json` branch/worktree, OR `.agent-session.md` maps to a valid agent of that run; else INHERITED → archive `run-<base*>-INHERITED.json` + `agents-<base*>-INHERITED/` (`<base*>` = SANITIZED base_branch — branch names contain `/`; exact rule + double-fork timestamp suffix in decision 1001), then continue seeding fresh. Predicate, edge cases (detached HEAD, unreadable run.json, no run.json) and archive-naming spec: decision 1001 (single source — new bin `safe-ownership.mjs`, spawned by bootstrap like field-config.mjs already is; do NOT re-derive the rules from this summary). safe-write's base_branch defenses (~l.183-231) stay intact.

## Out of scope
- Editing `skills/threadmill-resume/SKILL.md` (area A owns it; rb3 drives the alignment thread).
- The panel's INHERITED filter/marking (area G — consumes the published predicate).
- Auto-resolving the half-migrated both-dirs case (decision 1003 — keep the die + SAFE_WORKTREE escape; backlog).
- Selftest cases (rb5 owns safe-selftest.mjs).
- Any safe-write.mjs edit (rb4 owns that file for safe.push AND the decision-1004 write-side guard).

## Expected coordination
Depends on rb1 — the PR #21 merge rewrites bootstrap's safe-root resolution (SAFE_WORKTREE override) that the classifier builds on; the classifier resolves "current branch" against that same overridable root. Publishes the exact predicate to area G via the cross-area thread (normative text also lives in decision 1001). rb4 consumes this bin as the write-side guard predicate (decision 1004 / PR #27) — keep the CLI `--json` and importable contracts stable once rb4 starts. rb3 documents the matching fork ritual; rb5 encodes the OWNED/INHERITED matrix as selftest cases. Archival is an fs-level rename only — bootstrap keeps its existing "does NOT commit; review, then commit via safe-write.mjs" contract.
