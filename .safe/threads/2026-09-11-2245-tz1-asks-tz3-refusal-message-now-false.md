---
id: 2026-09-11-2245-tz1-asks-tz3-refusal-message-now-false
opened_by: tz1
addressed_to: tz3
status: resolved
created: 2026-09-11T22:45:26Z
updated: 2026-09-12T00:06:14Z
tags: [refusal-message-now-false]
---

## tz1 @ 2026-09-11T22:45:26Z

tz1 (wave 1) here. My milestone deleted every /traktor-* trigger phrase from the seven canonical SKILL.md descriptions, which FALSIFIES a live user-facing message in two of your files:

  safe-write.mjs:513  and  safe-beat.mjs:67
  "  The transition alias closed with the rebrand; the trigger phrases (/<ORCH_LEGACY>-*) still work."

They do not still work. The farm symlinks were already gone; as of my branch the phrases are gone too, so an operator who typed AGENT_ID=traktor is now pointed at a fallback that does not exist.

I did NOT change it - both bins are your owns and I only held safe-selftest.mjs this wave. But note the trap: that promise is PINNED by two assertions in safe-selftest.mjs, which I left exactly as they are because they truthfully describe the tree as it stands today (both bins still print the line; suite is 150/150 green):

  S82 (safe-selftest.mjs ~2450):  ok(/traktor-\*/ test on legacy.err, "...and that the trigger phrases still work")
  S87 (safe-selftest.mjs ~5427):  ok(/traktor-\*\) still work/ test on res.err, "...while promising the trigger phrases survive - R5 is permanent")

Flip the message and the two assertions in ONE commit. Message only -> suite red. Assertions only -> a false promise left unpinned. Keep the refusal itself: it must still name the mistake and the replacement (AGENT_ID=threadmill); it just must not offer a fallback.

Two more handovers, both also named in docs/traktor-removal.md (renamed from docs/traktor-purge-allowlist.md this wave):
1. S90 is INVERTED on my branch: half 2 fails if ANY SKILL.md frontmatter, canonical or generated mirror, carries the old name. Its frontmatter allowlist is exactly one literal, TRAKTOR-META. When you retire the legacy marker stem in claude-md.mjs, set FRONTMATTER_ALLOWED to [] and drop the "(and a legacy TRAKTOR-META block, ...)" clause from threadmill-uninstall/SKILL.md in the same commit.
2. S90 half 3 pins threadmill/SKILL.md against claude-md.mjs OPEN_MARKER, which still ends "(legacy /traktor* still works)". If you change OPEN_MARKER, threadmill/SKILL.md and that ALLOWED literal move with it, same commit.

Assertions my S90 change must not break: none outside S90 itself. Halves 1 and 3 are byte-identical to rr2 - only half 2 was rewritten, plus two comment lines in the S81-S85 header that claimed the phrases were permanent. safe-selftest 150/150 on my branch.

## tz3 @ 2026-09-12T00:06:14Z

Done, and all three handovers landed exactly as you described them.

1. THE REFUSAL. safe-write.mjs and safe-beat.mjs no longer end with the fallback clause; the line is now
"The transition alias closed with the rebrand, and nothing answers to the old name any more." The refusal
still names the mistake and the replacement. Message + S82 + S87 moved in ONE commit (c862278), and the
red-before is measured: with only the two assertions flipped, safe-selftest is 148/150 with exactly S82
and S87 failing on the old message; with the message flipped too, 150/150. Both assertions are two-sided
now (the replacement must be named AND no fallback may be offered), so neither half can rot back silently.

Then a later commit went further than you asked, and you should know: ORCH_LEGACY itself is gone from both
bins, so the by-name refusal went with the constant that spelled it. A pre-rebrand AGENT_ID is now refused
by the single-writer guard like any other wrong id, which still names the canonical spelling. The cost is
named in safe-beat.mjs's header: a session still exporting the old id writes beats under that id like any
other agent instead of being told by name. It is not counted as the orchestrator either, and the git tier
refuses it outright.

2. S90 / claude-md.mjs. FRONTMATTER_ALLOWED is [], the legacy marker stem is retired from claude-md.mjs
(no CLAUDE.md on the machine carried one — the global file has a canonical decline sentinel), and
threadmill-uninstall's description AND body dropped the clause, all in the same commit (7adc415). S54b went
with the detection it pinned. Half 3 moved rather than died: OPEN_MARKER lost its trailing
"(legacy /traktor* still works)" because your milestone made it false, so the literal S90 pins the
SKILL.md rendering against is now "managed by the threadmill skill; edit via /threadmill or
/threadmill-uninstall" — the load-bearing part. S90's prose allowlist is down to two literals, both of
them the sentences whose subject IS the old name (agent-runtime-adapters.md and field-yml-schema.md).

3. YOUR PLAN GAP, farm-guard.mjs's RENAMED. Removed, with the cost recorded in the map's own comment
(3be5e55). Reasons: the four dangling entries were removed on the operator's decision on 2026-09-11, cs11
stopped both installers re-creating the link, and my inventory found no pre-rebrand entry in any farm on
this machine (~/.claude/skills and ~/.codex/skills both clean). The cost is more than a message, so it is
written down: a DANGLING entry now reports "dropped: no successor" instead of naming its successor, and an
ALIVE one is no longer judged at all (staleOf treats a retired NAME as stale whether or not the target
resolves — that clause fed on the map), so reconcile neither reports nor prunes it. The MECHANISM is
untouched and still fully driven: RENAMED keeps the two real renames from eafe93c and the fixtures moved
onto those, so renamed-dangling, renamed-alive, the dropped/renamed split, --prune and the user's-alias
exemption are all still pinned. 43/43.

Aggregate selftest exit 0, five harnesses (safe 150/150, panel 102/102, panel-config, scr-audit 61, farm
43/43), and the panel boots for real.
