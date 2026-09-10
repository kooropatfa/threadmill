---
id: rl1
slug: record-location-lib
area: record-location
depends_on: []
owns:
  - skills/threadmill/bin/lib/**
  - skills/threadmill/bin/safe-resolve.mjs
done_when: Running safe-resolve.mjs --intent write|read|migrate --json in four fixtures — a .safe/-only repo, a legacy-only repo, a half-migrated repo, and a repo whose field.yml declares a record dir and coordination branch that disagree with what is on disk — prints for each intent the resolved dir, the resolved branch, the deciding tier (cli, env, declaration or probe) and the verbatim migrate hint where one applies, exiting 0 exactly where the intent permits that state and non-zero elsewhere, while a grep for process.exit or console.log under skills/threadmill/bin/lib/ returns nothing.
cites:
  - "§7.4 — a field.yml key letting a repo state its record location and coordination branch, ending the guessing for both resolvers"
  - "§4.3 — #36 and #42 are one defect class on two resolvers; the fix should be one fix for the class"
  - "§4.6 — the copy-versus-import tension is unresolved, and it is what drifted"
  - "confer: executable bins do not import other executable bins, but may import side-effect-free bin/lib helpers"
  - "confer: the resolver becomes an inert lib plus a safe-resolve.mjs --intent write|read|migrate --json CLI surface"
  - "confer: field.yml declaration vs env/CLI override — both, with a documented precedence"
  - "decision:1601-record-location-declaration"
  - "decision:1603-record-location-beats-dir-derivation"
---
## Scope
Create `bin/lib/` — it does not exist — and put the record-location answer in it once: an inert, side-effect-free resolver that takes an intent (`write`/`start`, `read`, `migrate`) and returns the record dir, the coordination branch, and which precedence tier decided, plus the shared beats-dir derivation. Wrap it in `safe-resolve.mjs --intent … --json`, the surface skill prose calls instead of embedding a shell probe. Nothing else adopts it here.

- The precedence ladder is decision 1601's: CLI flag → env (`SAFE_WORKTREE`/`SAFE_BRANCH`, plus the
  legacy spellings already honoured) → `field.yml` declaration → probing, and probing runs ONLY when
  every tier above it is absent. Absent declaration must reproduce today's behaviour byte-for-byte.
- The declaration is read through the seam that already exists: spawn `field-config.mjs --get`,
  exit 3 = absent, exactly as `safe-write.mjs:490-500` does for `safe.push`. Verified that `--get`
  resolves dotted paths its `SCHEMA` does not yet register, so this milestone does not wait on
  `plan-workflow-contract`.
- Intent semantics, from the confer (audit §7.3's blanket version is superseded): `write`/`start`
  never resolves a legacy-only record silently — hard error with the verbatim `--migrate-legacy`
  hint; `migrate` may resolve legacy because it is the escape hatch; `read` may resolve legacy and a
  fallback ref but must say so **loudly** and name what it resolved.
- A declaration that disagrees with what is on disk is a conflict, not a fallback (decision 1601).
- Ship the union beats-dir derivation as a second lib export per decision 1603, with an options
  object so a caller keeps a narrower contract explicitly rather than by omission.
- Inert means inert: no `process.exit`, no logging, no env mutation, no top-level I/O in `bin/lib/`.
  The exit codes and the loud warnings belong to `safe-resolve.mjs` and to the adopting bins.

## Out of scope
- Changing any existing bin's behaviour — `safe-write.mjs` (rl2), `bootstrap-agents.mjs` (rl3) and
  the beats-dir bins (rl6) adopt the lib; this milestone must leave every one of them untouched.
- Editing skill prose or reference docs (rl4), including documenting the new keys.
- Registering the keys in `field-config.mjs`'s `SCHEMA` or `panel-config.mjs` — that is
  `plan-workflow-contract`'s surface and is a follow-on for `--set`/Control-Panel rendering, not a
  prerequisite for reads.
- The cross-bin conformance enumeration in `safe-selftest.mjs` (rl5); this milestone's `done_when` is
  a fixture-driven command, and rl5 is what makes it permanent.
- Renaming the `safe/<slug>-planning` branch convention (an explicit non-goal of the plan).

## Expected coordination
- Wave 1: nothing in this area precedes it. It does assume wave 0 has landed #43, so the static
  undefined-symbol audit (S92b) already guards any helper this milestone introduces.
- rl2, rl3, rl4 and rl6 all consume this lib and its CLI; the resolved-tier field name and the JSON
  shape are the contract they build against, so freeze both before they start.
- Thread to `plan-workflow-contract`: the two key names, their shape, and the request to register
  them in `field-config.mjs` `SCHEMA` + `panel-config.mjs` after this lands.
