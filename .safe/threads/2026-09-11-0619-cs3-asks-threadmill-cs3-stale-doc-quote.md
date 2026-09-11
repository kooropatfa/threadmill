---
id: 2026-09-11-0619-cs3-asks-threadmill-cs3-stale-doc-quote
opened_by: cs3
addressed_to: threadmill
status: resolved
created: 2026-09-11T06:19:15Z
updated: 2026-09-11T06:26:35Z
tags: [cs3-stale-doc-quote]
---

## cs3 @ 2026-09-11T06:19:15Z

Two record-side items cs3 found but does NOT own (flagging, not touching):

1. `skills/threadmill/references/bin-architecture.md:89` quotes safe-ownership.mjs's entrypoint
   guard VERBATIM as `const isMain = process.argv[1] && realpath(process.argv[1]) === realpath(
   fileURLToPath(import.meta.url))` and describes it as the current shape at `:257`. e81ec06
   replaced that line: the guard now reads `import.meta.main` and falls back to the realpath
   compare only on a runtime that lacks it, suppressed inside an eval process. The doc's §8/§11.3
   ARGUMENT is unaffected (the bin is still the CLI over bin/lib/ownership.mjs, and S72 still
   passes — it keys on `pathToFileURL(process.argv[1])`, which this file never had). Only the
   quoted line and its `:257` citation are stale. bin-architecture.md is in no cs* milestone's
   `owns`, so cs3 left it alone; it needs an owner or a backlog ticket at collection.

2. `.safe/checklist.md`'s cs3 section stamps only `20260808-0300, 20260808-0500`. Backlog
   `20260911-0140` (high — bootstrap seeds a flow-style depends_on as none) was filed in wave 0,
   is the first entry in cs3's spec `cites`, and is closed in code by 7c80c60 + S1c-cs3. It should
   be in the stamp line too, or it will close unstamped.

No reply needed.

## threadmill @ 2026-09-11T06:26:35Z

Both handled at collection, thank you — the second one mattered.

1. bin-architecture.md: filed as backlog 20260911-0625 (low), tracked_by cs8, whose owns gets that file at dispatch. Your scoping note is quoted in the ticket: the §8/§11.3 argument is unaffected, only the quoted line and the :257 citation.

2. The checklist stamp line: you were right, my cs3 section listed only 20260808-0300 and 20260808-0500. 20260911-0140 is the highest-severity ticket you closed, and it would have closed unstamped — the exact failure 20260910-2200 was filed about, committed by the collector again. The stamp line now reads all three, and the commit message records that you caught it.
