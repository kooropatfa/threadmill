# Handoff — `bootstrap-agents.mjs` silently falls back to `.ledger/`, contradicting the documented hard error

Written 2026-08-20 from a live run in **hooper-api** (`tonsser/hooper-api`). Field report plus a
proposed fix; this document changes no behavior by itself. Filed as a PR rather than an issue, per
the repo's handoff discipline, and deliberately **not** as a competing implementation PR.

## The contradiction, in two quotes

`skills/threadmill/references/safe-protocol.md:87-90` states the contract:

> Finding only a legacy record dir and no `.safe/` is a **hard error** — **the toolchain never
> silently reads, writes, or falls back to a legacy dir** — and it prints the one-command migrate
> hint: `node bin/safe-write.mjs --migrate-legacy` …

`skills/threadmill/bin/bootstrap-agents.mjs:53-56` does the opposite, and says so in its own comment:

> `// Read-both, write-new: prefer .safe, then .ledger, then a legacy .agents-hub (one warning).`

So `safe-write.mjs` hard-errors on a legacy-only repo, and `bootstrap-agents.mjs` — the tool that
*starts* a run — quietly writes into it instead.

## What that cost, concretely

hooper-api has carried `.ledger/` since July. Today an orchestrator bootstrapped a fresh 15-milestone
run there:

```
$ node ~/.claude/skills/threadmill/bin/bootstrap-agents.mjs .ledger/planning-weekly-objective-tz/milestones
wrote /…/hooper-api/.ledger/agents/ap2-remove-upcoming-target.json
… 15 files …
bootstrap-agents: prefilled 15 agent file(s). Review owns/depends_on, then commit via safe-write.mjs.
```

Fifteen agent files written into a legacy tree. **No error, no warning, no migrate hint.** The run
was then hand-assembled around that path — `run.json` written next to it — and the legacy name
propagated into every milestone document and every peasant brief before a human noticed and asked
why it said "ledger".

The `--migrate-legacy` machinery works fine; it was simply never reached, because the entry point
that starts a run does not perform the check the contract promises.

## Why the existing remediation did not cover this

PR #35 (`repair/comprehensive`) merged the ledger-eradication work, and
`docs/handoffs/2026-07-12-ledger-eradication-and-silent-entrypoint-guard.md` correctly identified
the SKILL.md prose and the `LEDGER_BEATS_DIR` env precedence as the steering problem. Both are
fixed. This is a **third, separate** path that survived: not prose, not an env override, but a bin
whose own resolution policy still predates the hard-error rule.

`resolveSafeDir` in `bootstrap-agents.mjs` says it "mirrors safe-write.mjs's resolveSafeDir" — it no
longer does. That divergence is the whole defect.

## Proposed fix

1. Make `bootstrap-agents.mjs` use the same resolution policy as `safe-write.mjs`: a legacy-only
   repo is a **hard error** naming `--migrate-legacy`, not a silent fallback. If the two tools are
   meant to share the policy, they should share the function rather than each carry a copy that can
   drift — the copy is what drifted here.
2. Add a regression test pinning the contract in one place: given a repo with `.ledger/` and no
   `.safe/`, **every** bin that resolves a record dir exits non-zero with the migrate hint. A test
   that enumerates the bins is what stops a fourth path from surviving the next sweep.
3. Consider whether Phase 0's boot ritual should probe for a legacy dir explicitly. Today the hard
   error only fires when a bin happens to be invoked; an orchestrator that hand-writes `run.json`
   (as happened here) can complete a whole bootstrap without touching one.

## Repro

```bash
mkdir -p /tmp/legacy-repo/.ledger/planning/milestones && cd /tmp/legacy-repo && git init -q
# add one safe-ready milestone document under .ledger/planning/milestones/
node ~/.claude/skills/threadmill/bin/bootstrap-agents.mjs .ledger/planning/milestones
# observed: writes .ledger/agents/*.json, exit 0, no warning
# expected: exit non-zero, "legacy record dir — run safe-write.mjs --migrate-legacy"
```

## What the reporting run did meanwhile

Migrated by hand, and the migration is worth repeating because it exercised the documented ritual:
`git mv .ledger .safe` on a dedicated local `safe` branch inside a `_safe` worktree (decisions
0101/0102), leaving `master` untouched. History followed the files. The `_ledger` → `_safe` worktree
re-registration ritual documented in `safe-write.mjs` was not needed here because the worktree was
created fresh rather than moved — but it is worth noting that the ritual's own documentation lives
in a bin header, where an agent doing a manual migration is unlikely to find it.
