#!/usr/bin/env node
// safe-beat.mjs — append ONE beat line to the local beat tier and refresh the local beacon
// mirror. The cheap, off-git heartbeat an agent emits at every step boundary (target ≤60s while
// working). Portable: macOS + Linux + Windows (pure Node — no jq, no bash). Never touches git.
//
//   Usage:
//     node safe-beat.mjs <id> "<step>" [--phase <p>] [--cmd "<c>" --exit <N>] [--attention "<reason>"]
//     node safe-beat.mjs <id> "<step>" --ack <line-hash>     ack a local inbox-<id>.md line
//     node safe-beat.mjs <id> --check-threadmill             orchestrator-staleness probe (exit 5 = stale)
//
// Beat line (one JSON object per line, append-only):
//   {ts, id, phase, step, last_cmd, last_exit_code, progress_counter, attention}
//   plus "ack": "<line-hash>" when --ack — the durable record that an inbox line was read.
//
// ORCHESTRATOR BEAT IDENTITY (rr1 renamed it; rr5 closed the write-side alias; tz3 closed the read
// side). The orchestrator's own beat file is `threadmill.jsonl`, under one id, `threadmill`.
//
// Reading used to be the other half: `--check-threadmill` read the canonical file AND a pre-rebrand
// one, taking the newest signal across both, so a run whose history began before the rename did not
// read as suddenly dead. tz3 removed that after merging the machine's last such file into the
// canonical one (tools/migrate-legacy-orch-artifacts.mjs) — a read-both with nothing left to read is
// a shape, not a safety net. THE COST, NAMED — correctly on the second attempt (`tz8`, 2026-09-16,
// from a /code-review of the very run that wrote the first version): a session still exporting the
// pre-rebrand id writes its beats under that id like any other agent, and this bin no longer refuses
// it by name. It is not silently counted as the orchestrator either — the canonical file stays
// absent, which `--check-threadmill` reports honestly.
//
// WHAT THIS NOTE USED TO CLAIM BESIDE THAT WAS FALSE, and a cost-note that overstates the safety net
// is worse than no note: it said the git tier "still refuses that id outright, so such a session can
// write no record at all". It does not. The first correction of that sentence then UNDERSTATED it a
// second time, naming `--stage` and calling that "the whole of the residual" — so what follows is
// the RULE, and deliberately not a third list of modes. Two lists have now rotted against this one
// paragraph, for the same reason each time: a list has to be re-checked against the tier whenever a
// mode is added, and nothing makes it fail when it isn't.
//
//   `safe-write.mjs` HAS NO MEMBERSHIP GATE. `isOrchestrator` is a single-WRITER gate on the two
//   modes that own one file apiece — `--run` and `--broadcast-save` — not an identity check. Every
//   other mutating mode takes the resolved id AS GIVEN and interpolates it into `safe(<id>): …`.
//
// So the residual is EVERY ungated mutation — staging, messaging, the lock modes, the one-time
// migrate — and the only mode that turns such a session away does so INCIDENTALLY rather than by
// name: `--beacon` must read an `agents/<id>-*.json`, and none was ever written for that id. The one
// case worth spelling out is `--reply`, because it looks uniformly gated and is only half gated: its
// permission set (opener / addressee / redirected_to / the orchestrator) refuses a pre-rebrand sender
// on a TARGETED thread and grants it on a `broadcast` one, which admits any sender by design.
//
// THE COMMENT MOVED, NOT THE CODE, and the reason is the same distinction this milestone turns on.
// A by-name refusal is a PERMANENT second thing the code knows the old name for — the compat-alias
// shape the R5 split killed — unlike a one-way migration read, which converts legacy state once and
// ends it (`claude-md.mjs`, `tools/migrate-legacy-orch-artifacts.mjs`). And it could not live here
// in any case: the sentence is about the GIT tier, and this bin never touches git. The residual is
// small in blast radius and now visible — a mis-attributed `by:` on commits the record otherwise
// accepts, on whichever modes the tier happens to have. If it ever needs closing, close it where ids
// are resolved, as a membership gate in `safe-write.mjs`; not by teaching a heartbeat writer a name
// nothing else remembers.
//
// --check-threadmill: reads threadmill.jsonl in the beats dir; when its newest signal is older than
// T_threadmill_dead (SAFE_THREADMILL_DEAD_MIN, default 15m) it appends an
// `attention: "THREADMILL-STALE"` beat and exits 5 — the caller escalates (PushNotification +
// human-escalations/, see references/peasant-comms.md). The file absent means no local orchestrator
// beats on THIS machine — cross-machine orchestrator liveness is judged from .safe/run.json
// instead (exit 0).
//
// Env: SAFE_BEATS_DIR (preferred) / LEDGER_BEATS_DIR (fallback) — then the run record's own
// `local_beats_dir`, then /tmp/claude/safe/<repo>/ read-both with /tmp/claude/ledger/<repo>/;
// BEACON_FILE (default: .agent-beacon.local.json in <id>'s OWN checkout — see the mirror block below),
// AGENT_ID (fallback when <id> omitted),
// SAFE_THREADMILL_DEAD_MIN (default 15). CLAUDE_TMP_ROOT
// overrides /tmp/claude.
//
// Exit codes: 0 ok; 2 usage; 5 THREADMILL-STALE; 6 THE BEAT COULD NOT BE WRITTEN (see the block
// beside the mkdir below — a beat that cannot land says so on one line and exits non-zero, because
// a member that is told re-runs it and a member that is not told goes dark for the rest of its run).

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveBeatsDir, repoPathsForBeats, beatsRecordRoots } from "./lib/beats-dir.mjs";
import { resolveRecordLocation } from "./lib/record-location.mjs";
import { mirrorPath } from "./lib/beacon-mirror.mjs";

