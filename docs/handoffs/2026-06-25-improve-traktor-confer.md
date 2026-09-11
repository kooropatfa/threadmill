# Handoff — improve/traktor-confer

## STATUS (read first)
- **Agent:** confer-improver (single-agent Peasant; single-member Ledger)
- **Worktree:** /Users/m/projects/traktor-worktrees/improve-traktor-confer
- **Branch:** improve/traktor-confer (base gh/main @ 63effb2)
- **Phase:** 5 — all review fixes + all 4 features DONE; opening the PR.
- **Smoke-test:** `node skills/threadmill/bin/ledger-selftest.mjs` → **47/47 PASS** (was 39; +S40-S47).
- **Done so far (commits on this branch):**
  - `0570eb3` self-host field.yml + run handoff (+ gitignore runtime)
  - `0781388` Control Panel build contract (Track B) — docs/handoffs/2026-06-25-traktor-control-panel.md
  - `aeef5f6` field-config.mjs (comment-preserving read/write + --schema) + S40-S42
  - `85ffbb5` confer fix #1+#2 (id validation, --judge existence) + S43
  - `0f61daf` confer fix #3+#4+#5 (next validation, body-hash sync dedup, real pass-skip) + S44
  - `4f93206` confer fix #6 (parked-silent escalation) + S45
  - `e3bbc7a` confer fix #7-12 doc↔code + NEED-USER first-class escalation + S46
  - `b844fad` feat: agy Auto adapter + --list-models --cli (S47)
  - `c7b159d` feat: per-participant multi-CLI round-robin ("discuss X with codex and gemini")
  - `6a8e691` feat: ask_models_on_implement + live_summary/live_summary_detail
- **All 13 review findings + all 4 features applied; 47/47 selftest.** Every new behavior is a
  documented field.yml knob (multi_agent.confer.*) surfaced in the config schema.
- **Next step:** push, open PR to main, monitor CI to confirmed-green (Phase 5). The Control Panel
  (Track B) is a separate agent off the contract docs/handoffs/2026-06-25-traktor-control-panel.md.

## Goal
The user asked (in order):
1. Review the threadmill-confer implementation and apply all fixes. ← **in progress**
2. Report "what to improve and why."
3. Add discussion support for **agy** (Antigravity = the working Gemini surface; native gemini
   broken, grok dropped for now).
4. Make `/threadmill discuss/review/plan X with codex, gemini and grok` work — single-thread
   round-robin, per-participant CLI dispatch.
5. When `/threadmill` is asked to implement a feature, the agent should **ask which other models to
   invite** for the review discussion.
6. The discussion process must be **visible to the user live** (in-session per-turn summary + path).

## Decisions made (from the user)
- Multi-model = **single thread, round-robin** (claude→codex→agy→…), not parallel-panel.
- CLIs to support: **codex + agy** only. agy is the Gemini surface. **grok dropped**, native gemini
  dropped. (agy verified: `agy -p "<prompt>" --model "<name>"` → clean stdout, exit 0; `agy models`
  lists real models; NO `--output-schema` flag → adapter parses a fenced-JSON block from prose.)
- Visibility = **live in-session summary per turn + transcript path**.
- Order = **review+fixes first**, then features.
- Ledger style for this run = **handoff + lightweight .ledger/agents/<id>.json on the feature
  branch** (part of the PR), NOT _ledger-on-main.

## Review artifact
Multi-agent adversarial review (workflow `wf_92054543-3de`): 4 reviewers (correctness, N-party,
doc↔code consistency, robustness) → each finding adversarially verified. **13 confirmed, 10
rejected.** (Note: 9 verify-agents hit the session usage limit mid-run; their findings overlap with
confirmed ones and are folded in.)

## Confirmed findings → fix plan (atomic commit each)

