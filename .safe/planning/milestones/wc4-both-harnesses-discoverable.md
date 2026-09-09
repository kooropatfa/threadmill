---
id: wc4
slug: both-harnesses-discoverable
area: workflow-contract
depends_on:
  - wc2
owns:
  - skills/threadmill/bin/selftest.mjs
  - field.yml
  - README.md
  - docs/feature-catalog.md
done_when: `node skills/threadmill/bin/selftest.mjs` runs every harness the repo ships without short-circuiting on the first failure, prints one summary line naming each harness and its result, exits 0 when all pass, 1 only when an assertion actually failed and 2 when a harness could not run at all — provable by running it under the default Bash sandbox, which denies `panel-selftest.mjs` a bindable local port, and the detector keys on that harness's own startup line `could not start the panel server on any ephemeral port`, NEVER on any `listen EPERM` text (measured: the EPERM lines reach stderr only under `--verbose`) — `field.yml`'s `project.stack.test` names that one command, and neither `README.md` nor `docs/feature-catalog.md` still tells a cold agent this repo ships ONE harness or quotes a stale absolute count — `docs/feature-catalog.md:11` (`90/90 PASS` + `41/41 PASS`) and `docs/feature-catalog.md:98` (`Current: 46/46 PASS`) are replaced by the aggregate command and a named list of the harnesses it runs, with no number pinned.
cites:
  - "§4.4 — three PRs assert this repo has no test suite; field.yml names one, the repo ships more"
  - "§7.8 — the discoverability of safe-selftest.mjs / panel-selftest.mjs to an agent starting cold"
  - "§3.8 — exit 1 means the page regressed, exit 2 means nothing was learned; collapsing them turns 'I cannot open the thing I measure' into 'the thing I measure is broken'"
  - "§8.2-10 — the repo ships four harnesses, ~188 assertions, and two of them (`panel-config --selftest`, `scr-audit --selftest`) are invoked by no command, script or document anywhere"
  - "§8.2-11 — `panel-selftest.mjs` exits 1 with FAIL on a denied port bind: the exit-1/exit-2 collapse #40 argues against already lives inside the repo's own gate"
  - "decision:1903"
  - "decision:1904"
---
## Scope
Replace the discoverability gap with one command. Build an aggregate runner that executes every self-test the repo ships, never short-circuits, reports each by name in one summary, and separates *an assertion failed* from *a harness could not run* by exit code; then point this repo's `project.stack.test` at it, so an agent that reads the project profile and runs what it names executes all of them instead of a quarter of them.

- The surface is measured, not assumed — `areas/workflow-contract/artifacts/test-surface-measured.md`: four harnesses, ~188 assertions, ~58 s wall clock dominated by `safe-selftest`; `field.yml:30` names one; and `panel-config.mjs --selftest` plus `scr-audit.mjs --selftest` are invoked by nothing anywhere in the repo.
- The exit-2 tier is the load-bearing part, not polish. `panel-selftest.mjs` needs a bindable local port and reports a refused bind as `FAIL` + exit 1 (measured, both ways, same commit), so without a third code the aggregate reads red in any environment that withholds a port and tells its reader the panel regressed.
- Pin nothing to an assertion count (decision 1904): gate on exit status and named output. #43 and #37 both move the numbers, and the anchor's 42 for `panel-selftest` reproduced as 41 twice here and twice in `plan-panel`'s area.
- Document the port caveat beside the command, in the runner's own output and its usage text — and key the exit-2 detector on the **right string**. Measured on baseline under the default Bash sandbox, `node skills/threadmill/bin/panel-selftest.mjs` prints exactly **two** lines and **zero** `listen EPERM` lines, then exits **1**:

  ```
  panel-selftest: self-hosting skills/threadmill/bin/threadmill-panel.mjs against a hermetic fixture
  FAIL     could not start the panel server on any ephemeral port
  ```

  The `listen EPERM: operation not permitted 127.0.0.1:<port>` text does exist, but it goes through `log()` (`panel-selftest.mjs:307`), which is gated on `VERBOSE` (`:76`) and therefore silent unless `--verbose` is passed — where it appears as ten lines, two per port, across five ports. **So the only string that discriminates "could not run" from "an assertion failed" in default output is `could not start the panel server on any ephemeral port`.** An earlier draft of this bullet said the harness prints five EPERM lines by default; it does not, and a detector built on that text would have matched nothing and reported a red suite. Without the caveat note beside the command, the aggregate reads as broken in exactly the environment agents run it in.
- Note for whoever writes the summary: `field.yml:29`'s `lint` is `node --check` on one bin, which passes on a bin that cannot start (reproduced by `plan-confer-adapter` against #43's defect). Neither command the profile names today could have caught §3.1, so the aggregate is what a cold agent is being asked to trust.
- **§7.8 is about the cold agent, so `field.yml` alone does not close it.** The two documents a cold agent actually reads still say the wrong thing, verified on baseline: `README.md:108-109` shows `safe-selftest.mjs` as *the* command, and `docs/feature-catalog.md` pins counts twice — line 11 ("`safe-selftest.mjs → 90/90 PASS` and `panel-selftest.mjs → 41/41 PASS`") and line 98 ("**Current: 46/46 PASS.**") — while the measured baseline is **91** and **41** (§8.1-3). Both files are therefore claimed here. Per decision 1904 the replacement names the harnesses and the one aggregate command and pins **no** number, so it cannot rot again.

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
