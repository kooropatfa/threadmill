---
name: threadmill-confer
description: Use to have a foreign AI CLI (Claude Code, Codex, Gemini via agy, Copilot, or custom) discuss a plan or solution with you in the SAME worktree until you reach consensus on the best approach — a threaded, turn-disciplined cross-model conversation that ends on agreement or escalates to the user, never loops forever. Works standalone (a single worktree, no safe run) and as an optional plan-review hook inside a Threadmill run. Triggers on "/threadmill-confer", "/traktor-confer", "/threadmill-c", "/t-confer", "/t-c", "confer with claude", "confer with codex", "have claude review the plan", "have codex review the plan", "discuss the design with another model", "cross-model review", "let various models discuss the solution", "get a second model's opinion on this plan". Read-only for the foreign model — it comments, never edits.
---

# /threadmill-confer — cross-model design discussion

You — the **host**, running in Claude Code, Codex or OpenCode (the harnesses the installer
supports) — and a foreign AI CLI talk through a plan or solution **in turn**, in one worktree, until you
**reach consensus on the best approach** — politely, fast, and without talking over each other. The
rapid back-and-forth lives in the off-git beat tier; only the distilled outcome is committed, once.
This file is the **runbook**; all formats, the handshake, the termination math, N-party discipline,
and the durable record are in the `threadmill` skill — `$THREADMILL_SKILL_ROOT/references/confer-protocol.md`.

Resolve `THREADMILL_SKILL_ROOT` from the **actual installed skill locator used by this host**: its
sibling `threadmill` directory (rule and snippet: `$THREADMILL_SKILL_ROOT/references/agent-runtime-adapters.md` §1 —
normally `~/.claude/skills/threadmill` for Claude Code or `~/.codex/skills/threadmill` for Codex).
Export it once and invoke every helper from
`"$THREADMILL_SKILL_ROOT/bin"`. Never assume the helpers live in the project repo, and never select
the install root based on the *foreign* CLI.

**Read-only is a hard rule.** The foreign model may read the whole repo for context but **only
comments — never edits**. Codex uses `--sandbox read-only`; Claude Code uses `--safe-mode`,
`--permission-mode plan`, and a tool allowlist of `Read,Grep,Glob`; a manual model gets the same rule
in its paste-brief.

## Inputs (from the invocation, ask only what's missing)

- **subject** (required) — the artifact under discussion: a plan/RFC path, or a `diff: <range>`.
  Repeatable. The whole worktree is implicit read context; the subject is the *primary* focus.
- **with** — the foreign CLI(s): `claude` (Claude Code; verified Auto — proven end to end against a
  live model at 2.1.267: `docs/confer/2026-09-09-claude-adapter-live-proof.md`, confer
  `2026-09-09-2130-claude-adapter-live-proof`), `codex` (verified Auto),
  `agy` (verified Auto — the Gemini surface), `copilot` (**Manual only** — `manual_only: true`, no
  headless path, no model list), or any CLI defined in `field.yml
  multi_agent.confer.adapters`. **Accepts more than one** — `--with claude,agy` (or a natural
  "discuss X with Claude and Gemini") runs all of them
  as foreign participants in one round-robin thread. **Name mapping:** `gemini` → the `agy` adapter
  (agy is the working Gemini surface; there is no separate gemini adapter). **Resolve each adapter**
  by merging `field.yml` adapters OVER the built-ins (shape: `$THREADMILL_SKILL_ROOT/references/confer-protocol.md` →
  Foreign-CLI adapters); the adapter gives `cmd`/`args`/`model_flag`/`reply`/`manual_only` — it makes
  the foreign call and lets a user add a CLI in YAML, not by editing this runbook. Any `manual_only`
  adapter forces THAT side into the Manual paste-flow (print its `brief`).
- **model** — WHICH model the foreign CLI runs (e.g. `gpt-5.5`). **Ask the user** (see "Choose the
  foreign model" below) unless they named one in the invocation or `field.yml` pins `default_model`.
- **reasoning** — the foreign model's reasoning effort (`low`/`medium`/`high`/`xhigh`, plus any
  model-specific level the CLI reports). Ask alongside the model; default to the model's own default
  or `field.yml default_reasoning`. Claude Code receives it through `--effort`.
- **mode** — `auto` (you drive a one-shot foreign call per turn) or `manual` (the user runs the
  foreign CLI live in a second terminal). Default `auto` for `claude`, `codex`, and `agy`; manual
  for unverified adapters.
- **as** — your display role. Default to the current host (`claude` in Claude Code, `codex` in
  Codex). It MUST differ from every foreign participant role.

