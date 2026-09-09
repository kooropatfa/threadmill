---
id: 20260909-2300-claude-model-alias-silently-resolves-to-sonnet
title: `--model haiku` is accepted and silently runs claude-sonnet-5 — the confer record names a model that never ran
status: open
type: bug
origin: "run:open-pr-repair · found by ca4 during the live-proof round (confer 2026-09-09-2130-claude-adapter-live-proof)"
priority: high
created: 2026-09-09T23:00:00Z
updated: 2026-09-09T23:00:00Z
cites: ["§3.4", "§7.9", "decision:1800"]
---
# The `haiku` alias resolves to Sonnet, and the confer record does not notice

## What was measured

`ca4` probed every alias with a 5-token call plus a `zz-control` negative:

| passed | actually ran |
|---|---|
| `opus` | `claude-opus-5` ✓ |
| `sonnet` | `claude-sonnet-5` ✓ |
| `fable` | `claude-fable-5-1` ✓ |
| **`haiku`** | **`claude-sonnet-5`** ✗ |
| `zz-control` | refused — `[claude-code:unrecognized_model]` |

The control proves the check is real: an unknown name IS rejected, so `haiku` is not falling through
an absent validation — it is being *accepted and remapped*.

## Why it matters

A confer's frontmatter records `models: { claude=haiku }`. That is the durable, git-tier claim about
which model produced the review. It would be **false**, and falsely cheap: Haiku was requested,
Sonnet ran, Sonnet was billed. `CLAUDE_MODEL_ALIASES` offers `haiku` as a first-class alias, so
nothing in the interface warns the caller.

This is the same shape as the defect class this whole run repairs: a claim recorded as verified when
the thing verified was something else. Here it lands in the one artifact whose entire purpose is to
say who reviewed what.

## Suggested fix

Two independent halves, either is useful alone:

1. **Record what ran, not what was asked.** The Claude adapter should read the resolved model back out
   of the response envelope and write *that* into the confer frontmatter, with the requested alias
   kept beside it when they differ.
2. **Refuse or warn on a remap.** If an alias resolves to a different family than its name implies,
   say so loudly at the first call rather than silently.

## Scope note

Out of doc — the anchor covers #37's *unproven happy path* (§7.9, closed by `ca4`'s PROVEN verdict),
not the alias table underneath it. Recorded here rather than folded into a milestone. Natural owner:
whoever next holds `bin/confer.mjs` — `ca3` is in the same area and is already writing the label this
adapter earned, so it is the obvious place to thread it.
