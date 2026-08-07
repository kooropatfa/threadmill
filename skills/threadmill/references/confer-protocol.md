# Confer protocol — cross-model design discussion in one worktree

The coordination layer for a **confer**: a threaded conversation in which two or more AI CLIs
(Claude + a foreign model — `codex` first, `gemini`/`copilot`/custom later) discuss a plan or
solution **until they reach consensus on the best approach**, politely, in turn, and fast. It works
**standalone** (a single worktree, no safe run) and as an **optional plan-review hook** inside a
Threadmill run. The runbook (how the `/traktor-confer` skill drives it) is in
`skills/traktor-confer/SKILL.md`; this file is the **protocol**: file formats, the turn handshake,
the termination math, N-party turn discipline, and the durable outcome.

**The load-bearing rule (why confer mirrors the beat tier).** The rapid back-and-forth — which may
run 20+ turns on a hard problem — lives **entirely in the off-git beat tier**
(`local_beats_dir/confer/`). Routing it through the durable git tier would mean one commit on the
default branch *per turn* — exactly the per-minute default-branch spam the safe forbids
(`ledger-protocol.md` → Two tiers). Confer therefore commits to git **exactly once**, at the end:
the distilled outcome, as a single material transition. Minute-grade chatter = beat tier; durable,
transferable state = git tier. `bin/confer.mjs` enforces this — it **never touches git**.

---

## Two tiers — where confer state lives

**Beat tier (off-git, ephemeral).** Under `local_beats_dir/confer/` (the same dir-resolution as
every other beat-tier file; `field-yml-schema.md` → Beat tier). Three files per confer:

- **`<confer-id>.md`** — the human-readable transcript (append-only). This is what a foreign CLI
  *reads* (the whole thread is its context — it has no persistent session) and, in Manual mode,
  what it *appends* its turn to.
- **`<confer-id>.jsonl`** — the machine turn-log (append-only), one JSON line per turn. The **signal
  lane** the watcher greps to know whose turn it is. Source of truth for turn/convergence/resolution
  state; the `.md` is the source of truth for the argument prose.
- **`<confer-id>.lock`** — an atomic-mkdir turn-token guard. A **local file lock, never a git lock**
  — no commits, no network. Mirrors `ledger-write.mjs`'s `withLock` (`bin/ledger-write.mjs:314-344`).

`<confer-id>` = `<YYYY-MM-DD-HHMM>-<subject-slug>` (UTC, stable — mirrors the thread-id convention,
`ledger-protocol.md` → Thread file format).

**Git tier (one commit, at the end).** `.ledger/confer/<confer-id>.md` — the distilled outcome
record, a new durable subdir, sibling of `threads/`/`backlog/`/`human-escalations/`. Deliberately
**not** `threads/`: thread files are scanned by `--inbox` and carry per-turn-commit semantics; a
separate `confer/` dir keeps the inbox scanner clean. Written by `ledger-write.mjs --stage` rendering
`confer.mjs --render-record` (below). In standalone mode (no `.ledger/`) the record degrades to a
`docs/` path — see Durable outcome.

---

## The transcript file (`<confer-id>.md`)

Frontmatter (only `updated`/`status`/`turn_token` are ever rewritten in place — the same narrow
exception the thread writer makes) followed by append-only turn blocks:

```markdown
---
confer_id: 2026-06-23-1042-event-bus-design
subject:
  - "docs/plans/event-bus.md"        # the designated artifact(s) — the discussion's primary subject
  - "diff: HEAD~3..HEAD"             # optional: a diff range as subject
repo_root: /abs/path/to/repo
participants: [claude, codex]        # roles (round-robin order); [claude, codex, gemini] for N-party
models: { claude=opus-4-8, codex=gpt-5-codex }
mode: auto                           # auto | manual
moderator: claude                    # the moderator role (N>2); opener by default. Agent-side
                                     #   discipline — confer.mjs does NOT enforce who runs --judge
status: open                         # open | consensus | escalated  (the bin produces only these)
opened_by: claude
created: 2026-06-23T10:42:00Z
updated: 2026-06-23T10:42:00Z
turn_token: codex                    # whose turn it is RIGHT NOW (the single-holder token)
---

## claude @ 2026-06-23T10:42:03Z · turn 1
convergence: converging
resolved: false
unresolved: [retry-semantics, ordering-guarantees]

<the actual comment / proposal / counter, in prose>

<!-- END-TURN turn=1 from=claude next=codex token=codex hash=ab12cd34 -->
```

