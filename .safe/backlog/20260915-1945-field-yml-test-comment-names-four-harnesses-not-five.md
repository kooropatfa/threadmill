---
id: field-yml-test-comment-stale
slug: field-yml-test-comment-names-four-harnesses-not-five
scope: docs
owns:
  - field.yml
done_when: "`field.yml`'s `project.stack.test` comment names all five harnesses the aggregate runs (or names none and points at `selftest.mjs --list`), and nothing else in the repo quotes a four-item list."
out_of_scope:
  - changing which harnesses the aggregate runs
  - field.yml.example (its `test:` line is a placeholder, not a list)
  - README.md / docs/feature-catalog.md (fixed by tz7 in the same run)
---

## Repro

    $ grep -n "test:" field.yml
    30:    test: "node skills/threadmill/bin/selftest.mjs"  # THE aggregate: runs every harness this
          repo ships (safe-selftest, panel-selftest, panel-config --selftest, scr-audit --selftest)
          — 0 green · 1 an assertion failed · 2 a harness could not run

    $ node skills/threadmill/bin/selftest.mjs --list
    safe-selftest   node skills/threadmill/bin/safe-selftest.mjs
    panel-selftest  node skills/threadmill/bin/panel-selftest.mjs
    panel-config    node skills/threadmill/bin/panel-config.mjs --selftest
    scr-audit       node skills/threadmill/bin/scr-audit.mjs --selftest
    farm-guard      node skills/_aliases/farm-guard-selftest.mjs

The comment claims to enumerate "every harness this repo ships" and lists four of five;
`farm-guard` (the installers' guard, added with the reconcile work) is missing. Same defect class
that tz7 fixed in `README.md` and `docs/feature-catalog.md` this run — the enumeration went stale
where the aggregate did not.

## Proposed fix

Either drop the parenthetical entirely and keep only the exit-code legend plus "run
`selftest.mjs --list` for the current set" — a list in a comment is what went stale — or add
`farm-guard` to it. The first is preferred: it cannot rot.

## Why it was not fixed in place

`field.yml` is outside milestone `tz7`'s `owns` (README.md, docs/feature-catalog.md,
docs/farm-contract.md, tools/**), and `tz7`'s `done_when` is met without it, so per the
remediation rule this is a ticket, not a shared task.