const BIN = path.dirname(fileURLToPath(import.meta.url));
const die = (m, code = 2) => { console.error("safe-beat: " + m); process.exit(code); };
const nowISO = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

// ---- orchestrator identity (see the ORCHESTRATOR BEAT IDENTITY note in the header) ----
const ORCH = "threadmill";
// The beat FILE an id writes to. One id, one file — so two sessions can never split the
// orchestrator's liveness clock in two.
const beatFile = (dir, beatId) => path.join(dir, beatId + ".jsonl");

// ---- the beat tier's directory: bin/lib/beats-dir.mjs, THE one derivation (decision 1603) ----
// MIGRATED, NOT COPIED. This bin used to carry the most complete of the five variants that shipped —
// env → the run's recorded `local_beats_dir` → <root>/safe/<repo> read-both with <root>/ledger/<repo>,
// requiring an ABSOLUTE recorded path and flipping the candidate order inside a linked worktree — and
// rl1 built the lib's SUPERSET out of exactly that. So this site adopts the lib's DEFAULTS and its
// behaviour is unchanged; what changed is that safe-run, safe-table and panel-metrics now agree with
// it instead of each deriving their own answer.
//
// WHY THE RECORD OUTRANKS ANYTHING DERIVED (the bug this whole derivation exists to prevent): beat
// files used to be keyed on the WRITER's cwd basename, so every worktree of one run derived a
// DIFFERENT /tmp/claude/safe/<name> and the fleet's beats scattered across half a dozen dirs — which
// is why liveness columns read "—" for agents that were working fine. `local_beats_dir` is the one
// value every copy of the record agrees on. THE INVARIANT IS ONE BEATS DIR PER RUN, NEVER ONE PER
// WORKTREE (S88 guards it): this bin, safe-run, safe-table, safe-write and panel-metrics must resolve
// the same directory from the main clone, from a Peasant worktree and from the coordination worktree.
//
// The writer honours a recorded dir even when it does not exist yet and CREATES it below; the reader
// (safe-table) requires existence, so the first beat written here is what makes every reader agree.
// `resolveBeatsDir` also reports `tier` (env | record | derived) — unused here, asserted by the
// conformance gate as proof this bin still HONOURS the record rather than silently deriving.

