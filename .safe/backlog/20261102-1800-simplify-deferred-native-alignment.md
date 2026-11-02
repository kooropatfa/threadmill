---
id: bl-20261102-1800
slug: simplify-deferred-native-alignment
status: open
source: /simplify on branch learned-law (native-alignment run), 2026-11-02
---
# /simplify findings deferred from the native-alignment PR

Scope: follow-ups that would have widened the batch-1 PR. Each is independent.

owns: AGENT_INTEGRATIONS.md, skills/threadmill-save/**, skills/threadmill-resume/**, skills/threadmill-report/**, skills/threadmill-confer/**, skills/threadmill/bin/{safe-selftest,bootstrap-agents,safe-table,safe-beat}.mjs
done_when: every item below is fixed or explicitly rejected with a reason in this file.
out_of_scope:
- alias consolidation (D1), legacy compat (D2), panel split (D3) — own wave
- record redesign (D4), promote-gate hook (D5)
- any behaviour change to the safe's write path

## Items
1. AGENT_INTEGRATIONS.md restates the hosts table, skill-root probe order and Codex-worker rule from agent-runtime-adapters.md §1/§2/§4 — cut to pointer + install flags + portability requirement.
2. Selftest: the set of `[cap:<name>]` tags used in skills/ must equal the matrix rows (like the config parity gate). Today `hooks` is unused (until D5) and `worktree_isolation` appears only as a ban.
3. Selftest: vendor tool names outside agent-runtime-adapters.md need a `[cap:]` tag or a "(Claude Code: X)" parenthetical — confer-protocol.md:126,302; threadmill-confer/SKILL.md (zero tags); threadmill-parallel-planning/SKILL.md:343; safe-beat.mjs:283 ("Escalate: PushNotification"); launch-modes.md:42-43.
4. `lite` tier: give it its own short contract doc instead of a selection rule + scattered gates.
5. bootstrap-agents.mjs: seed a milestone's `model:`/`effort:` into the agent file; safe-table shows the model that actually ran; run.json.models known to a bin.
6. threadmill-save: move the "what this is for today" rationale to docs/why/fleet-save.md; state "the operator types /clear" once (it is repeated ~8×); trim the work-in-public prose around the two templates.
7. threadmill-resume: compress "Surface the handoff's public state FIRST" (~22 lines) to ~6.
8. One "death evidence" term: threadmill-report/SKILL.md:74 says beat/commit/fold, safe-table says beat/heartbeat/commit, peasant-comms R4 is canonical.
9. One shared schema module imported by field-config.mjs and panel-config.mjs (removes the duplicated registry; natural with D3).
10. SKILL.md: move Threadmill-only sections (monitoring, going down, deadlock) behind one pointer (~500 tokens per load).
11. SKILL.md description: legacy traktor/ledger/seif triggers (~70 tokens in every session's listing) — pinned permanent by selftest S90; needs an explicit decision.
