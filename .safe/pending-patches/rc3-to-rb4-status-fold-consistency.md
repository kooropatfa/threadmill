# PENDING PATCH — apply to safe-write.mjs AFTER rb4 collects

**Why held:** rc3 found this fix but does not own `skills/threadmill/bin/safe-write.mjs` — rb4 does,
and rb4 is live in that file right now (safe-push-impl). Applying it mid-wave would collide with
rb4's branch. The orchestrator applies it as its own commit once rb4 is collected. Recorded here
so it survives an orchestrator session death.

**Root cause (verified independently by the orchestrator):** `agent.status` is assigned in exactly
three places in safe-write.mjs — `:816` (--send), `:916` (thread-resolve unblock), `:936` (--claim).
`mutBeacon()` never touches it. So there is NO code path by which a Peasant can write
`status: done`; every collected Peasant necessarily reads booting/dead in the status table, the
wave gate and the panel's SSE liveness gate. This bit every wave-1 collection.

**Anchor:** in `mutBeacon()`, immediately after `agent.beacon = embedded;` and before
`writeJSON(af, agent);`.

```js
  // rc3: keep top-level `status` consistent with the folded beacon phase. The status table, the
  // wave gate and the panel's SSE liveness gate all key on `agent.status`; `beacon.phase` alone is
  // invisible to them, so a fold to phase "done" that left status at "booting" made every
  // collected Peasant read as booting/dead. Only ever ADVANCE out of a boot/dispatch status —
  // never clobber a deliberate blocked/waiting status set by --send or the ready-gate.
  const ADVANCEABLE = new Set(["booting", "dispatched", "idle", "working", null, undefined]);
  if (embedded.phase === "done" && ADVANCEABLE.has(agent.status)) agent.status = "done";
  else if (embedded.phase && embedded.phase !== "done" && (agent.status === "booting" || agent.status === "dispatched")) agent.status = "working";
```

**Expected effect:** the final fold flips top-level `status` to `done`; the first post-boot fold
flips `booting` → `working`; `waiting_for_human`, `waiting_for_agent`, `broadcasting_help` and
`blocked` are never overwritten. rc3 expects no selftest movement (nothing pins `status` after a
fold) and suggests adding one assertion pinning `status === "done"` after a phase-done fold —
that assertion lands in safe-selftest.mjs, which is rb5's file (W3), so route it there.

**Provenance:** rc3, W2. Contract side already documented at launch-modes.md:131-136.
