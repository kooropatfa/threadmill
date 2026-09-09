# Area R — damage inventory (traktor→threadmill + residual ledger→safe)

Scanned 2026-08-07 on `repair/comprehensive` (post-W0 collections) + confer-verified adds
(codex gpt-5.5 + agy Gemini 3.1 Pro, confer 2026-08-06-2324-area-r-rebrand-approach).
Historical docs (docs/handoffs, docs/superpowers/specs, dated docs, .ledger.bak) EXCLUDED per 1202.

## Raw counts (live surfaces)
- `traktor` (case-insensitive): **748 mentions / 49 files** — bins 154, SKILL.mds 290, references 95, panel 168, aliases 4, other 37.
- `ledger`: **1174 mentions / 48 files** — bins 368, SKILL.mds 345, references 172, panel 251, other 38.
- Top offenders: safe-selftest.mjs (63 t / 203 l), safe-write.mjs (55/105), threadmill-panel.mjs (27/180), panel/styles.css (38 t), safe-protocol.md (34/53), threadmill-parallel-planning/SKILL.md + t-pp mirror (28+27 t / 37+37 l).

## Structural (mechanical shims — die at R5)
1. Repo symlinks: `skills/traktor{,-confer,-parallel-planning,-report,-resume,-save,-uninstall}` → threadmill*.
2. Legacy-named bins: `ledger-{beat,run,selftest,table,write}.mjs` (symlinks; rd2a removes) + **`traktor-panel.mjs`** (R owns).
3. `run.json` schema: `traktor.{session_label,last_monitor_pass,takeover_at,predecessor}`; `safe-write.mjs mutRun` hard-requires `AGENT_ID=traktor`; mirror `.traktor-run.local.json` (NOT gitignored — pattern only `.agent-*.local.json`); commit prefixes `ledger(traktor):` / `ledger(<id>):`.
4. Shared write-worktree `<repo>-worktrees/_safe` has **git-dir named `_ledger`** (`.git/worktrees/_ledger`); guessWt() prefers `_safe` name but git metadata keeps `_ledger`.
5. env/knobs: `LEDGER_*` precedence chain everywhere; `T_traktor_dead` (field-config.mjs + field.yml multi_agent.timeouts); `safe-beat.mjs --check-traktor`; `SAFE_TRAKTOR_DEAD_MIN`/`SAFE_THREADMILL_DEAD_MIN` (already read-both in takeover path).
6. `field.yml`: top-level `traktor:` key (line ~76), **hardcoded remote `github.com/kooropatfa/traktor`**, `traktor-confer` mention; `field.yml.example` repeats traktor/ledger defaults.
7. `claude-md.mjs`: writes THREADMILL-META but must KEEP legacy TRAKTOR-META detection (uninstall path).
8. `safe-selftest.mjs` fixtures: old run schema, `.traktor-run.local.json`, `AGENT_ID=traktor`, `T_traktor_dead`, `traktor.jsonl`.
9. Panel: legacy routes `/api/ledger`, `/api/ledger/run` (functional-compat allowlist per rg1 spec), internal `ledger*` identifiers, CSS `--tr*` custom-property prefixes, `traktor-panel.mjs` twin file.
10. Beat tier: orchestrator beat file literally `traktor.jsonl`; safe-beat `traktor` arg convention.

## Prose/teaching (R2 sweep; distinct from mere mentions)
References still TEACH traktor paths/keys as normative: field-yml-schema.md, peasant-comms.md, safe-protocol.md (post-rd1 name), launch-modes.md; every SKILL.md self-describes as Traktor or cites `~/.claude/skills/traktor/bin/*`; trigger phrases live in frontmatter descriptions; docs/feature-catalog.md (20 t / 29 l).

## Behavioral traps (verified live this session)
- confer.mjs symlink no-op — FIXED by rd0 (collected).
- safe-write die() printed error but exited 0 in one takeover path (2026-07-14) — silent-exit class; needs a repro + fix ticket in R or rb5 case.
- `_safe` worktree stuck detached on foreign branch = base-resolution reads ghost run (fixed operationally 2026-08-06; structural guard candidate: refuse base from a run.json whose run_id ≠ caller's committed run_id).
- `.ledger.bak/` pollution risk (agy): assert NO resolver/fallback ever reads `.ledger.bak` — add selftest case.

## Consensus constraints (confer)
- R5 split: mechanical shims die; `/traktor-*` TRIGGER phrases stay recognized forever (invisible allowlist, never advertised).
- R0 dual-key: run.json written with `threadmill:` canonical + `traktor:` alias copy until R5 (after THIS run ends); readers prefer `threadmill:`; both mirror names read; AGENT_ID both spellings.
- R waves strictly AFTER rd2b (no fold into rd2a).
- Resume-smoke selftest case lands FIRST (R0) — 1503 enforcement.
