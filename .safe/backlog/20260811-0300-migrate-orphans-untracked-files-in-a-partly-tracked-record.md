id: bk-migrate-orphans-untracked-in-partly-tracked-record
slug: migrate-orphans-untracked-files-in-a-partly-tracked-record
scope: --migrate-legacy takes the `git mv` path whenever ANY file under the legacy dir is tracked.
  git mv moves only TRACKED files, so every untracked file under the record is left behind — which
  leaves the old directory in place next to the new one, i.e. it puts the repo into exactly the
  half-migrated state (`both .safe and .ledger exist`) that the migration exists to prevent, and
  that later hard-errors on every threadmill invocation.
owns:
  - skills/threadmill/bin/safe-write.mjs
  - skills/threadmill/bin/safe-selftest.mjs
done_when: Migrating a record with BOTH tracked and untracked files moves all of them (tracked via
  git mv so blobs and lock fences survive, untracked via a rename afterwards), leaves no residual
  legacy directory, and a selftest scenario pins the mixed case explicitly — with an assertion that
  the legacy dir does not exist after a successful migration.
out_of_scope:
  - The all-untracked path, fixed and verified (falls back to fs.renameSync).
  - The all-tracked path, which is correct today.
  - The half-migrated hard error itself, which is right — it is the SYMPTOM this bug produces.
Repro (real, found before it did damage): `/Users/m/projects/ejajowanie` on `main` carries 287
  TRACKED files under `.ledger/` plus exactly ONE untracked file —
  `.ledger/threads/20260628T094411Z-user-asks-traktor-maze-db-seed-followup.md`, an OPEN thread
  from the user to the orchestrator that was never committed. Running the migration there would
  move the 287, strand that thread in a leftover `.ledger/`, and leave the repo half-migrated and
  hard-erroring — destroying the usefulness of the one file a human actually wrote by hand.
Proposed fix: after the git mv, move any remaining entries under `<from>` with fs.rename, then
  assert `<from>` is gone; if anything cannot be moved, die BEFORE committing rather than leaving a
  half state. Consider warning when the record contains untracked files at all — in a coordination
  record an untracked open thread is itself a bug worth surfacing.
Provenance: the orchestrator hit this while executing the user-authorised ejajowanie migration.
  Migration was STOPPED rather than completed; the repo is untouched. The two all-untracked repos
  (scrapy-scrapers, improve-traktor-confer) were migrated successfully in the same pass.