// ---- args: <id> ["<step>"] + flags ----
const a = process.argv.slice(2);
const pos = [];
const opt = {};
for (let i = 0; i < a.length; i++) {
  const k = a[i];
  if (k === "--phase") opt.phase = a[++i];
  else if (k === "--cmd") opt.cmd = a[++i];
  else if (k === "--exit") opt.exit = Number(a[++i]);
  else if (k === "--attention") opt.attention = a[++i];
  else if (k === "--ack") opt.ack = a[++i];
  else if (k === "--check-threadmill") opt.checkOrch = true;
  else if (k === "--report-fill") { /* no-op alias, kept for backward compat: a beat carrying an off-model fill signal reports it with no flag, and one without a signal appends nothing (see below); real values go via panel-metrics.mjs --report --fill (decision 1404) */ }
  else if (k.startsWith("--")) die("unknown arg: " + k);
  else pos.push(k);
}
const id = pos[0] || process.env.AGENT_ID;
if (!id) die('usage: safe-beat.mjs <id> "<step>" [--phase p] [--cmd c --exit N] [--attention r] [--ack hash] | <id> --check-threadmill');
// BOTH sources, before anything is written: the positional id and the AGENT_ID fallback. The only
// thing refused here is the ABSENCE of an id — whatever name arrives is written as given.
//
// This comment used to end "so this is where a member on the dead spelling finds out — in one
// second, not after its first git-tier write dies", describing the by-name refusal `tz3` removed
// three commits above its own line. Nothing here has told anyone that since. It is left recorded
// rather than silently deleted because it is the third false claim about the pre-rebrand id found in
// THIS file (see the header), and all three had the same shape: a comment that survived the check it
// described. A pre-rebrand id finds out nothing, here or later — the header says what it can still
// write.
const step = pos[1] ?? null;
if (!opt.checkOrch && step === null) die("a beat needs a step label (what are you doing right now?)");

// The two git spawns are made ONCE and handed to both consumers below — `resolveBeatsDir` would
// otherwise re-derive them, and the announcement needs the same candidate order the beat tier used.
const beatPaths = repoPathsForBeats();
const dir = resolveBeatsDir(beatPaths).dir;

// ---- name the record this beat tier belongs to, when it is a LEGACY one (read intent) ----
// THE SILENT-LEGACY CLASS (audit §4.3; backlog 20260910-0100). `safe-protocol.md` names this bin
// among the five read-intent diagnostics permitted to resolve a legacy `.ledger/` record — the
// confer superseded §7.3's blanket refusal precisely so that capability survives a repair — and the
// price of the permission is LOUDNESS: it may read a legacy record, it may not do so in silence.
// S93 carried the gap as a `loud: false` row with a written reason; this closes it.
//
// The candidate order is the BEAT TIER's own (`beatsRecordRoots`), so the record named here is the
// record the tier would have taken its directory from — not some other copy that happens to sit
// nearby. `resolveBeatsDir`'s env tier can win without consulting any record at all, and the repo is
// legacy either way, so the announcement is unconditional rather than tied to which tier answered.
//
// `declaration: false` is THE NARROWING, stated rather than inherited by omission: reading
// `field.yml safe.dir` costs a `field-config.mjs` SPAWN and this bin runs at every step boundary of
// every agent in the fleet. What the sentence needs is what is ON DISK, which the probe answers for
// three stats. A declaration cannot make a legacy record stop being legacy — it can only say which
// of two records is live, and that question belongs to the bins that serve record CONTENT
// (safe-table, panel-metrics, scr-audit), not to the beat tier.
for (const root of beatsRecordRoots(beatPaths)) {
  const r = resolveRecordLocation({ intent: "read", root, declaration: false });
  if (!r.ok) continue;                    // nothing here, or a conflict this bin does not adjudicate
  for (const w of r.warnings) console.error("safe-beat: " + w.message);
  break;                                  // the FIRST record in the tier's own candidate order
}

// ════════════════════════════════════════════════════════════════════════════════════════════
// A BEAT THAT CANNOT BE WRITTEN IS NEVER SILENT (backlog 20260910-1700).
//
// THE DEFECT. Under the default Bash sandbox a Peasant's worktree is outside the write allowlist,
// so `writeBeacon`'s `.agent-beacon.local.json.tmp` EPERM'd — an UNCAUGHT throw, raised BEFORE the
// beat line was ever appended. The member got a Node stack trace naming `node:fs`, no beat, and no
// statement of what to do; one hit and no retry left it silent for the REST of its run.
//
// WHY THAT IS WORSE THAN A MISSING BEAT. fc5 had just made commit recency the tree's SECOND
// liveness input, precisely so one stale clock cannot condemn a working member (R4 now requires two
// stale clocks before declaring death). This defect removed the FIRST clock — so a member doing a
// long non-committing stretch of reading was again indistinguishable from a corpse, and the
// redundancy fc5's fix depends on was gone. It silently defeated the context-fill report too.
//
// THREE RULES, ordered by what they protect:
//   1. THE BEAT LINE GOES FIRST. It is the liveness signal; the beacon is a LOCAL MIRROR of it.
//      Nothing about the mirror may stand between a live member and its clock — which is exactly
//      what the old ordering (writeBeacon, then appendBeat) did.
//   2. A BEACON THAT CANNOT BE WRITTEN IS A WARNING, NOT A DEATH — one line naming the path, the
//      errno and the fix, then exit 0, because the beat landed and liveness is intact.
//   3. A BEAT THAT CANNOT BE WRITTEN IS FATAL AND LOUD (exit 6). Silence is the defect.
//
// Both messages are ONE line and both name the remedy, because the reader is an agent mid-run that
// has to decide what to do next — a stack trace is not a decision.
const BEAT_UNWRITABLE = 6;
const errWhy = (e) => (e && (e.code || e.message)) || "unknown error";
function beatUnwritable(target, err) {
  console.error(`safe-beat: BEAT NOT WRITTEN — ${target}: ${errWhy(err)}. Your liveness clock is SILENT until this is fixed, `
    + "and the tree then has ONE honest clock instead of two (a long non-committing stretch reads as a corpse). "
    + "Fix it before you work: re-run this beat with the Bash sandbox disabled, or point SAFE_BEATS_DIR at a writable directory.");
  process.exit(BEAT_UNWRITABLE);
}
try { fs.mkdirSync(dir, { recursive: true }); }
catch (e) { beatUnwritable(dir, e); }

