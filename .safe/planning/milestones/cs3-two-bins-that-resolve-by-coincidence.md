---
id: cs3
slug: two-bins-that-resolve-by-coincidence
area: record-resolution
depends_on: []
owns:
  - skills/threadmill/bin/bootstrap-agents.mjs
  - skills/threadmill/bin/safe-ownership.mjs
done_when: With SAFE_WORKTREE pointing at a record outside cwd, bootstrap-agents reports the real approval state (no spurious UNAPPROVED for approved milestones), and safe-ownership's CLI entrypoint no longer depends on argv[1] matching the module path by coincidence (or the required call shape is documented at the module head where callers read it) — each pinned by a safe-selftest scenario that is red against main@34a850f.
cites:
  - "backlog:20260808-0300-bootstrap-approvalgap-safe-worktree"
  - "backlog:20260808-0500-safe-ownership-ismain-guard"
---
## Scope

Two small bins that each resolve something by accident.

- **bootstrap's approvals path.** `approvalGap()` joins `safeDirName` (a relative `.safe`) against
  cwd (`bootstrap-agents.mjs:202`), not against the root the record resolution already produced. With
  SAFE_WORKTREE set elsewhere, approved milestones print UNAPPROVED. Resolve the approvals dir from the
  resolved record root.
- **safe-ownership's entrypoint guard.** Realpath-correct already (`:257`), but `node -e '<code>' "$MODULE"`
  makes argv[1] legitimately equal the module path, so an importer's next argument is parsed as a
  flag. Use a signal that does not depend on argv[1], or document the env-passing call shape where
  callers will read it; the ticket's Correction section records why the first filing was wrong —
  read it before designing.

Re-verify both repros FIRST.

## Out of scope

- The classifier's rules (decision 1001) and its exit-code contract — keep both as they are.
- The approvals record schema and the ready-gate enforcement policy.
- Consolidating `resolveSafeDir` / the identity parse into one definition — cs8's, in wave 2.
- `bin/lib/**` — import it, never edit it.

## Expected coordination

cs1 is adding a run-opener mode to `safe-write.mjs` that may call the classifier — if it asks for a
new export, reply on its thread; do not reshape an existing export's signature. `safe-selftest.mjs`
is in nobody's `owns`: append a suffixed block in a distinct region, never at the file tail, never
assert a total count (decision 1802).
