# Confer protocol — cross-model design discussion in one worktree

The coordination layer for a **confer**: a threaded conversation in which two or more AI CLIs
(the current host plus Claude Code, Codex, Gemini via agy, Copilot, or a custom adapter) discuss a plan or
solution **until they reach consensus on the best approach**, politely, in turn, and fast. It works
**standalone** (a single worktree, no safe run) and as an **optional plan-review hook** inside a
Threadmill run. **Host vs participant:** the host (the side running this skill) is one of the
harnesses the installer supports — Claude Code, Codex, or OpenCode with the generic fallbacks. agy
and Copilot are **participants only**, and Copilot is **Manual only** (`manual_only: true`, no
headless path, and `confer.mjs --list-models` rejects it); see `agent-runtime-adapters.md` §2.
The runbook (how the `/threadmill-confer` skill drives it) is in
`skills/threadmill-confer/SKILL.md`; this file is the **protocol**: file formats, the turn handshake,
the termination math, N-party turn discipline, and the durable outcome.

**The load-bearing rule (why confer mirrors the beat tier).** The rapid back-and-forth — which may
run 20+ turns on a hard problem — lives **entirely in the off-git beat tier**
(`local_beats_dir/confer/`). Routing it through the durable git tier would mean one commit on the
record branch *per turn* — exactly the per-minute record-branch commit spam the safe forbids
(`safe-protocol.md` → Two tiers; which branch that is: *Where the safe lives*). Confer therefore
commits to git **exactly once**, at the end: the distilled outcome, as a single material
transition. Minute-grade chatter = beat tier; durable state = git tier (it reaches another machine
only with the `safe.push` mirror ON). `bin/confer.mjs` enforces this — it **never touches git**.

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
  — no commits, no network. Mirrors `safe-write.mjs`'s `withLock` (`bin/safe-write.mjs:314-344`).

`<confer-id>` = `<YYYY-MM-DD-HHMM>-<subject-slug>` (UTC, stable — mirrors the thread-id convention,
`safe-protocol.md` → Thread file format).

**Git tier (one commit, at the end).** `.safe/confer/<confer-id>.md` — the distilled outcome
record, a new durable subdir, sibling of `threads/`/`backlog/`/`human-escalations/`. Deliberately
**not** `threads/`: thread files are scanned by `--inbox` and carry per-turn-commit semantics; a
separate `confer/` dir keeps the inbox scanner clean. Written by `safe-write.mjs --stage` rendering
`confer.mjs --render-record` (below). In standalone mode (no `.safe/`) the record degrades to a
`docs/` path — see Durable outcome.

---

## The transcript file (`<confer-id>.md`)

Frontmatter (only `updated`/`status`/`turn_token`/`models_ran` are ever rewritten in place — the
same narrow exception the thread writer makes; `models_ran` joined the list when the resolved-model
read-back landed, and like the others it is written under the `<confer-id>.lock`) followed by
append-only turn blocks:

```markdown
---
confer_id: 2026-06-23-1042-event-bus-design
subject:
  - "docs/plans/event-bus.md"        # the designated artifact(s) — the discussion's primary subject
  - "diff: HEAD~3..HEAD"             # optional: a diff range as subject
repo_root: /abs/path/to/repo
participants: [codex, claude]        # roles (host first, then foreign); add more for N-party
                                     #   MUST be DISTINCT — `--open` refuses a duplicate role
models: { codex=gpt-5.6, claude=opus }        # what was REQUESTED (never rewritten)
models_ran: { claude=claude-sonnet-5 (requested opus) }
                                     # what ACTUALLY ran, read back from each foreign envelope by
                                     #   `--extract-reply --record`. `{}` until a foreign call is
                                     #   recorded (Manual mode never sets it). The requested alias
                                     #   is kept in parentheses ONLY when the two differ — which is
                                     #   how a remapped alias becomes visible instead of silent.
mode: auto                           # auto | manual
moderator: codex                     # the moderator role (N>2); opener by default. Agent-side
                                     #   discipline — confer.mjs does NOT enforce who runs --judge
status: open                         # open | consensus | escalated  (the bin produces only these)
opened_by: codex
created: 2026-06-23T10:42:00Z
updated: 2026-06-23T10:42:00Z
turn_token: codex                    # whose turn it is RIGHT NOW (the single-holder token)
---

## codex @ 2026-06-23T10:42:03Z · turn 1
convergence: converging
resolved: false
unresolved: [retry-semantics, ordering-guarantees]

<the actual comment / proposal / counter, in prose>

<!-- END-TURN turn=1 from=codex next=claude token=claude hash=ab12cd34 -->
```