// refresh the local beacon mirror (atomic temp-file + rename) so mirror and beats never drift.
// WHOSE mirror (backlog 20260911-0915): <id>'s, in <id>'s own checkout — bin/lib/beacon-mirror.mjs, the
// resolution the fold reads by too. An in-session member's cwd resets to the session's main checkout,
// and a mirror resolved against that bare cwd rewrote the main checkout's own file while the member's
// went stale. An explicit BEACON_FILE wins; else the worktree the record names for <id> when the beat
// runs from outside it; else the cwd — unless the cwd's checkout DECLARES another member, which leaves
// BEACON null: the beat still lands, and the mirror is refused below on one line.
const mirrorAt = mirrorPath("beacon", { id, cwd: beatPaths.cwd, top: beatPaths.top, mainCloneDir: beatPaths.mainCloneDir });
const BEACON = mirrorAt.file;
function readBeacon() {
  if (!BEACON) return {};                       // refused: another member's phase/progress is not ours to carry
  try { return JSON.parse(fs.readFileSync(BEACON, "utf8")); } catch { return {}; }
}
/**
 * Atomic write (temp file + rename), and when the temp path is not writable, a SECOND attempt with
 * the temp file in the beat tier — the one directory this process has already proved it can write,
 * because it just created it and is about to append a beat there. `local_beats_dir` lives outside
 * the repo and therefore outside the worktree the sandbox fences, which is the cheapest correct fix
 * for the EPERM class: a beacon whose own directory is writable but whose `.tmp` sibling is not now
 * SUCCEEDS instead of throwing. Cross-filesystem `rename` cannot reach out of /tmp, so EXDEV falls
 * back to copy+unlink. Never throws: it returns `{ok}` and the caller decides how loud to be.
 */
function writeBeacon(obj) {
  const data = JSON.stringify(obj, null, 2);
  const attempts = [BEACON + ".tmp", path.join(dir, path.basename(BEACON) + "." + process.pid + ".tmp")];
  let last = null;
  for (const tmp of attempts) {
    try {
      fs.writeFileSync(tmp, data);
      try { fs.renameSync(tmp, BEACON); }
      catch (e) {
        if (e.code !== "EXDEV") throw e;
        fs.copyFileSync(tmp, BEACON);
        fs.unlinkSync(tmp);
      }
      return { ok: true };
    } catch (e) {
      last = e;
      try { fs.unlinkSync(tmp); } catch { /* never written, or not ours to remove */ }
    }
  }
  return { ok: false, error: last };
}
/** Returns `{ok, target, error}` — the append is never allowed to throw past its caller. */
function appendBeat(beatId, fields, prior = null) {
  const b = prior || readBeacon();
  const line = {
    // One identity per line as well as per file. There is nothing to collapse any more: the legacy
    // id on the line is the id that was asked for — one id, one file, no collapsing.
    ts: nowISO(), id: beatId,
    phase: fields.phase ?? b.phase ?? null,
    step: fields.step ?? b.step ?? null,
    last_cmd: fields.last_cmd ?? null,
    last_exit_code: fields.last_exit_code ?? null,
    progress_counter: b.progress_counter || 0,
    attention: fields.attention ?? null,
  };
  if (fields.ack) line.ack = fields.ack;
  const target = beatFile(dir, beatId);
  try { fs.appendFileSync(target, JSON.stringify(line) + "\n"); }
  catch (e) { return { ok: false, target, error: e }; }
  return { ok: true, target };
}

