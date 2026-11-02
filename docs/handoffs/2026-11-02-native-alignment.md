# Handoff — native-alignment (Threadmill vs modern agent workflows) + work-in-public

- **Worktree:** /Users/m/.superset/worktrees/threadmill/learned-law · **branch:** learned-law (ff'd to gh/main 098b481)
- **Mode:** single-agent run (single-member safe), in-session sub-agents for analysis
- **Work item:** none (operator request in chat 2026-11-02; no ticket) · **origin:** Claude Code chat
- **Stakeholders:** Marek (operator)

## STATUS
- [x] Track A dispatched: Peasant subagent — clean leaked token from ~/.brain/hooper-brain origin URL, merge tonsser/hooper-brain PRs #134–#139 (operator-authorized)
- [x] Track B analysis dispatched: 4 read-only analysts (core mechanics vs native harness, portability/capability model, bins+satellite skills, web research on SOTA)
- [x] New contract drafted: skills/threadmill/references/work-in-public.md
- [x] Track A DONE: token removed from hooper-brain origin (same token as `gh auth token` → operator must revoke + `gh auth login`; token also in local reflogs); PRs #134–#139 squash-merged to master; ingestion run 41456389065 FAILED (Anthropic credit too low) → 8 captures in _inbox
- [x] 4 analyst reports → docs/audits/2026-11-02-native-alignment/; RFC → docs/rfcs/2026-11-02-native-alignment.md (batch 1 + decision queue D1–D8)
- [x] Batch 1 via 3 Peasants (worktrees under /tmp/claude-501/tm-wt/, branches na/core-router, na/refs-fixes, na/caps-satellites off 2f306bc)
- [x] Integrated: 3 branches merged; pointers, confer safe-run signature and handoff placement fixed; visibility.* + models.* knobs registered on both config surfaces
- [x] Added B6 model plan (operator request mid-run)
- [x] Full selftest green: safe 150/150, panel-config, scr-audit, farm-guard; panel-selftest 93/93 (run outside sandbox)
- [x] /simplify: 4 reviewers; ~25 fixes applied (phases.md dedup to one home per rule, finisher follows model plan, model plan in Phase 1 + dispatch, Peasant/Threadmill posting split, satellite citations via $THREADMILL_SKILL_ROOT, config knobs from one table, alias drift check in selftest); 11 deferred → .safe/backlog/20261102-1800-simplify-deferred-native-alignment.md. Selftest green (6 harnesses; panel needs a bindable port)
- [x] /code-review high: 10 findings, all fixed (N5/N6 unreachable restart, save dropped Model plan, resume re-dispatch lost the model plan, pr_gate double-ran the finisher, remember-plan --set exit 3, skill-root snippet, repo-relative planning cites, classification long form lost, finisher_order mid-comment, alias regex trailing period) + panel GROUP_ORDER + Phase 5 posting split
- [x] selftest exit 0 — all 6 harnesses incl. panel 93/93 (outside sandbox)
- [ ] PR open → CI/review loop → promote gate (operator)
- [ ] Wave 2 (after batch 1 merges): D1 aliases 11→5, D2 legacy compat removal, D3 panel → optional plugin — APPROVED, condition: don't disturb live sessions
- [ ] D4/D5: explained, awaiting operator go
- Baseline selftest at 098b481: safe-selftest PASS, panel-selftest COULD-NOT-RUN (sandbox port bind), others PASS

## Next step
Watch the PR (checks, comments, reviewDecision); ask the operator for the promote go-ahead. Then wave 2 (D1–D3). Then wave 2. (Old note:) Wait for the 3 Peasant reports; merge na/* into learned-law (ids: core-router, refs-fixes, caps-satellites); reconcile SKILL.md pointers; run selftest; finisher; PR. If /tmp worktrees are gone after a reboot, the commits survive on the na/* branches.

## Outbox
(none)
