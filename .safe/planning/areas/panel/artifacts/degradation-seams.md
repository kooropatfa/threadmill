# Artifact — every seam in the panel that can degrade, and which ones do it silently

- **Area:** `panel` · **raised_by:** `plan-panel` · **date:** 2026-09-09
- **Baseline:** `gh/main` @ `797a3ae` · **anchor sections:** §3.1, §4.5, §4.6
- **Question this answers** (from the area brief): *#43 fixes the ownership import — is any other
  panel path silently degrading the same way?*

**Answer: no — and yes.** No other path can fail the way #43's did, because the panel has exactly
one in-process cross-bin call. But the *shape* of the failure — a fallback that produces a plausible
answer and says nothing — exists at one more place, and #43's own fix leaves two drifted copies
behind.

---

## 1. In-process cross-bin seams — exactly one, and it is #43's

- Baseline import block is `threadmill-panel.mjs:62-68`: `node:child_process`, `node:crypto`,
  `node:fs`, `node:http`, `node:os`, `node:path`, `node:url`. **Node built-ins only** — reconfirmed
  by reading, as §3.1 states.
- `#43` adds exactly one line:
  `import { classify as ownershipClassify } from "./safe-ownership.mjs";`
- Therefore `ownershipClassify` is the panel's **only** in-process call into a sibling bin. No second
  `ReferenceError` of that kind can be hiding in this file, and after #43 the *class* is gated
  repo-wide by its S92b static audit in `safe-selftest.mjs` (§3.1).

**But the import target is an executable bin, not a lib.** `safe-ownership.mjs` carries
`#!/usr/bin/env node`, mode `755`, a CLI arg parser, and exports `classify`, `resolveSafeDir`,
`COORD_WORKTREE_BASES`, `sanitizeBaseBranch`, `archiveTargets`. Importing it is side-effect-free
**only** because its CLI sits behind an `isMain` guard at `safe-ownership.mjs:257`. So #43's import
works, and it is still against this plan's locked rule *"executable bins do not import other
executable bins; they may import side-effect-free `bin/lib` helpers."* → **decision 1702**, threaded
to `plan-record-location`, which owns `bin/lib/**`.

## 2. Spawn seams — 9 call sites, 7 of them already loud

`runBin` (sync, `:105`) and `runBinAsync` (async, `:130`) both answer `{ok, code, stdout, stderr,
missing}` and never throw, so a child that dies of an undefined symbol shows up as `ok:false` rather
than as a `ReferenceError` in the parent. What the call sites *do* with `ok:false` is the question:

| site | bin + args | on failure |
|---|---|---|
| `:239` `extraDiscoveryRoots` | `panel-config --get panel.discovery_roots` | falls back to built-in roots — **silent by design, correct** (a panel-level knob, absent in most repos) |
| `:573` `resolveRemoteName` | `panel-config --get project.remote` | falls through to `field.yml`, then the single configured remote, then `"origin"` — **silent by design, correct** (documented ladder) |
| `:1459` `safeForRun` | `safe-table --json` | **SILENT DEGRADATION — see §3** |
| `:1658` `apiConfigDump` | `panel-config --dump --json` | `500 {error, code, stderr}` — loud |
| `:1808` `apiConfigGet` | `panel-config --get <path>` | `500 {error, code, stderr}` — loud |
| `:1821` `apiConfigSet` | `panel-config --set …` | `500 {ok:false, code, stdout, stderr}` — loud |
| `:1827` `apiConfigSchema` | `panel-config --schema` | `500 {error, code, stderr}` — loud |
| `:2027` chat send | `safe-write --send …` | `{ok:false, code, stdout, stderr}` in the response — loud |
| `:2146` broadcast-save | `safe-write --broadcast-save …` | `{ok:false, code, stdout, stderr}` in the response — loud |

## 3. The two silent degradations

**(a) The ownership seam — `classifyOwnershipUncached`, `:1149-1179`.**
The in-process `ownershipClassify(...)` call is wrapped in an IIFE whose `catch { return {ok:false} }`
discards the error entirely; a second `catch` swallows an unparseable result; either way control
falls to `classifyOwnershipMirror`. The row's `ownership.source` field (`"safe-ownership"` vs
`"panel-mirror"`) is the *only* tell, it is never logged, and nothing asserted it until #43. Probed
independently: on baseline **and** on #39, every fixture row reported
`ownership.source: "panel-mirror"` — see the run-identity probe artifact.

**(b) The run-detail seam — `safeForRun`, `:1456-1477`.**
`const r = await runBinAsync("safe-table", ["--json"], …)`. If `r.ok` is false, or stdout does not
parse, or `parsed.rows` is empty, the function silently substitutes `rowsFromAgentFiles(run.safe_path)`
(`:798`) — a *different*, thinner derivation read straight off `agents/*.json`. `r.code` and
`r.stderr` are never read, no response field records which derivation ran, and the caller cannot tell
"safe-table said there are no rows" from "safe-table could not start". This is precisely §4.5's
lesson relocated: a plausible answer from a path nobody chose is not evidence about the path they
thought they were on.

Both are in `threadmill-panel.mjs`, i.e. pn1's file → **decision 1703** (recommendation: give both a
`degraded` marker plus a stderr line, and assert the marker in `panel-selftest.mjs`; the panel already
has this exact precedent — the Layer-2 degraded send path carries a loud `{degraded, warning}` signal
and `panel-selftest` asserts it).

## 4. Drifted copies #43's fix leaves inside the panel (§4.6, same class)

- **`COORD_WORKTREE_BASES`** is declared twice with identical contents: `threadmill-panel.mjs:346`
  and `safe-ownership.mjs:81`. The normative copy's comment at `safe-ownership.mjs:80` even names the
  panel's copy. Consumed at panel `:380`, `:1188`, `:1929`. Identical **today** — verified; nothing
  keeps them so.
- **`classifyOwnershipMirror`** (`:1181` onward) is a second implementation of decision 1001's
  ownership rules, living in the panel. Once #43's seam is live it is reachable only through the
  fallback in §3(a), so it can no longer be exercised by normal use — the classic condition for
  undetected drift. It cannot simply be deleted: it is also the answer for `beats-only` rows, which
  have no `safe_path` to classify.

Both are the panel-side half of decision 1702. pn1 keeps #43's import as the interim and does **not**
attempt the extraction; the lib is `plan-record-location`'s surface.

## 5. What this artifact does *not* claim

There are no unverified claims here, so this artifact carries no `UNVERIFIED` marker (spelled without
the colon on purpose, so the sanity gate's grep does not trip on this sentence). Every line and
behaviour above was read in the baseline source at the cited
line, and the two runtime claims (`ownership.source` on both branches; the harness's inability to
bind a port under the default Bash sandbox) were executed — see the run-identity probe artifact for
the commands. No claim is made about seams in `bin/panel/*.js` (client code, no cross-bin calls) or
in `panel-metrics.mjs` beyond its beats-dir derivation, which is decision 1704's subject.
