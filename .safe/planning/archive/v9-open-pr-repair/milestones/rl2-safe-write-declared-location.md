---
id: rl2
slug: safe-write-declared-location
area: record-location
depends_on:
  - rl1
owns:
  - skills/threadmill/bin/safe-write.mjs
done_when: In a fixture repo carrying a safe/<slug>-planning branch, a write with no override dies naming git's own cannot-lock-ref text and the two ways out instead of retrying ten times and reporting a race; with field.yml declaring the coordination branch the same write succeeds with no env set; and on a legacy-only repo the write path still dies with the verbatim migrate hint while --inbox succeeds but now names the record dir and the ref it resolved and warns that it fell back.
cites:
  - "§3.2 — #41: a ref-name collision is not a race; four hardcoded branch-name sites, all four changed"
  - "§7.4 — the field.yml key is the natural home for #41's SAFE_BRANCH"
  - "§4.3 — safe-write.mjs already hard-errors with the migrate hint; the class needs one fix (RETRACTED by §8.1-5: safe-write.mjs --inbox serves .ledger silently at :631, so this bin is one of THREE offenders, not the correct third implementation)"
  - "confer: #41's SAFE_BRANCH survives as the env tier rather than being replaced by the declaration"
  - "confer: the order is asserted by a gate rather than described in prose"
  - "decision:1601-record-location-declaration"
  - "decision:1604-record-location-unverified-read-fallback"
---
## Scope
Land #41 and finish it: the canonical writer resolves its coordination branch and its record dir through rl1's lib, so the branch answer can come from `field.yml` instead of an environment variable every session must remember, and so this bin stops contradicting itself — its write resolver hard-errors on a legacy-only repo while its read resolver serves that same repo silently. Both of its resolvers route through the lib; the read side becomes loud.

- #41's code fix is verified complete: all four hardcoded branch-name sites are in this file and #41
  changes all four (§3.2's own completeness check), and the collision plus both documented ways out
  reproduce in a fixture. So this is a landing plus the declaration tier, not a re-implementation —
  keep #41's error text, which quotes git verbatim.
- Add the declaration tier beneath the env tier: `SAFE_BRANCH` keeps winning, so emergency recovery
  and hermetic tests keep a legal path (confer), and a repo that needs a non-default name records it
  once instead of exporting it forever.
- Route `resolveSafeDir()` (write) and `refSafeDirName()` (read-a-ref) through the lib. The write
  path's hard error and verbatim migrate hint are the behaviour to preserve; the read path's silence
  is the defect to remove.
- The read side must name what it resolved — the record dir and the ref — and warn when it falls back
  past the declared or requested coordination branch. Verified: today two `--inbox` runs differing
  only in `SAFE_BRANCH` exit 0 with byte-identical output and neither names its ref.
- Do not weaken any existing guard: the half-migrated die, the write-side leak guard, and the
  `SAFE_BASE`-disagrees refusal all stay exactly as they are.

## Out of scope
- The lib and CLI themselves (rl1) — this milestone consumes them and must not fork a local copy.
- `bootstrap-agents.mjs` (rl3), the prose and reference docs (rl4), and the beats-dir bins (rl6).
- Turning any read path into a hard error — the intent-scoped rule permits a loud read, and whether
  a fallback read can serve divergent content is queued as decision 1604, not assumed here.
- Renaming the `safe/<slug>-planning` convention, or changing what `/t-pp` names its branches.
- Registering the keys in the config bins or rendering them in the Control Panel.

## Expected coordination
- depends_on rl1: the lib and the `--intent` JSON contract must be frozen first; this bin is rl1's
  first consumer and the one whose regressions would be most expensive.
- Thread to `plan-workflow-contract`: `skills/threadmill/SKILL.md:248` still teaches
  `git worktree add -B safe <wtpath> <base>` and the reuse form, which this milestone's declared
  branch makes wrong (§7.6). That file is their surface; hand them the replacement wording.
- Thread to `plan-panel`: if the panel reads the coordination branch by name anywhere, a declared
  non-default name changes what it must look for.
