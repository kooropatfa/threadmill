#!/usr/bin/env node
// migrate-legacy-orch-artifacts.mjs — the ONE-TIME migration of pre-rebrand orchestrator artifacts
// already on a machine's disk, run once by `tz3` (run `traktor-zero`, 2026-09-12) and kept as the
// escape hatch for any machine that still holds one.
//
// WHY IT LIVES HERE AND NOT IN skills/. The toolchain under `skills/` deliberately no longer
// recognises the pre-rebrand orchestrator name in ANY read path — that is the whole of milestone
// `tz3`. A migration cannot do its job without naming what it converts, so it is not part of the
// toolchain: it is a separate, one-shot operator tool that runs BEFORE (or after) the toolchain
// stops reading the old shape, converts what is on disk, and is then not needed again. Deleting the
// read paths without shipping this would have left artifacts nothing can convert — and an
// unconvertible artifact is a worse outcome than a surviving word in a tool nobody imports.
//
// WHAT IT CONVERTS (three classes, the inventory `tz3` found on the operator's machine):
//   1. beat / metrics series   <dir>/traktor.jsonl            -> merged into <dir>/threadmill.jsonl
//                              <dir>/traktor.metrics.jsonl    -> merged into <dir>/threadmill.metrics.jsonl
//      Merge, never overwrite: the two files are one clock split by the rename, so the lines are
//      concatenated (legacy half first — it is the older one by construction) and re-sorted by `ts`.
//      A line whose `ts` will not parse KEEPS ITS PLACE: it carries the last timestamp seen ahead of
//      it rather than sorting to 0, so a truncated tail stays a tail — PROVIDED the legacy half is
//      the older one, which is this tool's premise and is not verified. A legacy half still being
//      written past the rename can carry a beat newer than the canonical tail, and then the merged
//      file's last line is that legacy beat, not the fragment (see `mergeSeries`).
//      The merged file also keeps the newest MTIME of its two sources, and a merge with nothing in
//      it writes no file rather than an empty one: `safe-beat --check-threadmill` reads
//      newest-of(last ts, mtime), so a file stamped `now` reports a long-dead orchestrator as fresh.
//      What the tool does NOT do is delete a canonical file it did not create, blank or not — that
//      file is the machine's, and removing it drops whatever `safe-beat` was reading from it (`apply`).
//      The legacy file is removed only after the merged file is renamed into place — except when
//      there is nothing to merge, where it is removed and no file is written at all.
//   2. run mirrors             <dir>/.traktor-run.local.json  -> <dir>/.threadmill-run.local.json
//      Machine-local, untracked. Re-keyed and renamed. A canonical mirror already beside it is NEVER
//      clobbered — that case is reported and skipped.
//   3. run records             any run.json (a live `.safe/run.json`, a `.ledger/run.json`, or an
//      archived `planning/archive/v*/record/run.json`) whose orchestrator block sits under the
//      pre-rebrand key -> the key is RENAMED IN PLACE, keeping its position, its values, its session
//      label and its takeover audit. A record carrying BOTH keys keeps the canonical block and drops
//      the dead alias. `updated` is NOT touched: this migrates a KEY, it does not rewrite a record.
//
// Idempotent by construction: a second run finds nothing to do and exits 0 saying so. Dry by
// default — it prints the plan and changes nothing until `--apply`.
//
//   node tools/migrate-legacy-orch-artifacts.mjs <root> [<root> ...]          # dry run (the plan)
//   node tools/migrate-legacy-orch-artifacts.mjs --apply <root> [<root> ...]  # do it
//   node tools/migrate-legacy-orch-artifacts.mjs --self-test                  # the fixture, below
//
// A <root> is either a directory to walk (beat tiers, repos, record dirs) or a single file. The walk
// skips `.git`, `node_modules` and friends, and is depth-limited (--depth, default 8).
//
// Exit: 0 nothing to do / migration applied; 1 something could not be migrated (named on stderr);
// 2 usage; 3 --self-test failed.
// A migrated file whose source MTIME could not be carried is a WARNING on stderr and a note in the
// closing summary, NOT an exit code: the artifact did land, so exit 1 ("could not be migrated") would
// be false. Read stderr, not just the status, before trusting a beat tier this tool just touched.

import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const ORCH = "threadmill";
const ORCH_LEGACY = "traktor";
const MIRROR_CANON = `.${ORCH}-run.local.json`;
const MIRROR_LEGACY = `.${ORCH_LEGACY}-run.local.json`;
const SKIP_DIRS = new Set([".git", "node_modules", ".venv", "venv", "__pycache__"]);

// Split out so a fixture can assert it: the arg loop ends in `process.exit`, which no in-process
// assertion can catch, so the rule itself has to be reachable separately or it goes untested — and an
// untested guard against a silent failure is most of a missing guard.
const badDepth = (raw) => { const n = Number(raw); return raw === undefined || raw === "" || !Number.isInteger(n) || n < 0; };

const argv = process.argv.slice(2);
const opt = { apply: false, selfTest: false, depth: 8, roots: [] };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === "--apply") opt.apply = true;
  else if (a === "--self-test") opt.selfTest = true;
  // Validated, because the failure is silent and unbounded. `Number(undefined)` — `--depth` as the
  // last argument — and `Number("abc")` both give NaN, and `walk`'s `depth < 0` guard is false for
  // NaN forever, so a typo did not narrow the walk, it REMOVED the limit. On `--apply` over a home
  // directory that migrates artifacts the operator deliberately scoped out, reporting success.
  else if (a === "--depth") {
    const raw = argv[++i];
    if (badDepth(raw)) { console.error(`--depth needs a non-negative integer, got: ${raw ?? "(nothing)"}`); usage(2); }
    opt.depth = Number(raw);
  }
  else if (a === "-h" || a === "--help") usage(0);
  else if (a.startsWith("-")) { console.error(`unknown arg: ${a}`); usage(2); }
  else opt.roots.push(a);
}
function usage(code) {
  console.error("usage: node tools/migrate-legacy-orch-artifacts.mjs [--apply] [--depth N] <root> [<root> ...]\n" +
                "       node tools/migrate-legacy-orch-artifacts.mjs --self-test");
  process.exit(code);
}

