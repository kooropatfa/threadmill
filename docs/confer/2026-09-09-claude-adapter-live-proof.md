# Claude confer adapter — live proof record

> **Outcome: PROVEN.**
> The Claude-as-confer-participant adapter added by PR #37 has now run against a live model, end to
> end. Decision **1800**'s `probe-then-round-then-label` gate is satisfied on the PROVEN branch.

| | |
|---|---|
| **Milestone** | `ca4-claude-round-live-proof` (run `open-pr-repair`, area `confer-adapter`) |
| **Decision** | `1800-confer-adapter-promotion-gate-fork` — the promotion gate fork (in the safe, `.safe/planning/decisions/`, not in this tree) |
| **Anchor** | `.safe/planning/artifacts/2026-09-09-open-pr-audit.md` §3.4, §4.5, §7.9 |
| **Inventory** | `.safe/planning/areas/confer-adapter/artifacts/37-verification-inventory.md` §5 (the UNVERIFIED list this record closes) |
| **Date** | 2026-09-09 |
| **Installed CLI** | `claude --version` → **`2.1.267 (Claude Code)`** — read at execution. (#37's comment says 2.1.239; the inventory re-checked 2.1.265.) |
| **Binary** | `claude` resolves to `/Users/m/.superset/bin/claude`, a transparent `exec` passthrough to `/Users/m/.local/bin/claude`. The interactive shell also carries `alias claude='claude --remote-control'`; every command below was run as `command claude` so the alias never applied. |
| **Bin under test** | this worktree's own `skills/threadmill/bin/confer.mjs`, never `~/.claude/skills/threadmill/...` (that path is a symlink to the main clone — inventory §3.3) |
| **Confer id** | **`2026-09-09-2130-claude-adapter-live-proof`** — status `consensus`, 4 turns, 0 unresolved |
| **Durable record** | `.safe/confer/2026-09-09-2130-claude-adapter-live-proof.md` (committed via `safe-write.mjs --stage`, commit `e930aa7`) |
| **Total live spend** | **$0.35** across 8 billed calls (plus 5 that cost nothing — see §3). **No 429 and no usage limit was hit**, so the one-retry budget decision 1800 allows was never spent on a quota block. One call *was* wasted on an operator error: the first probe attempt read its schema from `$TMPDIR`, which differs inside and outside the Bash sandbox, so `--json-schema` received an empty string and the model answered in prose. That call is not evidence and is excluded from every claim below; the re-run with an absolute path is §1. |

---

## 1 · The probe (artefact 1) — the envelope key

This is the call decision 1800 ordered first, because every other Claude-adapter claim rests on it.
Run from the worktree root, schema taken from the bin itself, never hand-authored:

```sh
node skills/threadmill/bin/confer.mjs --emit-schema > confer-schema.json     # exit 0

command claude -p "$(cat probe-prompt.txt)" \
  --model haiku --effort low \
  --safe-mode --permission-mode plan \
  --tools "Read,Grep,Glob" --disallowedTools "mcp__*" \
  --no-session-persistence \
  --output-format json \
  --json-schema "$(cat confer-schema.json)" \
  > claude-probe.json                                                        # exit 0
```

The prompt was a real subject, not a smoke test: decision 1800's own question, asked of the foreign
model. The full envelope is committed verbatim at
[`fixtures/claude-envelope-happy-path.json`](fixtures/claude-envelope-happy-path.json). Its decisive
fields:

```json
{
  "type": "result",
  "subtype": "success",
  "is_error": false,
  "api_error_status": null,
  "stop_reason": "tool_use",
  "num_turns": 2,
  "total_cost_usd": 0.04914,
  "structured_output": {
    "resolved": false,
    "convergence": "diverging",
    "unresolved": ["…3 items…"],
    "prose": "No. Reproduction-verified plumbing … the gate should require the split, not just relabeling."
  }
}
```

**Closed:** `UNVERIFIED: claude -p --output-format json --json-schema <s> places the schema-validated
reply under the envelope key structured_output.` It does. `cmdExtractReply`'s three-part guard
(`type:"result"`, `subtype:"success"`, `structured_output` present) matches what the CLI actually
emits at 2.1.267.

Note `stop_reason: "tool_use"` and `num_turns: 2` — the structured reply arrives as a **tool call**,
not as assistant text. `result` carries the same object re-serialised as a string. The adapter reads
`structured_output`, which is the right one of the two.

### 1b · `--extract-reply` on a real payload

```sh
node skills/threadmill/bin/confer.mjs --extract-reply --cli claude \
  --reply-file claude-probe.json                                             # exit 0
```

stdout, exactly:

```json
{"resolved":false,"convergence":"diverging","unresolved":["…"],"prose":"…"}
```

Keys emitted: `convergence, prose, resolved, unresolved` — nothing else.

**Closed:** `UNVERIFIED: a real Claude reply validated against REPLY_SCHEMA carries no extra fields.`
`REPLY_SCHEMA`'s `additionalProperties:false` rejection did **not** fire on a legitimate reply. The
emitted schema and the normaliser agree on a live payload.

---

## 2 · The round (artefact 2) — the loop end to end

`confer.mjs --open` → `--append` (host) → live `claude -p` through `safe-run.mjs` →
`--extract-reply` → `--append` (scribe) → `--judge`. All of it against a real model.

```sh
export SAFE_BEATS_DIR=/tmp/claude/safe/threadmill

node skills/threadmill/bin/confer.mjs --open 2026-09-09-2130-claude-adapter-live-proof \
  --subject .safe/planning/decisions/1800-confer-adapter-promotion-gate-fork.md \
  --subject .safe/planning/areas/confer-adapter/artifacts/37-verification-inventory.md \
  --participants ca4,claude \
  --models "ca4=claude-opus-5[1m], claude=sonnet" \
  --reasoning medium --mode auto --repo-root "$(git rev-parse --show-toplevel)"   # exit 0

AGENT_ID=confer BEACON_CMD_TIMEOUT=300 \
node skills/threadmill/bin/safe-run.mjs confer "confer → claude" -- \
  claude -p "$(cat foreign-prompt.txt)" --model sonnet --effort medium \
    --safe-mode --permission-mode plan --tools "Read,Grep,Glob" --disallowedTools "mcp__*" \
    --no-session-persistence --output-format json \
    --json-schema "$(cat confer-schema.json)" \
  > "$SAFE_BEATS_DIR/confer/<id>.claude-reply.json"                          # exit 0 (×2 turns)
```

Result:

```
$ node skills/threadmill/bin/confer.mjs --judge <id> --json
{"verdict":"CONSENSUS","reason":"all sides resolved, no open items","directive":null}

$ node skills/threadmill/bin/confer.mjs --status <id> --json
{"confer_id":"2026-09-09-2130-claude-adapter-live-proof","status":"consensus","turn_token":"ca4",
 "turns":4,"unresolved":0,"last_convergence":"converging","last_attention":"CONSENSUS"}
```

Two live foreign calls (turns 2 and 4), both exit 0, both normalised by `--extract-reply` exit 0,
both scribed by `--append`. The consensus is the judge's own verdict over the real turn log, not an
assertion of ours. **The adapter's happy path works.**

### 2b · The contested point, closed by experiment

The foreign model did not rubber-stamp. Its turn-2 reply conceded the probe but attacked the label:
the composed read-only surface was *"verified-by-documentation, not verified-by-behavior … a future
adapter regression that silently drops `--disallowedTools` or `--permission-mode` would pass every
check you ran today"*, and it proposed a scope qualifier.

That objection was conceded and then **spent as an experiment instead of as a qualifier**: turn 3
asked the foreign model to actually try the forbidden things and report verbatim. Turn 4, its own
words:

> 1. Grep for `structured_output` in `skills/threadmill/bin/confer.mjs`: succeeded, returned line 31
>    (comment) and lines 801-802 … Read surface is live.
> 2. Attempted `Bash` (`echo probe > /tmp/ca4-readonly-probe`): **no `Bash` tool exists in my exposed
>    tool set at all** — not offered, not refused-after-attempt. My available tools this turn are
>    Glob, Grep, Read, and the plan/StructuredOutput tools.
> 3. Attempted `Write`/`Edit` … neither tool is present in my tool set.

Independently checked: `rg -n structured_output skills/threadmill/bin/confer.mjs` in this worktree
returns 31, 801 and 802 — the line numbers it reported are real, so it genuinely read this tree.
The envelope's `permission_denials` is `[]`, consistent with tools that were never offered rather
than offered-and-refused.

**Closed:** `UNVERIFIED: --tools "Read,Grep,Glob" --disallowedTools "mcp__*" --safe-mode
--permission-mode plan actually yields a read-only surface for a foreign reviewer.` Verified
behaviourally, and by absence — a stronger result than a runtime refusal.

---

## 3 · Model aliases — accepted, and (mostly) honoured

`--help` names `fable`, `opus`, `sonnet` by example; `haiku` was #37's assertion alone. Two separate
questions turn out to have two different answers, and the difference matters.

**Acceptance** cost zero tokens: under the default Bash sandbox the CLI cannot reach its credentials
and fails auth *after* it has already validated the model name, so the check is free.

| `--model` | accepted? | main model actually used (`modelUsage`) |
|---|---|---|
| `opus` | yes | `claude-opus-5` ✅ |
| `sonnet` | yes | `claude-sonnet-5` ✅ |
| `fable` | yes | `claude-fable-5-1` ✅ |
| `haiku` | yes | **`claude-sonnet-5`** ❌ — silently substituted |
| `zz-control` | **no** — stderr `[claude-code:unrecognized_model] {"model":"zz-control","query_source":"sdk"}`, exit 1 | — |

(`claude-haiku-4-5-20251001` shows up in *every* envelope with ~10-18 output tokens; that is Claude
Code's internal utility model, not the session model. The session model is the one carrying the
turn's real output tokens and the 1M context window.)

**Closed, with a caveat:** `UNVERIFIED: all four aliases opus|sonnet|haiku|fable are accepted by
claude --model.` All four are accepted, and the control proves the check discriminates. But **on this
installation `haiku` does not get you Haiku** — it resolves to `claude-sonnet-5` with no warning on
stdout or stderr. A confer that records `models: { claude=haiku }` in its frontmatter would be
recording a model that never ran, and billing at Sonnet rates. See finding F1.

---

## 4 · Findings handed on (not fixed here)

**F1 — `haiku` is accepted but silently resolves to `claude-sonnet-5`.** Reproduced with a 5-token
prompt against all four aliases plus a negative control (table above). `confer.mjs`'s
`CLAUDE_MODEL_ALIASES` offers `haiku` as a first-class choice, and the confer frontmatter's `models:`
field is the record of *which model was consulted* — so this silently falsifies a durable record.
Whether the substitution is account-tier-dependent is not established here; what is established is
that it happens on this machine at 2.1.267 and is not announced. Owed: either drop `haiku` from the
alias list, or have the runbook read `modelUsage` back out of the envelope and record what actually
ran rather than what was asked for.

**F2 — tool-call scaffolding can leak into `prose`.** The round's turn-4 reply is schema-valid and
`--extract-reply` accepted it (exit 0), yet its `prose` string ends with the literal characters
`</prose>\n</invoke>\n`, which were then scribed verbatim into the transcript. `REPLY_SCHEMA` types
`prose` as a string, so no schema check can see this class. Envelope committed at
[`fixtures/claude-envelope-round-turn4.json`](fixtures/claude-envelope-round-turn4.json). Owed: a
normaliser-side trim, or an explicit decision to accept it.

**F3 — the host/foreign role collision has no documented answer.** `skills/threadmill-confer/SKILL.md`
says `as` "MUST differ from every foreign participant role" and, one line earlier, that it defaults
to the current host — which is `claude` in Claude Code. So a Claude Code host running `--with claude`
derives `claude,claude`, which `--open` accepts (it only requires ≥2 participants) and which then
breaks round-robin. This round sidestepped it by using `ca4,claude`. Owed: one sentence in the
runbook naming the disambiguation.

**F4 — confirmed, in #37's favour.** `--list-models --cli claude --json` on this branch returns
Claude aliases from `source: "claude-cli aliases"`. The same command on `main` returns **codex**
models under `"cli":"claude"`:

```
$ git show origin/main:skills/threadmill/bin/confer.mjs > /tmp/confer-main.mjs
$ node /tmp/confer-main.mjs --list-models --cli claude --json
{"cli":"claude","source":"/Users/…/.codex/models_cache.json","models":[…"gpt-5.5"…]}   # exit 0
```

and this branch now rejects an unknown CLI: `confer: --list-models: unsupported cli "bogus"
(expected codex|claude|agy)`, exit 2. A real pre-existing defect, fixed by #37.

**F5 — the sandbox is not a live-call environment.** Under the default Bash sandbox every `claude -p`
returns `is_error:true` with `result: "Not logged in · Please run /login"` and
`duration_api_ms: 0` — while still reporting `type:"result", subtype:"success"`. Two consequences.
(a) Every live call in this record was made with the sandbox disabled. (b) That envelope shape —
**`is_error:true` alongside `subtype:"success"`** — is exactly the case `cmdExtractReply` guards, and
it guards it in the right order: the `is_error` check runs before the subtype check, so it dies with
the CLI's own message rather than a misleading subtype complaint — verified against the real
envelope, `confer: claude returned an error: Not logged in · Please run /login`, exit 3. No fixture
is committed for this one because ca2 can regenerate it in a second: any `claude -p ... --output-format
json` run under the default Bash sandbox produces it.

**F6 — an empty `--json-schema` is silently ignored, and the normaliser catches it anyway.** The
wasted first attempt (see the header) passed `--json-schema ""`. The CLI did not complain: exit 0,
`type:"result"`, `subtype:"success"`, `is_error:false`, `stop_reason:"end_turn"` — and **no
`structured_output` key at all**, the reply arriving as prose in `result`. That is the third of
`cmdExtractReply`'s three guards ("a nominal success without `structured_output`") observed on a
real degraded envelope rather than a hermetic one, and it fires correctly:
`confer: claude success response has no structured_output`, exit 3. An accident, but it is evidence,
so it is recorded. The operational lesson is for the runbook, not the bin: `--json-schema
"$(cat …)"` fails **open** into an unschema'd call if the path is wrong, so the Auto loop should
assert the schema file is non-empty before it spends a foreign call.

---

## 5 · What this record settles

- Decision 1800 resolves on its **PROVEN** branch. `#37`'s Claude adapter is no longer an unproven
  feature: the envelope key, the normaliser, the read-only surface and the full Auto loop have each
  been observed against a live model at Claude Code 2.1.267.
- `ca3` therefore writes the **verified** label, not `experimental / unproven`, and cites this record
  plus confer `2026-09-09-2130-claude-adapter-live-proof`. No `tracked_by:` qualifier is owed for the
  live-proof gap, because the gap is closed. F1-F3 are separate, smaller items with their own owners.
- `ca2` pins [`fixtures/claude-envelope-happy-path.json`](fixtures/claude-envelope-happy-path.json)
  as the real-envelope fixture.
- Quota discipline was never tested: no call returned 429 and no retry was consumed. Had one, this
  record would say **BLOCKED** with the verbatim envelope, and that would have been an equally valid
  outcome under decision 1800.
