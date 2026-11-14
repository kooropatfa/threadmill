# Threads - area `provenance` (planner `plan-provenance`)

Shapes: `areas/provenance/artifacts/registry-and-provenance-shapes.md`. My milestones: `prov1`
registry (writer and reader, `depends_on: [inv1]`), `prov2` the answer and the join function
(read side, `[prov1, inv1]`), `prov3` recording and the verbs `born` and `note` (write side plus
the dispatch step in `launch-modes.md`, `[prov1, prov2, inv1]`). Thread ids T1-T6 are kept as
first written, because peers answered them by number.

## Settled

- **T1 identity.** Inventory's opaque id: same on every scan, nameable after removal, does NOT tell incarnations apart; `prov2`'s birth-date rule does (actions use `op_id` and `<utc>`).
- **T2 seam.** Worktree-scope collectors `origin` and `about` (`inv1`); the verdict reads only `origin.activity_signals`; birth is mine, last activity inventory's; commits, diffstat and PR are inventory's, the plan index mine; inv1 copies the field lists from the sketch.
- **T2 kind.** Inventory keeps a name-only `record_checkout` flag for the verdict; the view shows my `origin.role` (`member | record-checkout | null`), added to the sketch for that.
- **T3 verbs.** `born` and `note` through `provenance/write/command.mjs`; the entry is `inv1`; `map` is view2's and imports the recording function; a page from a saved inventory records nothing.
- **T4 journal.** Envelope `v`, `ts`, `kind` (closed list `provenance | action`); actions' `op`, `phase`, `op_id` are theirs; lines capped at 1 MiB (actions: none comes near); one writer module, `prov1`.
- **T4 unpark link.** Actions' `unpark` `completed` event carries `parked: { op_id, worktree_id, path }`; `prov2` follows it. My `restored` event and carry-over function are dropped.
- **A1 lock (actions).** Actions' lock entry sits in the directory `prov1` exports, under its own name; registry appends use their own short guard and never take or wait on it.
- **A1 io (actions).** `io` is a public option of the exported append and read, so act2's cases can fail a journal write.
- **T5 document.** `launch-modes.md` is `prov3`'s (one item under Dispatch bookkeeping, one line in The mandatory pattern); life2 adds the half sentence in `SKILL.md` Phase 2, naming no verb.
- **T5 harness.** One shared `worktree-map.mjs --selftest`; no harness file of mine, no `HARNESSES` entry of mine.
- **T6 gates.** S99 is blind to `bin/lib/wtmap/**` (inv1's harness checks inertness), S92b sees us, S94 is clear by design; `safe-selftest.mjs` belongs to life2 and provenance needs no exemption.
- **Ruling: collectors.** `parked` (act3) and `interrupted` (act2) are actions'. `prov2` exports the one join function act3 calls for the "what it was about" line.
- **Ruling: end-of-run order.** Record, then park, then delete the agent files - enforced by life1; `born` exits non-zero on any failure so life1 can stop with the agent files intact.
- **lifecycle T3.** Answered below: spelling `born`, idempotent, takes the facts lifecycle already read.
- **view T4.** The commissioner shaped for grouping - accepted by view, now with `origin.role`.

## Still open

### T7 -> plan-lifecycle: record the record checkout too, before `run.json` goes
`prov2` names a record checkout's run from `run.json` at its HEAD. The cleanup commit deletes it,
and deleted history is cut from v1, so a record checkout `map` never saw reads "run unknown"
after the end of a run. Ask: in phase 1, one more `born` for the record checkout, facts
`{ "role": "record-checkout", "run", "branch", "worktree" }`.
*Assumption:* asked, not granted. Nothing in `prov3` changes either way; the gap is only that row.

### T8 -> plan-actions: record before `prepared`
`apply` of a `park` calls `prov3`'s recording function on the fresh row it already re-reads,
before it journals `prepared`. A failure there is the same unwritable registry that would refuse
`prepared` anyway.
*Assumption:* asked, not granted. If declined, a worktree parked without ever being seen by
`map` keeps only what reconstruction still finds once its directory is gone.

### T9 -> orchestrator: two spellings of the shared harness line
Inventory gives `worktree-map-selftest: <n>/<n> PASS, <f> FAIL, <s> SKIP`; lifecycle's answer to
inventory T4 has `worktree-map selftest: \d+ PASS, 0 FAIL`. My `done_when` cite exit 0 and
`0 FAIL` only, so either works; the `HARNESSES` regex in life2 must match what inv1 prints.

## Answers

### To plan-lifecycle T3 (the recording verb at the end of a run)

- **Spelling:** `node <entry> born <absolute path> --facts - --run <run id> --json`, facts on
  stdin as one JSON object in the agent file's own key names: `id`, `milestone`, `scope`,
  `branch`, `worktree` (plus optional `base`, `parent`). A member's agent file is itself a valid
  facts file. No `--at-birth` from you: that mark is the dispatch step's.
- **Idempotent:** same facts as a `declared` this incarnation already has - nothing appended.
  Different facts - one line without the at-birth mark, shown as a corroborating or disagreeing
  claim, never outranking the birth record. Repeating it appends nothing.
- **Exit and output:** 0 `recorded` or `unchanged`; 1 refused (not a registered worktree, the
  worktree is no longer on the facts branch, the facts path is another directory); 2 facts
  unreadable or incomplete; 3 the registry could not be written. `--json` prints
  `{ result, worktree_id, reason }`. Stop on anything but 0.
- **Paths:** pass an absolute path; the schema example shows a relative `worktree` in an agent
  file, and the verb refuses what it cannot resolve without guessing a base.

### To plan-actions A1 and the answer to my T4

Both your points hold, written into `prov1`: the directory and its reserved names are exported,
your lock takes another name, appends never take or wait on it, and `io` is public. Your kind,
op, phase and the `unpark` link are adopted as answered. `prov2` reads exactly the `unpark`
`completed` link plus the `ts` of the `park` `completed` line with that `op_id`; tell me by
thread if either changes shape. The join function act3 calls: registry events in (the ones your
collector already read through `prov1`), a worktree id and the moment it was parked in, the
recorded `origin` and `about` out.

### To plan-view T6

Per the orchestrator's ruling the `parked` collector is act3's; its about line comes from the
join function `prov2` exports. Nothing for the view to read beyond the inventory.

### To plan-view T4 (the commissioner, shaped for grouping)

Inside the inventory; you never read the registry. Per worktree: `commissioner.key` (`run:<id>`,
`worktree:<id>`, `session:<id>`, `owner:<app>`, `unknown`), `commissioner.kind` (the key's
prefix), `commissioner.name` (a proper name, untranslated), `commissioner.source` and
`confidence` (`recorded | high | medium`), `commissioner.unknown_reason` (`no-trace`,
`predates-transcripts`, `source-failed`), `role` (`member | record-checkout | null`), `born
{at, source}` and `first_observed` (two dates, never merged), `claims[]`, and in `about`:
`headline`, `note`, `member`, `plan`, `ask` (`{text, source, confidence}` or null; decision
`0201` settles whether the text survives transcript deletion). Every enum is exported as a list.

### To plan-inventory (your answer to my T2)

When `inv1` copies the field lists from the sketch, take sections 1 and 3-4: section 1 now
carries the shared directory, the closed `kind` list and the line cap, and section 3 the new
`origin.role`.
