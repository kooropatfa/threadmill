---
id: rr2
slug: skill-text-sweep
depends_on:
  - rr1
owns:
  - skills/**
  - README.md
  - docs/feature-catalog.md
done_when: `git grep -il traktor -- skills/ README.md docs/feature-catalog.md` returns only files whose every match is on a committed allowlist audit note (trigger-phrase frontmatter lines kept per consensus, compat code from rr0/rr1, THREADMILL-META legacy detection), all live prose self-describes as Threadmill (no "Traktor is/the Traktor" teaching sentences anywhere), the alias generator has been re-run with a byte-identical second run (idempotency gate), and the full selftest stays green.
cites:
  - "confer:2026-08-06-2324-area-r-rebrand-approach — R2 sweep + R5 trigger split"
  - "artifact:.safe/planning/areas/rebrand/artifacts/damage-inventory.md §Prose"
  - "decision:1202-ledger-purge-historical-docs-untouched"
---
## Scope
The word-level `traktor` prose sweep over live text (mirror of rd2a's ledger sweep, same discipline): every SKILL.md, reference, bin comment, panel UI copy, README and feature-catalog says Threadmill; `/traktor-*` trigger phrases STAY recognized in frontmatter (invisible compat allowlist — recognized, never advertised in prose); `~/.claude/skills/traktor/bin/...` path citations flip to `~/.claude/skills/threadmill/bin/...` (rr3 guarantees the farm path exists). Swap by meaning, never blind sed — normative instruction texts. Regenerate `skills/_aliases` (single source); second run byte-identical. Historical docs untouched (1202).

## Out of scope
- Historical documents (docs/handoffs/**, docs/superpowers/specs/**, dated docs, .ledger.bak/**) — decision 1202.
- Trigger-phrase REMOVAL — permanent compat per consensus.
- field.yml / field.yml.example / claude-md.mjs (rr3).
- Hand-editing skills/_aliases (generator only).

## Expected coordination
Sequential after rr1. Broad `skills/**` owns is legitimate because rr2 runs alone in its wave (same pattern as rd2a). rr3 cites the post-sweep text.
