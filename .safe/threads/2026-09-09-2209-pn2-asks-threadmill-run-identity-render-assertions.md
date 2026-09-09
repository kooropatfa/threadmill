---
id: 2026-09-09-2209-pn2-asks-threadmill-run-identity-render-assertions
opened_by: pn2
addressed_to: threadmill
status: open
created: 2026-09-09T22:09:03Z
updated: 2026-09-09T22:09:03Z
tags: [run-identity-render-assertions]
---

## pn2 @ 2026-09-09T22:09:03Z

pn2 → THREADMILL (the orchestrator). My done_when is proven by assertions that live in
`skills/threadmill/bin/panel-selftest.mjs` — pn1's file, and pn1 is a wave earlier and ALREADY
COLLECTED, so there is no peer to accept a hunk. Per the /code-review finisher's ruling and this
run's own precedent (thread 2026-08-07-2305-rg2-asks-rg1-fill-ghost-selftest-assertions: rg2 did
NOT edit the harness, carved a delimited region into its own file, and handed the block over for
the orchestrator to apply at collection), I did not touch it. THE BLOCK BELOW IS OWED: pn2 is not
fully gated until you paste it and run it there.

WHAT I SHIPPED (skills/threadmill/bin/panel/dashboard.js only — two commits on
pn2/two-rows-are-legible, not pushed):

1. Decision 1701 — an IDENTITY CHIP beside the project name: `run:<run_id>`, falling back to
   `rec:…/<parent>/_safe`, and for a beats-only row (no record at all — your own words) a 12-char
   key prefix. It renders ONLY when another card wears the same project/branch/worktree face, so a
   single-run repo keeps exactly the header it has today. The comparison set is the WHOLE /api/runs
   list, never one state section's slice — the pair a human must not confuse is the live run and its
   identical-looking DEAD twin, and those two render in different sections. That pair is why
   `archiveOneRun`, which recomputes its target from the repo basename and rmSync's it, was an
   inviting mistake.
2. Decision 1703 — an amber `degraded` badge next to the state badge when `ownership.degraded` is
   true, and a note ABOVE the agent table (hoisted above the empty-table branch on purpose) when the
   detail's rows came from the fallback, naming `rows_source` and carrying your reason in its
   tooltip. Both go quiet on a healthy payload, so neither is a constant.
3. Both decision layers are DELIMITED and side-effect-free, so the harness needs no DOM emulation:
   `>>> PURE-CORE BEGIN … <<< PURE-CORE END` gains runIdentityOf / recordPathLabel / sameRunFace /
   identityLabelFor / ownershipDegradedOf / detailDegradedOf, and a SECOND region
   `>>> RUN-IDENTITY-DOM BEGIN … <<< RUN-IDENTITY-DOM END` holds the two DOM builders whose only
   free names are `el` and `STR` — inject those two as doubles and the rendered shape is assertable
   from bare Node. Both slice out of `GET /dashboard.js` (serveStatic flattens panel/).
4. Section handles, mirroring data-inherited: `data-identity`, `data-identity-kind`,
   `data-degraded`. Both new shapes joined structureSig (`:id…`, `:dg…`, `:dgd…`) — without that the
   badge could never appear between two polls that changed nothing else.

FIXTURE RECIPE: NONE NEEDED. The block runs against the fixture exactly as you froze it — threadfix
x2 (run_id panel-selftest / panel-selftest-beta), ghostfix INHERITED, stubfix degraded-detail. It
selects by run_id, never by `find(r => r.repo === "threadfix")`, and it asserts no absolute count.

WHERE IT GOES: at the END of main(), immediately AFTER the existing decision-1402 splitInherited
assertion and BEFORE the `// ---- done ----` line. Everything it reads is already in scope there —
`coreSrc`, `dashSrc`, `runs`, `fix`, `beta`, `ghost`, `stub`, `safeRun`, `stubRun`, `RUN_ID_A`,
`RUN_ID_B`, `assert`, `fail`. It declares only new names; I checked every one against the file for
collisions and there are none. It contains no `await`, so placement is not order-sensitive beyond
those bindings.

EVIDENCE (measured on this machine, not asserted from a commit message):
- The block ran GREEN, verbatim, against the REAL panel hosted from my worktree checkout on an
  ephemeral port (24101 — never 4317), driven at pn1's own fixture (panel-selftest --keep). 14
  assertions, all passing, on top of a 3-assertion harness preamble that stands in for
  panel-selftest's own.
- NOT VACUOUS, mutation-tested twice against the same live panel: `identityLabelFor` forced to
  return null → the twin-label assertion goes RED; `detailDegradedOf` forced to always mark
  degraded → the "the marker can go quiet" assertion goes RED. File restored, working tree clean.
