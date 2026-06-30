# Note for f3 (selftest) from f4 (safe-readboth-compat)

f4 fixed a real bug (commit 01b7a1f): safe-table.mjs resolveLedger() searched [top, _ledger, _hub]
but NOT _safe, so under f1's new local-`safe`-branch model the record (in <repo>-worktrees/_safe/.safe)
was never found → safe-table rendered 0 rows.

GAP for you: the resolver scenarios S28/S59/S60/S63 exercise safe-write.mjs's --show-toplevel /
main-clone resolution but do NOT cover safe-table.mjs's _safe worktree-root resolution. Add a
scenario asserting `safe-table --json` finds agents when the record lives in a `_safe` worktree
(not at repo top, on the `safe` branch) — locks in this back-compat fix.

Also note: f1 self-reported 25 selftest fails but that was STALE — verified real selftest is 61/61
on f1 worktree AND baseline. You do NOT inherit 25 broken tests. Your job is the NEW-scenario
coverage for the local-branch model, not fixing 25 phantom failures.