If a Threadmill run is present, read `field.yml multi_agent.confer` for the defaults: **`default_cli`**
(the foreign CLI when `--with` is omitted), **`default_participants`** (extra models invited by
default, e.g. `[codex, agy]`; `[]` → just `default_cli`), `default_model`, `default_reasoning`,
`default_mode`, and the loop knobs. Env mirrors are `CONFER_*` (loop knobs only; the rest are
agent-read).

## Choose the foreign model (ask the user)

Unless the model is already fixed (named in the invocation, or `field.yml` pins both
`default_model` and `default_reasoning`), ask the user which model to collaborate with — offering
**real, current** choices, not a guessed list:

1. List what the foreign CLI actually offers — pass `--cli` matching the chosen `--with`:
   ```sh
   node "$THREADMILL_SKILL_ROOT/bin/confer.mjs" --list-models --cli <claude|codex|agy> --json
   ```
   `--cli codex` (default) reads codex's `~/.codex/models_cache.json` (slug + reasoning levels),
   falling back to a small static list if absent. `--cli claude` returns Claude Code's stable
   `opus`/`sonnet`/`haiku`/`fable` aliases (the CLI has no model-list command; a full model ID remains
   valid user input). `--cli agy` runs `agy models` and parses each
   "Name (Reasoning)" line (agy bakes reasoning into the model name, so the full string is the slug
   you pass to `agy --model`). Without `--json` it prints a human-readable version.
   **Copilot and custom adapters:** `--list-models` rejects them (`unsupported cli`). Skip the listing
   and ask the user to type the model name, or use `field.yml default_model`.
2. Present the models as the options (slug + display name), and — once the model is picked — its
   allowed reasoning levels as a second question (default to the model's `default_reasoning`; for agy
   the reasoning is already part of the chosen name, so skip the second question). Use the
   `ask_user` capability (`AskUserQuestion` in Claude Code; a direct question elsewhere —
   `agent-runtime-adapters.md`); let the user pick or type a slug not in the list.
3. Carry the chosen `<model>` and `<reasoning>` into Open (frontmatter) and into every foreign call.

## Open the confer

1. Resolve the beats dir (env `SAFE_BEATS_DIR`, else `local_beats_dir` from `field.yml`, else the
   default `/tmp/claude/safe/<repo-slug>/`) and **export it for the whole confer session** so
   `confer.mjs` and every path you build (schema file, codex reply, transcript reads) agree on ONE
   dir — without this, a custom `local_beats_dir` is honored only at Close and the state splits
   (a legacy `LEDGER_BEATS_DIR` is still honored on read, but never export it — export the `SAFE_`
   name so new records land in the current beats tier):
   ```sh
   export SAFE_BEATS_DIR=<resolved-beats-dir>
   ```
   Mint `<confer-id>` = `<YYYY-MM-DD-HHMM>-<subject-slug>` (slug = `[A-Za-z0-9._-]` only — the bin
   rejects `/` or `..`).
2. **Open first** (this creates `<beats>/confer/`):
   ```sh
   node "$THREADMILL_SKILL_ROOT/bin/confer.mjs" --open <confer-id> \
     --subject <path-or-diff> [--subject …] \
     --participants <as>,<with> \
     --models "<as>=<your-model>, <with>=<model>" \
     --reasoning <reasoning> \
     --mode <auto|manual> --repo-root "$(git rev-parse --show-toplevel)"
   ```
   `--models` records both sides' models for the record; `--reasoning` is the foreign model's effort
   the Auto loop replays on every call.
3. Then write the output schema (Auto only) from the single source of truth — don't hand-author it.
   `--open` already made `<beats>/confer/`, so the redirect lands:
   ```sh
   node "$THREADMILL_SKILL_ROOT/bin/confer.mjs" --emit-schema > "$SAFE_BEATS_DIR/confer/confer-schema.json"
   ```
   It is the fixed reply contract `{ convergence: converging|stuck|diverging, resolved: bool,
   unresolved: [string], prose: string }` — the exact fields the judge reads — so it never drifts.

## Auto loop (you are the scribe for both sides)

Run this loop **in this session** — never a detached process (the clock-1 rule). Each iteration:

1. **Your turn.** Write your comment/proposal/counter to a temp file, then:
   ```sh
   node "$THREADMILL_SKILL_ROOT/bin/confer.mjs" --append <confer-id> --as <as> \
     --turn-body-file <tmp> --convergence <converging|stuck|diverging> \
     --resolved <true|false> --unresolved <comma,list>
   ```
   **Need the human?** When either side concludes the user must decide (a product call, two
   incompatible directions), append that turn with `--attention NEED-USER`. The judge treats
   NEED-USER as a first-class, immediate ESCALATE (no looping or turn-count needed) → go to
   **Escalate**.
