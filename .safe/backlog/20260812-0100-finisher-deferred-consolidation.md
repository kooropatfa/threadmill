---
id: 20260812-0100-finisher-deferred-consolidation
title: "Consolidate the duplicated path/record helpers into one definition each"
status: fixed
type: task
priority: medium
created: 2026-08-12T01:00:00Z
updated: 2026-09-11T08:33:32Z
tracked_by: "cs8"
fixed_by: "cs8"
triaged: "2026-09-11 · run clear-the-shelf wave 0 · re-checked on main@34a850f"
triage_evidence: "PARTLY done by later runs: panel-metrics/safe-run/confer delegate beatsDir to lib/beats-dir.mjs; COORD_WORKTREE_BASES has one definition (lib/ownership.mjs:76). Remainder: safe-write.mjs:478 keeps its own beatsDir; resolveSafeDir is defined twice (safe-write.mjs:931, safe-ownership.mjs:90); the .agent-session.md identity parse is written three times (scr-audit.mjs:377, safe-write.mjs:424, lib/ownership.mjs:183); panel-config keeps a parallel schema under a parity gate (cb3) — keep-or-remove is cs8's call to record."
---
id: bk-finisher-deferred-consolidation
slug: finisher-deferred-consolidation
scope: The finisher's four reviews agreed on one structural verdict: this run BUILT the shared
  mechanisms (safe-ownership.mjs as the path/record policy module) but APPLIED its fixes per-file,
  because the ownership contract that kept eleven waves conflict-free also forbids an agent from
  editing the shared helper it needs. The duplicates left behind have already diverged in ways that
  change behaviour. Consolidating them is real work and was deliberately NOT done at finisher time,
  one PR before promote.
owns:
  - skills/threadmill/bin/safe-ownership.mjs
  - skills/threadmill/bin/*.mjs
done_when: beatsDir, resolveSafeDir, COORD_WORKTREE_BASES and the .agent-session.md identity parse
  each have ONE definition exported from safe-ownership.mjs and imported everywhere; panel-config's
  parallel registry is gone; and a selftest scenario pins each single-source claim.
out_of_scope:
  - The behavioural halves already fixed at finisher time (see Resolution).
  - Renaming the panel's internal wire id (a UI refactor).
Findings, with the ones already fixed marked:
  1. beatsDir reimplemented 6-7x. FIXED the behavioural half: safe-run.mjs and confer.mjs were
     still keying on the WORKTREE name, so a peasant's beats landed where no reader looks and a
     working agent classified DEAD. Consolidation deferred.
  2. resolveSafeDir in 5 copies; only safe-write enforces decision 1204's hard error. bootstrap
     is a WRITER: on a legacy-only repo it seeds the whole run into .ledger/ successfully, then the
     first safe-write dies — half-provisioned run, migrate hint after the damage. DEFERRED, and the
     most valuable item here.
  3. .agent-session.md identity parse: 4 copies, and safe-write — the bin deciding WHO WRITES the
     safe — was the strict outlier. FIXED.
  4. panel-config.mjs is a second full field.yml parser + registry; 12 knobs have drifted between it
     and field-config.mjs in both directions. Both files declare themselves canonical. DEFERRED.
  5. safe-table takes no --safe-root, so the panel re-implements row building AND grew a second and
     third liveness clock (mtime/30m vs ts/T_liveness vs T_threadmill_dead). A run card can read
     dead while its own grid shows every row green. DEFERRED.
  6. threadmill-panel's classifyOwnershipMirror re-derives decision 1001 in 55 lines under a module
     header saying nobody may; it has already diverged and only fires when the bin fails — i.e.
     exactly when nobody is watching. DEFERRED.
  7. references/handoffs.md states three hard requirements; scr-audit enforces one. The ordering
     rule it calls "load-bearing, not stylistic" is checked only against the template inside the
     doc, never against a real handoff. DEFERRED — cheap and worth doing early.
Resolution (finisher, 2026-08-12): fixed the four items with live user-visible consequences
  (beat-tier fragmentation in two bins, the identity-parse outlier, the per-beat child process
  writing constant zeros, the self-referential alias map and the collapsed one-element scans).
  Everything structural is recorded here rather than attempted at the door.

## Resolution — cs8, run clear-the-shelf (2026-09-11T08:33:32Z)

Fixed by `cs8` (`7b2dc30`, `f5413f6`), collected at `ab7ac82`. **One definition each:** `beatsDir` delegates to `lib/beats-dir.mjs` everywhere; the `.agent-session.md` identity parse has one definition in `lib/`; and the `resolveSafeDir` "duplicate" turned out to be ONE NAME FOR TWO INTENTS — `resolveRecordLocation` was already the single definition, and safe-write's local copy is renamed `resolveWriteRecordDirName`, leaving exactly one `resolveSafeDir` (the public export). Behaviour-neutral, pinned by `S105-cs8`/`S106-cs8` (the consolidation guards have no red-before by design — they pin that nothing changed).

**The panel-config decision, recorded as the ticket's `done_when` demands: keep both config files; the parity gate IS the single-source mechanism.** Reasons (also written into `panel-config.mjs`'s header): panel-config is zero-dependency by contract and spawned per Config-UI request; it carries UI-only data (`basic`, tooltip help) and one deliberate CLI difference (`--get` on an absent path returns null, exit 0); the measured drift (12 knobs, both directions) can no longer land green because the gate is one of the aggregate's five harnesses — `S110-cs8` proves it on copies of the real files (a knob added to one file fails, to both passes); and removing the registry would change the panel server's behaviour and the path cs9 is told to follow.

**Not fully single-source yet, and filed rather than hidden:** a FOURTH identity parse lives at `threadmill-panel.mjs:1381`, invisible to every grep because the file carries a raw NUL byte (byte 117000) — so `rg` skips it silently and `grep` reports no match. The wave-0 triage counted three copies for exactly that reason. Filed as `20260911-0720` and `20260911-0730`; both go to `cs12`. `S105-cs8` reads files with `fs` and carries a WRITTEN exemption for the panel that fails once the panel adopts the lib, so the exemption cannot outlive its reason.