- **Append-only.** A turn is appended; prior turns are never edited (the thread-section rule). Only
  the three frontmatter lines above are rewritten, by `confer.mjs` under the lock.
- **Per-turn block** = a heading `## <role> @ <utc-iso> · turn <n>`, then the signal lines
  (`convergence:`, `resolved:`, `unresolved:`, optional `pass: true`), a blank line, the prose, then
  the END-TURN delimiter.
- **END-TURN delimiter** is an HTML comment — invisible when rendered, trivially greppable. Its
  presence is the **"I'm done, your turn"** marker. `next=`/`token=` name who acts next; `hash=` is
  `sha256(body)[:8]`, the ack/dedup handle (the line-hash pattern, `ledger-protocol.md` → Messaging).

## The signal lane (`<confer-id>.jsonl`)

One line per turn, schema parallel to the beat line (`field-yml-schema.md` → Beat tier):

```json
{"ts":"2026-06-23T10:42:51Z","confer_id":"2026-06-23-1042-event-bus-design","turn":2,
 "from":"codex","next":"claude","convergence":"converging","resolved":false,
 "unresolved":["ordering-guarantees"],"pass":false,"hash":"ef56ab90","attention":null}
```

- **`next`** is the turn signal: the watcher greps `"next":"<my-role>"` to wake. A foreign manual
  session greps for its own role.
- **`convergence`** ∈ `converging | stuck | diverging`; **`resolved`** is that side's consensus vote;
  **`unresolved`** is the live open-items list. **`attention`** reuses the beat convention —
  `"LOOPING"` / `"CONSENSUS"` / `"ESCALATE"` / `"NEED-USER"` — so the same watcher pattern catches it.
- A `from: "judge"` line carries only a verdict `attention` (no convergence) — it is the judge's
  signal, not a participant turn, and is excluded from the turn count.

---

## The turn handshake & watcher

**Watcher (first choice).** Arm the harness `Monitor` facility over `local_beats_dir/confer/<id>.jsonl`
— the same watcher-first mechanism Threadmill mandates (`peasant-comms.md` → monitor). Wake when a new
line has `next == my-role` or `attention != null`.

**Poll fallback (no Monitor).** `confer.mjs --wait <id> --as <role>` blocks (tail-poll every
`CONFER_POLL`s, default 3) until the last `.jsonl` line targets my role or carries an attention,
then exits **0** (your turn) and prints the new turns. Exits **4** on `--timeout`
(`CONFER_WAIT_TIMEOUT`, default 1800s), **5** when the foreign side has been silent past
`CONFER_FOREIGN_SILENT` (default 600s) — "the other model went away", surfaced, never an infinite
hang (the `--check-traktor` tail-age idea, `bin/ledger-beat.mjs:92-116`).

**"I'm done, your turn"** is signaled by the END-TURN delimiter in `.md` + the `.jsonl` line with
`next=<other>` (one atomic append), and detected by the other side's watcher/poll within seconds.

### The Auto loop (Claude drives a one-shot foreign call per turn)

Claude runs the loop **in-session** (no detached toucher — the clock-1 rule). Per turn:

