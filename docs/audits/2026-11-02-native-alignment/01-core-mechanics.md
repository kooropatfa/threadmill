# Analyst report 1 — core coordination mechanics vs the Claude Code harness (2026-11-02)

Read-only audit for the native-alignment run. Refs are against gh/main 098b481.

## Mechanism map (abridged)

The analyst found 26 mechanisms. Main costs:

- Beat tier: peasant-comms:22-121, plus safe-beat.mjs at 353 lines.
- Three clocks: SKILL:258-266, about 800 words.
- Context-fill telemetry: peasant-comms:89-120 and 290-308, field-yml:279-305, plus panel-metrics at 585 lines.
- Hang catalogue and the R0-R10 silent-peasant tree: about 180 lines.
- Status table: safe-table at 640 lines.
- Epoch fence and CAS takeover.
- Fenced locks: about 110 lines of prose.
- Deadlock DFS: about 105 lines of prose and **no code** (safe-protocol:677-685 is a stub).
- Broadcast-save.
- Threads and the inbox.
- Ready gate: about 200 lines.
- Coordination branch, `_safe`, and the resolver ladder: SKILL:248 alone is one ~600-word paragraph.
- `safe.push` mirror.
- End-of-run ritual and the fork-archive ritual (~135 lines).
- Self-install, mentioned 6 times in SKILL.md.
- Handoff and scr-audit: 452 + 885 lines.
- Dispatch bookkeeping: about 290 lines.
- Wave runbook: about 220 lines.
- PR definition of done: about 930 words.
- Self-remediation.

## Classification against native features

**(a) Fully duplicated — delete or point:**
- liveness and nudging for **Auto-mode, in-session** Peasants: task notifications, ListAgents, SendMessage, TaskStop (R0/R3/R8-R9 re-create these). The "false red" incident class is the beat clock failing on exactly these agents.
- the attention clock (PushNotification plus task notifications);
- the inbox fast lane in Auto mode (SendMessage);
- context-fill telemetry (statusline plus the harness's context warnings);
- the duplicated pre-PR gate text.

**(b) Partially duplicated — thin it:**
- Beat tier and `safe-run`: keep them for Manual-mode sessions in other terminals only.
- Silent-peasant tree: about 6 rules.
- Broadcast-save: SendMessage in Auto mode; the durable record for Manual mode.
- Per-wakeup status table: ListAgents in-session; `/threadmill-report` from the durable record.
- Wave runbook: the Workflow tool could drive it, with the safe as the record.
- Self-install: skill triggers or a SessionStart hook.
- caffeinate and tab titles: a hook or the statusline.
- Prose rules: some can become PreToolUse hook guards.

**(c) Unique — keep:**
- the git-durable single-writer record (`safe-write`, `_safe`, agent `resume`);
- the CAS takeover and epoch fence: native notifications do not survive a crash;
- the fenced migration lock;
- durable threads, backlog and escalations;
- handoff plus scr-audit;
- the end-of-run ritual;
- per-file commits;
- worktrees based on the run's base branch;
- the durable-capture reflex;
- `field.yml` quirks;
- the opt-in mirror.

## Over-engineering

- Incident post-mortems inline: SKILL:185, 226, 240, 248, 262-266; peasant-comms:44-49, 97-104, 198-203, 430-440; launch-modes:52-56, 129-172, 174-337, 429-558; safe-protocol:119-131, 878-1012; handoffs:304-321.
- Decision numbers: 13 in SKILL.md, 10 in safe-protocol.md, 9 in field-yml-schema.md.
- SKILL.md is 9,631 words (about 13k tokens per load). About 50-55% of it can move to references or be cut without losing behaviour.

## Contradictions / stale

1. **`safe-run` signature.** The docs show `safe-run.mjs <id> "<step>" -- cmd` (peasant-comms:174,195). The bin reads the id from `AGENT_ID` and takes the label as everything before `--` (safe-run.mjs:46,214).
2. **Relative `node bin/…` paths.** SKILL:42,79,112,207 use them; SKILL:248 says never assume the bins are in the repo.
3. **Fetch/reset wording.** SKILL:284 and safe-protocol:697,799 talk about "fresh `<remote>/main`" and resetting `_safe`. That contradicts safe-write.mjs:14-17 (no fetch, no reset) and safe-protocol:316.
4. **Duplicate block.** handoffs.md:383-452 is an older verbatim copy of 272-361 and calls scr-audit "(proposal)".
5. **Handoff push rules vs the default.** handoffs Rule 1/3 require the handoff to be pushed. The multi-agent handoff lives on the never-pushed `safe` branch by default, so the rules cannot be met.
6. **Single-agent handoff.** SKILL:30,238 say it goes through `safe-write`; handoffs:85-89 say normal feature-branch commits.
7. **Pre-PR gate.** Required in SKILL:213, optional in launch-modes:657.
8. **"Three clocks"** means liveness/beacon/attention in one place and liveness/commit/beacon (lock death) in another.
9. **Self-improvement route.** remediation:28-31 says escalate and don't edit; SKILL:295 and handoffs:349 say open a PR.
10. **Possibly stale harness claims.** launch-modes:645 (Agent Teams share one workspace) and the `TaskList`/`TaskOutput` names.

## Proposal (value/risk order)

1. **Free fixes.** Delete the duplicate handoffs block; fix contradictions 1-3, 5-7 and 10.
2. **Make SKILL.md a ~150-line router.** Move decision numbers and incident stories to `docs/why/`.
3. **Run Auto mode on native features.**
   - Use notifications, ListAgents, SendMessage and TaskStop.
   - Make beats and `safe-run` Manual-only.
   - Keep the commit clock and the folds.
   - Shrink the tree to about 6 rules.
4. **Take context-fill telemetry out of core** and point to the statusline instead.
5. **Turn the dispatch rules into one paste-ready brief template.**
6. **Hookable rules:** caffeinate and the label, staging guards.
7. **Opt-in features** (ready gate, confer, Brain, push, fork archive) become pointer lines.
8. **Trim the deadlock and lock prose** to about 10 lines each.
9. **Keep the unique core untouched.**
10. **Optional:** the Workflow tool drives waves.