### Bin code fixes (confer.mjs) — re-run selftest after each
| # | Sev | Finding | Fix |
|---|-----|---------|-----|
| 1 | med | confer-id interpolated into paths unvalidated — `../escape` writes outside confer/, absolute-path id crashes ENOENT | validate id `^[A-Za-z0-9._-]+$`, reject `..`, at arg-parse → `die` |
| 2 | med | `--judge` on a missing/corrupt id returns CONTINUE exit 0 (readTurns before parseDoc) | existence-check (parseDoc/existsSync) at top of judge() → exit 3 |
| 3 | med | `--next` / synced `next` accepts a non-participant → permanent turn_token deadlock, no recovery | validate successor ∈ participants in cmdAppend + cmdSync; optional `--set-token` recovery |
| 4 | med | `--sync` dedups on foreign-supplied hash; paste-brief says `hash=anything` → 2nd foreign turn silently dropped, Manual loop deadlocks | recompute `bodyHash(body)` for foreign turns; write real hash into jsonl; fix paste-brief |
| 5 | med | pass-skip round-robin is a no-op (`passed` set always empty) — passer keeps getting the token | compute real per-round passed-set from jsonl before nextRole; add selftest |
| 6 | med | judge returns CONTINUE forever when token parks on a never-spoken participant (N≥3) | judge yields ESCALATE/NEED-USER when token parked on a silent declared participant past staleness |

### Doc / consistency fixes (SKILL.md + confer-protocol.md)
| # | Sev | Finding | Fix |
|---|-----|---------|-----|
| 7 | high | Close edit-cmd omits `mkdir -p .ledger/confer` → the single durable commit fails on the FIRST confer in a repo (selftest S35 already prepends the mkdir) | add `mkdir -p .ledger/confer &&` to the edit-cmd in both SKILL.md Close + protocol Durable-outcome |
| 8 | med | Open step 2 writes schema to `<beats>/confer/…` before `--open` creates that dir → fails on fresh repo | reorder (open first) or `mkdir -p <beats>/confer` before the redirect |
| 9 | low | NEED-USER escalation cause is listed but the runbook never tells the agent to emit `--append --attention NEED-USER` | add the instruction to Auto/Manual loop + show `--attention` in step 1 (NOTE: also check the judge gating — NEED-USER currently only fires inside the `if(looping)` block; verify/fix while here) |
| 10 | low | protocol says "only the moderator runs --judge/flips status" but the bin enforces no moderator gate | reword to "agent-side discipline, not bin-enforced" (or gate cmdJudge with --as) — pairs with #6 decision |
| 11 | low | `status: abandoned` documented in the enum but never produced by the bin | drop it or mark reserved/agent-set |
| 12 | low | bare confer.mjs commands don't export `LEDGER_BEATS_DIR`; a custom `local_beats_dir` is honored only at Close → split state | runbook exports `LEDGER_BEATS_DIR=<resolved>` for the whole confer session |
| 13 | low | (moderator-gate duplicate of #10 from a second dimension — fold into #10) | — |

### Rejected (do NOT act): truncated-jsonl "corruption" (self-healing by design, finding self-contradicted), NEED-USER/two-diverging escalation edge cases (verifier refuted), dissenting-pass-as-consent (refuted), and 6 others. Full list in the workflow result.

## Feature work (after fixes land green)
1. **agy Auto adapter** — `agy -p` + `--model`; `agy models` for `--list-models`; prose fenced-JSON
   parse (no `--output-schema`). Built-in adapter in the runbook + protocol; agy NOT manual_only.
2. **Per-participant multi-CLI dispatch** — confer Auto loop calls the right CLI per foreign role so
   `--participants claude,codex,agy` round-robins across both CLIs in one thread.
3. **Ask-which-models on implement** — when /threadmill implements a feature, proactively ask whether
   to invite a cross-model review and with whom (AskUserQuestion).
4. **Live visibility** — after each turn, print a concise in-session summary (who / convergence /
   key point) + the transcript path.

## Resume ritual
Re-read `.agent-session.md`, this handoff, then `git log` on this branch. Continue from the first
unchecked box. Smoke-test is `node skills/threadmill/bin/ledger-selftest.mjs`.
