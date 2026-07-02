# plan-throttle — cross-area notes + summary (P3 output)

## Cross-area
- **Glob needed OUTSIDE my prefix:** `skills/threadmill-resume/SKILL.md` (th2) — resume must re-read `waves.max_parallel` and stay slot-neutral when reviving dead Peasants; no area's charter owns this file, so claimed loudly here for synthesis to confirm or reassign.
- **gate ↔ throttle owns collision (pre-flagged in index.md):** gate's primary owns also lists `launch-modes.md`, `ledger-protocol.md`, `field-yml-schema.md`. Proposal: one composed launch predicate at the same runbook lines — deps done ∧ human-approved (gate) ∧ slot free (throttle) — and synthesis either merges both areas' edits into shared milestones or sequences them.
- **comms (optional, not correctness-critical):** a `queued (cap)` row label in `ledger-table.mjs` / panel so a DAG-ready-but-capped agent doesn't render as plain `idle`; peasant-comms B4 (launched Peasant polling its dep gate) becomes rare — the capped runbook only launches DAG-ready agents.
- **anchor:** no milestone-contract change needed from throttle — decision 0702 deliberately avoids a `priority:` frontmatter field; if anchor later adds one, 0702's third option is the hook.
- **Prior art consumed:** the deferred branch (`…/deferred-zezwalam-paralelizm-max-w-obrbie-fal-kro`) carries only a safe-purge commit — the deferred intent lives in its name; the real improvisation is the Hooper run's `run.json` (top-level `concurrency_cap: 2`, waves flattened to list-of-lists, separate `dag` map) — th1 documents `concurrency_cap` as a read-only legacy alias for `waves.max_parallel`.

## Summary
Designed the parallelism throttle: `multi_agent.max_parallel` in field.yml (int ≥1 cap; 0 = unlimited; absent → ask once at wave 0 recommending 3, then persist — brain.choice pattern; fresh profiles seed 3), recorded per-run as `run.json.waves.max_parallel` (absent = unlimited, so in-flight runs are untouched; Hooper's `concurrency_cap` honored as legacy alias).
Enforcement is runbook-level: launch-modes.md becomes a capped top-up loop — launch min(cap − running, ready) in natural id order (0702), Manual prints only that many paste-blocks — and threadmill-resume re-reads the cap, treating revival of dead launched Peasants as slot-neutral.
Wave numbers keep meaning DAG levels (0703), so ledger-table/panel readers and the members-is-a-cache doctrine survive unchanged.
Capped-out agents stay `status: idle`, structurally outside the deadlock wait-for graph, plus an explicit progress invariant (running 0 ∧ queue non-empty ⇒ launch now).
Two milestones: th1 knob+schema docs → th2 capped wave runbook + resume; three decisions 0701-0703.
