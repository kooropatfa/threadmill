id: bk-safe-ownership-ismain-guard
slug: safe-ownership-ismain-guard
scope: safe-ownership.mjs's entrypoint guard misfires when the module is loaded through
  `node -e '...' <arg>`: argv[1] equals the module path, so the file runs as a CLI and parses
  the caller's next argument as a flag. Harmless for a real `import` statement, but it makes
  the documented env-passing workaround necessary instead of optional.
owns:
  - skills/threadmill/bin/safe-ownership.mjs
done_when: safe-ownership.mjs runs its CLI only when it is genuinely the process entrypoint —
  including under `node -e` and through a symlinked path — and a selftest scenario pins both
  the CLI path and a side-effect-free import.
out_of_scope:
  - The classifier's rules (decision 1001) — behaviour is correct, only the guard is wrong.
  - The exit-code contract (0 on success incl. inherited; --exit-code opt-in) — keep as is.
  - Other bins' guards (see Provenance for the related fix already on main).
Repro: rb3 hit it while executing the fork ritual: `node -e '...' "$OWN"` made the module take
  the CLI path and treat the following argument as a flag.
Proposed fix: same shape as the confer.mjs guard already merged to main in PR #34 — compare the
  REAL paths (realpath both sides), with a raw compare first as a fast path, so a symlinked or
  -e-loaded invocation cannot be mistaken for a direct one.
Provenance: found by rb3 (W2) in rb2's file, correctly not patched in-wave. Same bug CLASS as the
  confer.mjs silent-no-op fixed tonight (PR #34) and as rd0's milestone — worth a sweep of every
  bin that carries an entrypoint guard rather than fixing them one at a time.
