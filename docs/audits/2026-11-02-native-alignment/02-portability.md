# Analyst report 2 — portability & model/agent-dependent behaviour (2026-11-02)

Read-only audit by an in-session analyst for the native-alignment run. Refs are against gh/main 098b481.

**Bottom line:** the protocol layer (git safe, `bin/*.mjs`, worktrees, commits) is portable. The
runbook layer (SKILL.md and the big references) is Claude Code-shaped. The adapter doc
(`agent-runtime-adapters.md`, 31 lines) maps only 5 capabilities, so most Claude-only behaviours
either break silently or get improvised.

## Forced behaviours that assume a capability

| # | Behaviour | Evidence | Without it |
|---|---|---|---|
| 1 | Auto Peasants = `Agent` + background | launch-modes.md:31; SKILL.md:185 | "Worker" fallback is named (adapter:21-22) but unspecified: no codex-exec runbook |
| 2 | `TaskStop`/`TaskOutput`/`TaskList` for hung-Peasant restart | peasant-comms.md:410,467,490; launch-modes.md:586,608 | unmapped: silent |
| 3 | `Monitor` file watcher | peasant-comms.md:284-292 | fallback documented: handled |
| 4 | `ScheduleWakeup` for CI polling | SKILL.md:80,215 | admitted "may be /loop-only" (SKILL.md:266) but still unconditional: partial |
| 5 | `AskUserQuestion` | SKILL.md:203 | headless worker case undefined: partial |
| 6 | Push/osascript/Slack/tab ⏸ | SKILL.md:97,195 | adapter "safe state first": handled, but reads as mandatory |
| 7 | `/simplify` → `/code-review` REQUIRED pre-push gate | SKILL.md:213,308 | Claude-only, no adapter row: silent + contradictory |
| 8 | `superpowers:*` delegation | SKILL.md:18-23 | not installed or checked, no fallback: silent |
| 9 | `isolation:"worktree"` ban | SKILL.md:185 | harmless elsewhere: OK |
| 10 | CLAUDE.md self-install | SKILL.md:45 | Claude-only, documented degradation |
| 11 | caffeinate "CRITICAL, universal" | SKILL.md:106 vs adapter:25 "best effort" | contradictory wording |
| 12 | tab title escape | SKILL.md:142 | no-op in non-TTY: harmless |
| 13 | context fill from env `CONTEXT_FILL`… | safe-beat.mjs:345; panel-metrics.mjs:282 | no harness sets these vars: dead tier |
| 14 | `/clear` + `/threadmill-scr` | threadmill-save/SKILL.md | other harnesses' names unmapped: silent |
| 15 | remote control | SKILL.md:99 | harmless |
| 17 | `/tmp/claude/safe/` beat tier naming | field-config.mjs:304 | partial |
| 18 | hard-coded `~/.claude/skills/threadmill/bin` (~70×) | safe-protocol.md, t-pp, SKILL.md:274 | weak models copy literally: fragile |
| 19 | context budget: SKILL.md 66.5 KB in 341 long lines; refs ~360 KB; alias skills copy full contracts (~24 KB each) | | small-context models truncate silently |
| 20 | 57 MUST/NEVER/ALWAYS lines in SKILL.md, safety rules same weight as tab titles | | weak models drop rules unpredictably |

## Proposed capability matrix (lives in agent-runtime-adapters.md)

| Capability | Claude Code | Codex CLI | agy | Copilot | OpenCode/custom | Degraded mode |
|---|---|---|---|---|---|---|
| subagents | Y | P (sequential exec) | Y | N | P | Manual paste-commands; one Peasant at a time |
| background + completion notice | Y | P | ? | N | ? | foreground sequential waves |
| task_control | Y | N | ? | N | ? | restart = human escalation |
| file_watch | Y Monitor | N | ? | N | ? | bounded poll |
| timed_wakeup | P | N | ? | N | ? | poll within turn |
| ask_user | Y | P | ? | ? | ? | direct question; headless → escalation + stop |
| push | Y | N | N | N | N | safe attention + escalation |
| slash_review | Y | N | N | N | N | self-review checklist or confer as reviewer |
| superpowers | Y if installed | N | N | N | N | inline minimal fallbacks |
| instruction_file_install | Y | N | N | N | N | native skill discovery only |
| context_clear | Y (operator) | P `/new` | ? | ? | ? | save handoff, operator restarts |
| context_fill_signal | N | N | N | N | N | self-report or unknown |

**Model tiers:**
- Core SKILL.md ≤120 lines holding only the non-negotiables.
- A **lite** contract (single-member safe, no orchestration), selected when the context tier is below L or subagents=N.
- A **full** contract loaded phase by phase.
- Thin alias pointers.
- Severity tags `[SAFETY]`/`[PROTOCOL]`/`[NICE]`.

## Drift
1. Confer claims Claude/Codex/agy/Copilot/custom hosts, but the installers support only claude/codex/opencode. agy and Copilot are foreign participants only.
2. AGENT_INTEGRATIONS covers OpenCode and not agy; cli-handoff-mapping covers agy and not OpenCode.
3. A Codex worker is promised (AGENT_INTEGRATIONS:27), but cli-handoff-mapping:19 says Codex has no subagent, and the paste command hard-codes `claude`.
4. "Tests cover Claude Code and Codex" (AGENT_INTEGRATIONS:54) is false: there is no host or adapter test.
5. The `/simplify`+`/code-review` gate contradicts the capability-with-fallback rule.
6. keep-awake: "CRITICAL" vs "best effort".
7. The context-fill env tier is dead code.
8. threadmill-save:272 says the agent runs `/clear`; the same file elsewhere says the operator does. The operator version is correct.
9. The description says "one or more **Claude** agents", contradicting "protocol, not a Claude Code API".
10. The skill-root path is hard-coded ~70× even though confer already uses `$THREADMILL_SKILL_ROOT`.
