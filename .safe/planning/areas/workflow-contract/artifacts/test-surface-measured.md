# Artifact — the test surface, measured: four harnesses, one named, two with no caller at all

- **Area:** `workflow-contract` · **written by:** `plan-workflow-contract` · **2026-09-09**
- **Cites:** audit `§4.4` (three PRs claimed the repo has no test suite; `field.yml:30` names one),
  `§7.8` (discoverability to an agent starting cold), `§3.8` (`exit 1` vs `exit 2` — a harness that
  cannot run has learned nothing), confer 2026-09-09-0035 (*"§7.8 therefore needs an aggregate test
  command, not a discoverability note"*)
- **Everything below was run**, in `/Users/m/projects/threadmill` at `gh/main` = `797a3ae`.

---

## 1. What "running the tests" costs and prints today

| # | command | result | wall clock | exit |
|---|---|---|---|---|
| 1 | `node skills/threadmill/bin/safe-selftest.mjs` | `safe-selftest: 91/91 PASS, 0 FAIL, 0 SKIP` (92 lines out) | **55 s** | 0 |
| 2 | `node skills/threadmill/bin/panel-selftest.mjs` | `panel-selftest: ALL 41 assertions passed (port 28197) — killing the self-hosted server` (44 lines) | **~2 s** | 0 |
| 3 | `node skills/threadmill/bin/panel-config.mjs --selftest` | `selftest: all PASS` (22 PASS lines, in-memory, no file touched) | **<1 s** | 0 |
| 4 | `node skills/threadmill/bin/scr-audit.mjs --selftest` | `scr-audit selftest: 34 PASS, 0 FAIL` | **<1 s** | 0 |

**~188 assertions across four harnesses, ~58 s wall clock.** `field.yml:30` names **one** of them:

```yaml
    test: "node skills/threadmill/bin/safe-selftest.mjs"  # DETECTED: repo ships a selftest
```

`§4.4` established that three independent agents read this repo and concluded it has no test suite.
The measurement above says the profile understates the truth by a factor of four, not two: even an
agent that *does* read `field.yml` and runs what it names still never executes 3 of the 4 harnesses
or 97 of the ~188 assertions.

## 2. Two harnesses have no caller anywhere in the repo

`rg` over the whole tree for anything invoking `panel-config.mjs --selftest` or
`scr-audit.mjs --selftest` finds **one** hit, and it is a usage comment inside the bin itself
(`panel-config.mjs:14`). Neither `field.yml`, nor any SKILL, reference, harness, or handoff runs
them. They pass, and nothing would notice if they stopped.

That is the concrete, mechanical form of `§7.8`: not "the docs should mention the tests" but "two
shipped harnesses are unreachable from every entry point an agent reads".

## 3. `panel-selftest.mjs` binds a real local port — and reports a failed bind as a FAILURE

This is the finding that changes the shape of the fix, and it is `§3.8`'s rule pointed at the repo's
own harness.

Same command, two environments, same commit:

```
# inside a sandbox that denies binding a local port
$ node skills/threadmill/bin/panel-selftest.mjs
panel-selftest: self-hosting skills/threadmill/bin/threadmill-panel.mjs against a hermetic fixture
FAIL     could not start the panel server on any ephemeral port
$ echo $?
1

# same commit, bind allowed
$ node skills/threadmill/bin/panel-selftest.mjs
… 41 PASS lines …
panel-selftest: ALL 41 assertions passed (port 20381) — killing the self-hosted server
$ echo $?
0
```

`panel-selftest.mjs:33` documents its contract as *"Exit: 0 = all assertions passed · 1 = a failure
(the first failing assertion is printed)"*. **There is no third code.** So "I could not open the
thing I measure" is reported with the same exit status and the same `FAIL` prefix as "an assertion
about the panel is false" — the exact collapse `§3.8` says turns *nothing was learned* into *the
thing I measure is broken*.

It matters beyond aesthetics: any aggregate command, CI step, or PR gate that shells out to this
harness reads a **red** in every environment that will not hand it a port, and a peasant reading that
red has been told the panel regressed.

**Whose file this is.** `bin/panel-selftest.mjs` is `plan-panel`'s surface, not this area's — the
exit-code split there is threaded to `plan-panel`, not claimed. What this area owns is the
**aggregate runner**, which must not launder that ambiguity: it distinguishes *could not run* from
*failed* even while a component harness does not.

## 4. A count discrepancy, recorded rather than asserted

The anchor (`§3.1`, `§5`) and this area's brief state `panel-selftest.mjs` has **42** assertions on
baseline. Two consecutive local runs at `797a3ae` both print **41** (`ALL 41 assertions passed`, 41
`PASS` lines).

`UNVERIFIED: panel-selftest.mjs has 42 assertions on baseline 797a3ae.` The number I can defend is
41, measured twice. The discrepancy is raised as decision **1904**; the practical consequence is that
**no milestone in this area hardcodes an assertion count** — a `done_when` that pins "42" would fail
on the tree it is meant to gate. `safe-selftest`'s 91 is confirmed exactly as the anchor states.

## 5. What an aggregate runner has to do — the requirements the measurement produces

1. **Run every harness the repo ships** — all four above, discovered or listed explicitly, so a fifth
   harness added later is a one-line change in one place instead of a fifth orphan.
2. **Never short-circuit.** A `&&` chain in `field.yml` stops at the first non-zero, so one broken
   harness hides the state of the rest — and harness #1 is the 55-second one. Run all, report all,
   then exit.
3. **Three exit codes, per `§3.8`:** `0` all passed · `1` a real assertion failed · **`2` a harness
   could not run** (port refused, fixture unwritable, bin missing). `2` must not be reachable by an
   assertion failure and `1` must not be reachable by an unrunnable harness.
4. **One summary line** naming each harness and its result, so the answer to "does this repo have
   tests" is a single command's output rather than an inference from a profile field.
5. **Cheap enough to be run.** 58 s is dominated by `safe-selftest`; a `--quick` selection that skips
   it would let the other three run in ~3 s. Optional, and out of scope unless the decision says so.
