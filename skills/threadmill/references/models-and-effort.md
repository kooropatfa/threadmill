# Models & effort per role — the run's model plan

Different roles in a run need different strengths:

- **Planning and orchestration** reward the strongest model.
- **Peasant implementation** of a well-specified milestone often goes faster and cheaper on a
  quicker model.
- **The finisher** (simplify and review) rewards a strong model again, because it is the last line
  before a human.

Threadmill therefore resolves a **model plan** once per run, and the operator decides it.

## 1. When it is asked

**Once per run, before the first work starts:** before Wave 1 launches, or before Phase 4 in an
inline or single-agent run. It is folded into the entry gate, together with the work item
(`references/work-in-public.md`), and it is never a mid-run question.

**Skip the question when an answer already exists:**
- `field.yml models:` pins every role; or
- `run.json.models` exists, i.e. this is a resumed run. Never re-ask on resume.

**Per milestone:** a milestone document may carry optional frontmatter, `model:` and/or `effort:`.
This lets a hard migration milestone get the strong model while the rest run fast. The override
beats the run's Peasant default for that member only. Planners may set it (`planning-contract.md`);
the operator sees the overrides in the same question.

## 2. The question

Ask the question `[cap:ask_user]` in the operator's language, with presets first and the recommended
one marked:

| Preset | Threadmill / planning | Peasants | Finisher (simplify + review) |
|---|---|---|---|
| **Balanced (recommended)** | strongest model · `xhigh` | fast model · `high` | strongest model · `high` |
| **Max everywhere** | strongest · `max` | strongest · `max` | strongest · `max` |
| **Fast** | strongest · `high` | fast · `medium` | strongest · `high` |
| Custom | ask each role | | |

- Name concrete models from what the harness offers. On Claude Code that is the `Agent` tool's
  `model` values (e.g. `opus`, `sonnet`, `haiku`, `fable`). On Codex it is `-m <model>` plus
  `-c model_reasoning_effort=<level>`.
- Never invent a model name.
- "Ultra" in the operator's words means effort `max`. `/code-review ultra` is a different, billed
  thing and is never auto-run.

In the **same question**, ask for the **finisher order**:
- **simplify → review (recommended).** The review sees the final code, so anything simplify broke
  gets caught.
- **review → simplify.** The simplify diff then gets one more quick review pass, because unreviewed
  changes never go to push.

Stored in `workflow.finisher_order`.

## 3. Where the answer lives

- **`run.json.models`** is the run's plan. The Threadmill writes it via safe-write. In a single-agent
  run, it goes in the handoff under `## Work in public` as `- **Model plan:** …`.
- If the operator says "remember this", the answer also goes to **`field.yml models:`**, as
  defaults for future runs, via `field-config.mjs --set`.
- Record it in the handoff so a successor uses the same plan.

## 4. How each role gets its model

| Role | Mechanism | Degraded mode |
|---|---|---|
| **Threadmill** (this session) | Cannot switch itself. If the session model or effort differs from the plan, tell the operator once: `/model <m>` and `/effort <level>` (or start with `claude --model <m> --effort <level>`). | Proceed on the current model and record it. |
| **Planners** (`/threadmill-parallel-planning`) | `[cap:model_select]` / `[cap:effort_select]`: pass `model` + `effort` on each planner dispatch. | Inherit the session model. |
| **Peasants, Auto mode** | Pass `model` + `effort` on dispatch (Claude Code `Agent` tool; Codex `-m` / `-c model_reasoning_effort`). Apply the milestone override first. | Inherit, and say so in the status table's task cell. |
| **Peasants, Manual mode** | Put the flags into the paste command: `claude --model <m> --effort <level> …` / `codex -m <m> -c model_reasoning_effort=<level> …`. | The operator picks in their terminal. |
| **Finisher** | Run `/simplify` and `/code-review <effort>` `[cap:slash_review]` in a dedicated finisher subagent dispatched with the plan's finisher model and effort, in the Peasant's worktree, in the chosen order. It applies the fixes as atomic commits. | Run the finisher in the current session and record which model actually did it. |

A skill instruction counts as the explicit request that the harness requires before setting an
agent's effort. The model plan **is** that instruction, so set effort only from the plan, never on a
whim.

## 5. Knobs (`field.yml`)

```yaml
models:
  ask: once_per_run          # once_per_run | never (use the pins / inherit)
  threadmill: ""             # model id for the orchestrating session (advice only; "" → ask)
  threadmill_effort: ""      # "" | low | medium | high | xhigh | max
  planner: ""                # parallel-planning subagents
  planner_effort: ""
  peasant: ""                # default for every Peasant (a milestone's model:/effort: overrides)
  peasant_effort: ""
  finisher: ""               # simplify + review
  finisher_effort: ""
workflow:
  finisher_order: simplify-then-review   # simplify-then-review | review-then-simplify
```
