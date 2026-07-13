---
confer_id: 2026-07-13-2113-final-plan-review
plan: .safe/planning/index.md
subject: [.safe/planning/milestones, .safe/planning/decisions, .safe/planning/index.md]
participants: [claude, codex, agy]
models: { claude=claude-fable-5, codex=gpt-5.5, agy=Gemini 3.1 Pro (High) }
mode: auto
status: consensus
turns: 6
created: 2026-07-13T21:13:49Z
closed: 2026-07-13T21:28:21Z
linked_artifact: .safe/planning/milestones
---

## Decision / consensus
The FINAL 25-milestone set in `.safe/planning/milestones/` (post-P6 synthesis, post-finisher
/simplify + /code-review passes) is approved for P7 bootstrap by both foreign models. Scope of
this round (the prior consensus a600899 on the AREA decomposition was not relitigated): the
6-wave DAG and owns discipline (three deliberate serialized overlaps: rc1→rc4 chain, rb3↔rd1 on
safe-protocol.md, rd2a's last-wave `skills/**`), the PR #27/#28 absorptions (decisions 1004 +
1205), the 1002→1302 absent-knob supersession (absent = off; rb5 retrofits `safe.push: on` into
existing remote fixtures), the 1303 f1 selective-port ruling, the rd1 stub model with the citer
sweep accountable at rd2a, and every milestone's done_when executability at Peasant/collection
time.

Round 1 produced three convergent objections (both models independently); all were applied in
commit 586f98a and re-verified by both models in the confirmation round:
1. **Quoted owns in rc1–rc4** — the bootstrap parser keeps literal quotes, which would have
   seeded unusable owns globs in agent JSON. Unquoted.
2. **PR #28 regression-spec partially dropped** — rb5 now carries the confer symlink
   `--definitely-bad-flag` → non-zero case and the fresh-repo no-`.ledger` simulation; the
   handoff's "symlink + bad-flag for EVERY bin" is recorded IN rb5 as an intentional narrowing
   (static §11.3 no-unrealpathed-guard audit covers the guard class for all bins; runtime
   every-bin gating would force out-of-owns arg-strictness changes and risks port-binding side
   effects).
3. **Factual error in the 1303 execution note** — 59fc9d6/e0ff412 are contained in f1 TOO (not
   "HEAD moved past f1"); reconciliation is content-level, never ancestry-based. Guardrails
   unchanged: never `git merge` f1 (≈425 conflicting lines; f8ab6b9 plants a foreign
   `.safe/run.json` — the exact leak class this run repairs), exclude `.safe/**`, keep S63/S64
   green.

## Key tradeoffs considered
- **Every-bin runtime bad-flag test vs static guard audit** → static §11.3 audit chosen (covers
  future bins, no out-of-owns forcing, no server side effects); revisit via backlog if a second
  entrypoint guard ever appears.
- **rd1 all-callers sweep vs stub + delegated sweep** → stubs + rd2a-accountable sweep confirmed
  by both models: no mid-run reader breaks, no same-wave same-file races.
- **rb2 split (rb2a/rb2b) and ra2→ra1 edge removal** → skips upheld (recorded in the finisher
  record): scheduling optimizations with real drift/caveat risk; wave count stays 6.

## Unresolved / deferred
- none (PR #27 fix 3 — subtree-scoped safe — remains deferred to backlog per decision 1004, as
  planned, not as an open item of this confer)

## Provenance
Full transcript (ephemeral, off-git): /tmp/claude/safe/threadmill/confer/2026-07-13-2113-final-plan-review.md
Turn-by-turn signal log: 2026-07-13-2113-final-plan-review.jsonl (gone with the machine)
Verification commits reviewed by the foreign models: 586f98a (fixes), c955aba + e261eb1 (finisher passes), 064103d (P6 synthesis).
