# Artifact — what #37 actually proved, what it only claimed, and what nobody has proved

- **Area:** `confer-adapter` · **written by** `plan-confer-adapter` · 2026-09-09
- **Anchor:** `.safe/planning/artifacts/2026-09-09-open-pr-audit.md` (§3.1, §3.4, §4.1, §4.5, §5, §7.9)
- **Superseding record:** `.safe/confer/2026-09-09-0035-open-pr-repair-approach.md`
- **Baseline:** `gh/main` @ `797a3ae`; PR branch `gh/codex/confer-claude-cli` (#37), unblocker
  `gh/fix/undefined-helper-refs` (#43). Nothing was checked out or merged to produce this file.

Every line below is either **reproduced here** (command shown) or marked `UNVERIFIED:` and queued as a
decision. Nothing is recalled.

---

## 1 · Reproduced: the spine

**Baseline cannot start the confer bin** (§3.1):

```
$ env -u SAFE_BEATS_DIR -u LEDGER_BEATS_DIR node skills/threadmill/bin/confer.mjs --status any-id
ReferenceError: recordedBeatsDirFor is not defined
    at beatsDir (…/skills/threadmill/bin/confer.mjs:88:20)
    at conferDir (…:100:35) → mdPath (…:101:34) → parseDoc (…:153:16) → cmdStatus (…:639:15)
```

**#37's own branch fails identically at its line 91** (§3.4) — reproduced by running #37's blob out of
git (the bin imports only `node:` built-ins, so it runs from anywhere):

```
$ git show gh/codex/confer-claude-cli:skills/threadmill/bin/confer.mjs > /tmp/confer37.mjs
$ cd <repo> && env -u SAFE_BEATS_DIR -u LEDGER_BEATS_DIR node /tmp/confer37.mjs --status any-id
ReferenceError: recordedBeatsDirFor is not defined
    at beatsDir (…/confer37.mjs:91:20)
```

**Audit correction (verified, minor).** §4.1 says "#37 rewrites `beatsDir()`'s body around line 91."
It does **not**: `git diff gh/main..gh/codex/confer-claude-cli -- skills/threadmill/bin/confer.mjs`
contains **no hunk inside `beatsDir()`**. The call site moved 88 → 91 purely because #37 added three
header-comment lines above it. The audit's conclusion (auto-merges clean, #43 first) is unaffected —
only its explanation of *why* the line numbers differ.

**Why `lint` never caught it (new, verified).** `field.yml:29` defines the project lint as
`node --check skills/threadmill/bin/confer.mjs`. `node --check` is a **syntax** check: it passes on
the bin that cannot start (reproduced — exit 0). So neither the project lint nor the 91-green suite
(§4.5) could see this class. #43's S92b static audit is the only surface that can.

---

## 2 · Reproduced: #37's claims that hold

| Claim | Verdict |
|---|---|
| Every Claude CLI flag the adapter uses exists | **holds at Claude Code 2.1.265** (below) |
| `--effort` vocabulary `low\|medium\|high\|xhigh\|max` | **holds** — `claude --help` lists exactly these choices; #37's `CLAUDE_REASONING` matches element-for-element |
| The three regenerated confer alias mirrors are generator output, not hand-edits | **holds, byte-exact** (below) |
| `--list-models --cli codex --json` works and does not touch the broken path | **holds** — reads `~/.codex/models_cache.json`, 0 exit |
| `--list-models --cli agy --json` works | **holds, but empty here** — `{"cli":"agy","source":"agy-unavailable","models":[]}`; agy is not installed on this machine, so the *parser* is unexercised locally |
| `REPLY_SCHEMA` is `additionalProperties: false` | **holds** (`confer.mjs:722`) — so `--extract-reply`'s extra-field rejection matches the emitted schema |
| The panel can derive the host from participant zero | **holds** — `/api/confer/list` already returns `participants` in frontmatter order (`threadmill-panel.mjs:1688,1768`), and `--open` seeds `turn_token` to the first participant, so `participants[0]` **is** the opener/host |

**Flag check (installed `claude --version` = 2.1.265; #37's comment says 2.1.239).** Present in
`claude --help`: `-p/--print`, `--model` (documented aliases: *"e.g. 'fable', 'opus', or 'sonnet'"*),
`--effort <level>` (low, medium, high, xhigh, max), `--safe-mode`, `--permission-mode` (choices
include `plan`), `--tools <tools...>` ("the list of available tools from the built-in set"),
`--disallowedTools, --disallowed-tools`, `--allowedTools, --allowed-tools`, `--no-session-persistence`
(print-only), `--output-format` (`text|json|stream-json`, print-only), `--json-schema <schema>`
("JSON Schema for structured output validation"), `--add-dir`. Note the confer record credits codex
with checking `--allowed-tools`; #37's docs actually use **`--tools`** — a *different, also-present*
flag (built-in tool set vs. permission allowlist). Both exist; which one is correct for a read-only
surface is a semantic question a live round answers, not `--help`.

**Mirror byte-equality (reproduced).** A scratch script re-implemented `generate-aliases.mjs`'s exact
`buildAliasContent` (frontmatter → `<!-- GENERATED MIRROR … -->` → canonical body after the closing
`---`) against git blobs, never touching the working tree:

```
gh/main                    t-confer|t-c|threadmill-c : MATCH
gh/codex/confer-claude-cli t-confer|t-c|threadmill-c : MATCH
```

So #37's ~102-line-per-mirror diffs are **pure regeneration**. The landing milestone needs only a
regenerate-and-`git status`-clean check, not a diff review.

---

## 3 · New findings inside this area (verified, not in the audit)

1. **Baseline `--cli claude` silently returns codex models.** On `main`,
   `node skills/threadmill/bin/confer.mjs --list-models --cli claude --json` prints
   `{"cli":"claude","source":"/Users/…/.codex/models_cache.json","models":[…gpt-5.5…]}` — because
   baseline dispatches `cli === "agy" ? listAgyModels() : listCodexModels()` with no allowlist. #37
   fixes exactly this (`die(… expected codex|claude|agy)`). It is a real pre-existing defect and an
   argument **for** #37, not against it.
2. **The defective prose resolver lives at four sites inside this area.** Audit §3.6/§7.2 enumerate
   three sites in `skills/threadmill-parallel-planning/SKILL.md` plus its mirror. Reproduced count
   across `skills/**`: `skills/threadmill-confer/SKILL.md:219`, `skills/threadmill-c/SKILL.md:220`,
   `skills/t-c/SKILL.md:220`, `skills/t-confer/SKILL.md:220` (this area), plus
   `skills/threadmill-parallel-planning/SKILL.md:{253,289,356}`, `skills/t-pp/SKILL.md:{254,290,357}`
   and `skills/threadmill-parallel-planning/references/planning-safe.md:116` (peer areas). #37 leaves
   this area's four untouched. Decision 1803; threaded to `plan-record-location`.
3. **The installed skill root is a symlink to the main clone.**
   `~/.claude/skills/threadmill → /Users/m/projects/threadmill/skills/threadmill`, so a peasant on an
   integration branch that invokes `~/.claude/skills/threadmill/bin/confer.mjs` executes **`main`'s**
   bin, not its own. #37's `$THREADMILL_SKILL_ROOT` rewrite is what makes the proof round honest;
   the proof must invoke the worktree's own path explicitly.
4. **`docs/confer` does not exist yet**, though `field.yml multi_agent.confer.record_dir_standalone`
   already declares it (`docs/audits/`, `docs/bugs/`, `docs/proposals/` exist). It is a free, declared
   home for the proof record.

---

## 4 · #37's verification claims, site by site (the downgrade target)

On `gh/codex/confer-claude-cli`:

| Site | Text | Status |
|---|---|---|
| `skills/threadmill-confer/SKILL.md:30` | "`claude` (Claude Code; verified Auto)" | **false today** — no live round ever completed (§7.9) |
| `skills/threadmill-confer/SKILL.md:46-47` | "Default `auto` for `claude`, `codex`, and `agy`; manual for unverified adapters" | **implies verified** — same downgrade |
| the same two lines in `skills/{t-c,t-confer,threadmill-c}/SKILL.md` | generated mirrors | follow the canonical, via the generator |
| `references/confer-protocol.md:328` | "# verified flags (Claude Code 2.1.239)" | **flags only** — true, and re-verified at 2.1.265; keep the wording *flags*, never *Auto* |
| `references/confer-protocol.md:347` | "**Claude Code specifics (verified flags; a live call can still be unavailable under account limits).**" | **already honest** — #37 disclosed the limit; keep |
| `references/field-yml-schema.md:98` | "`default_cli: codex # (claude \| codex \| agy; verified-headless)`" | **groups claude with two verified CLIs** — file owned by `plan-record-location`; threaded, not claimed |
| `field.yml:77` | `adapters: {} # built-in claude/codex/agy adapters apply` | comment only, no verification claim — decision 1801 |

Fair reading: #37 is **not** globally dishonest. It discloses the 429 in its PR body and in
`confer-protocol.md:347`. The dishonesty is localised to the runbook's `with`/`mode` bullets and to
the schema doc's "verified-headless" grouping. The downgrade is therefore small and surgical.

---

## 5 · UNVERIFIED — queued, never asserted

- `UNVERIFIED: claude -p --output-format json --json-schema <s> places the schema-validated reply
  under the envelope key structured_output.` #37's `cmdExtractReply` requires
  `type:"result"`, `subtype:"success"`, `structured_output`. `claude --help` documents `--json-schema`
  as "JSON Schema for structured output validation" and says nothing about the envelope key. Only a
  live call settles it → decision 1800, milestone ca4 (probe first, round second).
- `UNVERIFIED: all four aliases opus|sonnet|haiku|fable are accepted by claude --model.` `--help`
  names `fable`, `opus`, `sonnet` by example; `haiku` is asserted by #37 alone.
- `UNVERIFIED: --tools "Read,Grep,Glob" --disallowedTools "mcp__*" --safe-mode --permission-mode plan
  actually yields a read-only surface for a foreign reviewer.` Every flag exists; the composed
  behaviour is untested.
- `UNVERIFIED: a real Claude reply validated against REPLY_SCHEMA carries no extra fields`, i.e.
  `--extract-reply`'s `additionalProperties:false` rejection will not fire on a legitimate reply.
- `UNVERIFIED: safe-selftest on #37 alone reports 92/92 and the #43+#37 integration reports 94/94.`
  Cited from audit §3.4/§5 (reproduced there); **not** re-run here, because re-running the suites is
  wave-0's rehearsal and a checkout this planner is forbidden. Milestones therefore assert
  **0 FAIL**, never a hardcoded count.

## 6 · Quota discipline for the executor

The 429 in #37 was a live-model call from the same account family this session runs on. ca4 spends
the **cheapest** probe first (one tiny `claude -p` with the emitted schema — proves the envelope key
and `--extract-reply` in a single call), and only then a short round. One retry maximum, per the
protocol's own retry rule; a second 429 is a **recorded BLOCKED outcome**, not an occasion to loop.