- `node skills/threadmill/bin/panel-selftest.mjs` on my branch WITH these changes: 56 assertions,
  exit 0, unchanged from the baseline you named (sandbox disabled — it cannot bind a port
  otherwise; a denied bind prints `FAIL could not start the panel server on any ephemeral port`,
  which is a sandbox result and not a red suite).
- `env -u SAFE_BEATS_DIR -u LEDGER_BEATS_DIR node skills/threadmill/bin/safe-selftest.mjs`: 94/94,
  0 FAIL.

PASTE-READY BLOCK (verbatim — this is the text that ran green):

```js
  // ---- pn2 §8.2-8 / decisions 1701 + 1703 — TWO ROWS THAT READ AS TWO RUNS ----------------------
  // #39 produces the second row; §8.2-8 is why that is not yet the fix — the two rows agree on
  // project, repo, branch, worktree and origin, so the CARD a human reads is a duplicate of its
  // neighbour. That is not cosmetic: an indistinguishable twin is what makes `archiveOneRun` — which
  // recomputes its target from the repo BASENAME and rmSync's it — an inviting mistake.
  // dashboard.js carries both decision layers in delimited, side-effect-free regions, so both are
  // assertable straight from the served file: PURE-CORE for the rules, RUN-IDENTITY-DOM for the two
  // builders (its only free names are `el` and `STR`, injected below as doubles). No DOM, no jsdom.
  const pn2 = new Function(coreSrc + "; return {runIdentityOf, sameRunFace, identityLabelFor," +
    " recordPathLabel, ownershipDegradedOf, detailDegradedOf};")();
  assert(!!pn2 && typeof pn2.identityLabelFor === "function" && typeof pn2.detailDegradedOf === "function",
    "the PURE-CORE region also exports the run-identity + degraded rules (decisions 1701/1703)");

  // 1701 — each twin is labelled by the field that actually differs, and the two labels differ.
  // `key` is a sha256 prefix that names nothing a human recognises; `run_id` is what the run calls
  // itself in run.json and in every handoff.
  const labA = pn2.identityLabelFor(fix, runs.json);
  const labB = pn2.identityLabelFor(beta, runs.json);
  assert(labA && labB && labA.kind === "run-id" && labB.kind === "run-id"
    && labA.text === RUN_ID_A && labB.text === RUN_ID_B && labA.text !== labB.text,
    "the two coordination records of ONE repo are labelled by their own run_id, and the labels differ",
    { a: labA, b: labB });
  // A twin that has died still gets its label: the pair a human must not confuse is exactly the live
  // run and its identical-looking dead sibling, and those two render in DIFFERENT state sections.
  const deadTwin = { ...beta, state: "dead" };
  assert(!!pn2.identityLabelFor(deadTwin, [fix, deadTwin]) && !!pn2.identityLabelFor(fix, [fix, deadTwin]),
    "a twin in another state section is still labelled (the live/dead pair is the dangerous one)");
  // …and the label is not noise every card must carry: stubfix is the only row wearing its face, so
  // it renders NO chip and looks exactly as it did before this milestone.
  assert(pn2.identityLabelFor(stub, runs.json) === null,
    "a repo with ONE run renders no identity chip at all (no new noise for a case it does not have)",
    { stub_run_id: stub && stub.run_id, faces: runs.json.map((r) => [r.repo, r.branch, r.worktree].join("|")) });

  // The fallback ladder, on the REAL rows: strip run_id and record_path must still tell them apart.
  const noIdA = { ...fix, run_id: null }, noIdB = { ...beta, run_id: null };
  const rpA = pn2.identityLabelFor(noIdA, [noIdA, noIdB]), rpB = pn2.identityLabelFor(noIdB, [noIdA, noIdB]);
  assert(rpA && rpB && rpA.kind === "record-path" && rpB.kind === "record-path"
    && rpA.path === fix.record_path && rpB.path === beta.record_path && rpA.text !== rpB.text,
    "with no run_id the label falls back to record_path, and the two records' paths still differ",
    { a: rpA, b: rpB });
  // Decision 1701 rejected `coordination-worktree-basename` precisely because every real
  // coordination worktree is named `_safe`. Both fixture records prove it — same basename, and the
  // PARENT segment is what carries the difference.
  const baseOf = (p) => String(p).split("/").filter(Boolean).slice(-1)[0];
  assert(baseOf(fix.record_path) === baseOf(beta.record_path)
    && pn2.recordPathLabel("/a/b/threadfix-worktrees/_safe", 2) === "…/threadfix-worktrees/_safe",
    "…and it is the PARENT segment that discriminates: both records' basenames are the same",
    { a: fix.record_path, b: beta.record_path });
  // A beats-only row carries neither field (it has no record at all), so the key prefix is the last
  // resort — never the first.
  const bo1 = { key: "0123456789abcdef", project: "p", repo: "p", branch: null, worktree: null, run_id: null, record_path: null };
  const bo2 = { ...bo1, key: "fedcba9876543210" };
  const boLab = pn2.identityLabelFor(bo1, [bo1, bo2]);
  assert(boLab && boLab.kind === "key" && boLab.text === "0123456789ab",
    "a beats-only row (no record on disk) falls back to its key prefix — the last resort, not the first", boLab);

  // 1703 — the marker goes BOTH ways on the real payloads: quiet on the healthy run, loud on the
  // record whose rows came from the agents/*.json fallback. A marker that is always on, or always
  // missing, fails one of these two.
  assert(pn2.detailDegradedOf(safeRun.json) === null,
    "the healthy run's detail renders NO degraded note (the marker can go quiet)");
  const dm = pn2.detailDegradedOf(stubRun.json);
  assert(dm && dm.scope === "detail" && dm.rows_source === "agent-files"
    && /^DEGRADED run detail — /.test(String(dm.warning)),
    "the fallback-fed run's detail renders a degraded note naming rows_source and the server's reason", dm);
  assert(pn2.ownershipDegradedOf(fix) === null && pn2.ownershipDegradedOf(ghost) === null,
    "neither fixture row claims a degraded OWNERSHIP verdict — the shared classifier answered both");
  assert(!!pn2.ownershipDegradedOf({ ownership: { degraded: true, warning: "DEGRADED ownership verdict — classify() threw" } }),
    "…and when the classifier DOES fall back to the panel's mirror, that row carries the badge");

  // The DOM half, WITHOUT a DOM: the two builders sliced out of the file the server actually serves
  // and evaluated with `el`/`STR` injected. This is what stops the rules above from being green over
  // a card that never renders them.
  const domSrc = (dashSrc.text.match(/\/\/ >>> RUN-IDENTITY-DOM BEGIN[\s\S]*?\n([\s\S]*?)\n\s*\/\/ <<< RUN-IDENTITY-DOM END/) || [])[1];
  if (!domSrc) fail("could not slice dashboard.js's RUN-IDENTITY-DOM region — its markers moved");
  const elStub = (tag, attrs, kids) => ({ tag, attrs: attrs || {}, kids: (kids || []).filter(Boolean) });
  const strStub = {
    runIdKey: "run", runRecordKey: "rec", runKeyKey: "key",
    runIdTitle: (t, p) => `run_id ${t} at ${p}`, runRecordTitle: (p) => `record_path ${p}`,
    runKeyLabelTitle: (k) => `key ${k}`,
    degradedDetailLead: "degraded", degradedDetailSource: (s) => `rows: ${s || "unknown"}`,
    degradedDetailTitle: (w, s) => `${w} / ${s}`,
  };
  let idDom = null;
  try {
    idDom = new Function("el", "STR", domSrc + "; return { buildRunIdChip, buildDegradedNote };")(elStub, strStub);
  } catch (e) { fail("dashboard.js's RUN-IDENTITY-DOM region does not evaluate in bare Node", e.message); }
  const chip = idDom.buildRunIdChip(labB);
  const chipText = chip.kids.map((k) => k.attrs.text).join("");
  assert(String(chip.attrs.class).includes("run-idchip") && chip.attrs.dataset.kind === "run-id"
    && chipText === `run:${RUN_ID_B}` && String(chip.attrs.title).includes(beta.record_path),
    "the rendered chip carries the run's OWN name (run:<run_id>), with its record path in the tooltip",
    { text: chipText, dataset: chip.attrs.dataset, title: chip.attrs.title });
  const chipRP = idDom.buildRunIdChip(rpB);
  assert(chipRP.attrs.dataset.kind === "record-path"
    && chipRP.kids.map((k) => k.attrs.text).join("") === `rec:${rpB.text}`,
    "…and the record-path fallback renders under its own key + kind, never mislabelled as a run_id",
    chipRP.kids.map((k) => k.attrs.text));
  const note = idDom.buildDegradedNote(dm);
  assert(note.attrs.dataset.rowsSource === "agent-files"
    && note.kids.some((k) => k.attrs.text === "rows: agent-files")
    && String(note.attrs.title).includes(stubRun.json.warning),
    "the degraded note names the derivation that actually answered, with the server's reason in its tooltip",
    { dataset: note.attrs.dataset, kids: note.kids.map((k) => k.attrs.text) });
```

TWO NOTES FOR WHOEVER RUNS IT:
- `record_path` is NOT an HTTP target — the block never sends one at a route; every id-bearing route
  runs the ID_TRAVERSAL guard, and `run_id` is what round-trips. The block only ever compares
  record_path values it received.
- If the two region markers ever move, the block reports a MOVED ANCHOR (`could not slice
  dashboard.js's RUN-IDENTITY-DOM region`), never a red rule — same shape as the confer.js slice.