// ---- --check-threadmill: the peasant-side half of mutual staleness detection ----
if (opt.checkOrch) {
  // ONE file is the orchestrator's clock. This used to read a pre-rebrand file too and take the
  // newest signal across both, so a run whose history began before the rename did not read as
  // suddenly stale; tz3 merged the machine's last such file into the canonical one and removed the
  // second read. The loop below still walks a LIST, because the newest-of(last ts, mtime) rule it
  // applies is the part worth keeping intact.
  const files = [ORCH].map((n) => path.join(dir, n + ".jsonl")).filter((f) => fs.existsSync(f));
  if (!files.length) {
    console.log(`no ${ORCH}.jsonl on this machine — judge orchestrator liveness from .safe/run.json`);
    process.exit(0);
  }
  // newest of: last beat line's ts, file mtime (a truncated/garbled tail must not fake staleness)
  let newest = 0;
  for (const tf of files) {
    let lastTs = 0;
    try {
      const lines = fs.readFileSync(tf, "utf8").trim().split("\n");
      lastTs = Date.parse(JSON.parse(lines[lines.length - 1]).ts) || 0;
    } catch { /* unreadable tail — fall back to mtime */ }
    newest = Math.max(newest, lastTs, fs.statSync(tf).mtimeMs);
  }
  const ageMs = Date.now() - newest;
  // ONE env name (tz3) — see the note beside safe-write.mjs's copy of this read, which is also
  // validated, and for the OPPOSITE catastrophe. There, a NaN opens a gate that should refuse; here,
  // `ageMs <= NaN` is false, so the fresh-orchestrator branch never fires and this bin escalates a
  // permanent THREADMILL-STALE against an orchestrator that is alive and beating. One mistyped export,
  // two failures pointing in opposite directions — which is exactly why neither may guess.
  const deadRaw = process.env.SAFE_THREADMILL_DEAD_MIN;
  // `.trim()`, because `Number(" ")` is 0 — finite, non-negative, and therefore a value this guard
  // would have ACCEPTED as a deliberate "treat anything as dead" threshold. A templated export or a
  // command substitution that resolved to blank is the ordinary way that happens, and it reopens
  // exactly the hole the guard was added to close.
  const deadMin = deadRaw === undefined || deadRaw.trim() === "" ? 15 : Number(deadRaw);
  if (!Number.isFinite(deadMin) || deadMin < 0)
    die(`SAFE_THREADMILL_DEAD_MIN='${deadRaw}' is not a non-negative number of MINUTES (got ${deadMin}). ` +
        `Refusing rather than guessing: an unusable value here would declare a LIVE orchestrator stale ` +
        `on every beat. Unset it for the default of 15.`);
  if (ageMs <= deadMin * 60000) {
    console.log(`orchestrator beats fresh (${Math.round(ageMs / 1000)}s old, T_threadmill_dead ${deadMin}m)`);
    process.exit(0);
  }
  // The VERDICT is what this exit code carries, so a failed append warns and keeps the 5 rather
  // than replacing a real staleness escalation with an exit 6 about the beat tier.
  const rec = appendBeat(id, { step: step ?? "orchestrator staleness check", attention: "THREADMILL-STALE" });
  if (!rec.ok) console.error(`safe-beat: BEAT NOT WRITTEN — ${rec.target}: ${errWhy(rec.error)}. The THREADMILL-STALE verdict below stands, `
    + "but it was NOT recorded in the beat tier — re-run with the Bash sandbox disabled, or point SAFE_BEATS_DIR at a writable directory.");
  console.error(`safe-beat: THREADMILL-STALE — ${files.map((f) => path.basename(f)).join(" + ")} newest beat is ` +
    `${Math.round(ageMs / 60000)}m old (> ${deadMin}m). Escalate: PushNotification + human-escalations/ entry.`);
  process.exit(5);
}

// ---- normal beat (and inbox ack) ----
// RULE 1: the beat line goes FIRST. The mirror is computed here but WRITTEN after, so a mirror this
// process cannot write costs the member a stale `phase`/`step`/`last_exit_code` — never its clock.
const beacon = readBeacon();
beacon.step = step;
if (opt.phase !== undefined) beacon.phase = opt.phase;
if (opt.cmd !== undefined) beacon.last_cmd = opt.cmd;
if (opt.exit !== undefined) beacon.last_exit_code = opt.exit;
beacon.last_heartbeat = nowISO();

