---
id: fc1
slug: confer-adapter-truth
area: confer
depends_on: []
owns:
  - skills/threadmill/bin/confer.mjs
  - skills/threadmill/references/confer-protocol.md
done_when: A confer opened with `--model haiku` records in its frontmatter the model that ACTUALLY ran (proved by a 5-token live call whose recorded value reads claude-sonnet-5, with the requested alias kept beside it), `--open` refuses a duplicate participant role naming `--as` as the remedy, `--json-schema` pointing at a missing or empty file exits non-zero BEFORE any foreign call is spent, `--extract-reply` strips trailing tag-like scaffolding so a prose field cannot end in `</prose>`, and `confer.mjs` imports the beats-dir derivation from `bin/lib/beats-dir.mjs` instead of carrying its own copy — with `rg -n 'function recordedBeatsDirFor' skills/threadmill/bin/confer.mjs` returning nothing and the unset-env smoke still exiting 3.
cites:
  - "backlog:20260909-2300-claude-model-alias-silently-resolves-to-sonnet — the haiku alias runs Sonnet and the record does not notice"
  - "backlog:20260909-2310-confer-auto-loop-three-sharp-edges — fail-open schema, claude,claude self-collision, dirty prose"
  - "backlog:20260909-0300-confer-recorded-beats-dir-lib-port — the last undischarged §3.4 exception"
  - "§3.4 — bin-architecture.md's expiring exception list"
  - "decision:1800 — the promotion gate ca4 satisfied; this milestone closes what its evidence exposed"
---
## Scope

Make the confer record true and the Auto loop honest. Four defects `ca4` found while running the first real `--with claude` round, plus the beats-dir port that `ca1` deferred: record the model that ran rather than the alias asked for, refuse a duplicate role instead of breaking round-robin later, fail closed on a missing schema before spending a foreign call, strip leaked scaffolding at the extract boundary, and take the shared derivation from `bin/lib`.

- **The alias is the expensive one.** `--model haiku` is *accepted* and silently resolves to
  `claude-sonnet-5` (`opus`/`sonnet`/`fable` are honoured; a `zz-control` string IS refused, so this
  is remapping, not missing validation). The confer's frontmatter is the durable claim about who
  reviewed what, and it would be false and falsely cheap. Read the resolved model back out of the
  response envelope; keep the requested alias beside it when they differ.
- **Fail closed, not open.** `--json-schema "$(cat <bad path>)"` passes an empty string and the call
  proceeds unschema'd — exit 0, no `structured_output`, discovered only after paying. `ca4` lost a
  live call to it because `$TMPDIR` differs inside and outside the Bash sandbox.
- **The port discharges an exception, so keep the audit honest:** `S92b` now walks `bin/**/*.mjs`, so
  moving the copy into a lib import must not leave the derivation unasserted.

## Out of scope

- The beats tier's repo-level keying (backlog `20260909-0100`) — that is a design change, not this fix.
- Re-verifying `ca4`'s PROVEN verdict or touching the `verified Auto` label `ca3` wrote.
- `bin/lib/beats-dir.mjs` itself — import it, never edit it.
- The `panel/confer.js` render path (`ca1`'s file) and `panel-selftest.mjs` (fc4's).

## Expected coordination

`safe-selftest.mjs` is shared under the decision-1802 waiver — append a suffixed block in the confer
region (beside `S47c`-`S47e`), never at the file tail, and never assert a total count. fc3 owns
`safe-write.mjs`; if the schema-file guard wants a shared helper, thread it rather than editing.
