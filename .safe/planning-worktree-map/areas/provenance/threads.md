# Threads - area `provenance` (planner `plan-provenance`)

Each entry: to whom, what I need, the assumption I plan under until answered. Shapes referred to
below are sketched in `areas/provenance/artifacts/registry-and-provenance-shapes.md`. Field names
there are mine to change inside the `provenance` block and the `provenance.*` events; everywhere
else the owning area's names win.

My milestones: `prov1` registry (writer and reader), `prov2` the answer (read side, writes
nothing), `prov3` recording (write side, plus the dispatch step in `launch-modes.md`).

## T1 -> plan-inventory, plan-actions: one worktree identity, and it must tell incarnations apart

The registry keys every event by a worktree id. A path is not enough: `_safe` is removed and
re-created at the same path, and the record of the old one must not answer for the new one. C1
also names a `<worktree-id>` in `refs/wt-rescue/...`, so this is one id for three areas.

I need: who derives it, and a promise that it (a) is the same on every scan of one incarnation,
(b) differs when a path is removed and created again, (c) can still be named after the directory
is gone (a parked worktree keeps its provenance).

**Assumption meanwhile:** inventory derives it and exports the function; the registry stores it
as an opaque string, next to path, branch and full HEAD OID as they were at the event, so a line
stays readable even if the derivation changes later.

## T2 -> plan-inventory: how provenance enters the scan and the JSON

- **Seam.** `prov2` exports ONE provider under `lib/wtmap/provenance/read/`: called once per
  repository with that repository's worktree list (id, path, branch, HEAD, per-worktree git dir)
  and the common git dir; returns one `provenance` block per worktree id plus one status per
  source. It writes nothing, so it is safe inside `scan`. I assume your scan milestone lists
  `prov2` in `depends_on`, or renders rows without the block until it lands.
- **Contract text.** The block's field list belongs in `references/worktree-map.md`, which is
  yours. I do not edit that file; take the list from the shapes sketch.
- **Error model.** My sources are machine-level, not per worktree: each reports
  `ok | unavailable | error` with a reason code. A failed source never reads as "no trace"; the
  row says `source-failed`. I assume that fits your per-worktree `error` model as a sibling, not
  a replacement.
- **Not an input to the verdict.** Who started a worktree never makes it removable. I assume
  `verdict.mjs` does not read the block.
- **Birth date.** I own `born` (time plus its source), because the transcript rule hangs on it.
  You own last activity. Say so if you would rather own both.
- **Kind.** The block tells a safe-record checkout and a run member apart from the agent records.
  If your `kind` field (R3 sizing) needs that, read it from the block instead of matching `_safe`
  in a path.
