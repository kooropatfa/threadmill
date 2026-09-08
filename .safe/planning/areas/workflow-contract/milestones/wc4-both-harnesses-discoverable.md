---
id: wc4
slug: both-harnesses-discoverable
area: workflow-contract
depends_on:
  - wc2
owns:
  - skills/threadmill/bin/selftest.mjs
  - field.yml
done_when: "`node skills/threadmill/bin/selftest.mjs` runs every harness the repo ships without short-circuiting on the first failure, prints one summary line naming each harness and its result, exits 0 when all pass, 1 only when an assertion actually failed and 2 when a harness could not run at all (provable by denying it a bindable local port, which makes `panel-selftest.mjs` unrunnable), and `field.yml`'s `project.stack.test` names that one command."
cites:
  - "§4.4 — three PRs assert this repo has no test suite; field.yml names one, the repo ships more"
  - "§7.8 — the discoverability of safe-selftest.mjs / panel-selftest.mjs to an agent starting cold"
  - "§3.8 — exit 1 means the page regressed, exit 2 means nothing was learned; collapsing them turns 'I cannot open the thing I measure' into 'the thing I measure is broken'"
  - "decision:1903"
  - "decision:1904"
---
## Scope
Replace the discoverability gap with one command. Build an aggregate runner that executes every self-test the repo ships, never short-circuits, reports each by name in one summary, and separates *an assertion failed* from *a harness could not run* by exit code; then point this repo's `project.stack.test` at it, so an agent that reads the project profile and runs what it names executes all of them instead of a quarter of them.

- The surface is measured, not assumed — `areas/workflow-contract/artifacts/test-surface-measured.md`: four harnesses, ~188 assertions, ~58 s wall clock dominated by `safe-selftest`; `field.yml:30` names one; and `panel-config.mjs --selftest` plus `scr-audit.mjs --selftest` are invoked by nothing anywhere in the repo.
- The exit-2 tier is the load-bearing part, not polish. `panel-selftest.mjs` needs a bindable local port and reports a refused bind as `FAIL` + exit 1 (measured, both ways, same commit), so without a third code the aggregate reads red in any environment that withholds a port and tells its reader the panel regressed.
- Pin nothing to an assertion count (decision 1904): gate on exit status and named output. #43 and #37 both move the numbers, and the anchor's 42 for `panel-selftest` reproduced as 41 twice here and twice in `plan-panel`'s area.
- Document the port caveat beside the command, in the runner's own output and its usage text: under a sandbox that denies a local bind, `panel-selftest.mjs` prints five `listen EPERM … 127.0.0.1:<port>` lines then a startup `FAIL`. Without that note the command reads as broken in exactly the environment agents run it in.
- Note for whoever writes the summary: `field.yml:29`'s `lint` is `node --check` on one bin, which passes on a bin that cannot start (reproduced by `plan-confer-adapter` against #43's defect). Neither command the profile names today could have caught §3.1, so the aggregate is what a cold agent is being asked to trust.

## Out of scope
- Fixing `panel-selftest.mjs`'s own exit-code collapse — that file is `plan-panel`'s (threaded, decision 1904). The aggregate must produce an honest 2 while a component hands it a 1, by recognising the harness's own startup failure ahead of its assertion output.
- Adding, changing or removing any assertion in any harness. This milestone runs them; it does not author tests.
- Changing anything else in `field.yml`. Exactly one line moves — `project.stack.test`. #37 also touches this file for a one-word comment (§3.4, decision 1801), so the touch is deliberately minimal.
- The generic `project.stack.test` rule in `references/field-yml-schema.md`, and `field.yml.example`'s placeholder — both `wc2`'s, and a placeholder example must stay generic rather than naming this repo's bins.
- A `--quick` mode, CI wiring, or a `pr_gate` entry. The 55-second cost sits in one harness and a selection flag is a convenience nothing in the audit asks for.

## Expected coordination
- `depends_on: wc2` — `wc2` writes the generic rule this runner satisfies (`project.stack.test` names ONE command running every harness the repo ships; a harness that cannot run exits 2, never 1), so the rule exists before the implementation claims to follow it.
- `plan-panel`: `panel-selftest.mjs`'s exit-1-on-unrunnable is theirs to split; this runner works correctly either way but gets simpler if they do. Thread sent.
- `plan-confer-adapter`: both areas touch this repo's live `field.yml` (decision 1801 for #37's comment, this milestone for `project.stack.test`); the two lines are far apart and neither rewrites the other. Thread sent.
- Both `bin/selftest.mjs` and `field.yml` sit outside this area's stated owns prefix and are claimed here only under decision 1903, which flags both rather than assuming them.
