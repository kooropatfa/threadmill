---
id: cs11
slug: the-documents-catch-up-and-the-rebrand-closes
area: docs
depends_on:
  - cs8
owns:
  - skills/threadmill/references/peasant-comms.md
  - skills/threadmill/references/bin-architecture.md
  - skills/threadmill-report/SKILL.md
  - skills/threadmill/SKILL.md
  - docs/traktor-purge-allowlist.md
  - skills/threadmill/bin/safe-beat.mjs
  - install.sh
  - install.ps1
  - skills/_aliases/**
done_when: Every statement this run's code falsified is corrected in the document that carries it — the fill-signal contract in peasant-comms.md matches safe-beat's gate, peasant-comms.md and threadmill-report/SKILL.md document the fourth display band, bin-architecture.md no longer quotes the replaced entrypoint guard, and traktor-purge-allowlist.md's panel-wire row and its final-state file count are re-measured on the collected tree; and the rebrand closes as the operator decided — no document or SKILL.md advertises a `/traktor*` trigger, the installers create no `traktor` entry, and an install REPORTS every farm entry whose target the repo no longer ships (removing one only on explicit request) — each pinned by a selftest assertion or, for prose, by the repro that produced it.
cites:
  - "backlog:20260911-0625-bin-architecture-quotes-a-guard-that-changed"
  - "backlog:20260911-0640-an-install-removes-nothing-so-a-rename-dangles-forever (half b; half a is done)"
  - "thread:2026-09-11-0642-cs7-asks-threadmill-peasant-comms-fill-wording"
  - "thread:2026-09-11-0658-cs7-asks-threadmill-purge-allowlist-panel-row"
  - "decision:user 2026-09-11 — remove all four dangling aliases, close the rebrand"
---
## Scope

Seven milestones changed behaviour this run and each left one or two sentences somewhere that is now
false. Collect the debt in one pass, plus the rebrand closure the operator authorised.

- **The fill-signal contract.** cs7 decided the GATE is the truth and "every beat grows the series" is
  the false half; it made `safe-beat.mjs` and `SKILL.md` agree and threaded you the exact replacement
  paragraph for `peasant-comms.md:90-97` (thread `2026-09-11-0642`). Apply it, and check the tier-2
  line that cs7's assertion deliberately left alone.
- **The fourth band.** cs2 added display band `I` (never-dispatched is not dead), gated on launch
  evidence. `peasant-comms.md`'s green/yellow/red list and `skills/threadmill-report/SKILL.md`'s
  legend both document three.
- **The replaced guard.** `bin-architecture.md:89` quotes the `argv[1]` realpath compare `e81ec06`
  replaced and cites `:257`. Prefer describing the contract ("importing runs no CLI in any call
  shape") over quoting a line that can go stale again.
- **The purge allowlist, twice.** `traktor` is now 0 hits in `panel-selftest.mjs`, so the survivors row
  `panel wire id "traktor" (chat.js, panel-selftest)` must drop `panel-selftest`; and the final-state
  line says `= 26 files` — **re-measure it on the collected tree**, do not copy 25 from cs7's branch.
- **The rebrand closes** (operator decision, 2026-09-11). No document advertises `/traktor`,
  `/traktor-resume`, `/traktor-report` or `/traktor-parallel-planning` as a trigger — they were dead
  symlinks on the operator's machine and have been removed. The installers must stop creating a
  `traktor` entry. `safe-beat.mjs`'s refusal message currently promises "the trigger phrases
  (/traktor-*) still work" — true when cs7 wrote it, false now; that one line is why the bin is in
  your `owns`, nothing else in it.
- **Half (b) of `20260911-0640`:** an install ADDS only, so a rename leaves a dangling entry forever.
  cs5's doctor reports; make the installer reconcile — report always, remove only on explicit request,
  distinguishing renamed from dropped. Pin it with a fixture farm holding a dangling entry whose
  source checkout is healthy.

## Out of scope

- Re-litigating cs7's fill-signal decision or cs2's band — you are recording them, not revisiting.
- `references/safe-protocol.md`, `references/launch-modes.md`, `references/handoffs.md` — settled by
  fc6, cs1 and cs4; do not reword them.
- `references/field-yml-schema.md` — cs9's this wave.
- Any `.mjs` beyond the one `safe-beat.mjs` message and the installer/alias tooling.
- Deleting or rewriting history, and any write to the real `~/.claude/skills/` (cs5's hard rule holds:
  fixtures only — the operator's farm was already repaired by the orchestrator under explicit
  authorization).

## Expected coordination

`cs8` is collected before you start — read its NOTES FOR COLLECTION, because `bin-architecture.md`
describes exactly the lib/bin split it consolidates, and its panel-config decision may need a
sentence here. `cs9` runs beside you and owns `field-yml-schema.md`; if your rebrand sweep finds a
`/traktor*` promise in that file, thread cs9 rather than editing it.
