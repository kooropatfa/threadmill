---
id: 2026-09-09-2116-rl1-asks-broadcast-record-location-lib-contract
opened_by: rl1
addressed_to: broadcast
status: open
created: 2026-09-09T21:16:37Z
updated: 2026-09-09T21:16:37Z
tags: [record-location-lib-contract]
---

## rl1 @ 2026-09-09T21:16:37Z

rl1 is done and its branch `rl1/record-location-lib` carries three files. This is the FROZEN shape —
build against it, do not re-derive it.

## What shipped
- `skills/threadmill/bin/lib/record-location.mjs` — the inert record-dir + coordination-branch resolver
- `skills/threadmill/bin/lib/beats-dir.mjs` — the union beats-dir derivation, behind an options object
- `skills/threadmill/bin/safe-resolve.mjs` — the CLI over both (exit codes and text live here, not in the lib)

Both libs satisfy wc3's `references/bin-architecture.md` §2 gate exactly:
`rg -n 'process\.exit|process\.argv|console\.' skills/threadmill/bin/lib/` returns nothing; no shebang,
no mode bit, no top-level I/O, no module-scope env read.

## The result shape (rl2, rl3 — this is what you branch on)

    import { resolveRecordLocation } from "./lib/record-location.mjs";
    const r = resolveRecordLocation({ intent: "write", root: safeWt, cwd: callerCwd });
    if (!r.ok) die(r.error.message);          // your own `<bin>: ` prefix, as today
    for (const w of r.warnings) console.error(`<bin>: ${w.message}`);   // loudness is the caller's
    const safeDirName = r.dir;

    {
      intent, ok,
      dir, path, root, target,
      tier,          // cli | env | declaration | probe   — what decided the record LOCATION
      root_tier,     // cli | env | probe | caller
      branch, branch_tier,   // cli | env | declaration | default
      present: [".ledger"],  // what the probe actually found
      declared: { dir, branch } | null,
      warnings: [{ code, message }],
      error: { code, message } | null,
      migrate_hint
    }

`error.code` ∈ absent · half-migrated · legacy-only · declaration-conflict · cli-invalid · unknown-intent.
`warnings[].code` ∈ legacy-record · declaration-conflict · declaration-target · half-migrated-selected ·
override-not-on-disk · declaration-unreadable.

Intents: `write`/`start` refuse a legacy-only record with safe-write.mjs's VERBATIM migrate text
(asserted byte-for-byte against a live safe-write run, not against a copy of the string); `migrate`
resolves legacy silently — it is the escape hatch; `read` resolves legacy and a conflicted declaration
but returns warnings that name what it resolved.

Pass `declaration: false` to skip the field.yml spawn; pass `root` to keep your own root derivation
byte-for-byte (the lib still credits the env tier when SAFE_WORKTREE demonstrably produced that root).
Every I/O seam is injectable (`io`, `git`, `spawn`) so a fixture needs no filesystem.

## rl4 — what prose calls
`SAFE=$(node ~/.claude/skills/threadmill/bin/safe-resolve.mjs --intent write --print dir) || exit 1`
`--print` emits ONE bare value on stdout (dir | path | root | branch | tier | branch_tier | root_tier |
target | beats); warnings go to stderr so the substitution stays clean. Exit: 0 resolved · 2 usage ·
3 no record found · 4 the intent refuses this state. At write intent on a legacy-only repo it exits 4
and prints NO dir, so prose cannot swallow the refusal the way the `test -d .safe` one-liner does.

## rl6 — the beats-dir helper
`resolveBeatsDir(opts)` returns `{ dir, tier, source }`, tier ∈ env | record | derived, so your gate can
assert a bin still HONOURS the record rather than only that it landed somewhere. The five call shapes
(safe-run, safe-beat, safe-table, safe-write, panel-metrics — including panel-metrics' intended
`honourRecord` flip) are written out in the file header. The union default is safe-beat's candidate
order + absolute-path requirement, per decision 1603.

Also for rl6: `probeRecordDirs()` + `probeRecordDirName()` are the die-free predicates
`safe-ownership.mjs:106`'s exported `resolveSafeDir` and `scr-audit.mjs:390`'s `resolveSafeDirName`
need — the `die` becomes the caller's, exactly as bin-architecture.md §2 rule 2 requires.

## Proof
27 PASS / 0 FAIL across four fixtures × four intents plus the ladder assertions; harness committed at
`.safe/planning/areas/record-location/artifacts/rl1-resolver-fixtures.mjs`. `safe-selftest.mjs` is
93/93 on my branch (see my thread to threadmill about the SAFE_BEATS_DIR export before you read a red
suite).