- **Append-only.** A turn is appended; prior turns are never edited (the thread-section rule). Only
  the three frontmatter lines above are rewritten, by `confer.mjs` under the lock.
- **Per-turn block** = a heading `## <role> @ <utc-iso> · turn <n>`, then the signal lines
  (`convergence:`, `resolved:`, `unresolved:`, optional `pass: true`), a blank line, the prose, then
  the END-TURN delimiter.
- **END-TURN delimiter** is an HTML comment — invisible when rendered, trivially greppable. Its
  presence is the **"I'm done, your turn"** marker. `next=`/`token=` name who acts next; `hash=` is
  `sha256(body)[:8]`, the ack/dedup handle (the line-hash pattern, `safe-protocol.md` → Messaging).

## The signal lane (`<confer-id>.jsonl`)

One line per turn, schema parallel to the beat line (`field-yml-schema.md` → Beat tier):

```json
{"ts":"2026-06-23T10:42:51Z","confer_id":"2026-06-23-1042-event-bus-design","turn":2,
 "from":"claude","next":"codex","convergence":"converging","resolved":false,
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
hang (the `--check-threadmill` tail-age idea, `bin/safe-beat.mjs:92-116`).

**"I'm done, your turn"** is signaled by the END-TURN delimiter in `.md` + the `.jsonl` line with
`next=<other>` (one atomic append), and detected by the other side's watcher/poll within seconds.

### The Auto loop (the host drives a one-shot foreign call per turn)

The current host runs the loop **in-session** (no detached toucher — the clock-1 rule). Resolve
`THREADMILL_SKILL_ROOT` from this host's actual install (`agent-runtime-adapters.md` §1 — e.g.
`~/.claude/skills/threadmill` for Claude Code, `~/.codex/skills/threadmill` for Codex); never infer
it from the foreign participant. Per turn:

1. Compose the turn → `confer.mjs --append --as <host-role> …` (appends both files, flips
   `turn_token`). The host role is the current agent (`claude`, `codex`, etc.), not a fixed value.
2. Build the foreign prompt = a fixed brief (role; subject paths; "**read-only**: you may read the
   whole repo for context but only comment — do not edit") + the **entire current `.md` transcript**
   (the foreign model has no session — the running thread IS its context).
3. **Preflight the schema — fail closed BEFORE the call is spent.** Both adapters below hand the
   reply contract to the foreign CLI *by value*, and a bad path degrades silently rather than
   loudly:

   ```bash
   node "$THREADMILL_SKILL_ROOT/bin/confer.mjs" --check-schema <local_beats_dir>/confer/confer-schema.json || exit 1
   ```

   `claude --json-schema` takes the schema **TEXT**, so `"$(cat <bad path>)"` passes an **empty
   string** and the turn runs **UNSCHEMA'D** — exit 0, `subtype: "success"`, no `structured_output`,
   and fully billed. `ca4` lost a live call to exactly this because `$TMPDIR` differs inside and
   outside the Bash sandbox, and only found out after paying. `--check-schema` asserts the file is
   present, non-empty, valid JSON *and* actually the four-field reply contract, exits 2 naming which
   of those failed plus the `--emit-schema` remedy, and prints nothing on stdout for a `$(cat …)` to
   swallow. Run it **ahead of every spawn**, not once at Open — the file lives in the beat tier and
   the tier is disposable. (Gated by `S47g`; the shape a fail-open call returns is `S47e`.)

4. Invoke the foreign model through `safe-run.mjs` (free timeout / stdin-safety / honest exit code
   / beats). For `codex` — **pass the prompt as the positional argument, NOT on stdin**:

   ```bash
   AGENT_ID=confer BEACON_CMD_TIMEOUT=300 \
   AGENT_ID=confer node "$THREADMILL_SKILL_ROOT/bin/safe-run.mjs" "confer turn N → codex" -- \
     codex exec "$(cat <prompt-file>)" \
       --sandbox read-only \
       --skip-git-repo-check \
       -m <model> -c model_reasoning_effort=<reasoning> \
       -C <repo_root> \
       --output-schema <local_beats_dir>/confer/confer-schema.json \
       -o <local_beats_dir>/confer/<confer-id>.codex-reply.json
   ```

   - **Prompt as the positional arg, not `codex exec -` on stdin.** `safe-run.mjs` runs every
     wrapped command with `stdin: "ignore"` (its anti-hang protection, `safe-run.mjs:102`), so a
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
5. For **Claude Code as the foreign CLI**, run it headlessly with the same schema and a hard
   read-only surface:

   ```bash
   AGENT_ID=confer BEACON_CMD_TIMEOUT=300 \
   AGENT_ID=confer node "$THREADMILL_SKILL_ROOT/bin/safe-run.mjs" "confer turn N → claude" -- \
     claude -p "$(cat <prompt-file>)" \
       --model <model> --effort <reasoning> \
       --safe-mode --permission-mode plan --tools "Read,Grep,Glob" --disallowedTools "mcp__*" \
       --no-session-persistence --output-format json \
       --json-schema "$(cat <local_beats_dir>/confer/confer-schema.json)" \
     > <local_beats_dir>/confer/<confer-id>.claude-reply.json

   node "$THREADMILL_SKILL_ROOT/bin/confer.mjs" --extract-reply --cli claude \
     --reply-file <local_beats_dir>/confer/<confer-id>.claude-reply.json \
     --record <confer-id> --as <foreign-role> \
     > <local_beats_dir>/confer/<confer-id>.claude-normalized.json
   ```

   Add `--add-dir <subject-parent>` when a designated subject is outside `repo_root`; omit
   `--effort` only when it is blank. Claude Code's `--output-format json` is an envelope; the actual
   validated turn is `structured_output`. `--extract-reply` rejects API-error envelopes, missing
   structured output, and schema drift — including semantic errors returned with process exit 0.

   Two things `--extract-reply` does at this boundary that the schema cannot do for you:

   - **`--record <confer-id> --as <foreign-role>` writes down which model ACTUALLY ran.** The
     envelope's `modelUsage` is the only honest answer, because an alias can be *accepted and
     remapped*: `--model haiku` runs `claude-sonnet-5` and is billed as Sonnet (see "Choosing the
     foreign model"). Read it naively and you will get the wrong answer — Claude Code bills its own
     housekeeping to a background model, so a `claude-haiku-4-5-*` key with ~15 output tokens sits
     in envelopes where Haiku never served a turn. The model that served it is the one whose token
     counts **are** the envelope's top-level `usage` block. That resolved id goes to `models_ran`
     with the requested alias beside it, `models` keeps the request, and `--render-record` carries
     both to the durable tier — so the confer's claim about who reviewed what stays true and stays
     honestly priced. Without `--record` the read-back is still printed on stderr and simply not
     recorded. (Gated by `S47h`.)
   - **It strips trailing tag-like scaffolding out of `prose`.** `prose`'s schema type is `string`,
     so validation cannot see *what* is in it — schema-valid is not clean. `ca4`'s turn-4 capture
     ends in a literal `</prose>\n</invoke>\n`, the foreign model's own tool-call framing, and it
     was scribed into the transcript verbatim. The strip is **trailing-only and closing-tags-only**,
     so prose that legitimately discusses markup keeps it (`Array<string>` at the end of a sentence
     survives; a `</prose>` does not). If a reply was *nothing but* scaffolding, that is exit 3 —
     an honest refusal rather than a turn with nothing in it. (Gated by `S47d`.)
6. `safe-run.mjs` stamps the real process exit code into a beat. A non-zero exit **or invalid
   normalized reply** → retry once, else escalate to the user. A valid reply supplies the signals
   without guessing; the host appends the foreign turn on its behalf with
   `confer.mjs --append --as <foreign-role> …`. In Auto, the host is the scribe for both sides — one
   file, one writer, race-free.
7. `confer.mjs --judge` (below). Not terminated → loop to 1.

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
- **Roles must be distinct, and `--open` enforces it.** `turn_token` names exactly one speaker *by
  role*, so two participants sharing a name is not a naming wart — it is a deadlock: `--append`
  credits whichever side ran and round-robin hands the token straight back to the same name.
  `--open` refuses a duplicate role with exit 2 and names the fix, because at Open it is one flag
  away, whereas at turn 3 the transcript is already half-written. **A Claude Code host conferring
  `--with claude` is the common case** — `--participants claude,claude` looks natural and is exactly
  the trap; name your own side instead: `--participants <your-agent-id>,claude`, or rename one side
  and pass that name as its `--as` (`--participants claude,claude-2 … --as claude-2`). `ca4` hit
  this on the first live round and worked around it undocumented. (Gated by `S47f`.)
- **Double collision-safety.** (1) the explicit single-holder `turn_token`; (2) the atomic-mkdir
  `<confer-id>.lock` on every append — even if two sessions both believed it was their turn, the
  appends serialize and the second sees the flipped token and aborts. Both reuse existing primitives.

---

## Choosing the foreign model

The user picks **which model** the foreign CLI runs (and at what reasoning effort) at the start of a
confer — not a baked-in default. The choice is offered from the CLI's **real, current** model list,
not a guessed one:

- **`confer.mjs --list-models --cli codex [--json]`** reads codex's own
  `~/.codex/models_cache.json` (override:
  `CODEX_MODELS_CACHE`) and emits each user-listable, API-supported model's slug, display name, and
  allowed reasoning levels (`low`/`medium`/`high`/`xhigh`) with its default. When the cache is absent
  (codex not installed/never run, or a different CLI) it falls back to a small static list, so the
  prompt always has options. `--json` is the machine-readable form the runbook feeds into its
  "which model?" question.
- **`--cli claude`** returns Claude Code's stable latest-family aliases (`opus`, `sonnet`, `haiku`,
  `fable`) and the CLI's effort vocabulary, including `xhigh`. Claude Code has no `models` listing
  command, so aliases are the non-stale contract; the user may still type a full model ID.
- **⚠ An accepted alias is not necessarily the model you get.** `--model haiku` is **accepted** and
  silently serves **`claude-sonnet-5`** — and is billed as Sonnet. This is deliberate remapping, not
  a missing check: `opus`/`sonnet`/`fable` are honoured, and a junk string like `zz-control` **is**
  refused with `[claude-code:unrecognized_model]`. Measured by `ca4` on 2026-09-09 (Claude Code
  2.1.267) with a 5-token call per alias, and re-measured live by `fc1` on 2026-09-10: `rc 0`, and
  the envelope's only `modelUsage` key was `claude-sonnet-5`. `--list-models --cli claude` prints
  this warning against the affected alias, so the operator chooses knowingly. **Do not rely on that
  table staying current** — it is a courtesy at the point of choice, while `--extract-reply --record`
  is the mechanism: it records what really served each turn, so the confer record stays true even
  after the remapping changes. Pick `haiku` for its price at your peril; pick it for its speed and
  you get neither.
- **`--cli agy`** parses the real `agy models` output, where reasoning is baked into the model name.
- **Copilot and custom adapters have no model list.** `--list-models` accepts only
  `codex|claude|agy`; `--cli copilot` (or any custom name) exits with
  `unsupported cli`. For those, skip the listing and ask the user to type the model name (or use
  `field.yml default_model`), then put it into the Manual paste-brief.
- The chosen model + reasoning are passed to `--open` (`--models "<as>=…, <with>=<model>"` and
  `--reasoning <effort>`), which records them in the transcript frontmatter (`models` / `reasoning`)
  as the **request**; `models_ran` is filled in later, per turn, from what the envelope reports.
  The Auto loop replays them using that adapter's flags: Codex gets
  `-m <model> -c model_reasoning_effort=<effort>`, Claude gets
  `--model <model> --effort <effort>`, and agy gets its model name. The Manual paste-brief names the
  matching CLI command.
- **Skipping the prompt:** `field.yml multi_agent.confer.default_model` + `default_reasoning` pin the
  choice (no prompt); blank → ask. This applies both to standalone `/threadmill-confer` and to the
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
claude:  { cmd: "claude -p", positional_prompt: true, manual_only: false,
           model_flag: "--model", reasoning_flag: "--effort", reply: "structured-json",
           schema_flag: "--json-schema",
           args: ["--safe-mode","--permission-mode","plan","--tools","Read,Grep,Glob","--disallowedTools","mcp__*",
                  "--no-session-persistence","--output-format","json"] } # verified Auto (Claude Code 2.1.267)
agy:     { cmd: "agy -p", positional_prompt: true, manual_only: false,
           model_flag: "--model", reasoning_flag: null, reply: "fenced-json",
           args: ["--sandbox"] }                                        # verified Auto (Antigravity; Gemini surface)
copilot: { manual_only: true, brief: "<paste-instructions>" }          # Manual only: no verified headless path, no --list-models
```

