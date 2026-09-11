---
id: tz3
slug: the-code-forgets-how-to-read-it
area: rebrand
depends_on:
  - tz1
  - tz2
owns:
  - skills/threadmill/bin/safe-beat.mjs
  - skills/threadmill/bin/safe-write.mjs
  - skills/threadmill/bin/safe-table.mjs
  - skills/threadmill/bin/scr-audit.mjs
  - skills/threadmill/bin/field-config.mjs
  - skills/threadmill/bin/claude-md.mjs
  - skills/threadmill/bin/lib/**
  - skills/threadmill/bin/safe-selftest.mjs
  - skills/threadmill/bin/panel/dashboard.js
done_when: A one-time migration exists, is pinned by a test, and HAS BEEN RUN over this machine's artifacts — legacy `traktor.jsonl` beat files, any `traktor:` orchestrator key in an archived `run.json`, any legacy metrics series — with its output recorded; after it, every legacy READ path is deleted (`ORCH_LEGACY`, the dual-key run.json read, `--migrate-orch-key`, the `TRAKTOR-STALE` token, `ORCH_IDS`' second entry) together with the assertions that pinned them; `git grep -i -a traktor -- skills/` returns nothing but survivors named in the report; and the aggregate selftest exits 0 with the panel booting for real.
cites:
  - "decision:user 2026-09-11 — remove traktor everywhere"
  - "backlog:20260911-0906 — the legacy series fallback and its fixture"
---
## Scope

Wave 2, after tz1 and tz2 are collected. This is the half where removing the word can *lose data*, so
migration comes first and deletion second — never the reverse.

1. **Find what still speaks the old name on disk.** Beat tiers (`/tmp/claude/safe/**/traktor.jsonl`,
   `traktor.metrics.jsonl`), archived records under `.safe/planning/archive/**` carrying a `traktor:`
   orchestrator block or a `traktor` agent id, anything `--migrate-orch-key` was written for. Report the
   inventory before you change code.
2. **Migrate once**, blob-preserving where it is in git (`git mv`, the 1202/1203 shape) and in place
   where it is an ephemeral beat file. Pin the migration with a fixture that starts from a legacy
   artifact and ends canonical.
3. **Then delete the read paths** and every assertion that existed only to pin them (S87's read-both
   leg, the `--check-traktor` exit-2 leg, the panel's `ORCH_IDS` second entry, and whatever tz1's
   inverted S90 does not already cover).
4. **`--migrate-orch-key` goes too** — its whole purpose was to convert a record the code will no
   longer read. Removing it while a legacy record could still exist would be the trap; that is why
   step 1 comes first.

## Out of scope

- SKILL.md triggers, README, the allowlist doc (`tz1`), the panel's names and CSS (`tz2`), dated
  records (`tz4`), and `.safe/`'s own prose (the orchestrator's, via safe-write).
- Rewriting any archived record's DATA — a `base_branch` naming a git ref that existed stays as it is,
  and you say so; migrating an orchestrator KEY is not the same as renaming a branch.
- The brand token `--brand` and the hue.

## Expected coordination

`tz1` hands you `safe-selftest.mjs` and `tz2` hands you `panel/dashboard.js`; read both collection
notes first — tz1 inverted S90 and tz2 deliberately left `ORCH_IDS` for you. If your inventory finds a
legacy artifact you cannot migrate safely, stop at the inventory, report it, and leave the read path in
place: an unreadable archive is a worse outcome than a surviving word.
