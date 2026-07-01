---
id: bk-broadcast
slug: broadcast-save-followups
owns:
  - skills/threadmill/bin/threadmill-panel.mjs
  - skills/threadmill/bin/safe-write.mjs
  - skills/threadmill/bin/panel-metrics.mjs
status: deferred
---
## Scope
Follow-up findings from the /code-review of the broadcast-save/fleet-baton integration. The active
HIGH+MED were fixed inline (see the fix commit). These remain — either DORMANT until f1's local
safe-branch model (the `_safe`/`_ledger`/`_hub` coordination worktree) lands, or low severity.

## Deferred-with-f1 (re-key code is dormant until a `_safe` coordination worktree exists)
- **M1** threadmill-panel.mjs re-key uses the main clone's CURRENTLY-checked-out branch, not
  run.json.base_branch (decision 0103-A says feature worktree/branch). → wrong branch column; two
  concurrent runs re-key to the same main clone → same runKey → collapse into one dashboard row.
- **M2** phantom-run guard regression: scanLedgerDirs' early-return on `_safe`/`_ledger`/`_hub` was
  removed; a phantom coord row is now avoided ONLY if featureWorktreeForCoordRecord() succeeds. On its
  null path (git-common-dir unresolvable / old git / self-equality guard) the phantom row resurfaces.
- **M1b** key collision: the re-keyed coord record and the main-clone-top .safe/ (old remote-push
  model commits there) compute the same runKey → seenKeys dedup drops one, scan-order-dependent.
  → When f1 lands, the re-key MUST read run.json.base_branch + feature worktree for identity, and the
    phantom guard must have a real downstream filter for the null path.

## Low severity (fix opportunistically)
- **L1** fastLaneDeliver appends a duplicate inbox line on each push-retry (reset --hard doesn't clean
  the /tmp inbox; fresh nowISO() hash defeats the peasant's hash dedup). Make the inbox write
  idempotent per (id, record) or move it out of the retried mutation.
- **L2** apiCompact returns HTTP 400 for a server-side wire failure (push wedged, non-zero exit, no
  BROADCAST-SAVE line) — should be 500. Distinguish client-input errors from wire/infra failures.
- **L3** panel forwards LEDGER_BASE fallback 'main' when run.json is transiently unreadable → wire
  base-mismatch die if run.json base_branch differs. Read base_branch before falling back.
- **L4** panel-metrics.resolveLedger() `_safe` candidate uses the local basename → misses when invoked
  from a peasant worktree (same worktree-vs-mainclone flaw). Derive the worktrees root via git-common-dir.
- **L5** reserved ids 'all'/'fleet'/'broadcast'/'*' now trigger a fleet fan (isFleetCompact) — an agent
  with such an id is untargetable individually. Guard or namespace the fleet sentinels.
- **L6** fastLaneDeliver ack-token embeds nowISO() so it's not re-derivable — any consumer that
  recomputes rather than reads-back the hash never matches → false timeout. Document read-back-only,
  or make the token deterministic per (id, record).

## Done when
Each finding above is either fixed with a test, or explicitly closed as won't-fix with a reason.

## Structural dedup (from /simplify — bins are standalone, "copy idiom" is house style)
These need cross-bin shared modules the standalone CLI scripts don't currently import — architecture,
not a finisher patch. Deferred deliberately.
- **RU1** openSaveThread ≈ clone of mutSend thread machinery (thread frontmatter/grammar/append in 2
  places, already forking: mutSend die()s on collision, openSaveThread suffixes). → shared openOrAppendThread.
- **RU2/RU3** beatsDir() + beatAge() copied from safe-beat.mjs (beat-path + liveness math in 2 places;
  a silent fast-lane miss if they drift). → shared beats-path/liveness module.
- **RU4 / A4** read-both record resolver in 3 hand-synced copies (safe-write resolveSafeDir,
  safe-table resolveLedger, panel-metrics resolveLedger) that ALREADY DIVERGED: panel re-keys via
  git-common-dir; safe-table + panel-metrics use local basename + never re-key (L4 is the known-broken
  copy). → one canonical resolver + a selftest asserting the copies agree.
- **A3** isFleetCompact overloads body.id with reserved words ('broadcast' is ALSO a real chat target in
  panel/chat.js + comments.js UI) → deeper fix = dedicated {fleet:true}-only channel, no reserved ids
  (drop id-sentinels). Deferred: 'broadcast' id-sentinel collides with existing UI meaning; needs UI trace.

## Efficiency (low — broadcast is one-shot, not a hot path; panel 3s path confirmed SAFE)
- **E1** mutBroadcastSave calls openSaveThread per live peasant, each re-running readdirSync(threadsDir)
  → hoist one readdir + open-thread index. O(targets×dir)→O(dir). Only matters for large fleets.
- **E2** listAgents() full scan even on --targets path → read only named ids.
