# RFC — Native alignment: what Threadmill keeps, thins, gates, and adds (2026-11-02)

**Status:** accepted for batch 1 (this PR). Batch 2 is a decision queue for the operator.
**Inputs:** four analyst reports in `docs/audits/2026-11-02-native-alignment/` (01 core mechanics,
02 portability, 03 bins/panel/satellites, 04 state of the art).
**Work item:** none. This came from an operator chat request on 2026-11-02.

## 1. Verdict in one paragraph

Threadmill's **unique value is the durable, git-committed, vendor-neutral record**:
- single-writer agent files with a `resume` block;
- CAS takeover and epoch fencing;
- the fenced migration lock;
- threads, backlog and escalations;
- the handoff contract;
- per-file commits;
- a definition of done that requires *approved*;
- the promote gate;
- cross-model review.

No harness offers these. Claude Code's state is session-scoped. Agent Teams has no resume and no
isolation. Workflows resume only within one session. Native Code Review never approves.

Most of the *in-session* machinery, however, re-implements what the harness now does natively:
liveness and nudging of in-session Peasants, the attention clock, the Auto-mode inbox, context-fill
telemetry, and parts of the panel. The rule text has also grown into incident post-mortems.
SKILL.md is about 13k tokens per load and carries 57 MUST/NEVER lines of equal weight.

On top of that, many forced behaviours silently assume Claude Code capabilities: a required
`/simplify`+`/code-review` gate, `superpowers:*`, `TaskStop`, `ScheduleWakeup`, `/clear`, and about
70 hard-coded `~/.claude/skills` paths.

## 2. Principles adopted

1. **Durable record = Threadmill. In-session mechanics = the harness.** Where a harness provides a
   capability natively (completion notifications, messaging, stop, file watch), Threadmill uses it
   and keeps only what must survive the session.
2. **Every vendor capability is gated.** There is one capability matrix
   (`references/agent-runtime-adapters.md`). Each forced behaviour names its capability and its
   degraded mode. Nothing may fail silently.
3. **Short core, progressive disclosure.** SKILL.md becomes a router: roles, hard rules, autonomy,
   phase list and pointers. Rules carry severity tags `[SAFETY]` / `[PROTOCOL]` / `[NICE]`. A
   lite contract serves small-context or weaker models: single-member safe, no orchestration.
4. **Instructions, not post-mortems.** Incident stories and decision numbers move to `docs/why/`.
   The rule sentence stays.
5. **Work in public.** A new contract, `references/work-in-public.md`, covers four things: anchor the
   work to a work item (ask once), report at the origin (for example the Slack thread), ping the
   people who are waiting, and sign outward messages `— <Name>'s Claude`.

## 3. Batch 1 — implemented in this PR

| # | Change | Where |
|---|---|---|
| B1 | SKILL.md rewritten as a router of about 170 lines. Phase detail moved verbatim into `references/phases.md`, stories into `docs/why/`. Severity tags added. The description now says "coding agents", not "Claude agents". | SKILL.md, references/phases.md, docs/why/ |
| B2 | Capability matrix plus lite/full model tiers. The `/simplify`+`/code-review` gate becomes `[cap:slash_review]` with a self-review fallback. `superpowers:*` gets inline fallbacks. Drift fixed across AGENT_INTEGRATIONS and cli-handoff-mapping. | agent-runtime-adapters.md, AGENT_INTEGRATIONS.md, cli-handoff-mapping.md |
| B3 | Reference free fixes (see below), plus Auto mode becomes native-first. | references/* |
| B4 | Work-in-public contract: `visibility:` schema, handoff fields (work item, origin, stakeholders, Outbox), wired into the entry ritual and Phase 5/6. | work-in-public.md, field-yml-schema.md, handoffs.md, SKILL.md |
| B6 | **Model plan per role** (operator request 2026-11-02): asked once per run, presets Balanced/Max/Fast/Custom, per-milestone `model:`/`effort:` override, finisher model and order (simplify → review recommended); `models.*` + `workflow.finisher_order` knobs; `model_select`/`effort_select` capabilities. | references/models-and-effort.md, SKILL.md, phases.md, launch-modes.md, planning-contract.md, config bins |
| B5 | Satellite fixes: the operator runs `/clear` (not the agent), confer's Copilot drift, alias mirrors regenerated so they no longer cite missing reference files. | skills/threadmill-*/, skills/_aliases, skills/t-* |

Free fixes in B3:
- delete the duplicate block in `handoffs.md` (383-452);
- correct the `safe-run` call signature in the docs;
- correct stale fetch/reset-`_safe` wording;
- make the handoff "pushed" rules match the local-first default;
- one single-agent handoff rule;
- one pre-PR gate statement;
- rename the lock "three clocks" to "death evidence";
- one self-improvement route (a PR against the tool repo);
- describe the context-fill env tier honestly as inert unless the harness exposes a figure.

Native-first Auto mode: on a harness with `background` + `notify` + `message` + `task_control`, the
harness's completion and failure notifications and SendMessage are the primary liveness and steering
channels for in-session Peasants. Beats remain for Manual mode and for the cross-session view. A
stale beat on an in-session agent is never acted on alone.

## 4. Batch 2 — decision queue (recommended option, to confirm)

**Operator answers (2026-11-02):** D1, D2, D3 approved, on the condition that running sessions are not disturbed. Live sessions load the skill from the `/Users/m/projects/threadmill` checkout, which sits on its own branch, so merging to main touches nothing live. Bins that live sessions call keep their CLI; anything removed becomes a deprecation stub for one release; the live checkout is switched only when no run is mid-flight. D4 and D5 were explained and await a go.

| # | Decision | Recommendation |
|---|---|---|
| D1 | Consolidate the 11 alias dirs to one alias per skill (5). Four of them become one-line pointers. Only `t-s` stays a full copy, because a skipped hop there runs `/clear` before the save. | **Yes.** Removes about 2.5k duplicated lines and frees skill-listing description budget. |
| D2 | Remove the legacy `.ledger/`, `.agents-hub/` and `LEDGER_*`/`HUB_*` compat paths (about 4 months after the rebrand). Keep `--migrate-legacy` as a one-shot. | **Yes, as the next run.** It touches safe-write, the panel and the selftests. |
| D3 | Move the panel out of core into an optional plugin, trimmed to a read-only all-runs view (14k → about 3-4k lines). Chat, comments/approve and the config editor are replaced by native features or Artifacts. | **Yes.** |
| D4 | Redesign the record: per-agent files on each Peasant's own branch, read via `git show`; `git update-ref` CAS for epoch/takeover/locks; drop the `_safe` worktree and the push mirror (safe-write ~2.7k → ~1k lines). | **Write an RFC and a prototype first, no blind rewrite.** This run hit the cost first-hand: the shared `_safe` worktree was checked out on another run's branch. |
| D5 | Back the promote gate with the platform: ship an optional PreToolUse guard hook that denies push/merge to base/deploy branches without a recorded approval, and recommend branch protection. | **Yes.** Prose gates are "not enforced settings". |
| D6 | Delete the dead automatic context-fill env tier from the bins. Keep the explicit `--fill`. | **Yes, together with D3.** |
| D7 | On Claude Code, drive waves with the Workflow tool, with the safe as the durable record and resume source. | **Experiment later.** Workflow resume is session-local. |
| D8 | Keep save→`/clear`→resume, but reposition it: with 1M windows and auto-compaction, its value is crash, usage-limit and account-switch recovery, not routine context hygiene. | **Yes** (wording only). |