// ---- the three conversions ----------------------------------------------------------------------

// Carried-mtime failures: collected rather than returned, because they are not migration failures
// (the artifact landed) but they are not nothing either — see the catch in `apply`.
const mtimeWarnings = [];

// Write through a sibling temp file and rename, so the destination is either its old contents or the
// whole new file and never half of either. Shared by every write this tool makes: the series merge
// had it and the record path did not, which left `.safe/run.json` — the record that gates every later
// write through the base gate, and the most valuable thing here — as the one artifact a crash
// mid-write could truncate. Scoped honestly: this survives THIS PROCESS dying, not a power loss;
// there is no fsync, deliberately (see the series branch in `apply`).
function writeFileAtomic(file, data) {
  const tmp = `${file}.migrating.${process.pid}`;
  try { fs.writeFileSync(tmp, data); fs.renameSync(tmp, file); }
  catch (e) { fs.rmSync(tmp, { force: true }); throw e; }   // no half-written sibling left behind
}

const readJSON = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const writeJSON = (f, o) => writeFileAtomic(f, JSON.stringify(o, null, 2) + "\n");

// Rename the orchestrator key IN PLACE — same slot, same values. `updated` is deliberately left
// alone (see the header): a migrated record must still say when the run last wrote it.
// A canonical KEY is not a canonical BLOCK. `threadmill: null` — or `threadmill: {}` — is the
// canonical name with nothing under it, which is exactly what a half-finished migration or a hand-edit
// leaves behind, and half-migrated records are the population this tool exists to meet.
//
// Treating that as "already canonical" was destructive in the worst possible way. `Boolean(null)` is
// false, so the legacy block was written into `out[ORCH]`, and then the record's own literal
// `threadmill` key came round in the same loop and overwrote it with `null`:
//
//   {"run_id":"r1","traktor":{"session_label":"L","takeover_at":"x"},"threadmill":null}
//     -> reported: renamed 'traktor:' -> 'threadmill:'   exit 0
//     -> actual:   {"run_id":"r1","threadmill":null}
//
// The session label and the takeover audit were gone and the run said it had succeeded. The follow-on
// is worse than the loss: `safe-write --run` then finds no orchestrator block and no stray shape, so
// `isMine` and `committedLabel` are both empty and the NEXT FOLD ADOPTS THE RUN WITH NO CAS — the
// precise failure the dual-key window existed to prevent.
//
// So the block with something in it wins, whichever key it sits under, and an empty canonical
// placeholder is dropped rather than allowed to outrank real data.
const isOrchBlock = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length > 0;

function rekeyOrch(obj) {
  const hasCanonical = isOrchBlock(obj[ORCH]);
  const emptyCanonical = ORCH in obj && !hasCanonical;
  const out = {};
  // Every other key is copied in the order it already has — a real canonical block included, which is
  // why it is the one that survives. The legacy block is renamed in its own slot, or dropped outright
  // when the record already carries a real canonical one. An EMPTY canonical key is skipped, so it
  // cannot land on top of the block that just took its name.
  for (const [k, v] of Object.entries(obj)) {
    if (k === ORCH_LEGACY) { if (!hasCanonical) out[ORCH] = v; }
    else if (k === ORCH && emptyCanonical) { /* dropped: the legacy block is taking this name */ }
    else out[k] = v;
  }
  return {
    out,
    what: hasCanonical ? `dropped the dead '${ORCH_LEGACY}:' alias`
      : emptyCanonical ? `renamed '${ORCH_LEGACY}:' -> '${ORCH}:' over an EMPTY '${ORCH}:' placeholder`
      : `renamed '${ORCH_LEGACY}:' -> '${ORCH}:'`,
  };
}

// Two halves of one clock. The legacy half is the older one by construction — it stopped being
// written at the rename, which is when the canonical one started — so it is concatenated FIRST and
// the sort only has to fix up any interleaving: `ts` ascending, stable, so lines sharing a timestamp
// keep the order they were written in.
//
// An unparseable line KEEPS ITS PLACE, and that is load-bearing rather than politeness. The line this
// tolerance actually hits is a truncated tail — exactly the damage `safe-beat`'s newest-of(last ts,
// mtime) rule was written to survive — and a beat tier is read FROM THE TAIL to answer "what was this
// agent doing when it died". Keying such a line to 0 would hoist every one of them above all the
// timestamped beats, silently and permanently changing that answer at the one point the format
// expects damage. So instead of 0 it carries the last timestamp seen ahead of it: a damaged tail
// sorts with the beat it followed and stays a tail, a damaged line mid-file stays between its
// neighbours, and a half with nothing parseable in it stays behind the half that came before. Only a
// damaged line ahead of the first parseable line of all — the head of the older half — has nothing to
// carry, and the head is where it already was.
function mergeSeries(legacyFile, canonFile) {
  const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter((l) => l.trim()) : []);
  const lines = [...read(legacyFile), ...read(canonFile)];
  if (!lines.length) return null;                    // no clock on either side — see the caller
  let carry = 0;                                     // 0 = nothing parseable seen yet (real beats are epoch-positive)
  const keyed = lines.map((l, i) => {
    try { carry = Date.parse(JSON.parse(l).ts) || carry; } catch { /* unparseable — keeps the carried ts, so keeps its place */ }
    return { l, ts: carry, i };
  });
  keyed.sort((a, b) => (a.ts - b.ts) || (a.i - b.i));
  return keyed.map((k) => k.l).join("\n") + "\n";
}

// ---- the scan ------------------------------------------------------------------------------------

function* walk(root, depth) {
  let st; try { st = fs.statSync(root); } catch { return; }
  if (st.isFile()) { yield root; return; }
  if (!st.isDirectory() || depth < 0) return;
  let entries; try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name)) continue;
      yield* walk(path.join(root, e.name), depth - 1);
    } else if (e.isFile()) {
      yield path.join(root, e.name);
    }
  }
}

// A root that is not there is an OPERATOR ERROR, not an empty result. `walk` swallows the statSync
// failure, so a typo'd beat-tier path produced "NOTHING TO MIGRATE ... exit 0" — this tool's whole
// job is finding artifacts, and it reported a clean tier for a path that does not exist. Same reason
// `--depth` is validated: a mistake in the invocation must not read as a fact about the disk.
const missingRoots = (roots) => roots.filter((r) => !fs.existsSync(r));