Adapter fields: **`cmd`** (the base command), **`positional_prompt: true`** (pass the prompt as the
positional arg — required, because `safe-run.mjs` forces `stdin:ignore`, so `cmd - < prompt-file`
is swallowed), **`args`** (fixed flags), **`model_flag`** (how the per-run model is passed —
codex `-m <slug>`, Claude/agy `--model "<name>"`), **`reasoning_flag`** (codex
`-c model_reasoning_effort=<effort>`; Claude `--effort <effort>`; agy bakes reasoning INTO the model name e.g. "Gemini 3.5 Flash
(High)", so it is `null`), **`reply`** (how the foreign reply is captured: `schema` → codex
`--output-schema`+`-o` returns machine-exact JSON; `fenced-json` → the prompt asks the model to emit
a ```json block and the agent extracts/parses it — the documented fallback for a CLI with no
output-schema flag, like agy; `structured-json` → a CLI envelope containing validated output, like
Claude Code), **`schema_flag`** (Claude Code's `--json-schema`; absent when schema transport is
adapter-specific), **`manual_only: true`** (no headless path → force Manual + print the paste-`brief`).

**Claude Code specifics (verified Auto — one full live round, end to end; a live call can still be
unavailable under account limits).** Run `claude -p` in `repo_root` with `--safe-mode
--permission-mode plan --tools "Read,Grep,Glob" --disallowedTools "mcp__*"` so it can inspect but
cannot edit or shell out. Pass the emitted schema through `--json-schema` and request
`--output-format json`; the validated reply is the envelope's `structured_output` field. Normalize
it with `confer.mjs --extract-reply --cli claude --reply-file
<file>` before scribing. The normalizer treats `is_error:true`, a non-success result, missing
`structured_output`, or schema drift as failure even if the CLI process exited zero. Add
`--add-dir` only for designated subjects outside `repo_root`; keep it read-only. Claude Code offers
version-stable `opus`/`sonnet`/`haiku`/`fable` aliases, so a confer can request the latest family
without Threadmill hard-coding a version.

**What "verified Auto" cites here.** Run against a live model on 2026-09-09 at Claude Code
**2.1.267** (read from `claude --version` at execution — re-read it rather than trusting this
number): the envelope key `structured_output` carries the schema-validated reply, `--extract-reply`
normalised a real payload to exactly `{convergence, prose, resolved, unresolved}`, and the whole
Auto loop (open → append → foreign call → extract → scribe → judge) ran a 4-turn round judged
CONSENSUS. The read-only surface is verified **behaviourally**, not from the flag documentation:
the foreign model's `Grep` returned true line numbers while `Bash`, `Write` and `Edit` were absent
from its exposed tool set entirely (`permission_denials: []`). Evidence, in the Threadmill repo:
`docs/confer/2026-09-09-claude-adapter-live-proof.md` plus `docs/confer/fixtures/*.json`; confer
id `2026-09-09-2130-claude-adapter-live-proof` (durable record under the run's safe, at
`<SAFE>/confer/2026-09-09-2130-claude-adapter-live-proof.md`).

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
flags — the protocol remains adapter-driven rather than tied to the host CLI.

---

## Durable outcome (one git commit)

Exactly one git-tier write, the single material transition, via the existing helper's general
`--stage` mode (no new `safe-write` mode):

```bash
AGENT_ID=confer node "$THREADMILL_SKILL_ROOT/bin/safe-write.mjs" \
  --stage ".safe/confer/<confer-id>.md" \
  --edit-cmd "mkdir -p .safe/confer && SAFE_BEATS_DIR=<beats-dir> node $THREADMILL_SKILL_ROOT/bin/confer.mjs --render-record <confer-id> > .safe/confer/<confer-id>.md" \
  --message "safe(confer): outcome — <subject-slug> (<turns> turns, <status>)"
```

`--stage`'s `--edit-cmd` runs inside `_safe` (`safe-write.mjs:830`) — a worktree whose
git-toplevel basename is `_safe`, not the repo. Two things the edit-cmd MUST therefore carry: (1)
`mkdir -p .safe/confer &&` — git tracks no empty directory, so `.safe/confer/` does not exist on
the FIRST confer in a repo, the `>` redirect would fail, and the only durable write would
never land; (2) `SAFE_BEATS_DIR=<the resolved beats dir>` explicitly — otherwise
`confer.mjs --render-record` resolves a different beats dir (basename `_safe`), can't find the
off-git transcript, and the `--stage` commit fails ("edit-cmd failed"). With the env set, `--render-record` reads the
off-git transcript from `local_beats_dir` and emits the condensed record into `.safe/confer/`.
The record carries the subject, participants, models **and `models_ran`**, mode, status, turn count,
the decision/consensus, key tradeoffs, and unresolved/deferred items (each with the models'
recommendations). Both model lines travel: since the transcript itself dies with the machine, this
record is the *only* surviving evidence of who reviewed what — and `models_ran` is the half that
survives an alias having been remapped underneath the request. The orchestrating agent fills the prose sections from the discussion before the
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
`> Reviewed via confer <confer-id> — see .safe/confer/<confer-id>.md (status: …).` In a Threadmill
run the Threadmill also notes it in the handoff "Decisions made".

**Standalone degradation (no `.safe/`).** The common single-worktree case has no git tier to fold
into. `confer.mjs --render-record` always emits the record to stdout (it does no path detection); the
**orchestrating agent** (the runbook) decides where to put it, in order: (1) write to
`<record_dir_standalone>/<confer-id>.md` (the `field.yml multi_agent.confer.record_dir_standalone`
knob, default `docs/confer`) + a normal atomic commit on the current branch; (2) if that dir's parent
is absent, next to the subject (`<dir>/confer-<slug>.md`); (3) not a git repo / no-commit → leave the
record in `local_beats_dir/confer/<confer-id>.record.md` and print its path + the "this is ephemeral;
copy it to keep it" warning. The agent prints exactly where it landed.
