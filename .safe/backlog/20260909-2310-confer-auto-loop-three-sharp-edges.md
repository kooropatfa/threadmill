---
id: 20260909-2310-confer-auto-loop-three-sharp-edges
title: Three sharp edges in the confer Auto loop — a fail-open schema, a self-collision in roles, and dirty prose
status: fixed
type: bug
origin: "run:open-pr-repair · found by ca4 while running the first real --with claude round"
priority: medium
fixed_by: fc1  # run finish-the-class, PR #47
created: 2026-09-09T23:10:00Z
updated: 2026-09-10
cites: ["§3.4", "decision:1800"]
---
# Three edges the first live Claude round exposed

None blocked the round; all three were hit by the first person to actually drive the loop end to end.

## 1. `--json-schema` fails OPEN, and a foreign call is spent proving it

`--json-schema "$(cat <path>)"` with a bad path passes an **empty string**, and the call proceeds
**unschema'd**: exit 0, no `structured_output`, and the Auto loop only discovers this after paying for
the call. `ca4` lost one live call to exactly this — `$TMPDIR` resolves differently inside and outside
the Bash sandbox, so the `cat` produced nothing.

**Fix:** the Auto loop asserts the schema file exists and is non-empty *before* spending a foreign
call. One `test -s` ahead of the spawn.

*Silver lining, worth keeping:* the accident proved `cmdExtractReply`'s third guard live —
`confer: claude success response has no structured_output`, exit 3 — and a sandboxed call proved the
first guard (an `is_error:true` body under `subtype:"success"`).

## 2. `--with claude` derives the participant list `claude,claude`

`as` defaults to the host role, which is `claude` when the host IS Claude Code. So inviting Claude as
the foreign participant produces two identically-named participants; `--open` accepts it and the
round-robin token then has no way to name one speaker. `ca4` worked around it with `as=ca4`, and the
runbook says nothing about the collision.

**Fix:** `--open` refuses a duplicate role name, with the remedy in the message (`--as <something
else>`); and the confer runbook says so where it documents `as`.

## 3. Schema-valid is not clean

The round's turn-4 `prose` ended with a literal `</prose>\n</invoke>\n` — leaked scaffolding from the
foreign model's own output format. It is schema-valid, `--extract-reply` accepted it, and it was
scribed into the transcript verbatim.

**Fix:** strip trailing tag-like scaffolding at the extract boundary, or at minimum note in the
protocol that schema validation constrains *shape*, never *content* — a distinction this repo has
already been bitten by once (audit §4.5).

## Scope note

Out of doc, hence a backlog ticket rather than a milestone. Natural owner: `bin/confer.mjs` /
`references/confer-protocol.md` — the `confer-adapter` area, after `ca3`.

## Fixed

Closed by `fc1` in run `finish-the-class` (PR #47). --check-schema fails closed on absent/empty/whitespace/not-JSON/wrong-contract with EMPTY stdout (S47g); --open refuses a duplicate role naming --as (S47f); --extract-reply strips trailing scaffolding (S47d). fc1 also found the guard was implemented while NOTHING in the runbook ran it, and wired the preflight into Auto step 3.

Stamped by the orchestrator at run close, after verifying the evidence on `main` — the previous
close left every one of these reading `open` while the code was already merged, which is the exact
`tracked_by:`/`fixed_by:` discipline this run locked and then failed to apply to itself.