// Everything the migration knows how to find, as a list of planned actions.
function plan(roots, depth) {
  const actions = [];
  const seen = new Set();
  for (const root of roots) {
    for (const file of walk(path.resolve(root), depth)) {
      if (seen.has(file)) continue;
      seen.add(file);
      const base = path.basename(file), dir = path.dirname(file);
      if (base === `${ORCH_LEGACY}.jsonl` || base === `${ORCH_LEGACY}.metrics.jsonl`) {
        actions.push({ kind: "series", file, canon: path.join(dir, base.replace(ORCH_LEGACY, ORCH)) });
      } else if (base === MIRROR_LEGACY) {
        actions.push({ kind: "mirror", file, canon: path.join(dir, MIRROR_CANON) });
      } else if (base === "run.json") {
        let o = null; try { o = readJSON(file); } catch { o = null; }
        if (o && typeof o === "object" && o[ORCH_LEGACY]) actions.push({ kind: "record", file });
      }
    }
  }
  return actions;
}

function describe(a) {
  // The dry run is this tool's contract - it prints the plan and changes nothing until --apply - so
  // the plan may not promise a write that will not happen. A pair with no parseable line between them
  // merges to nothing, and saying "merge into X" there overstates --apply.
  if (a.kind === "series") {
    // The probe READS both halves, so it can fail on what a walk turns up — an unreadable file, a
    // directory sitting where a `.jsonl` should be (EISDIR). The dry run is this tool's safety
    // contract and must never crash: it exists so an operator can look before touching anything, and
    // a plan that dies takes that away exactly when the tier is already strange. On a failed probe,
    // describe the merge, because attempting it IS what `--apply` will do — and `--apply` reports a
    // per-artifact failure rather than dying. (This guard is here because describing the blank case
    // honestly is what first made `describe` read the disk at all.)
    let empty = false;
    try { empty = mergeSeries(a.file, a.canon) === null; } catch { empty = false; }
    if (!empty) {
      return `series  ${a.file}\n            -> merge into ${a.canon}, then remove the legacy file`;
    }
    // "Blank" and "absent" are different states, and not confusing the two is this tool's whole job.
    return `series  ${a.file}\n            -> ` + (fs.existsSync(a.canon)
      ? "both halves are blank: remove the legacy file, write no clock"
      : "the legacy half is blank and there is no canonical half: remove it, write no clock");
  }
  // The dry run must predict the refusal, not promise the write. `apply` throws rather than clobber a
  // canonical mirror that already exists, and `fs.existsSync(a.canon)` is the same test it uses.
  if (a.kind === "mirror") {
    return `mirror  ${a.file}\n            -> ` + (fs.existsSync(a.canon)
      ? `REFUSED: ${a.canon} already exists - a canonical mirror is never clobbered; merge by hand`
      : `re-key and rename to ${a.canon}`);
  }
  return `record  ${a.file}\n            -> rename the '${ORCH_LEGACY}:' orchestrator key to '${ORCH}:' in place`;
}

function apply(a) {
  if (a.kind === "series") {
    // Carry the clock's AGE across the merge, not only its lines. `safe-beat --check-threadmill`
    // answers "is the orchestrator alive" with newest-of(last ts, mtime), so a merged file stamped
    // `now` reports an orchestrator that died days ago as FRESH for a whole T_threadmill_dead window
    // — and this tool is run exactly when a machine is coming back up. Measured BEFORE the write,
    // because the write is what moves it.
    const mtimeOf = (f) => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } };
    const stamp = Math.max(mtimeOf(a.file), mtimeOf(a.canon));
    const merged = mergeSeries(a.file, a.canon);
    // Nothing to merge. The rule here is NEITHER "write the empty result" NOR "clean the directory
    // up" — it is the same rule as everywhere else in this file: leave the beat tier reading exactly
    // as it read before. That cuts both ways, and both edges were learned the hard way.
    //
    // Do not CREATE a clock. Writing the empty merge produced a one-byte canonical file with no beat
    // in it to contradict its own fresh mtime, so a machine that had no orchestrator tier suddenly
    // reported a live orchestrator. That is why this branch exists.
    //
    // Do not REMOVE one either. An earlier version of this branch also unlinked a blank CANONICAL
    // half, on the theory that an empty merge should leave no file. Measured before and after with
    // `safe-beat --check-threadmill`, that was strictly worse: a blank canonical file with an OLD
    // mtime reports THREADMILL-STALE, which is true and is an escalation someone acts on, and
    // deleting it turned exit 5 into exit 0. The blank file was never this tool's doing — it reads
    // fresh only when it is itself fresh, before any migration runs — so this tool does not get to
    // have an opinion about it. Only the legacy half, which IS this tool's business, is removed.
    if (merged === null) {
      fs.unlinkSync(a.file);
      return fs.existsSync(a.canon)
        ? "both halves were blank - removed the legacy file, wrote no clock"
        : "the legacy half was blank and there was no canonical half - removed it, wrote no clock";
    }
    // Write-then-rename: writing straight onto `a.canon` truncates the canonical half BEFORE the
    // merged content lands, so a crash mid-write destroyed the very beats this tool exists to
    // preserve. The rename is atomic, so against THIS PROCESS DYING the canonical file is either the
    // old one or the whole merge, never half of either.
    //
    // Scoped deliberately, because the stronger claim would be false: there is no fsync on the temp
    // file or the directory, so a power loss or kernel panic can still leave a zero-length file
    // behind. Durability against hardware is not worth an fsync round-trip in a one-shot operator
    // tool that an operator is watching, and claiming it without paying for it is the defect this
    // lane exists to remove. The PID in the temp name keeps two concurrent invocations over the same
    // root from renaming each other's half-written files into place.
    //
    // RESIDUAL, stated rather than implied — the lesson of this lane is that a comment promising
    // more than the code delivers is the defect. The unlink below is a SECOND step: a crash between
    // the rename and the unlink leaves the legacy file on disk, and a re-run merges it into a
    // canonical file that already contains it, duplicating those beats. The ordering is still the
    // right one — the reverse loses the legacy half outright, and duplicated beats after a reported
    // failure are visible where a silent non-merge is not.
    writeFileAtomic(a.canon, merged);
    // Best-effort, and it MUST NOT throw. Everything below this line runs after the merge has
    // already landed, so an exception here would abort before the unlink and leave the legacy file
    // on disk — the operator re-runs, the legacy half is merged into a file that already contains
    // it, and the beats duplicate. `utimes` with explicit times needs ownership rather than mere
    // write permission and is unsupported on some network mounts, so EPERM/ENOTSUP is reachable on
    // exactly the restored volumes and shared temp dirs this tool gets pointed at. A failure is
    // reported in the line the operator reads, because it means the merged file is stamped `now`
    // and the beat tier will read fresh no matter how long ago the orchestrator died.
    let note = "";
    if (stamp) {
      try { fs.utimesSync(a.canon, stamp / 1000, stamp / 1000); }
      catch (e) {
        // The liveness half of this advice applies ONLY to the beat clock. `--check-threadmill`
        // stats `threadmill.jsonl` and nothing else, so telling an operator that a metrics file
        // "now reads as fresh" sends them chasing a file no liveness check ever opens.
        const isBeatClock = path.basename(a.canon) === `${ORCH}.jsonl`;
        note = ` (WARNING: could not carry the source mtime - ${e.code || e.message}` +
          (isBeatClock ? `; ${path.basename(a.canon)} now reads as fresh, so judge orchestrator liveness from .safe/run.json` : "") + ")";
        // ...and on STDERR too, where every other failure in this tool goes. Printed only inside the
        // success line, this warning went to stdout and the run still closed with "All artifacts
        // migrated." and exit 0 — a scripted caller was told the migration was clean at the exact
        // moment the liveness tier had started lying. The exit code stays 0 on purpose: the artifact
        // WAS migrated, and exit 1 means "could not be migrated", which would be false. Loud on
        // stderr and named in the closing summary is the honest middle.
        mtimeWarnings.push(`${a.canon}: could not carry the source mtime (${e.code || e.message})` +
          (isBeatClock ? " - this beat clock now reads as FRESH regardless of how long ago the orchestrator died" : ""));
      }
    }
    fs.unlinkSync(a.file);
    return `merged into ${path.basename(a.canon)}${note}`;
  }
  if (a.kind === "mirror") {
    if (fs.existsSync(a.canon)) throw new Error(`${a.canon} already exists - refusing to clobber a canonical mirror; merge by hand`);
    const o = readJSON(a.file);
    const { out, what } = o && typeof o === "object" && o[ORCH_LEGACY] ? rekeyOrch(o) : { out: o, what: "no orchestrator key to re-key" };
    writeJSON(a.canon, out);
    fs.unlinkSync(a.file);
    return `${what}; renamed to ${path.basename(a.canon)}`;
  }
  const o = readJSON(a.file);
  const { out, what } = rekeyOrch(o);
  writeJSON(a.file, out);
  return what;
}