1. Compose the turn → `confer.mjs --append --as claude …` (appends both files, flips `turn_token`).
2. Build the foreign prompt = a fixed brief (role; subject paths; "**read-only**: you may read the
   whole repo for context but only comment — do not edit") + the **entire current `.md` transcript**
   (the foreign model has no session — the running thread IS its context).
3. Invoke the foreign model through `ledger-run.mjs` (free timeout / stdin-safety / honest exit code
   / beats). For `codex` — **pass the prompt as the positional argument, NOT on stdin**:

   ```bash
   AGENT_ID=confer BEACON_CMD_TIMEOUT=300 \
   node ~/.claude/skills/threadmill/bin/ledger-run.mjs confer "confer turn N → codex" -- \
     codex exec "$(cat <prompt-file>)" \
       --sandbox read-only \
       --skip-git-repo-check \
       -m <model> -c model_reasoning_effort=<reasoning> \
       -C <repo_root> \
       --output-schema <local_beats_dir>/confer/confer-schema.json \
       -o <local_beats_dir>/confer/<confer-id>.codex-reply.json
   ```

   - **Prompt as the positional arg, not `codex exec -` on stdin.** `ledger-run.mjs` runs every
     wrapped command with `stdin: "ignore"` (its anti-hang protection, `ledger-run.mjs:102`), so a
     shell `< prompt-file` redirect is *swallowed by the wrapper* — codex would see empty stdin and
     fail "No prompt provided via stdin". The positional arg sidesteps this and the closed stdin
     still gives codex an immediate EOF (no hang). Verified end-to-end against codex-cli 0.142.0.
     (If a transcript ever approaches the OS arg-length limit, drop the wrapper for this one call and
     run `codex exec - … < prompt-file` directly, beating manually — but the arg form is the default.)
   - **`--output-schema`** forces codex to return JSON `{convergence, resolved, unresolved[], prose}`
     — the signals are machine-exact, not grepped (the user's decision). The schema file is the fixed
     reply contract, written once at Open from the single source of truth
     (`confer.mjs --emit-schema > …/confer-schema.json`), never re-authored from prose. **`-o`**
     captures only that JSON to a file.
   - **`--sandbox read-only`** = comment-only (the hard requirement). **`-C <repo_root>`** points it
     at the right tree (codex then reads the repo itself for context — verified: it ran `sed` over
     the subject file unprompted).
   - **`-m <model>` + `-c model_reasoning_effort=<reasoning>`** = the model and effort the user chose
     (see "Choosing the foreign model" below). Both are stored in the confer frontmatter (`models` /
     `reasoning`) at `--open`, so every turn replays the same choice. Omit the `-c` flag when
     `<reasoning>` is blank (use the model's own default).
4. `ledger-run.mjs` stamps the real exit code into a beat. Non-zero → retry once, else escalate to
   the user. Exit 0 → Claude reads `<…>.codex-reply.json`, takes the signals straight from the JSON
   fields (no guessing), and appends codex's turn on its behalf:
   `confer.mjs --append --as codex --turn-body-file <prose> --convergence <…> --resolved <…> …`.
   (In Auto, Claude is the scribe for both sides — one file, one writer, race-free.)
5. `confer.mjs --judge` (below). Not terminated → loop to 1.

### The Manual loop (two live sessions, shared file)

Both sessions poll the same `.jsonl`. The skill prints paste-commands (the Manual pattern,
`launch-modes.md` → Manual mode). The foreign session appends its block to the `.md` directly; a
helper run by either side each beat — `confer.mjs --sync <id>` — reconciles: for any END-TURN block
not yet in the `.jsonl`, it appends the signal line and flips `turn_token`, idempotent by `hash`.
The foreign CLI thus never needs to know the JSONL lane exists — "just append below the marker".

---

## Termination

No hard turn cap. Defaults are `field.yml multi_agent.confer` knobs (and `CONFER_*` env mirrors).

**Per-turn signals:** `convergence ∈ {converging, stuck, diverging}`, `resolved ∈ {true,false}`,
`unresolved: [topic…]`. Each side emits all three every turn.

**Consensus** (`status: consensus`): the **latest turn from each of ≥2 distinct sides** has
`resolved: true` (or `pass: true`) **AND** the union of their `unresolved` lists is empty. Requiring
the latest turn *from each* side prevents one stale "resolved" from ending a discussion the other
side reopened.

**Productivity / loop judge** (`confer.mjs --judge`, a pure function over the `.jsonl`, run after
every turn). "Looping" requires **all three** over the last `loop_window` turns (default **6** = 3
exchanges/side):

1. the `unresolved` set has **not shrunk**;
2. **arguments are repeating** — mean pairwise Jaccard over word-shingles (size 3) of the last
   `loop_window` turn bodies ≥ `loop_similarity` (default **0.8**); catches verbatim *and* rephrased
   repeats, deterministic, dependency-free, hermetic-testable;
3. **convergence not improving** — no `converging` turn appears after a `stuck`/`diverging` in the
   window.

→ **LOOPING** nudge: a `.jsonl` `attention: "LOOPING"` line + the directive injected into the next
turn's brief: *"…STOP arguing. In your next turn: (a) summarize the 1-2 genuinely contested points,
(b) for each, state the best decision and the single strongest reason, (c) set resolved accordingly.
Do not introduce new arguments."* The defaults mean simple problems (2-3 turns) never trip it; hard
ones run 20+ as long as `unresolved` keeps shrinking or arguments stay novel.

**Escalation to the user** (`status: escalated`) on ANY of:
- after the LOOPING nudge, `loop_grace` more looping turns (default **2**); OR
- two `diverging` turns in a row; OR
- a side emits `attention: NEED-USER` — a **first-class, immediate** escalation (checked before the
  loop heuristic, so it fires regardless of looping or turn count); OR
- the `turn_token` is parked on a declared participant who has **never spoken** and the last turn is
  older than `foreign_timeout` (an invited model that is unreachable/never launched — so an N-party
  confer fails safe instead of sitting at CONTINUE forever).

The judge flips `status: escalated`; the skill fires `PushNotification` and surfaces the contested
points with each model's recommendation. The user decides; their decision becomes the recorded
outcome (the existing escalation philosophy — file/notification, never a busy poll).

---

## N-party turn discipline (no collisions)

2-party is the default and needs nothing below; N-party is **additive** (the format is N-ready, the
round-robin code is present and tested).

- **The turn token.** `turn_token` (frontmatter) + `next` (`.jsonl`) name exactly **one** participant
  who may act now. Nobody appends unless `turn_token == self` — enforced mechanically: `confer.mjs
  --append` **dies** if it is not your turn. For 2 it alternates `claude ↔ codex`; for N it advances
  **round-robin** through `participants[]` (`(idx+1) mod N`), skipping anyone who `pass`ed this round.
- **Pass/yield.** A participant with nothing to add appends a minimal `pass: true` turn
  (`resolved: true`, empty body); round-robin skips passers until someone reopens a topic. Consensus
  for N = the latest turn from every non-passed participant has `resolved: true` and the union
  `unresolved` is empty.
- **Moderator (optional, N>2).** `moderator: <role>` in frontmatter names who *should* run `--judge`,
  declare consensus, and flip `status`, so N sides don't race to close. This is an **agent-side
  discipline, NOT a bin-enforced gate** — `confer.mjs --judge` takes no `--as` and does not read
  `moderator`, so any caller can run it (the verdict is deterministic from the transcript, and the
  status flip is idempotent, so concurrent judges converge rather than corrupt). The runbook simply
  has the moderator make the call. For N=2 the opener is the implicit moderator.
- **Double collision-safety.** (1) the explicit single-holder `turn_token`; (2) the atomic-mkdir
  `<confer-id>.lock` on every append — even if two sessions both believed it was their turn, the
  appends serialize and the second sees the flipped token and aborts. Both reuse existing primitives.

---

## Choosing the foreign model

The user picks **which model** the foreign CLI runs (and at what reasoning effort) at the start of a
confer — not a baked-in default. The choice is offered from the CLI's **real, current** model list,
not a guessed one:

- **`confer.mjs --list-models [--json]`** reads codex's own `~/.codex/models_cache.json` (override:
  `CODEX_MODELS_CACHE`) and emits each user-listable, API-supported model's slug, display name, and
  allowed reasoning levels (`low`/`medium`/`high`/`xhigh`) with its default. When the cache is absent
  (codex not installed/never run, or a different CLI) it falls back to a small static list, so the
  prompt always has options. `--json` is the machine-readable form the runbook feeds into its
  "which model?" question.
- The chosen model + reasoning are passed to `--open` (`--models "<as>=…, <with>=<model>"` and
  `--reasoning <effort>`), which records them in the transcript frontmatter (`models` / `reasoning`).
  The Auto loop replays them on every foreign call via `-m <model> -c model_reasoning_effort=<effort>`;
  the Manual paste-brief tells the user to launch `codex -m <model>`.
- **Skipping the prompt:** `field.yml multi_agent.confer.default_model` + `default_reasoning` pin the
  choice (no prompt); blank → ask. This applies both to standalone `/traktor-confer` and to the
  Threadmill plan-review hook.

---

## Foreign-CLI adapters (a YAML map the runbook consumes)

The only CLI-specific knowledge is "invoke this CLI one-shot, transcript as context, read-only,
output-to-file". It lives in the **skill runbook** (the orchestrating agent reads it), NOT in
`confer.mjs` — the bin is model-agnostic (it only records turns; its sole model awareness is the
opaque `--models`/`reasoning` frontmatter). This is the same split as **`workflow.pr_gate`**: a YAML
value the *agent* consumes, not the bin.

**Resolution.** The agent starts from these **built-in adapters** and merges
`field.yml multi_agent.confer.adapters` OVER them (a matching key overrides; new keys add a CLI):

```yaml
# built-ins (what the agent assumes when field.yml.adapters is empty):
codex:   { cmd: "codex exec", positional_prompt: true, manual_only: false,
           model_flag: "-m", reasoning_flag: "-c model_reasoning_effort=", reply: "schema",
           args: ["--sandbox","read-only","--skip-git-repo-check"] }   # verified Auto (codex 0.142.0)
agy:     { cmd: "agy -p", positional_prompt: true, manual_only: false,
           model_flag: "--model", reasoning_flag: null, reply: "fenced-json",
           args: ["--sandbox"] }                                        # verified Auto (Antigravity; Gemini surface)
copilot: { manual_only: true, brief: "<paste-instructions>" }          # no verified headless path yet
```

Adapter fields: **`cmd`** (the base command), **`positional_prompt: true`** (pass the prompt as the
positional arg — required, because `ledger-run.mjs` forces `stdin:ignore`, so `cmd - < prompt-file`
is swallowed), **`args`** (fixed flags), **`model_flag`** (how the per-run model is passed —
codex `-m <slug>`, agy `--model "<name>"`), **`reasoning_flag`** (codex
`-c model_reasoning_effort=<effort>`; agy bakes reasoning INTO the model name e.g. "Gemini 3.5 Flash
(High)", so it is `null`), **`reply`** (how the foreign reply is captured: `schema` → codex
`--output-schema`+`-o` returns machine-exact JSON; `fenced-json` → the prompt asks the model to emit
a ```json block and the agent extracts/parses it — the documented fallback for a CLI with no
output-schema flag, like agy), **`manual_only: true`** (no headless path → force Manual + print the
paste-`brief`).

**agy specifics (verified).** `agy -p "<prompt>" --model "<name>" --sandbox` returns the reply on
clean stdout (exit 0). It has **no `--output-schema`**, so the agy prompt MUST instruct: *"reply with
EXACTLY a fenced ```json block containing {convergence, resolved, unresolved, prose} and nothing
else"*, and the agent extracts the block (`/```json\s*([\s\S]*?)```/`, falling back to the first
`{…}`) and `JSON.parse`s it. agy's model list (with reasoning baked into each name) comes from
`confer.mjs --list-models --cli agy`. agy is the working **Gemini** surface — there is no separate
`gemini` CLI adapter (native gemini is not a supported headless path).

**Adding a CLI is YAML, not prose.** To run, say, a headless `mycli` in Auto, the user adds
`multi_agent.confer.adapters.mycli: { cmd: "mycli ask", positional_prompt: true, manual_only: false,
args: ["--quiet"] }`; the runbook picks it up for `--with mycli`. Auto requires a non-`manual_only`
adapter; otherwise the skill forces Manual and prints the paste-brief. The bin never learns a CLI's
flags — "don't hard-depend on any one CLI except the verified Auto-Codex path" still holds.

---

## Durable outcome (one git commit)

Exactly one git-tier write, the single material transition, via the existing helper's general
`--stage` mode (no new `ledger-write` mode):

```bash
AGENT_ID=confer node ~/.claude/skills/threadmill/bin/ledger-write.mjs \
  --stage ".ledger/confer/<confer-id>.md" \
  --edit-cmd "mkdir -p .ledger/confer && LEDGER_BEATS_DIR=<beats-dir> node ~/.claude/skills/threadmill/bin/confer.mjs --render-record <confer-id> > .ledger/confer/<confer-id>.md" \
  --message "ledger(confer): outcome — <subject-slug> (<turns> turns, <status>)"
```

`--stage`'s `--edit-cmd` runs inside `_ledger` (`ledger-write.mjs:830`) — a worktree whose
git-toplevel basename is `_ledger`, not the repo. Two things the edit-cmd MUST therefore carry: (1)
`mkdir -p .ledger/confer &&` — after `_ledger` resets to the base branch, `.ledger/confer/` does not
exist on the FIRST confer in a repo, so the `>` redirect would fail and the only durable write would
never land; (2) `LEDGER_BEATS_DIR=<the resolved beats dir>` explicitly — otherwise
`confer.mjs --render-record` resolves a different beats dir (basename `_ledger`), can't find the
off-git transcript, and the `--stage` commit fails ("edit-cmd failed"). With the env set, `--render-record` reads the
off-git transcript from `local_beats_dir` and emits the condensed record into `.ledger/confer/`.
The record carries the subject, participants, models, mode, status, turn count, the
decision/consensus, key tradeoffs, and unresolved/deferred items (each with the models'
recommendations). The orchestrating agent fills the prose sections from the discussion before the
commit. **The full minute-by-minute transcript stays in the beat tier and dies with the machine** —
durability is the distillation, not the chatter (the same way a handoff carries a distilled line,
not the raw table).

**Acceptance criterion for the record (a confer-reviewed point):** because the raw transcript is
off-git and ephemeral, the committed record is the *only* durable audit artifact — so it MUST be
self-sufficient: capture enough rationale, and any contested alternatives that were weighed, that a
reader who never saw the transcript understands *why* the decision was made, not just what it was.
A record that just says "we agreed on X" with empty tradeoffs/unresolved sections fails this bar —
fill them.

**Link back.** When the subject is a writable plan/RFC, append one line to it:
`> Reviewed via confer <confer-id> — see .ledger/confer/<confer-id>.md (status: …).` In a Threadmill
run the Threadmill also notes it in the handoff "Decisions made".

**Standalone degradation (no `.ledger/`).** The common single-worktree case has no git tier to fold
into. `confer.mjs --render-record` always emits the record to stdout (it does no path detection); the
**orchestrating agent** (the runbook) decides where to put it, in order: (1) write to
`<record_dir_standalone>/<confer-id>.md` (the `field.yml multi_agent.confer.record_dir_standalone`
knob, default `docs/confer`) + a normal atomic commit on the current branch; (2) if that dir's parent
is absent, next to the subject (`<dir>/confer-<slug>.md`); (3) not a git repo / no-commit → leave the
record in `local_beats_dir/confer/<confer-id>.record.md` and print its path + the "this is ephemeral;
copy it to keep it" warning. The agent prints exactly where it landed.
