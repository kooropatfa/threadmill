---
confer_id: 2026-08-06-2324-area-r-rebrand-approach
plan: .safe/planning/index.md
subject: [.safe/planning/index.md, .safe/planning/decisions/1501-rebrand-integration-same-run.md, .safe/planning/decisions/1502-machine-wide-ledger-migration-no-coordination.md, .safe/planning/decisions/1503-resume-compat-during-rebrand.md]
participants: [claude, codex, agy]
models: { claude=claude-fable-5, codex=gpt-5.5, agy=Gemini 3.1 Pro (High) }
mode: auto
status: consensus
turns: 6
created: 2026-08-06T23:24:30Z
closed: 2026-08-06T23:42:10Z
linked_artifact: .safe/planning/index.md
---

## Decision / consensus
The area-R approach (traktor→threadmill eradication + residual ledger→safe, as new
milestones in the in-flight comprehensive-repair run) is APPROVED by both foreign models with two
amendments, both folded in:

1. **R5 split (codex, agy-confirmed):** at shim-removal time, MECHANICAL shims die — AGENT_ID=traktor,
run.json `traktor:` alias key, `.traktor-run.local.json` read-compat, repo/farm `traktor*` symlinks,
`ledger-*.mjs` callers, `--check-traktor`, `T_traktor_dead` spelling — but USER-FACING trigger
phrases (`/traktor-*`) stay recognized indefinitely as an invisible compat allowlist (recognized,
never advertised). Rationale: decision 1503 — muscle memory and pasted pre-rename handoffs are
consumers no repo citer-sweep can prove absent.

2. **R0 dual-key transition (codex, agy-confirmed):** during the transition run.json is written with
`threadmill:` canonical AND `traktor:` alias copy (same values, same commit, one writer); readers
accept both preferring `threadmill:`; both mirror filenames read, new one written; AGENT_ID accepts
both spellings. A threadmill-only write while any old reader/writer is live splits liveness/takeover
— the alias dies only at R5, after this run itself (a legacy-key consumer) has ended.

Wave shape confirmed: R0 (read-both substrate + resume-smoke selftest case enforcing 1503) → R1
(identity renames: bins, _safe git-dir `_ledger`, commit prefixes) → R2 (skill-text sweep + alias
regen) → R3 (farm/install/field.yml+example/claude-md THREADMILL-META with legacy detection kept) →
R4 (machine-wide .ledger migration per 1502, with a one-paragraph breadcrumb in each migrated repo)
→ R5 (mechanical shim removal + hard errors + trigger-allowlist doc). All strictly AFTER rd2b —
no fold into rd2a (decision 1501 upheld; avoids same-file races on skills/** and safe-write/selftest
collisions with rb4/rb5). The final damage inventory (748 traktor / 1174 ledger live mentions +
structural items incl. field.yml hardcoded `kooropatfa/traktor` remote, TRAKTOR-META, selftest
fixtures, panel legacy routes, `.ledger.bak` read-isolation assertion) is committed at
.safe/planning/areas/rebrand/artifacts/damage-inventory.md.

## Key tradeoffs considered
- Every-shim-dies vs trigger-phrase permanence → SPLIT chosen: mechanical shims are provably
  consumer-free via citer sweep; human muscle memory is not sweepable — triggers stay, invisible.
- Immediate threadmill-only run.json write (clean) vs dual-key alias window (safe) → dual-key chosen:
  the in-flight run itself still reads the old key; a mid-run flip risks takeover/liveness split-brain.
- Folding R0 into rd2a's purge wave (fewer waves) vs strictly-after-rd2b (serialized) → after-rd2b:
  1501 upheld, no same-file races on skills/**, rd2a's approved spec stays byte-identical (approvals valid).
- Coordinating machine-wide .ledger migration with possibly-live foreign agents vs migrate-now →
  migrate-now per user decision 1502 (locked), softened by a breadcrumb file so returning agents
  aren't gaslit.

## Unresolved / deferred
- none

## Provenance
Full transcript (ephemeral, off-git): /tmp/claude/safe/threadmill/confer/2026-08-06-2324-area-r-rebrand-approach.md
Turn-by-turn signal log: 2026-08-06-2324-area-r-rebrand-approach.jsonl (gone with the machine)