// ---- the fixture: the merge carries the clock's age, and never invents one ------------------------
// The OTHER half of the rule the truncated-tail fixture pins. `safe-beat --check-threadmill` reads
// newest-of(last ts, mtime), so the tail fixture covers only one of its two inputs; these cover the
// other. Both properties are about the same thing the milestone is about — a migration must hand back
// the beat tier it was given, and must not change the answer to "is this orchestrator alive".
function clockAgeFixture(ok) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "migrate-legacy-orch-age-"));
  try {
    const beats = path.join(tmp, "beats"); fs.mkdirSync(beats);
    const old = Date.now() - 3 * 86400000;
    const lf = path.join(beats, `${ORCH_LEGACY}.jsonl`), cf = path.join(beats, `${ORCH}.jsonl`);
    fs.writeFileSync(lf, JSON.stringify({ ts: new Date(old).toISOString(), step: "old legacy half" }) + "\n");
    fs.writeFileSync(cf, JSON.stringify({ ts: new Date(old).toISOString(), step: "old canonical half" }) + "\n");
    for (const f of [lf, cf]) fs.utimesSync(f, old / 1000, old / 1000);

    // A legacy half that was created and never written to - the migration must not turn it into a
    // canonical clock, because an empty merged file reads as FRESH by mtime with no beat to contradict it.
    const blank = path.join(tmp, "blank"); fs.mkdirSync(blank);
    fs.writeFileSync(path.join(blank, `${ORCH_LEGACY}.jsonl`), "");

    // ...and the same accident on BOTH sides, with an OLD mtime. This is the one that pins the
    // second edge: a blank canonical half with an old mtime makes `safe-beat --check-threadmill`
    // report THREADMILL-STALE, which is true and is an escalation someone acts on. A version of this
    // branch deleted that file, turning exit 5 into exit 0 and dropping the escalation. The file
    // must survive, with its mtime untouched, because it was never this tool's to judge.
    const blankBoth = path.join(tmp, "blank-both"); fs.mkdirSync(blankBoth);
    const bbLegacy = path.join(blankBoth, `${ORCH_LEGACY}.jsonl`), bbCanon = path.join(blankBoth, `${ORCH}.jsonl`);
    fs.writeFileSync(bbLegacy, "");
    fs.writeFileSync(bbCanon, "\n");
    for (const f of [bbLegacy, bbCanon]) fs.utimesSync(f, old / 1000, old / 1000);

    for (const a of plan([tmp], 8)) apply(a);

    const ageMin = Math.round((Date.now() - fs.statSync(cf).mtimeMs) / 60000);
    ok(ageMin > 60, "the merged clock KEEPS THE AGE of its sources - an orchestrator that died days ago still reads dead",
      `${ageMin}m old`);
    // Labelled for the fixture it actually has: ONE blank half, no canonical file beside it.
    ok(!fs.existsSync(path.join(blank, `${ORCH}.jsonl`)),
      "a blank legacy half migrates to NO clock - the merge never invents a live orchestrator");
    ok(!fs.existsSync(path.join(blank, `${ORCH_LEGACY}.jsonl`)),
      "...and the blank legacy file is still cleaned up, so the scan stays idempotent");
    // The other edge: what the merge must NOT remove.
    ok(fs.existsSync(bbCanon) && Math.abs(fs.statSync(bbCanon).mtimeMs - old) < 2000,
      "a blank CANONICAL half SURVIVES with its mtime - deleting it would drop a THREADMILL-STALE escalation",
      fs.existsSync(bbCanon) ? `${Math.round((Date.now() - fs.statSync(bbCanon).mtimeMs) / 60000)}m old` : "deleted");
    ok(!fs.existsSync(bbLegacy), "...while the legacy half beside it is still removed, because that one IS this tool's business");
    // Label narrowed to what it actually pins. It used to say "the atomic write leaves no temp file
    // behind" and was the ONLY assertion naming the atomic write, so a reader counted it as coverage
    // for the temp-then-rename mechanism — but replacing that mechanism with a plain truncating
    // `fs.writeFileSync(a.canon, merged)` passed it, and the whole suite, 20/20. A clean write leaves
    // no temp file either. This pins cleanup; the assertion below pins the atomicity.
    ok(!fs.readdirSync(beats).some((f) => f.includes(".migrating")),
      "a successful merge leaves no temp file behind", fs.readdirSync(beats));

    // What temp-then-rename actually buys: a merge that CANNOT write must leave the canonical half
    // exactly as it found it. A directory the process may read and traverse but not create files in
    // (r-x) is the realistic shape of this — a read-only mount, a restored volume — and it separates
    // the two implementations cleanly. Writing to a temp file fails outright, so the old canonical
    // half is never opened. Writing straight onto the canonical file SUCCEEDS, because an existing
    // file stays writable in an unwritable directory, and truncates the clock this tool exists to
    // preserve.
    const ro = path.join(tmp, "unwritable"); fs.mkdirSync(ro);
    const roCanon = path.join(ro, `${ORCH}.jsonl`);
    const ORIGINAL = JSON.stringify({ ts: "2026-05-01T00:00:00Z", step: "the canonical half as it was" }) + "\n";
    fs.writeFileSync(path.join(ro, `${ORCH_LEGACY}.jsonl`), JSON.stringify({ ts: "2026-04-01T00:00:00Z", step: "legacy" }) + "\n");
    fs.writeFileSync(roCanon, ORIGINAL);
    fs.chmodSync(ro, 0o500);
    // ...unless this user bypasses file permissions entirely (root). Then the setup proves nothing,
    // and the assertion says so in its own output rather than passing as if it had.
    let enforced = true;
    try { fs.writeFileSync(path.join(ro, ".probe"), "x"); fs.rmSync(path.join(ro, ".probe"), { force: true }); enforced = false; } catch { /* enforced */ }
    let threw = false;
    try { for (const a of plan([ro], 8)) apply(a); } catch { threw = true; }
    const survived = fs.readFileSync(roCanon, "utf8") === ORIGINAL;
    const noStray = !fs.readdirSync(ro).some((f) => f.includes(".migrating"));
    fs.chmodSync(ro, 0o700);
    ok(!enforced || (threw && survived && noStray),
      "a merge that CANNOT write leaves the canonical half byte-for-byte as it was, and no temp file",
      { permissionsEnforced: enforced, threw, survived, noStray });

    // The same guarantee for the RECORD path, which was the last plain truncating write in the file.
    // `.safe/run.json` gates every later write through the base gate, so a truncated one is worse
    // than a truncated beat tier - and it was the artifact with no protection.
    const roRec = path.join(tmp, "unwritable-record"); fs.mkdirSync(roRec);
    const recPath = path.join(roRec, "run.json");
    writeJSON(recPath, { run_id: "r1", [ORCH_LEGACY]: { session_label: "L" }, updated: "2026-01-01T00:00:00Z" });
    const RECORD_BEFORE = fs.readFileSync(recPath, "utf8");
    fs.chmodSync(roRec, 0o500);
    let recEnforced = true;
    try { fs.writeFileSync(path.join(roRec, ".probe"), "x"); fs.rmSync(path.join(roRec, ".probe"), { force: true }); recEnforced = false; } catch { /* enforced */ }
    let recThrew = false;
    try { for (const a of plan([roRec], 8)) apply(a); } catch { recThrew = true; }
    const recSurvived = fs.readFileSync(recPath, "utf8") === RECORD_BEFORE;
    const recNoStray = !fs.readdirSync(roRec).some((f) => f.includes(".migrating"));
    fs.chmodSync(roRec, 0o700);
    ok(!recEnforced || (recThrew && recSurvived && recNoStray),
      "a record rekey that CANNOT write leaves run.json byte-for-byte as it was, and no temp file",
      { permissionsEnforced: recEnforced, threw: recThrew, survived: recSurvived, noStray: recNoStray });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// ---- the fixture: a truncated tail is still a tail ------------------------------------------------
// The one line the `ts` tolerance in `mergeSeries` actually exists for, pinned. `safe-beat
// --check-threadmill` reads `lines[lines.length - 1]` of the beat file to answer "what was this agent
// doing when it died", falling back to mtime when that line will not parse — so the tail is BOTH
// where the damage lands and where the answer is read from. A merge that relocates the damaged line
// changes that answer forever, without failing anything. Hence: a canonical half whose tail is a
// truncated fragment, merged with an older legacy half, comes out with the fragment STILL LAST.
//
// NON-VACUOUS, and measured rather than assumed — the first version of this note claimed the carry
// AND the legacy-first concatenation were both pinned here, and only the carry was:
//   · restore `let ts = 0; try { ts = Date.parse(JSON.parse(l).ts) || 0 } catch {}`  -> 3 FAILs, exit 3
//   · restore the canon-first concatenation, keeping the carry                        -> 1 FAIL, exit 3
// (The first number was recorded as 2 and was stale from the moment it was written: the same commit
// added the `wholly-damaged` assertion below, which the ts=0 mutation also fails. A note whose whole
// job is to carry a measurement has to be re-measured when the thing it measures changes.)
// The second one fails only because of the `wholly-damaged` dir below. Without it the concatenation
// order is load-bearing and unpinned: the tail case above passes either way, because the carry alone
// already keeps the fragment beside the beat it followed.
function truncatedTailFixture(ok) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "migrate-legacy-orch-tail-"));
  try {
    const beats = path.join(tmp, "beats"); fs.mkdirSync(beats);
    fs.writeFileSync(path.join(beats, `${ORCH_LEGACY}.jsonl`),
      JSON.stringify({ ts: "2026-01-01T00:00:00Z", step: "legacy first" }) + "\n" +
      JSON.stringify({ ts: "2026-01-02T00:00:00Z", step: "legacy last" }) + "\n");
    // A real truncated tail: the process died mid-append, so the last line has no closing brace and
    // no newline. Its `ts` text is the NEWEST in the file and is still unreachable - JSON.parse
    // throws on the whole line - which is the trap that made keying it to 0 look harmless.
    const TAIL = '{"ts":"2026-02-03T00:00:00Z","step":"died mid-w';
    fs.writeFileSync(path.join(beats, `${ORCH}.jsonl`),
      JSON.stringify({ ts: "2026-02-01T00:00:00Z", step: "canon first" }) + "\n" +
      JSON.stringify({ ts: "2026-02-02T00:00:00Z", step: "the last thing it was doing" }) + "\n" + TAIL);

    // A canonical half with NOTHING parseable in it — an unclean shutdown that zero-filled the tail
    // block, say. This is what pins the legacy-first concatenation: the damaged half has no timestamp
    // of its own to carry, so it can only be placed by knowing which half is the older one. Concatenate
    // canon-first and every one of these lines carries 0 and hoists above the entire legacy history,
    // which is the very defect this lane removes, just reached by a different route.
    // Built at runtime, never written raw into this source. A literal NUL byte in a .mjs file makes
    // grep and ripgrep classify it as binary and skip it ENTIRELY AND SILENTLY - the file stops
    // existing for every search anyone runs, with no error to notice. This run already carries a
    // ticket for that exact damage (20260911-0730), and the first draft of this fixture reintroduced
    // it, putting five raw NULs into the file and hiding it from `rg` until a grep that found
    // nothing gave it away.
    const NUL = String.fromCharCode(0);
    const wrecked = path.join(tmp, "wholly-damaged"); fs.mkdirSync(wrecked);
    fs.writeFileSync(path.join(wrecked, `${ORCH_LEGACY}.jsonl`),
      JSON.stringify({ ts: "2026-01-01T00:00:00Z", step: "the legacy history" }) + "\n" +
      JSON.stringify({ ts: "2026-01-02T00:00:00Z", step: "still the legacy history" }) + "\n");
    fs.writeFileSync(path.join(wrecked, `${ORCH}.jsonl`), NUL.repeat(3) + " not json\n" + NUL + " nor this\n");

    // THE SORT ITSELF, which nothing else in these fixtures exercised. Every other dir here is built
    // so that legacy-first concatenation ALONE already yields the right order — so all of them passed
    // with `keyed.sort(...)` deleted outright, 20/20, including the two assertions whose labels say
    // "in time order". The merge's central mechanism was unpinned by the fixtures written to pin it.
    //
    // Interleaving is what forces a real merge, and it is reachable: a legacy half whose last beat
    // lands AFTER the canonical half's first one — an agent still writing under the old name past the
    // rename. The canonical beat then belongs BETWEEN the two legacy ones, and no concatenation order
    // can put it there. Only the sort can.
    const woven = path.join(tmp, "interleaved"); fs.mkdirSync(woven);
    fs.writeFileSync(path.join(woven, `${ORCH_LEGACY}.jsonl`),
      JSON.stringify({ ts: "2026-01-01T00:00:00Z", step: "legacy Jan" }) + "\n" +
      JSON.stringify({ ts: "2026-03-01T00:00:00Z", step: "legacy Mar - ran past the rename" }) + "\n");
    fs.writeFileSync(path.join(woven, `${ORCH}.jsonl`),
      JSON.stringify({ ts: "2026-02-01T00:00:00Z", step: "canon Feb" }) + "\n");

    for (const a of plan([tmp], 8)) apply(a);

    const wovenOut = fs.readFileSync(path.join(woven, `${ORCH}.jsonl`), "utf8").trim().split("\n")
      .map((l) => { try { return JSON.parse(l).step; } catch { return "<unparseable>"; } });
    ok(wovenOut.join(" | ") === "legacy Jan | canon Feb | legacy Mar - ran past the rename",
      "a canonical beat BETWEEN two legacy ones is INTERLEAVED by the sort - concatenation alone cannot do this",
      wovenOut);

    const wreckedOut = fs.readFileSync(path.join(wrecked, `${ORCH}.jsonl`), "utf8").trim().split("\n");
    ok(wreckedOut.length === 4 && wreckedOut[0].includes("the legacy history") && wreckedOut[2].startsWith(NUL),
      "a wholly unparseable canonical half stays BEHIND the legacy history it followed, never above it",
      wreckedOut);

    const out = fs.readFileSync(path.join(beats, `${ORCH}.jsonl`), "utf8").trim().split("\n");

    // Total, because this fixture's whole subject is a line that will not parse: a regression must
    // arrive as a reported FAIL and exit 3, not as a stack trace out of the assertion itself.
    const stepOf = (l) => { try { return JSON.parse(l).step; } catch { return "<the truncated tail>"; } };

    ok(out.length === 5, "a damaged half loses no line in the merge", out.length);
    ok(out[out.length - 1] === TAIL,
      "the TRUNCATED TAIL is still the LAST line - safe-beat reads the damage where it happened", out[out.length - 1]);
    ok(out.slice(0, 4).map(stepOf).join(" | ")
        === "legacy first | legacy last | canon first | the last thing it was doing",
      "...and the intact beats around it are in time order, oldest first, with none of them displaced",
      out.map(stepOf));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// ---- the fixture: starts legacy, ends canonical --------------------------------------------------
// Builds one of each artifact class in a temp tree, runs the migration over it, and asserts the end
// state - including the two properties that are easiest to lose: the series is MERGED (both clocks
// survive, in time order) and the record's key is renamed IN PLACE (position, values and `updated`
// all unchanged). Then runs the scan a second time and asserts it is a no-op.
function selfTest() {
  let failed = 0, ran = 0, threw = 0;
  const ok = (cond, msg, got) => {
    ran++;
    if (cond) { console.log(`  ok   ${msg}`); return; }
    failed++; console.error(`  FAIL ${msg}` + (got === undefined ? "" : ` - got ${JSON.stringify(got)}`));
  };
  // A fixture that THROWS must still report. Assertions here read files the code under test was
  // supposed to write, so the natural shape of a regression is ENOENT inside the assertion, not a
  // false condition — and an escaping exception exits 1 with a stack trace, which this file's own
  // header documents as "something could not be migrated", not as a failed self-test. Guarding every
  // readFileSync individually is the version of this that rots; guarding the fixture is not.
  // `threw` is counted SEPARATELY from `ran`. Folding it into the assertion count invented an
  // assertion that never ran, which corrupts the very number the summary exists to make honest.
  const fixture = (label, body) => {
    try { body(); }
    catch (e) {
      threw++;
      console.error(`  FAIL ${label} THREW ${e && (e.code || e.message)} - a fixture must report, not crash`);
    }
  };
  // Declared out here, CREATED inside the try: mkdtemp itself can fail (ENOSPC, EACCES), and out
  // here that exception escaped selfTest entirely - exit 1 with a stack trace, the outcome the
  // fixture guard exists to remove - after which `finally` called rmSync(undefined) and threw again.
  let tmp;
  try {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "migrate-legacy-orch-"));
    const beats = path.join(tmp, "beats"); fs.mkdirSync(beats);
    fs.writeFileSync(path.join(beats, `${ORCH_LEGACY}.jsonl`),
      JSON.stringify({ ts: "2026-01-01T00:00:00Z", id: ORCH_LEGACY, step: "before the rename" }) + "\n");
    fs.writeFileSync(path.join(beats, `${ORCH}.jsonl`),
      JSON.stringify({ ts: "2026-02-01T00:00:00Z", id: ORCH, step: "after the rename" }) + "\n");
    fs.writeFileSync(path.join(beats, `${ORCH_LEGACY}.metrics.jsonl`),
      JSON.stringify({ ts: "2026-01-01T00:00:00Z", id: ORCH_LEGACY, context_fill: 0.7 }) + "\n");

    const repo = path.join(tmp, "repo", ".safe"); fs.mkdirSync(repo, { recursive: true });
    writeJSON(path.join(repo, "run.json"), {
      run_id: "fixture", base_branch: "run/fixture",
      [ORCH_LEGACY]: { session_label: "fixture-orchestrator", takeover_at: "2026-01-01T00:00:00Z" },
      updated: "2026-01-01T00:00:00Z",
    });
    writeJSON(path.join(tmp, "repo", MIRROR_LEGACY), {
      run_id: "fixture", [ORCH_LEGACY]: { session_label: "fixture-orchestrator" },
    });

    const first = plan([tmp], 8);
    ok(first.length === 4, "the scan finds all four legacy artifacts", first.map((a) => a.kind));
    for (const a of first) apply(a);

    const merged = fs.readFileSync(path.join(beats, `${ORCH}.jsonl`), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    ok(merged.length === 2 && merged[0].step === "before the rename" && merged[1].step === "after the rename",
      "the two halves of the clock are MERGED in time order, oldest first", merged.map((m) => m.step));
    ok(!fs.existsSync(path.join(beats, `${ORCH_LEGACY}.jsonl`)), "...and the legacy series file is gone");
    ok(fs.existsSync(path.join(beats, `${ORCH}.metrics.jsonl`)) && !fs.existsSync(path.join(beats, `${ORCH_LEGACY}.metrics.jsonl`)),
      "a metrics series migrates by the same rule");

    const rec = readJSON(path.join(repo, "run.json"));
    ok(!!rec[ORCH] && !(ORCH_LEGACY in rec), "the record carries ONE orchestrator key, the canonical one", Object.keys(rec));
    ok(rec[ORCH].session_label === "fixture-orchestrator" && rec[ORCH].takeover_at === "2026-01-01T00:00:00Z",
      "...with its values and its takeover audit untouched", rec[ORCH]);
    ok(Object.keys(rec)[2] === ORCH, "...in the slot the legacy key occupied (a rename in the diff, not a rewrite)", Object.keys(rec));
    ok(rec.updated === "2026-01-01T00:00:00Z", "...and `updated` is NOT bumped: a key was migrated, a record was not rewritten", rec.updated);

    const mir = readJSON(path.join(tmp, "repo", MIRROR_CANON));
    ok(!!mir[ORCH] && !fs.existsSync(path.join(tmp, "repo", MIRROR_LEGACY)),
      "the run mirror is re-keyed and renamed, and the legacy filename is gone");

    // A record carrying the canonical NAME with nothing under it — the half-migrated shape this tool
    // is pointed at. The legacy block holds the only real orchestrator data in the file, so it must
    // survive; the empty placeholder must not overwrite it after taking its name.
    for (const [label, empty] of [["null", null], ["an empty object", {}]]) {
      const half = path.join(tmp, `half-${label.replace(/\W+/g, "-")}`); fs.mkdirSync(half, { recursive: true });
      writeJSON(path.join(half, "run.json"), {
        run_id: "r1",
        [ORCH_LEGACY]: { session_label: "L", takeover_at: "2026-01-01T00:00:00Z" },
        [ORCH]: empty,
      });
      for (const a of plan([half], 8)) apply(a);
      const r = readJSON(path.join(half, "run.json"));
      ok(r[ORCH] && r[ORCH].session_label === "L" && r[ORCH].takeover_at === "2026-01-01T00:00:00Z",
        `a '${ORCH}: ${label}' placeholder does NOT outrank the legacy block - the session label and takeover audit survive`,
        r);
    }

    // NaN would not narrow the walk, it would REMOVE the limit, so the rejection is load-bearing.
    ok([undefined, "", "abc", "-1", "2.5"].every(badDepth) && !badDepth("8") && !badDepth("0"),
      "a --depth that is not a non-negative integer is REJECTED - NaN would silently remove the walk limit",
      { rejected: [undefined, "", "abc", "-1", "2.5"].map(badDepth), accepted8: !badDepth("8"), accepted0: !badDepth("0") });

    // The dry run must survive whatever the walk turns up. A directory where a `.jsonl` should be is
    // the cheapest way to make the probe throw EISDIR; before this was guarded, `describe` crashed the
    // whole plan, which is the one thing a look-before-you-touch mode may never do.
    // In its own tree: this half cannot be migrated at all, so it would keep reappearing in the
    // idempotence scan below — correctly, which is why it must not sit inside the tree claiming it.
    const odd = fs.mkdtempSync(path.join(os.tmpdir(), "migrate-legacy-orch-odd-"));
    try {
      fs.writeFileSync(path.join(odd, `${ORCH_LEGACY}.jsonl`), JSON.stringify({ ts: "2026-01-01T00:00:00Z", step: "x" }) + "\n");
      fs.mkdirSync(path.join(odd, `${ORCH}.jsonl`));
      let planSurvived = true, planText = "";
      try { planText = plan([odd], 8).map(describe).join("\n"); } catch { planSurvived = false; }
      ok(planSurvived && planText.includes("merge into"),
        "the DRY RUN never throws on an unreadable half - a plan that dies takes away the look-before-you-touch",
        { survived: planSurvived, plan: planText.split("\n").pop() });
    } finally {
      fs.rmSync(odd, { recursive: true, force: true });
    }

    // A path that is not there must never read as a clean tier.
    ok(missingRoots([tmp, path.join(tmp, "no-such-dir")]).join() === path.join(tmp, "no-such-dir"),
      "a <root> that does not exist is detected as an operator error, not reported as nothing to migrate",
      missingRoots([tmp, path.join(tmp, "no-such-dir")]));

    // The dry run must predict the mirror refusal instead of promising a write. In ITS OWN tree: a
    // refused mirror is deliberately left on disk, so it would keep showing up in the idempotence
    // scan below - correctly, which is exactly why it must not sit inside the tree making that claim.
    const mir2 = fs.mkdtempSync(path.join(os.tmpdir(), "migrate-legacy-orch-mirror-"));
    try {
      writeJSON(path.join(mir2, MIRROR_LEGACY), { run_id: "r1", [ORCH_LEGACY]: { session_label: "L" } });
      writeJSON(path.join(mir2, MIRROR_CANON), { run_id: "r1", [ORCH]: { session_label: "L" } });
      const mirPlan = plan([mir2], 8).map(describe).join("\n");
      let mirThrew = false;
      try { for (const a of plan([mir2], 8)) apply(a); } catch { mirThrew = true; }
      ok(mirThrew && /REFUSED/.test(mirPlan),
        "the dry run PREDICTS the mirror refusal that --apply performs, instead of promising a write",
        { applyRefused: mirThrew, plan: mirPlan.split("\n").pop() });
      ok(fs.existsSync(path.join(mir2, MIRROR_LEGACY)),
        "...and the refused legacy mirror is left on disk untouched, so nothing is lost to the refusal");
    } finally {
      fs.rmSync(mir2, { recursive: true, force: true });
    }

    ok(plan([tmp], 8).length === 0, "a second run finds nothing to do - the migration is idempotent");
  } catch (e) {
    threw++;
    console.error(`  FAIL the starts-legacy-ends-canonical fixture THREW ${e && (e.code || e.message)} - a fixture must report, not crash`);
  } finally {
    if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  }
  fixture("the truncated-tail fixture", () => truncatedTailFixture(ok));  // own temp tree: a damaged half must not perturb the clean one
  fixture("the clock-age fixture", () => clockAgeFixture(ok));            // the other half of newest-of(last ts, mtime)
  // The summary CARRIES THE COUNT, because `SELF-TEST PASS` printed identically whether nineteen
  // assertions passed or none ran at all — and "nothing ran" is the failure this file exists to
  // argue against. A fixture that asserts nothing is the same defect as a comment that promises an
  // ordering the code does not keep: it reports success it did not earn. So zero assertions is an
  // explicit FAILURE here, not a vacuous pass, and every other run says how many it actually made.
  //
  // This zero check is a BACKSTOP, not the main defence — `fixture()` above turns a thrown fixture
  // into a counted FAIL, so the realistic way to lose assertions now reports itself with a count
  // rather than falling through to here.
  if (!ran) {
    console.error("migrate-legacy-orch: 0 assertions RAN - that is a failure, not a pass");
    return 3;
  }
  // A thrown fixture is named on its own, never folded into the assertion count: those assertions did
  // not run, and pretending they did is the vacuity this summary exists to prevent.
  console.log(`migrate-legacy-orch: ${ran - failed}/${ran} PASS` + (failed ? `, ${failed} FAIL` : "") +
    (threw ? `, ${threw} FIXTURE(S) THREW` : ""));
  return failed || threw ? 3 : 0;
}