2. **Build the foreign prompt** to a file: the fixed brief (your role; the subject paths; "read-only:
   read the whole repo for context but only comment, do not edit"; the strict-output reminder) **plus
   the entire current transcript** (`local_beats_dir/confer/<confer-id>.md` — the foreign model has
   no session, so the thread IS its context). If the judge raised `LOOPING` last turn, prepend the
   summarize-and-decide directive (`confer.mjs --judge … --json` returns it).
3. **Call the foreign CLI** through `safe-run.mjs` (timeout / stdin-safe / honest exit code /
   beats), built from the resolved adapter, with the prompt as the **positional arg** when
   `positional_prompt: true` (`safe-run.mjs` forces `stdin: ignore`, so a `< prompt-file` redirect
   is swallowed and `cmd -` would fail "No prompt provided"). How the reply is captured depends on
   the adapter's **`reply`** field:

   **`reply: schema` (codex)** — `--output-schema` forces machine-exact JSON to `-o <file>`:
   ```sh
   AGENT_ID=confer BEACON_CMD_TIMEOUT=300 \
   node "$THREADMILL_SKILL_ROOT/bin/safe-run.mjs" "confer → codex" -- \
     codex exec "$(cat <prompt-file>)" --sandbox read-only --skip-git-repo-check \
       -m <model> -c model_reasoning_effort=<reasoning> \
       -C "$(git rev-parse --show-toplevel)" \
       --output-schema "$SAFE_BEATS_DIR/confer/confer-schema.json" \
       -o "$SAFE_BEATS_DIR/confer/<confer-id>.codex-reply.json"
   ```

   **`reply: structured-json` (Claude Code)** — Claude Code validates against the same schema, but
   its `--output-format json` response is an envelope whose normalized reply lives under
   `structured_output`. Run from `<repo-root>`; add `--add-dir <path>` for any designated subject
   outside that root. Keep the tool allowlist read-only:
   ```sh
   AGENT_ID=confer BEACON_CMD_TIMEOUT=300 \
   node "$THREADMILL_SKILL_ROOT/bin/safe-run.mjs" "confer → claude" -- \
     claude -p "$(cat <prompt-file>)" --model <model> --effort <reasoning> \
       --safe-mode --permission-mode plan --tools "Read,Grep,Glob" --disallowedTools "mcp__*" \
       --no-session-persistence --output-format json \
       --json-schema "$(cat "$SAFE_BEATS_DIR/confer/confer-schema.json")" \
     > "$SAFE_BEATS_DIR/confer/<confer-id>.claude-reply.json"

   node "$THREADMILL_SKILL_ROOT/bin/confer.mjs" --extract-reply --cli claude \
     --reply-file "$SAFE_BEATS_DIR/confer/<confer-id>.claude-reply.json" \
     > "$SAFE_BEATS_DIR/confer/<confer-id>.claude-normalized.json"
   ```
   Omit `--effort` only when reasoning is blank. `--extract-reply` rejects an API-error envelope,
   a nominal success without `structured_output`, or schema drift. This semantic validation matters
   because Claude Code can report an API error in JSON even when its process exits zero.

   **`reply: fenced-json` (agy — the Gemini surface)** — agy has no `--output-schema`, so the prompt
   (step 2) MUST end with: *"reply with EXACTLY a fenced ```json block containing
   {convergence, resolved, unresolved, prose} and nothing else"*. Capture stdout, then extract the
   block (`/```json\s*([\s\S]*?)```/`, fallback to the first `{…}`) and `JSON.parse` it. agy bakes
   reasoning into the model NAME (e.g. "Gemini 3.5 Flash (High)"), so there is no reasoning flag:
   ```sh
   AGENT_ID=confer BEACON_CMD_TIMEOUT=300 \
   node "$THREADMILL_SKILL_ROOT/bin/safe-run.mjs" "confer → agy" -- \
     agy -p "$(cat <prompt-file>)" --model "<model>" --sandbox \
     > "$SAFE_BEATS_DIR/confer/<confer-id>.agy-reply.txt"
   ```

   `<adapter.cmd> <adapter.args…>` are fixed per CLI; the agent appends the per-run model (via the
   adapter's `model_flag`) and, when `reasoning_flag` is non-null, the reasoning. Model + reasoning
   come from the confer frontmatter (`models` / `reasoning`) so every turn replays the same choice.
   A non-zero process exit **or failed reply normalization** → retry once; still failing → escalate
   to the user. A valid normalized reply proceeds to scribing.
4. **Scribe the foreign turn.** Take `convergence`/`resolved`/`unresolved`/`prose` from the reply
   (codex: the `-o` JSON; Claude: the normalized `structured_output`; agy: the parsed fenced block —
   machine-exact in every case, no guessing),
   write `prose` to a temp file, then:
   ```sh
   node "$THREADMILL_SKILL_ROOT/bin/confer.mjs" --append <confer-id> --as <with> \
     --turn-body-file <prose-tmp> --convergence <…> --resolved <…> --unresolved <…>
   ```
5. **Judge.** `node "$THREADMILL_SKILL_ROOT/bin/confer.mjs" --judge <confer-id> --json`:
   - `CONTINUE` → loop to 1.
   - `CONSENSUS` → go to **Close**.
   - `LOOPING` → inject the returned directive into the next prompt (step 2); loop once more.
   - `ESCALATE` → go to **Escalate**.
6. **Show the user (live).** When `field.yml multi_agent.confer.live_summary: true` (**default
   true**), after the foreign turn print ONE concise in-session line so the user watches the
   discussion unfold without opening files — built from the just-scribed turn + `confer.mjs --status
   <confer-id> --json`: `· <speaker> (<model>) · <convergence> · resolved <t/f> · <N> open · "<one-line
   gist>"`. With `live_summary_detail: full` print the foreign turn's full prose instead of the gist.
   On the FIRST turn also print the transcript path (`$SAFE_BEATS_DIR/confer/<confer-id>.md`) and a
   `tail -f` hint so the user can follow the raw thread in another pane. Set `live_summary: false` to
   stay quiet (the record at Close still tells the whole story).

## Manual loop (two live sessions, shared file)

1. Print the paste-block for the user's second terminal (substitute the real path):
   ```
   # In a SECOND terminal, in THIS SAME worktree:
   claude --model <model> --effort <reasoning>   # or: codex / agy / copilot
   # then paste:
   Read /tmp/claude/safe/<repo-slug>/confer/<confer-id>.md — the whole thread is your context.
   You are READ-ONLY: read the repo as needed, but only comment, never edit.
   When the last "END-TURN" line says next=<with>, it's your turn. Append your turn below the last
   block, in exactly this shape:

   ## <with> @ <utc-now> · turn <n+1>
   convergence: converging|stuck|diverging
   resolved: true|false
   unresolved: [<open items, or empty []>]

   <your comment>

   <!-- END-TURN turn=<n+1> from=<with> next=<as> token=<as> hash=- -->
   ```
   (The `hash=` field is ignored — `--sync` recomputes the real body hash to register your turn, so
   any placeholder is fine. `next=<as>` MUST name a real participant or `--sync` refuses it.)
2. You take your turns with `confer.mjs --append` (as in Auto step 1). Each beat, **either side**
   runs `node "$THREADMILL_SKILL_ROOT/bin/confer.mjs" --sync <confer-id>` to register the other's
   `.md` edits into the signal lane and flip the token (idempotent by hash).
3. Wait for your turn with `confer.mjs --wait <confer-id> --as <as>` (exit 0 = your turn; 4 =
   timeout; 5 = foreign side silent) — or arm the harness `Monitor` over the `.jsonl`.
4. Judge after each exchange, exactly as in Auto step 5.

## Close (consensus reached)

1. Write the distillation: run `confer.mjs --render-record <confer-id>` to get the record skeleton,
   then **fill the prose sections** (Decision/consensus, Key tradeoffs, Unresolved/deferred) from the
   discussion. This is the one durable artifact — and since the raw transcript is off-git and dies
   with the machine, the record MUST stand alone: capture enough rationale and the contested
   alternatives that a reader who never saw the transcript understands *why*, not just *what*. Empty
   tradeoff/unresolved sections fail this bar.
2. Commit it — **the single git write**:
   - **In a Threadmill run (a record dir exists — `.safe/`, or a legacy `.ledger/`):** `--edit-cmd` runs
     inside the coordination worktree (`_safe`, or a legacy `_ledger`), whose git-toplevel basename is
     that worktree, NOT your repo — so `confer.mjs` there would resolve the WRONG beats dir and not
     find the transcript. **Pass the resolved beats dir into the edit-cmd explicitly** (substitute
     `<beats-dir>` with the dir you resolved at Open — e.g. `/tmp/claude/safe/<repo-slug>`), and
     resolve `<SAFE>` by ASKING the resolver, never by probing with `test -d` (a probe answers for
     whatever tree you happen to be standing in, and silently says `.safe` for a repo with no record
     at all):
     ```sh
     SAFE=$(node "$THREADMILL_SKILL_ROOT/bin/safe-resolve.mjs" --intent write --print dir) || exit 1
     AGENT_ID=confer node "$THREADMILL_SKILL_ROOT/bin/safe-write.mjs" \
       --stage "$SAFE/confer/<confer-id>.md" \
       --edit-cmd "mkdir -p $SAFE/confer && SAFE_BEATS_DIR=<beats-dir> node $THREADMILL_SKILL_ROOT/bin/confer.mjs --render-record <confer-id> > $SAFE/confer/<confer-id>.md" \
       --message "safe(confer): outcome — <subject-slug> (<turns> turns, consensus)"
     ```
     `--intent write` is right here because this step COMMITS: on a legacy-only repo it refuses
     with exit 4 and prints no dir, so the `|| exit 1` stops the step instead of letting an empty
     `$SAFE` through. A confer step that only READS the record would say `--intent read` instead.
     The `mkdir -p $SAFE/confer &&` is REQUIRED: `--edit-cmd` runs after the coordination worktree
     resets to the base branch, where `<SAFE>/confer/` does not exist on the FIRST confer in a repo —
     without it the `>` redirect fails ("No such file or directory") and the confer's only durable
     write never lands.
     (Then hand-fill the prose sections in `<SAFE>/confer/<confer-id>.md` and amend, or render to a
     temp file, fill, and stage that — either way one commit.)
   - **Standalone (no record dir):** write the filled record to `<record_dir_standalone>/<confer-id>.md`
     (the `field.yml multi_agent.confer.record_dir_standalone` knob, default `docs/confer`; if that
     dir's parent doesn't exist, fall back next to the subject) and make one normal atomic commit on
     the current branch. No git repo / user wants no commit → leave it at
     `local_beats_dir/confer/<confer-id>.record.md` and print the path + "ephemeral — copy it to keep it".
3. **Link back.** If the subject is a writable plan/RFC, append one line to it:
   `> Reviewed via confer <confer-id> — see <record-path> (status: consensus).`
4. Tell the user: consensus reached, where the record is, and the headline decision.

## Escalate (no consensus)

The judge returned `ESCALATE` (looping past the grace window, two `diverging` turns in a row, or a
`NEED-USER` flag). Do **not** keep burning turns.

1. `confer.mjs` has already flipped `status: escalated`.
2. `PushNotification` the user. Surface the **1-2 genuinely contested points**, and for each, **each
   model's recommendation and its single strongest reason**.
3. Let the user decide. Record their decision as the outcome (the Close steps, `status: escalated`
   with the user's resolution filled into Decision/consensus).

## Notes

- **Many models, many CLIs — "discuss X with Claude, Gemini and Grok".** `--participants a,b,c[,…]`
  runs an N-party round-robin in ONE thread (the token names exactly one speaker at a time; passers
  are skipped; a parked, never-spoken participant escalates after `foreign_timeout` so an unreachable
  model can't hang the run). Each foreign participant maps to its OWN adapter, so the Auto loop calls
  the **right CLI per turn**: `claude` uses the Claude Code adapter (`reply:structured-json`),
  `codex` uses `reply:schema`, and `agy` uses `reply:fenced-json`. Map each foreign role → adapter
  before the loop:
  - resolve the adapter for each participant from `field.yml` adapters merged over the built-ins
    (claude/codex/agy/copilot); a role whose adapter is `manual_only` forces that side into the Manual
    paste-flow even if the rest run Auto.
  - record each side's model in `--models "codex=…, claude=<alias>, agy=<name>"` so every turn replays
    the right model on the right CLI.
  For N>2 set `--moderator <role>` so one side owns declaring consensus. Default 2-party needs none of
  this. **Models the user invites by default** come from `field.yml multi_agent.confer.default_participants`
  (default `[]` → just the 2-party `default_cli`); a `/threadmill discuss X with codex and gemini`
  invocation overrides it (gemini → the agy adapter).
- **Never per-turn git.** The whole discussion is off-git; a 15-turn confer leaves **one** commit on
  the branch (the record). If you ever find yourself running `safe-write --send`/`--reply` per
  turn, stop — that is the anti-pattern this design exists to avoid (`$THREADMILL_SKILL_ROOT/references/confer-protocol.md`).
- **Idempotent.** Re-invoking on an existing `<confer-id>` resumes it; `--status` shows where it is.
