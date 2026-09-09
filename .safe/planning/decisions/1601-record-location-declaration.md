---
id: 1601-record-location-declaration
area: record-location
raised_by: plan-record-location
created: 2026-09-09T00:00:00Z
status: confirmed
recommended: safe-block-two-keys
chosen: safe-block-two-keys
confirmed_by: user (batch review 2026-09-09, by recommendation)
confirmed_at: 2026-09-09T00:00:00Z
chosen: null
confirmed_by: null
confirmed_at: null
affects_milestones: [rl1, rl2, rl3, rl4]
artifact: areas/record-location/artifacts/record-dir-resolver-inventory.md
options:
  - key: safe-block-two-keys
    label: "`safe.dir` + `safe.branch` in the existing `safe:` block; read via `field-config.mjs --get`"
    tradeoff: "recommended — reuses the seam `safe-write.mjs` already uses for `safe.push`; verified to work today with zero SCHEMA changes; `safe:` is already the record-tier block; CONVERGED with plan-workflow-contract decision 1902, which independently recommended the same block and the shorter `safe.dir` spelling"
  - key: multi-agent-block
    label: "`multi_agent.record_dir` + `multi_agent.coordination_branch`"
    tradeoff: "`multi_agent.local_beats_dir` is precedent for a location key here; but the record dir matters in single-agent runs too, and `multi_agent.enabled: auto` is itself derived from `.safe/` existing — circular"
  - key: new-record-block
    label: "a new top-level `record:` block"
    tradeoff: "cleanest naming; but `field-config.mjs --set` will not invent a missing top-level parent, so every existing profile needs a hand edit before the knob is settable"
  - key: env-only
    label: "no declaration — keep `SAFE_BRANCH`/`SAFE_WORKTREE` env only, make probing loud"
    tradeoff: "smallest change; but leaves #42's strongest suggestion unimplemented and keeps every session responsible for carrying the answer"
---
## Decision
Where does a repo *declare* its record location and coordination branch, what are the keys called,
and what is the override precedence?

## Why this matters now
rl1 cannot write the resolver without the key names, and rl2/rl3/rl4 all consume them. This is the
one item audit §7.4 and confer both call the fix that *ends* the guessing rather than annotating it.

## Recommendation & assumption (planning proceeds under this)
**`safe-block-two-keys`.** Two keys in the existing `safe:` block. `plan-workflow-contract` raised
the same question independently as decision **1902** and recommended the same block with the shorter
spelling `safe.dir`; this area **converges on theirs** — the schema surfaces are their files, and a
name invented twice is the drift this run exists to repair:

```yaml
safe:
  push: false
  dir:        .safe          # .safe (default) | .ledger | .agents-hub — the repo's answer
  branch:     safe           # the coordination branch (#41's SAFE_BRANCH, recorded)
```

Read through the **existing** `field-config.mjs --get` spawn seam — the same one
`safe-write.mjs:490-500` uses for `safe.push`, exit 3 = absent. Verified in the artifact (§B) that
`--get` resolves keys the `SCHEMA` registry does not yet know, so **this area is not blocked on
`plan-workflow-contract`**; SCHEMA/panel registration is their follow-on for `--set` + Control-Panel
rendering, threaded, not depended on.

**The precedence ladder, gated not described** (confer: "the order is asserted by a gate rather than
described in prose"), highest first:

1. **CLI flag** — `safe-resolve.mjs --dir <d> --branch <b>` (hermetic tests, one-shot recovery)
2. **Env** — `SAFE_WORKTREE` / `SAFE_BRANCH` (+ the read-both legacy spellings already honoured)
3. **Declaration** — `field.yml` `safe.dir` / `safe.branch`
4. **Probing** — today's filesystem/ref probe, and ONLY when 1-3 are all absent
5. **Half-migrated** (both `.safe/` and a legacy dir, and no declaration selects one) — **hard error
   at every intent except `migrate`**, unchanged from baseline

Absent declaration = today's behaviour exactly, so no existing repo changes meaning.

**Declaration ≠ assertion.** A declared `safe.dir: .safe` in a repo where only `.ledger/` exists is
a *conflict*, not a fallback: at `write`/`start` intent it is a hard error carrying the migrate hint;
at `read` intent it resolves what exists and says so loudly; at `migrate` intent it is the target.
The declaration removes the guess, it does not create the directory.

**Why not env-only.** `SAFE_BRANCH` as shipped in #41 is read on both the write and the *read* side
(`resolveReadRef(): cands.push(SAFE_BRANCH, base)`), so a session that forgets the variable in a repo
that needs it looks for `refs/heads/safe` — which by construction cannot exist there — and falls
through silently to `base` (verified, artifact §C). A per-session variable is the wrong tier for a
per-repo fact.