// ---- main -----------------------------------------------------------------------------------------

if (opt.selfTest) process.exit(selfTest());
if (!opt.roots.length) usage(2);

const missing = missingRoots(opt.roots);
if (missing.length) {
  console.error(`no such path: ${missing.join(", ")}`);
  console.error("Refusing to report a clean tier for a path that is not there - check the spelling.");
  process.exit(2);
}

const actions = plan(opt.roots, opt.depth);
if (!actions.length) {
  console.log(`NOTHING TO MIGRATE - no pre-rebrand orchestrator artifact under: ${opt.roots.join(", ")}`);
  process.exit(0);
}
console.log(`${actions.length} legacy artifact(s) found:`);
for (const a of actions) console.log("  " + describe(a));
if (!opt.apply) {
  console.log("\nDRY RUN - nothing was changed. Re-run with --apply to migrate.");
  process.exit(0);
}
let failures = 0;
console.log("");
for (const a of actions) {
  try { console.log(`  MIGRATED ${a.file}\n            ${apply(a)}`); }
  catch (e) { failures++; console.error(`  COULD NOT MIGRATE ${a.file}: ${e.message}`); }
}
for (const w of mtimeWarnings) console.error(`  WARNING ${w}`);
const aged = mtimeWarnings.length
  ? ` ${mtimeWarnings.length} file(s) did NOT keep the age of their sources - see the WARNING line(s) above.` : "";
console.log((failures ? `\n${failures} artifact(s) could not be migrated (above).` : "\nAll artifacts migrated.") + aged);
process.exit(failures ? 1 : 0);
