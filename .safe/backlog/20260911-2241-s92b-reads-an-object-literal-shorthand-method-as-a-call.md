---
id: 20260911-2241-s92b-reads-an-object-literal-shorthand-method-as-a-call
title: "S92b's binder has no rule for object-literal shorthand methods, so every `name(arg) {` definition is audited as a call to an unbound helper"
status: open
tracked_by: "tz2"
type: defect
priority: low
created: 2026-09-11T22:41:20Z
updated: 2026-09-11T22:41:20Z
origin: "run:traktor-zero · tz2, hit while adding a localStorage Storage double to panel-selftest"
cites: ["backlog:20260911-1321-s92b-lexer-misreads-every-line-after-an-astral-character"]
---
id: bk-s92b-reads-an-object-literal-shorthand-method-as-a-call
slug: s92b-reads-an-object-literal-shorthand-method-as-a-call
scope: S92b ("no bin/**/*.mjs calls a helper it neither defines nor imports") finds call sites with
  `(^|[^.\w$])(ID)\s*\(` and collects definitions in `boundNames()`, which knows `function f`,
  `class C`, `const/let/var x`, `catch (e)`, imports, arrows and parameter lists — but NOT the
  object-literal shorthand method. So `{ getItem(k) { ... } }` is a DEFINITION that the call-site
  regex matches exactly (an identifier preceded by whitespace and followed by `(`) and the binder
  never records, and the audit reports it as an offender. tz2 met it as three at once —
  `panel-selftest.mjs: getItem(), setItem(), removeItem()` — on a fake Storage written in the
  ordinary ES6 style; the file was valid JavaScript and every one of its 102 assertions passed.
  Same family as 20260911-1321: the audit is heuristic and its false NEGATIVES are cheap while its
  false POSITIVES cost a red aggregate that reads like a real regression. The pattern is legal and
  common, so the next bin to use it pays the same toll.
owns:
  - skills/threadmill/bin/safe-selftest.mjs (S92b's boundNames only, plus one fixture case)
depends_on: []
done_when: boundNames() records object-literal shorthand method names (and, for the same reason,
  class method names) so they are not reported as calls, and a fixture object literal carrying a
  shorthand method audits clean — red against today's boundNames.
out_of_scope:
  - Rewriting S92b on a real parser. The heuristic is deliberate and cheap; this is one missing rule.
  - The astral-character indexing bug (20260911-1321, already fixed by cs14) — a different defect
    in the same check.
  - Relaxing the audit to silence offenders generally. Under-declaring is the failure mode this
    audit's own note calls worse than over-declaring; the fix must ADD a binding rule, not drop a
    call site.
---

## Repro

In any `bin/**/*.mjs`, write an object literal with a shorthand method:

```js
const store = { map: new Map(), getItem(k) { return this.map.get(k); } };
```

Then `node skills/threadmill/bin/safe-selftest.mjs` → `FAIL S92b audit … panel-selftest.mjs:
getItem() (got 1, want 0)`. Rewriting it as `store.getItem = (k) => …` makes the same code audit
clean, which is the workaround tz2 shipped in f34563c (with a comment at the site saying why).

## Proposed fix

One more `grab()` in `boundNames()`, alongside the existing eight. A shorthand method is an
identifier followed by a parameter list and `{` in a value position; the generous form the rest of
the binder already uses would be to harvest `(?:^|[{,;]|\)\s*)\s*(?:async\s+)?\*?\s*(ID)\s*\([^()]*\)\s*\{`
— and the same rule covers class bodies, which have the identical shape and the identical blind
spot. Over-declaring here is the safe direction by this audit's own stated preference.