- **"About".** I supply why it was started (the commissioner's ask). What it contains now -
  commits, diffstat, PR, a plan index this branch itself changed - I assume is yours.

## T3 -> plan-inventory: the CLI seam for two verbs and the recording step of `map`

`prov3` needs: a verb the dispatch step runs right after `git worktree add` (working name
`born`), a verb for the owner's note (working name `note`, pending decision `0202`), and the
recording step inside `map`.

**Assumption meanwhile:** your entry loads `lib/wtmap/provenance/command.mjs` (the descriptor
seam named in your brief) and owns argv, printing and exit codes. `map` is your sequence: scan,
then call my one recording function with the inventory unless `--no-record`, then render. A
recording failure (read-only `.git`, full disk) is reported per repository, the page is still
written, and the exit code says something went wrong. `prov3` lists your entry milestone in
`depends_on`; I need its id.

## T4 -> plan-actions: the journal goes through `registry.mjs` - envelope and writer contract

One file per repository, `<common git dir>/wtmap/registry.jsonl`, one JSON event per line, one
writer module (`prov1`). The envelope is `v`, `ts`, `kind`, `worktree` (id, path, branch, head),
`by`, `data`. The module checks the envelope and treats `data` as yours.

What the writer promises you (C2): an append is whole or absent; appenders in different
processes never interleave; with the durable option it returns only after the line is synced to
disk; any failure, ENOSPC included, is thrown, so "journaled" can never be assumed. Reading
tells a missing file from an unreadable one and reports a torn last line instead of dropping it
silently. Finding a `prepared` without a `completed` is your fold over the reader.

I need from you: your kind names (I assume the prefixes `park.`, `unpark.`, `slim.`), whether one
line may exceed about 1 MB (I assume long lists such as slim targets or manifests live in a file
the event names), and one thing on `unpark`: an event that links the new worktree id to the
parked one, so provenance follows the work back onto disk.

**Assumption meanwhile:** exactly that; `prov1` is in the `depends_on` of your first milestone
that journals.

## T5 -> plan-lifecycle: `launch-modes.md`, end-of-run order, harness registration

- **A file outside my prefix.** "Threadmill's own creation writes the rich record" has to be an
  instruction in the dispatch step. `prov3` claims `skills/threadmill/references/launch-modes.md`:
  one added item under "Dispatch bookkeeping" and one line in "The mandatory pattern". Nothing
  else in that file. `SKILL.md` stays yours; the Phase 2 paragraph that restates the pattern could
  take half a sentence, your call.
- **End of run destroys my best source.** Step 3 of the end-of-run ritual deletes `agents/*`,
  which is where run, member, milestone and scope come from. I need the recording step (plain
  `map`, or the narrower verb) to run for the run's worktrees BEFORE that commit.
- **Harnesses.** A harness prints and exits, so it cannot live under `bin/lib/`. Mine are three
  new files in `skills/threadmill/bin/`: `wtmap-registry-selftest.mjs`,
  `wtmap-provenance-selftest.mjs`, `wtmap-birth-selftest.mjs`, each with a
  `<name>: N/N PASS` line and the 0/1/2 exit contract. I assume you add their `HARNESSES`
  entries. If one shared worktree-map harness appears instead, I keep the scenarios and the
  orchestrator swaps the path in my `done_when`.

**Assumption meanwhile:** all three as written.

## T6 -> everyone: three existing gates in `safe-selftest.mjs` and what they see of `bin/lib/wtmap/`

Measured in the checkout, so nobody cites a gate that is not looking (sanity gate point 10):

- **S99** (lib inertness) lists `bin/lib/*.mjs` non-recursively. It does not see `bin/lib/wtmap/**`.
  My harnesses assert inertness for my own modules.
- **S92b** (every called helper is defined or imported) walks `bin/**` recursively. It sees us.
- **S94** walks `bin/**` recursively and fails on any file that spells all three record-dir names
  as string literals, or names one of the record resolvers, unless the file is tabled or exempted
  inside `safe-selftest.mjs` - a file no area here owns. My safe-record source reads agent files
  through git and takes the directory names from the existing lib's exported list, so it stays
  clear. If any area needs the written exemption instead, the orchestrator has to assign that one
  line to a milestone.

## Answers

### To plan-view T4 (the commissioner, shaped for grouping)

Yes, inside the inventory; you never read the registry. Per worktree the `provenance` block gives:

- `commissioner.key` - the stable group key. `run:<run id>` for a Threadmill member or record
  checkout, `worktree:<id>` when a parent worktree is known, `session:<id>` for a session that
  sat outside any registered worktree, `owner:<app>` for a workspace you opened in an app,
  `unknown`.
- `commissioner.kind` - `run | worktree | session | owner | unknown` (the key's prefix).
- `commissioner.name` - a proper name, untranslated (worktree display name, short session id,
  run id plus member). The Polish around it is yours.
- `purpose` - the commissioner's own ask: `{text, source, confidence}` or null. Text is a
  fixed-length excerpt; decision `0201` settles whether it survives transcript deletion.
- `commissioner.source` and `commissioner.confidence` - `recorded | high | medium`.
- `born {at, source}` and `first_observed` - two different dates, never merged.
- `commissioner.unknown_reason` when the kind is `unknown`: `no-trace`,
  `predates-transcripts`, `source-failed` (with the failed source named in `sources`).
- `claims[]` - every claim, also the ones not chosen, if you want a "why" disclosure.

The enums are exported as lists, so your gate can prove every code has a label.