const beat = appendBeat(id, {
  step, phase: opt.phase, last_cmd: opt.cmd ?? null,
  last_exit_code: opt.exit ?? null, attention: opt.attention ?? null,
  ack: opt.ack,
}, beacon);
if (!beat.ok) beatUnwritable(beat.target, beat.error);           // rule 3

if (!BEACON) console.error(`safe-beat: BEACON NOT WRITTEN — ${mirrorAt.checkout} is ${mirrorAt.owner}'s checkout (its .agent-session.md) `
  + `and no record names a worktree for ${id}. The beat line DID land in ${dir}, so liveness is intact; nothing was written into `
  + `${mirrorAt.owner}'s mirror. Beat from ${id}'s own worktree, or point BEACON_FILE at ${id}'s mirror.`);
const mirror = BEACON ? writeBeacon(beacon) : { ok: true };      // rule 2
if (!mirror.ok) console.error(`safe-beat: BEACON NOT WRITTEN — ${path.resolve(BEACON)}: ${errWhy(mirror.error)}. `
  + `The beat line DID land in ${dir}, so liveness is intact, but the local mirror (phase/step/exit code, folded into the `
  + "record by 'safe-write.mjs --beacon') is now stale. Re-run this beat with the Bash sandbox disabled, or point "
  + "BEACON_FILE at a writable path.");

// ---- the off-model context-fill report (decision 1404; contract: references/peasant-comms.md) ----
//
// THE CONTRACT, in one sentence: every beat that HAS an off-model fill signal appends a point to
// `<beats_dir>/<id>.metrics.jsonl`; a beat with no signal appends nothing. No flag, no model tokens,
// non-fatal — the heartbeat still exits 0 if this spawn fails or panel-metrics.mjs is missing.
// (`--report-fill` is a no-op alias, kept for backward compat: this was opt-in behind that flag,
// which Peasants never passed, so the series stayed [].)
//
// WHY THE GATE IS THE TRUTH AND "EVERY BEAT GROWS THE SERIES" IS NOT (backlog 20260812-0200 — the
// gate landed with three contract statements, here and in SKILL.md and peasant-comms.md, still
// promising the ungated behaviour; this is the reconciliation, and the gate is what survives).
// Without a signal panel-metrics writes `{context_fill: 0, estimated: true}` — and decision 1404
// says an estimated zero is UNKNOWN, which is now enforced at every consumer: `contextFillOf`
// returns null for it, `latestFill` skips it, `normalizeSeries` refuses to plot it. So a series made
// only of no-signal points renders EXACTLY like an empty series. Appending them bought no
// information at all, and it cost a full Node startup per beat per agent (~14k/day at fleet size)
// plus an unpruned file that grows forever. A point you cannot read is not a data point; "unknown"
// is the ABSENCE of a point, not a zero-valued one.
//
// What the operator loses by not appending: nothing the panel can render. What is NOT affected: an
// agent holding a real measurement still reports it directly — `panel-metrics.mjs --report --id
// <id> --fill <0..1>` at fold boundaries and immediately on crossing ~75%/~95% (tier 2 of the
// contract). That is the whole alerting surface, and it was never this spawn's job.
//
// SAFE_BEATS_DIR is passed EXPLICITLY, not inherited: panel-metrics.mjs resolves its own beats dir
// from `basename(git rev-parse --show-toplevel)` — the cwd-keyed derivation that fragmented this
// tier in the first place — so a metrics series written from a Peasant worktree would land in a
// different directory than the beat line we just appended, and the panel would read a live agent's
// fill meter as empty. The parent has already done the resolution; the child is told the answer.
// BEACON_FILE likewise: the report merges into the mirror, and the child would otherwise re-derive it
// from the cwd — the main checkout's file again (backlog 20260911-0915). A refused mirror (BEACON null)
// is refused to the report too: it merges into the same file.
const hasFillSignal = process.env.CONTEXT_FILL
  || (process.env.CONTEXT_TOKENS_USED && process.env.CONTEXT_WINDOW);
if (hasFillSignal && BEACON) {
  try {
    spawnSync(process.execPath,
      [path.join(BIN, "panel-metrics.mjs"), "--report", "--id", id],
      { stdio: "ignore", env: { ...process.env, SAFE_BEATS_DIR: dir, BEACON_FILE: BEACON } });
  } catch { /* non-fatal */ }
}
