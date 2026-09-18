// Orchestrator watcher (written for run clear-the-shelf): emits ONE stdout line per transition only.
// Silence = nothing changed. Every line it can print, and what each one is claiming:
//
//   STATUS       the git-tier `status` field changed
//   ATTENTION    a beat raised a flag (once per distinct flag, from a beat that actually parsed)
//   STALE        BOTH liveness clocks were READ and both are past T_liveness — the only verdict
//   FRESH        a STALE is withdrawn because the member itself beat again
//   COMMITTING   a STALE is withdrawn because the BRANCH moved — which may be someone else's commit
//   NO-CLOCK     a clock could not be read, so no verdict is possible; never a death verdict
//   THREAD       a new thread addressed to threadmill/broadcast/user
//   ESCALATION   a new human-escalation
//   WATCHER-ERROR  this tick could not read the record at all (the one line tick 1 may print)
//
//   usage: node tools/fleet-watch.mjs        # first tick seeds state and is silent by design;
//                                            # ticks every 60s and runs until you stop it
//
// "Silent by design" is true of EVERY transition class, not only STATUS. A tick collects its lines
// and flushes them in ONE gated place, so starting the watcher mid-run seeds state instead of
// replaying it: an attention flag raised an hour ago and a member that was already past both clocks
// are not transitions, and printing them as if they had just happened is how a watcher trains its
// reader to skim. The single exception is WATCHER-ERROR — not a transition but a report that this
// tick could not read the record at all, so it fires whenever it happens.
//
// NOT PORTABLE: REPO, BEATS and SAFE below are this machine's absolute paths. They are DEFAULTS, each
// overridable by the matching FLEET_WATCH_* environment variable, so the watcher can be aimed at a
// throwaway record and a throwaway repo and its output WATCHED rather than reasoned about — which is
// how every claim in the comments below was settled. No such fixture SHIPS here: `tools/` is
// deliberately not installed with the skill (README → `tools/`), nothing in this tree registers a
// harness for it, and the aggregate runner has no entry for one. The overrides are the hook; the
// fixture fleet is the operator's to stand up. Read-only — it never writes to the record.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const REPO = process.env.FLEET_WATCH_REPO || "/Users/m/projects/threadmill";
const BEATS = process.env.FLEET_WATCH_BEATS || "/tmp/claude/safe/threadmill";
const SAFE = process.env.FLEET_WATCH_SAFE || "/Users/m/projects/threadmill-worktrees/_safe/.safe";
// field.yml → multi_agent.timeouts.T_liveness. NOT CALIBRATED against how often members actually
// commit, and on this run the two collide: the lanes commit every ten to eleven minutes against a
// ten-minute threshold, so a healthy member's commit clock crosses in BOTH directions nearly every
// cycle. Every crossing is a real transition, so no amount of transition-filtering quiets it — the
// number itself is sitting on the workload's cadence. Hysteresis (a longer threshold to leave
// staleness than to enter it) or a minimum dwell would fix it, and both mean choosing a number,
// which is the operator's call and not this file's. Recorded here so the next reader knows the
// constant was never measured against the fleet it judges.
const T_LIVENESS_MS = 10 * 60 * 1000;

// Members that are not a liveness question at all, and so are never judged stale.
//
// TERMINAL is finished: there is nothing left for it to beat for.
//
// A PARK is defined by WHO the clock is on, never by the word `blocked` alone. `waiting_for_human`
// is always R2 — answered by the user, never by a nudge or a restart. Bare `blocked` is not: it is
// equally B1/B2, waiting on another agent or on a lock, and that member must stay judged, because
// "the counterparty is presumed dead" is exactly the input R7 waits for. Excluding every `blocked`
// member would hide the death the rest of the tree is built to notice — and it would contradict
// safe-table.mjs, which liveness-judges a blocked row and paints it GREEN + [!]. So `blocked` parks
// only when `blocked_on` names a human. The typed form is authoritative (`{type:"human"}`,
// safe-protocol.md); records in the field also carry it as free text — "operator — paused cleanly
// after the live boot; awaiting the go"), so that spelling is honoured too — but ANCHORED, because
// an unanchored search of free prose is not a test of who the clock is on, it is a word hunt. A
// member "waiting on tz3 to land the user-facing doc", or "blocked on m2: user story 4 is not
// merged", or "waiting on the human-readable report from tz9" would all have parked on a passing
// noun, and a parked member is never STALE and never NO-CLOCK — its death would be invisible, which
// is the precise failure the paragraph above says must not happen. The human has to be the SUBJECT
// of the sentence, as it is in every record written so far.
//
// `status` is read here ONLY to decide whether a verdict is owed at all. It is the orchestrator's
// last declaration of intent, not the member's own report, and in some dispatch modes no live member
// ever updates it. Declaring a member ALIVE off it would be exactly the guess this file refuses;
// declining to judge one a human deliberately parked is not.
const TERMINAL = new Set(["done", "merged", "abandoned"]);
const parkedOnAHuman = (a) => {
  if (a.status === "waiting_for_human") return true;
  if (a.status !== "blocked" || !a.blocked_on) return false;
  return typeof a.blocked_on === "object"
    ? a.blocked_on.type === "human"
    // Anchoring alone was not enough: it only helps when the noun is NOT first, and "user story 4 is
    // not merged" and "operator-facing docs from tz3" both lead with one. The human must be the whole
    // subject — the noun and then a separator, which is the shape every record actually written uses
    // ("operator — paused cleanly after the live boot", "operator (Marek) — awaiting the go", "the
    // human, awaiting a decision").
    //
    // This does not read English and does not try to. A free-text block phrased some other way — "human
    // decision on the naming" — is NOT parked, and that is the direction to fail in: an unrecognised
    // block leaves the member judged, which costs at worst a STALE line about someone deliberately
    // stopped. Parking it wrongly would make a real death invisible instead, and this watcher takes no
    // action on a verdict, so noise is the cheap error and silence is the expensive one. The typed
    // `{type:"human"}` form and `status: waiting_for_human` are the contract; this is a courtesy for
    // the prose the record actually carries.
    : /^\s*(the\s+)?(operator|human|user)\s*([:,(]|\s[—–-]\s|$)/i.test(String(a.blocked_on));
};

// ── the two clocks ──────────────────────────────────────────────────────────────────────────────
// R4 (peasant-comms): a member is never called stale on the beat alone — the branch commit clock is
// the second input. A stale beat over a fresh commit is an under-beating member, not a corpse.
//
// The conjunct itself was never the defect: `beat_age > T AND commit_age > T` was right from the
// first line of this file, and it stays exactly as it was. What was wrong is that either INPUT could
// be fabricated. So a clock here is an OBSERVATION, not a bare number, and it has THREE states — the
// third is the one that was missing. A beat file that does not exist used to be read as an age of
// `Infinity`, the largest staleness expressible, so the ABSENCE of evidence scored as the STRONGEST
// evidence of death and printed as the tell-tale `Infinity min ago`. `unknown` now satisfies neither
// half of the conjunct: a clock nobody could read cannot convict. Every number in an emitted line is
// a measurement that was actually taken, and where there is no measurement the watcher refuses
// rather than guesses.
const noClock = (text) => ({ state: "unknown", age: null, text });
const clockAt = (ms, label) => {
  const age = Date.now() - ms;
  // A stamp in the FUTURE is not an observation of the past, and reading it as one is the quietest
  // failure this file has. `age > T_LIVENESS_MS` is false for a negative age, so such a clock reads
  // FRESH forever: R4's conjunct becomes unsatisfiable, so the member can never be STALE, and because
  // both clocks were technically "read" it can never be NO-CLOCK either — a permanent, silent blind
  // spot, which is the expensive direction by this file's own standard. It would also print
  // `last commit -47 min ago`, the same fabricated reading the NaN guards were added for. Two live
  // paths reach it: `%ct` is a RECORDED committer date, so a peer machine with a skewed clock lands
  // commits in the future, and an NTP step backwards does the same to a locally written beat. One
  // second of tolerance for ordinary jitter; past that the clock is refused like any other unreadable
  // one, which is loud.
  if (age < -1000) return noClock(`${label} is stamped ${Math.round(-age / 60000)} min in the FUTURE — clock skew`);
  return { state: age > T_LIVENESS_MS ? "stale" : "fresh", age, text: `${label} ${Math.round(Math.max(age, 0) / 60000)} min ago` };
};

// "Has never reported" is a distinct state from "reported long ago", and the difference is the whole
// point: only one of them is a reading. A member with no beat file has NO beat clock — not an old
// one. The dispatch stamp does not substitute for it. That stamp is a FLOOR ("say nothing yet, it
// only just launched"), never a reading: minutes since launch measure how long the silence has run,
// not whether the member is silent RATHER THAN absent, and spending them as if they were beat age is
// the same guess as `Infinity`, just with a plausible-looking number on it. So a never-beaten member
// is reported as NO-CLOCK — it has never reported — and is never convicted of staleness.
//
// This is not a rare shape. A fleet dispatched as plain background subagents never runs
// safe-beat.mjs at all, so for every one of its members "has never reported" is the permanent,
// normal state, and a watcher that guesses an age here guesses one about live work, forever.
//
// The floor is also the reason FRESH cannot lie any more. `waves.launched` is the ORCHESTRATOR's
// record, not the member's: when the orchestrator rewrote those stamps in a run.json fold, a
// dispatch-baselined age dropped back under T_liveness and the watcher announced `FRESH tz8:
// beating again` about an agent that had never beaten once. A record write is not a heartbeat. With
// the stamp demoted to a floor, a member that has never reported can never enter STALE, so it can
// never be announced as leaving it either.
const beatClock = (beat, dispatchedAt) => {
  const beatMs = beat && beat.ts ? Date.parse(beat.ts) : NaN;
  if (Number.isFinite(beatMs)) return clockAt(beatMs, beat.torn ? "beat file last written" : "last beat");
  const dispMs = dispatchedAt ? Date.parse(dispatchedAt) : NaN;
  if (!Number.isFinite(dispMs)) return noClock(launchedKnown
    ? "has never reported a beat, and run.json records no dispatch stamp for it"
    : "has never reported a beat, and run.json could not be read for a dispatch stamp");
  const since = Date.now() - dispMs;
  if (since < -1000)     // …and it must not be printed as a negative age either
    return noClock(`has never reported a beat, and its dispatch stamp is ${Math.round(-since / 60000)} min in the FUTURE — clock skew`);
  return noClock(`has never reported a beat (dispatched ${Math.round(since / 60000)} min ago)`);
};

// The launch floor belongs to the MEMBER, not to one of its clocks. Hanging it on the beat clock
// covered only half the newborn: a member dispatched seconds ago has not created its worktree or
// branch yet either, so the COMMIT clock came back unknown with no grace at all, and the very first
// thing the watcher said about it was that no verdict was possible — printing, in one line, the
// contradiction of the rule the floor exists to enforce. Neither absence is worth a word while the
// member is still being born.
// A stamp in the FUTURE is not evidence of a recent birth, and `Date.now() - dispMs <= T_LIVENESS_MS`
// is true for every one of them. A skewed or NTP-stepped stamp would hold the member newborn for the
// skew PLUS ten minutes, and a newborn is neither judged nor refused about — so the watcher would say
// nothing at all about it for as long as that lasted. The same silent blind spot clockAt refuses, via
// the one clock input that was left unguarded.
const withinLaunchGrace = (dispatchedAt) => {
  const dispMs = dispatchedAt ? Date.parse(dispatchedAt) : NaN;
  if (!Number.isFinite(dispMs)) return false;
  const since = Date.now() - dispMs;
  return since >= -1000 && since <= T_LIVENESS_MS;
};

// R4's second input. A branch whose ref cannot be read has no commit clock either — an anomaly that
// earns a line of its own (a destroyed worktree or branch is peasant-comms.md D6), rather than a
// silent Infinity folded into a death verdict. git's own complaint is dropped: this watcher owns
// stdout, and a missing ref is a state it reports, not an error to relay.
const commitClock = (branch) => {
  if (!branch) return noClock("no branch recorded on the agent");
  let stamp = "";
  try {
    // The timeout is not decoration: this watcher is single-threaded and every member is serialized
    // behind this call, so one `git log` blocked on a ref or index lock — routine while the
    // orchestrator is rebasing and cherry-picking onto peasant branches during collection — would
    // freeze the whole fleet's monitoring silently. The catch below covers a non-zero exit; only this
    // covers a hang, and a hang reads as what it is: a clock that could not be read.
    stamp = execFileSync("git", ["-C", REPO, "log", "-1", "--format=%ct", branch],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000 }).trim();
  } catch { return noClock(`branch ${branch} unreadable`); }
  // Unguarded, a non-numeric stamp makes `age` NaN; `NaN > T_LIVENESS_MS` is false, so the clock
  // would read FRESH and print `last commit NaN min ago` — a fabricated liveness reading in the one
  // file whose whole claim is that it prints only measurements it took.
  const secs = Number(stamp);
  if (!stamp || !Number.isFinite(secs)) return noClock(`branch ${branch} has no readable commit stamp`);
  return clockAt(secs * 1000, "last commit");
};

const state = new Map();           // id -> {status, attention, stale, unclocked}
const seenThreads = new Set();
const seenEsc = new Set();
let first = true;
let dirError = null;               // last agents-dir read error, so it is reported once, not per tick
const badAgentFiles = new Set();   // agent files that would not parse, likewise
const threadTries = new Map();     // thread files seen but not yet decidable, and how many ticks ago
let lastLaunched = null;           // the newest waves.launched that was actually read
let launchedKnown = false;         // …and whether run.json has EVER been read, which changes what
                                   // beatClock may claim about a missing stamp
let runError = null;               // last run.json read error, reported once rather than every tick
const unreadAtStart = new Set();   // …and of those, the ones already present on the watcher's FIRST
                                   // tick: they belong to the baseline, not to the stream of events
let tickNo = 0;                    // …but only for a few ticks — see where this is cleared

// A beat file that EXISTS is proof the member has reported, whatever shape its tail is in — and a
// torn or half-written last line is a real, expected shape in these files (backlog 20260916-1903).
// Parsing only the final line and returning null on any failure made the watcher state that a member
// had NEVER reported about one whose beats it had read a tick earlier.
//
// So it scans back for the newest line that parses, and takes the NEWER of that line's stamp and the
// file's mtime — which is what safe-beat.mjs does (`newest = Math.max(newest, lastTs, mtimeMs)`), and
// taking mtime only as a last resort is strictly weaker than the rule it cites. The gap is not
// theoretical: the tail being written RIGHT NOW is the documented shape, so a file appended five
// seconds ago whose newest parseable line is eleven minutes old would have been read as an
// eleven-minute-old beat clock, and over a stale commit clock that is a STALE verdict against a
// member that is beating as you read it — the exact false verdict this file exists to remove.
//
// It also reads PAST the tail, for one thing only: a raised hand. safe-beat.mjs writes `attention` on
// every beat — `opt.attention ?? null` — so a raised hand lives on exactly one line, and the member's
// next ordinary beat buries it. A working member emits several between two sixty-second ticks, so
// reading the newest line alone loses the flag outright whenever the member keeps working after
// raising it. That is the normal case, and the one the loss costs most: a member waiting on an answer
// nobody was ever told it needed. The scan is bounded by what this watcher has already accounted for
// — only lines NEWER than the last tail it processed — so a flag already seen and acted on is not
// resurrected, while one raised and buried between two ticks is still caught.
const lastBeat = (id, sinceMs) => {
  const file = path.join(BEATS, `${id}.jsonl`);
  let text, mtimeMs;
  try { text = fs.readFileSync(file, "utf8"); mtimeMs = fs.statSync(file).mtimeMs; } catch { return null; }
  const lines = text.split("\n");
  let tail = null, lineMs = null;
  const hands = [];                        // newest-first; deduped and reversed by the caller
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].trim()) continue;
    try {
      const line = JSON.parse(lines[i]);
      if (!line || !line.ts) continue;
      const parsed = Date.parse(line.ts);
      // The hand-scan only makes sense as a CATCH-UP: lines newer than the last one this watcher
      // accounted for. With no cutoff there is nothing to catch up on, and scanning the whole file
      // would surface a flag raised an hour ago and long since answered as if it were new.
      // A line whose `ts` is not a time has no POSITION in time, so it cannot be placed relative to
      // the cutoff — and treating it as unconditionally newer made it immortal: `lineMs` only ever
      // advances to a line that parsed, so the cutoff could never pass it, and the same hand was
      // re-collected on every tick for the life of the run. The consecutive dedupe then oscillated
      // against it — reported, cleared, reported — turning one garbled line into an ATTENTION
      // metronome every other tick. It is stepped over for the hand hunt exactly as it already is for
      // the tail, and a garbled line in the middle must not end the scan either.
      const timed = Number.isFinite(parsed);
      const newer = sinceMs != null && timed && parsed > sinceMs;
      // EVERY hand in the interval, not just the newest. A member can raise "blocked on cs3 for the
      // schema" and then, twenty seconds later, "disk full"; reporting only the second loses the
      // first for good, because the next tick's cutoff has already moved past it. They are collected
      // newest-first here and reported oldest-first, so the operator reads them in the order they
      // were raised. The step of each is the step it was raised ON.
      if (newer && line.attention != null) hands.push({ at: String(line.attention), step: line.step ?? null });
      if (tail != null) { if (timed && !newer) break; continue; }   // tail fixed; only hunting hands
      // The tolerance keeps the COMMON path honest. safe-beat.mjs appends a line stamped now and the
      // write lands a millisecond later, so a bare `mtime > ts` is true of every healthy beat ever
      // written, and every one of them would be labelled as recovered-from-a-torn-file. One second is
      // far below the ten-minute threshold this clock is judged against and far above that jitter.
      // A `ts` that is present but is not a TIME is no ts at all, and must be stepped over exactly
      // like a missing one. Returning such a line handed beatClock a NaN, which fell through to the
      // dispatch branch and announced "has never reported a beat" about a file written seconds ago —
      // the one claim the paragraph above says must never be made about a file that exists — while
      // discarding both the older good line below it and the perfectly usable mtime.
      if (!timed) continue;
      lineMs = parsed;                     // the LINE's own stamp, whatever the clock ends up being
      tail = mtimeMs - parsed > 1000
        ? { ...line, ts: new Date(mtimeMs).toISOString(), torn: true }         // written since that line
        : line;
    } catch { /* torn line; keep looking back */ }
  }
  // `lineMs` is returned separately from `ts` because on a torn tail `ts` IS the mtime, and using the
  // mtime as the next tick's cutoff excludes every line stamped at or before it — which is precisely
  // the line that was being written at that instant. The hand raised in the half-written line would
  // then be skipped on the one tick that could have caught it, and buried by the next ordinary beat:
  // the scan failing in exactly the case it was added for.
  if (tail != null) return { ...tail, hands, lineMs };
  // NOTHING parsed — the only case where the file's fields are genuinely unavailable. `torn` says the
  // TIMESTAMP came from the file rather than a line; `unparsed` says there was no line at all. They
  // are different facts and the caller needs the second one, not the first: a beat that DID parse
  // still carries its `attention` even when the file has been appended to since.
  return { ts: new Date(mtimeMs).toISOString(), torn: true, unparsed: true };
};
const emit = (s) => process.stdout.write(`${new Date().toISOString().slice(11, 19)}Z ${s}\n`);

function tick() {
  const out = [];                  // this tick's transitions; flushed in ONE gated place below
  // The baseline is a MOMENT, not a standing exemption. `unreadAtStart` was populated on tick 1 and
  // never emptied, so a file that stayed corrupt for twenty minutes was still treated as "part of
  // what was already true" when it finally parsed — seeded silently with its verdict latched and
  // `announcedStale` false, which makes STALE and COMMITTING unsayable about that member for the rest
  // of the run. One WATCHER-ERROR line and then silence forever, about a member that may have died at
  // minute five. The argument only ever covered a file that recovers within a tick or two, so that is
  // now all it covers.
  tickNo++;
  if (tickNo > 3) unreadAtStart.clear();
  // One unreadable agent file must not blind the tick. These are read while the _safe worktree is
  // being checked out and merged under the write-lock, so catching a half-written one is routine —
  // and a single `try` around the whole read meant that one such file skipped EVERY member and the
  // threads and escalations scan with them, then printed the identical error every sixty seconds for
  // as long as it lasted. The directory failing is different: there is nothing to judge at all, so
  // that still returns, and it is deduped so a missing record does not become a metronome.
  let files = [];
  try { files = fs.readdirSync(path.join(SAFE, "agents")).filter((f) => f.endsWith(".json")); }
  catch (e) {
    if (dirError !== e.message) emit(`WATCHER-ERROR reading agents: ${e.message}`);
    dirError = e.message; return;
  }
  dirError = null;
  const agents = [];
  const recovered = new Set();     // ids whose file was unreadable last tick and parses now
  for (const f of files) {
    try {
      const ag = JSON.parse(fs.readFileSync(path.join(SAFE, "agents", f), "utf8"));
      // `JSON.parse` succeeding is not the same as the file being an agent. A file holding `null`
      // would throw on `a.status` further down — inside the setInterval callback, so the process
      // dies on an uncaught exception, and a watcher that has EXITED is indistinguishable from one
      // with nothing to report under this file's own silence contract. `{}` is the quieter variant:
      // an undefined id keys a phantom member and reads `undefined.jsonl`. Both are the same
      // unreadable-file case and get the same loud, deduped line.
      if (!ag || typeof ag !== "object" || !ag.id) throw new Error("not an agent object (no id)");
      badAgentFiles.delete(f);
      if (unreadAtStart.delete(f)) recovered.add(ag.id);
      agents.push(ag);
    }
    catch (e) {
      // Once per file per episode: a transient half-write recovers next tick and says nothing more;
      // a permanently broken file is named once, because a member nobody can read is a member nobody
      // is judging, and silence there is the same lie this whole file is about.
      if (!badAgentFiles.has(f)) { emit(`WATCHER-ERROR unreadable agent file ${f}: ${e.message}`); badAgentFiles.add(f); }
      if (first) unreadAtStart.add(f);
    }
  }
  // The one read whose failure used to be silent, and it is fleet-wide. `git checkout` truncates in
  // place rather than tmp-and-rename, so a torn or momentarily absent run.json is routine while the
  // _safe worktree is merged under the write-lock — and dropping `launched` to `{}` takes the launch
  // floor away from every member at once, then says "run.json records no dispatch stamp for it",
  // which is a statement about run.json that is false: the stamp is there, the file could not be
  // read. So the last map that WAS read is carried forward — the stamps do not change often, and a
  // stale stamp is a far better answer than no stamp — and the failure names itself, once.
  let launched = lastLaunched || {};
  try {
    const waves = JSON.parse(fs.readFileSync(path.join(SAFE, "run.json"), "utf8")).waves;
    launched = (waves && typeof waves.launched === "object" && waves.launched && !Array.isArray(waves.launched))
      ? waves.launched : {};
    lastLaunched = launched; launchedKnown = true; runError = null;
  } catch (e) {
    if (runError !== e.message) emit(`WATCHER-ERROR reading run.json: ${e.message}`);
    runError = e.message;
  }
  for (const a of agents) {
    // `idle` is the SEED status, so skipping it is right — but only while nothing else says the
    // member ran. Dispatch writes the agent file and run.json separately (and in some modes no live
    // member updates `status` at all), so a member with a stamp in `waves.launched` and a lagging
    // `idle` file was skipped entirely and forever: no STATUS, no STALE, no NO-CLOCK, invisible. The
    // launch record outranks the seed.
    if (a.status === "idle" && !launched[a.id]) continue;  // not dispatched, and nothing says it was
    // Seeding is PER MEMBER, because `first` is one bit for the whole watcher and a member can come
    // into view on any tick. An agent file that failed to parse — routine while the record is merged
    // under the write-lock, and the case the per-file catch exists for — is skipped, so no state is
    // written; when it parses a tick later, `first` is already false and everything about the member
    // was published as a transition. One already past both clocks had its STALE announced as if it
    // had just crossed, which is the replay the header promises the first tick will not print, and
    // `announcedStale` was set off it, making the phantom eligible for a retraction too.
    //
    // The distinction is whether the member belongs to the BASELINE. A file that was already there on
    // the watcher's first tick — merely unreadable at that moment — is part of the state the first
    // tick exists to seed, and its first successful read is a baseline, not news. A file that arrives
    // later did not exist before, and if it arrives already past both clocks that is a real thing to
    // say: the STALE is a replay of nothing.
    //
    // Keying this on `badAgentFiles` alone was wrong in the dangerous direction. Any file caught
    // mid-write lands there, including one whose very FIRST appearance was a partial write — routine
    // while _safe is checked out under the write-lock — and such a member was then seeded silently
    // with its latch already set, so `stale && !prev.stale` was false forever and no STALE and no
    // COMMITTING could ever be emitted about it again. A permanent blind spot, bought to suppress one
    // phantom. `unreadAtStart` is narrowed to files unreadable on the FIRST tick, which is exactly
    // the set the baseline argument covers. `STATUS <id>: ? -> <status>` prints either way: the `?`
    // is honest about there being no prior state.
    const firstSight = !state.has(a.id);
    const seeding = firstSight && recovered.has(a.id);
    const prev = state.get(a.id) || {};
    const b = lastBeat(a.id, prev.lineMs ?? null);
    const beat = beatClock(b, launched[a.id]);
    const commit = commitClock(a.branch);
    const judged = !TERMINAL.has(a.status) && !parkedOnAHuman(a);
    // R4's conjunct, unchanged: BOTH clocks past T_liveness. What is new is that both must have
    // been READ to get there. This is the only path to the word "stale" in this program.
    // The floor applies to EVERY verdict, not just the refusal. Moving it off the beat clock and on
    // to the member left `stale` reading the raw clocks, and the base version's
    // `max(beat, dispatch)` baseline had been the only thing stopping this: a Peasant re-dispatched
    // by /threadmill-resume keeps its old beat file and its old branch tip, so both clocks are
    // already stale the instant `waves.launched` is rewritten, and the watcher convicted it of death
    // one second after it was born. That is the exact false verdict this lane exists to remove.
    // The floor is anchored to the FIRST stamp seen for this member, not to whatever `waves.launched`
    // currently says. The orchestrator rewrites those stamps in a run.json fold — this file already
    // records that a record write is not a heartbeat, and applied the rule to FRESH but not here — so
    // keying the floor on the live value made every member newborn after every fold. `newborn` gates
    // both the verdict and the refusal, so the whole fleet was unjudgeable for TEN REAL MINUTES after
    // each fold, and a member that died inside that window was silent until the grace ran out. The
    // comment that called it "one tick" was wrong by a factor of ten.
    //
    // Only a changed `epoch` re-anchors it: that is the protocol's own re-dispatch marker, written by
    // the thing that actually re-births a member, rather than a timestamp anybody may rewrite.
    // It FREEZES on the third sight, not the first. Dispatch writes the agent file and run.json
    // separately, so a member first met inside that window is anchored to the stamp of its PREVIOUS
    // life; freezing there would convict a member re-dispatched one tick earlier. Two sights is long
    // enough for the second write to land and far shorter than anything the floor measures.
    const epoch = a.epoch ?? null;
    const seenCount = (prev.seenCount ?? 0) + 1;
    const floorStamp = (seenCount <= 2 || epoch !== prev.epoch)
      ? (launched[a.id] ?? null) : prev.floorStamp;
    const newborn = withinLaunchGrace(floorStamp);
    // A death verdict takes the same second look the refusal already takes, and for the same reason.
    // The floor depends entirely on `launched[a.id]`, dispatch writes the agent file and run.json as
    // two separate writes, and a torn run.json drops every stamp at once — so a single tick can show
    // a member that was re-born a second ago with two old clocks and no launch record, which is
    // exactly the shape `/threadmill-resume` creates (old beat file, old branch tip, fresh stamp).
    // NO-CLOCK was debounced against precisely this window and the verdict was not, which is backwards:
    // of the two, the verdict is the one that costs something to get wrong. Two consecutive ticks of
    // the conjunct, or nothing.
    const staleNow = judged && !newborn && beat.state === "stale" && commit.state === "stale";
    // …but a BASELINE tick takes the verdict immediately. The first tick, and the tick a member is
    // first read on, exist to establish what is already true and print nothing; making them wait a
    // tick for confirmation does not suppress the verdict, it postpones it to a tick that DOES print
    // — turning the replay both suppressions were built to prevent into a published STALE one minute
    // later. The debounce is for transitions. Baselines are not transitions.
    // The second look is owed by a member the watcher has only JUST met, because that is the whole
    // window the debounce was for: dispatch writes the agent file and run.json separately, so a
    // just-re-dispatched member can appear with two old clocks before its new stamp lands. A member
    // already being tracked has no such excuse, and making IT wait was a real loss — one whose branch
    // tip refreshes every ten or eleven minutes against a ten-minute threshold is commit-stale for
    // only half a minute per cycle, never two consecutive ticks, so it would never have been
    // convicted at all. That is this file's own cadence collision turned from noise into silence,
    // which is the trade in the wrong direction.
    const baseline = first || seeding;
    const stale = staleNow && (baseline || !firstSight);
    const unclocked = judged && !newborn && [beat, commit].some((c) => c.state === "unknown");
    // The EPISODE is "this member has a clock nobody can read", and it ends when both clocks are read
    // again — not when something merely suppresses the reporting of it. Clearing the memory whenever
    // `unclocked` went false wiped it on any tick where the member was newborn or beating, and the
    // orchestrator rewriting `waves.launched` in a run.json fold makes the WHOLE fleet newborn for one
    // tick: one fold and every already-spoken shape was eligible to be said again, for every member.
    // The metronome the once-per-episode rule exists to stop, re-entered through the side door.
    const hasUnknownClock = beat.state === "unknown" || commit.state === "unknown";
    // Attention latches on a beat that was actually PARSED — which is not the same as an untorn one.
    // safe-beat.mjs writes the flag on exactly one line, so a raised hand exists in one place; when
    // the timestamp came from the file's mtime but a LINE was still read, that line's flag is in hand
    // and dropping it loses the hand for good, silently, on the tick that mattered. Only a file with
    // no parseable line at all (or no file) carries nothing — and there the previous value is held,
    // because writing that absence into state made an unchanged, still-raised flag re-emit on the
    // next good read: a second alarm for one raised hand.
    // A hand found anywhere newer than the last tail we processed counts, whether or not it is still
    // on the newest line. Falling back to the tail's own flag keeps the first read of a file honest;
    // an unparseable file carries nothing and holds the previous value, since writing that absence
    // into state made an unchanged, still-raised flag re-emit on the next good read.
    // A hand found among the lines this watcher has not yet accounted for is the answer when there is
    // one. Otherwise a READABLE file has told us what it knows — the member beat without raising
    // anything — and the flag clears, so that the same text raised again later is reported again. It
    // has to: an answered question re-asked is a new question, and holding the old value forever
    // would swallow the second ask silently, which is the failure class this file exists to remove.
    // Only a file with nothing parseable in it, or no file at all, holds the previous value, because
    // there the watcher has learned nothing and writing that absence into state would re-raise an
    // unchanged flag on the next good read.
    const readable = b != null && !b.unparsed;
    // Oldest-first, deduped: several distinct hands can be raised inside one tick interval and each
    // is its own question. `att` keeps the newest for the state comparison.
    // Deduped CONSECUTIVELY, not globally, and walked from the flag that was standing. A member that
    // repeats one flag across several beats in the interval still gets one line; a member that raises
    // A, then B, then A again has genuinely asked three times about two things, and the second A is a
    // re-ask that a global dedupe against a single previous value would have swallowed — against the
    // rule that an answered question asked again is a new question.
    const hands = [];
    let standing = prev.attention ?? null;
    for (const h of (b && b.hands ? [...b.hands].reverse() : [])) {
      if (h.at === standing) continue;
      hands.push(h);
      standing = h.at;
    }
    const att = hands.length ? standing
      : readable ? (b.attention ? String(b.attention) : null) : (prev.attention ?? null);
    if (prev.status !== a.status) out.push(`STATUS ${a.id}: ${prev.status || "?"} -> ${a.status}`);
    if (!seeding) {
      if (hands.length) {
        for (const h of hands) out.push(`ATTENTION ${a.id}: ${h.at} (step: ${h.step || (b && b.step) || "-"})`);
      } else if (att && att !== prev.attention) {
        out.push(`ATTENTION ${a.id}: ${att} (step: ${(b && b.step) || "-"})`);
      }
    }
    if (!seeding && stale && !prev.stale)
      out.push(`STALE ${a.id}: both clocks stale — ${beat.text}, ${commit.text} (status ${a.status})`);
    // FRESH is a liveness event, so only a CLOCK may produce one. Leaving the stale state is not
    // itself evidence of life: a member stops being stale when it reaches a terminal status, when
    // the operator parks it, or when a baseline moves under it — and the watcher used to announce
    // `FRESH <id>: beating again` for all three. Two of them were caught in the field, neither with
    // a beat anywhere near it: the orchestrator rewriting `waves.launched` in a run.json fold, and the
    // orchestrator marking a member `done`, which falsified the old `status !== "done"` conjunct and
    // reported that a FINISHED agent had started beating again. The STATUS line already says what
    // actually changed in those cases; this one now speaks only when a clock does.
    // And only the BEAT is the member's own report. A commit on its branch is not: during collection
    // the orchestrator cherry-picks, rebases and merges onto a peasant's branch, so a fresh commit
    // clock can be the ORCHESTRATOR's work acquitting a member that has been silent for an hour —
    // `FRESH a1: last beat 90 min ago, last commit 0 min ago`, the same sentence contradicting itself
    // that this whole lane was opened over. Clearing R4's conjunct does retract a STALE the watcher
    // printed, and that retraction is worth saying; it just may not be said under a word that claims
    // the member is beating. It gets its own, weaker one, and the text names whose evidence it is.
    // Only a BEAT ends the suspicion. A commit does not: saying in one breath that the commit may be
    // someone else's and then clearing the death latch with it gave the branch the last word anyway.
    // At this fleet's cadence that was a STALE/COMMITTING pair every cycle, forever, about one
    // already-dead member — the latch cleared, the commit aged past T, STALE re-armed, the next
    // commit landed. So COMMITTING now prints and leaves the verdict standing, and it prints ONCE per
    // episode: the operator has been told the branch is moving under a silent member, and repeating
    // it every ten minutes is the skimming this file exists to avoid.
    //
    // It is also only a RETRACTION if a verdict was published. Tick 1 seeds the latch and discards
    // its lines by design, so a member already past both clocks when the watcher started could have
    // its recovery announced as "retracting STALE" for a STALE no operator ever saw. FRESH claims
    // nothing about a prior line — it is just the two readings — so it stands on its own; COMMITTING
    // says the word, and waits until there is something to take back.
    const beatBack = !seeding && judged && prev.stale === true && beat.state === "fresh";
    const branchBack = judged && prev.stale === true && !beatBack
      && commit.state === "fresh" && prev.announcedStale === true && prev.committingSaid !== true;
    if (beatBack) out.push(`FRESH ${a.id}: ${beat.text}, ${commit.text}`);
    else if (branchBack)
      out.push(`COMMITTING ${a.id}: ${commit.text} — the branch is moving, but ${beat.text}, and a commit on the branch is not necessarily the member's own, so the STALE stands`);
    // NO-CLOCK is debounced by one tick, and re-stated when the evidence around it changes.
    //
    // Debounced because dispatch writes the agent file and run.json's `waves.launched` as two
    // separate writes: a tick landing between them sees a dispatched member with no stamp — the very
    // moment the floor exists to cover — and in Manual mode the stamp may never arrive at all. Only
    // an absence that survives a second look is worth a line.
    //
    // Re-stated because refusing once and then falling silent forever is its own blindness. For a
    // fleet dispatched as background subagents NOTHING ever beats, so every member sits permanently
    // unclocked, and a single line at the start would be the last word this watcher ever said about
    // any of them. So the refusal is repeated, ONCE, when the one clock that could still be read runs
    // out. The orchestrator hears that the last evidence is gone, and is still never handed a death
    // verdict R4 cannot support. Whether those members should be beating at all is backlog
    // 20260917-2155, not this file's call.
    //
    // Two guards keep that from becoming noise. A member with a clock that reads FRESH needs no
    // refusal at all — it is demonstrably alive, so no verdict is owed and none is withheld; saying
    // "no staleness verdict is possible" about a member that beat two minutes ago is true and
    // useless. And ONCE means once per EPISODE, not once per crossing. The shape is remembered across
    // the ticks where a clock reads fresh, so the refusal survives the flapping rather than being
    // re-issued by it: the members this watcher actually watches commit every ten or eleven minutes
    // against a ten-minute threshold, so their readable clock crosses in BOTH directions almost every
    // cycle, and forgetting between crossings printed the identical line once per cycle, forever. The
    // memory is cleared only when the member genuinely stops being unclocked — a clock came back, and
    // there is a real verdict to be had again. The threshold sitting on the workload's own cadence is
    // the rest of it, and recalibrating it is the operator's call (see T_LIVENESS_MS).
    // Only the BEAT counts as the member proving itself here, for the same reason COMMITTING refuses
    // to let a branch clear a verdict: a commit may be the orchestrator's. Accepting one as proof of
    // life meant a member that has never beaten and is dead, whose branch is being cherry-picked onto
    // every tick during collection, was never refused about at all — the watcher silently withholding
    // the only line it would ever have said about it, on the strength of somebody else's work.
    const memberIsBeating = beat.state === "fresh";
    // A fresh beat no longer SUPPRESSES the line, only changes what it says. A member beating
    // normally whose worktree or branch was destroyed has beat=fresh and commit=unknown, and
    // suppressing that meant the D6 case commitClock's own comment promises "earns a line of its own"
    // got none: the conjunct is unsatisfiable, the refusal was withheld, and nothing was ever said
    // about a live member whose work has nowhere to land. The original objection was to a line
    // reading "no staleness verdict is possible" about a member that beat two minutes ago — true and
    // useless — and that was a complaint about the WORDING, which is now conditional.
    const shape = unclocked ? `${beat.state}+${commit.state}` : null;
    // Remembering only the LAST shape announced was not a memory, it was a comparison: an A→B→A→B
    // alternation differs from its predecessor every single time, so it re-announced on every
    // crossing — five lines in five ticks for one permanently-unclocked member whose branch was being
    // deleted and recreated, which is exactly what happens while the orchestrator retires worktrees
    // during collection. The episode now remembers EVERY shape it has already spoken about. Distinct
    // shapes still each get their line, because "the branch is unreadable" and "the last commit is 40
    // minutes old" are different facts an operator would act on differently; a shape already said is
    // never said twice.
    const saidShapes = prev.saidShapes instanceof Set ? prev.saidShapes : new Set();
    const sayNoClock = shape != null && prev.unclocked === true && !saidShapes.has(shape);
    if (sayNoClock) {
      const missing = [beat, commit].filter((c) => c.state === "unknown").map((c) => c.text).join("; ");
      const read = [beat, commit].filter((c) => c.state !== "unknown").map((c) => c.text).join(", ");
      out.push(`NO-CLOCK ${a.id}: ${missing} — ${memberIsBeating
        ? "the member is beating, but that clock is gone"
        : "no staleness verdict is possible"} (status ${a.status}${read ? `, ${read}` : ""})`);
    }
    // One rule for the latch, and it is about EVIDENCE, not about arithmetic. Once the verdict is
    // set, only the member's own beat takes it back — never a clock that merely became unreadable (a
    // torn tail, or a `git log` failing while a ref is locked or a branch is recreated as a worktree
    // is retired), which used to reset it and let the same never-recovered corpse cross into STALE
    // again on the next good tick; and never a commit, which may not be the member's. Leaving the
    // judged set clears it silently — a member marked done or parked by a human is not a death
    // withdrawn, it is a question no longer asked.
    //
    // `announcedStale` is the latch's shadow: whether the operator was actually TOLD. It is not the
    // same bit, because tick 1 sets the latch and prints nothing, and a retraction must know which
    // of the two it is retracting.
    const saidStale = !seeding && stale && !prev.stale && !first;
    const staleLatch = !judged ? false : (beatBack ? false : (prev.stale === true ? true : stale));
    state.set(a.id, { status: a.status, attention: att, unclocked, stale: staleLatch,
      epoch, floorStamp, seenCount,
      lineMs: b && Number.isFinite(b.lineMs) ? b.lineMs : (prev.lineMs ?? null),   // hand-scan cutoff
      announcedStale: staleLatch ? (prev.announcedStale === true || saidStale) : false,
      committingSaid: staleLatch ? (prev.committingSaid === true || branchBack) : false,
      saidShapes: hasUnknownClock ? (sayNoClock ? new Set([...saidShapes, shape]) : saidShapes) : null });
  }
  for (const [dir, seen, tag] of [["threads", seenThreads, "THREAD"], ["human-escalations", seenEsc, "ESCALATION"]]) {
    let files = [];
    try { files = fs.readdirSync(path.join(SAFE, dir)); } catch { continue; }
    for (const f of files) {
      // A thread is keyed on its CONTENT, not just its name. safe-write.mjs appends a follow-up into
      // the existing open thread on the same from/to/topic rather than opening a new file, and a
      // reply rewrites it in place — so a member's second and later questions to the orchestrator
      // landed in a file already marked seen and produced no line at all. The same "a question for
      // the orchestrator, lost" this scan was just hardened against, arriving by the other door. An
      // escalation is still decided by its name alone, so that side stays name-keyed.
      let sig = f;
      if (tag === "THREAD") {
        try { const st = fs.statSync(path.join(SAFE, dir, f)); sig = `${f}:${st.size}:${st.mtimeMs}`; }
        catch { continue; }                                // unreadable right now; look again next tick
      }
      if (seen.has(sig)) continue;
      // An ESCALATION is decided by its NAME, so seeing the entry is the whole read and it is settled
      // here. A THREAD is decided by its CONTENT, and safe-write.mjs writes these with a plain
      // writeFileSync — no tmp-and-rename — so an empty or half-written file is observable. Marking
      // it seen before reading it retired the file permanently on that glimpse: the head had no
      // `addressed_to:` line yet, no THREAD was emitted, and none ever would be. A question for the
      // orchestrator, lost to the millisecond it was caught in. Nothing is marked seen until it has
      // actually been read; an unreadable or still-empty file is simply left for the next tick.
      if (tag === "ESCALATION") { seen.add(sig); out.push(`ESCALATION new: ${f}`); continue; }
      let text = null;
      try { text = fs.readFileSync(path.join(SAFE, dir, f), "utf8").slice(0, 65536); } catch { /* mid-write */ }
      const head = text == null ? null : text.slice(0, 600);
      // A file is settled when the watcher can DECIDE about it: the name already answers the
      // question, or the front matter has reached `addressed_to:`. Keying "seen" on mere
      // non-emptiness only moved the loss one step later — a file caught after its first byte but
      // before that line was retired just as permanently as an empty one. And a file that can never
      // be read (a `.gitkeep`, a subdirectory returning EISDIR) must not be reopened every sixty
      // seconds forever, so an undecidable entry gets a bounded number of ticks to settle and is then
      // let go. Three: enough for any write to land, short enough that nothing is polled for the life
      // of the run.
      // `broadcast` belongs here too: the content test emits on it, so leaving it out of the name
      // fast-path made a `…-asks-broadcast-….md` — the fleet-wide announcement shape — undecidable
      // from its name, and a broadcast whose head stayed unreadable for three ticks was retired with
      // no line at all. The two tests have to agree on who counts.
      const named = /-asks-(threadmill|broadcast|user)-/.test(f);
      const decidable = named || (head != null && /addressed_to:/.test(head));
      if (!decidable && (threadTries.get(sig) || 0) < 3) { threadTries.set(sig, (threadTries.get(sig) || 0) + 1); continue; }
      threadTries.delete(sig);
      seen.add(sig);
      // Keying on content caught the follow-up question, and caught the ANSWER with it: safe-write's
      // reply, resolve, redirect and reopen all rewrite the thread in place, so the moment the
      // orchestrator answered a thread the next tick announced it straight back as new — a
      // false positive on the path where the record is working correctly, and one that repeats on
      // every subsequent touch. So a thread that has been handled is not re-announced: `resolved` or
      // `abandoned` in the front matter settles it, and so does the newest `## <author> @ <ts>`
      // section being the orchestrator's own. Only a section somebody ELSE wrote is a question.
      const sections = [...(text || "").matchAll(/^## (\S+) @ /gm)];
      const lastAuthor = sections.length ? sections[sections.length - 1][1] : null;
      const handled = (head != null && /^status:\s*(resolved|abandoned)\b/m.test(head))
        || lastAuthor === "threadmill";
      if (!handled && (named || (head != null && /addressed_to:\s*(threadmill|broadcast|user)/.test(head))))
        out.push(`THREAD for orchestrator: ${f}`);
    }
  }
  if (!first) for (const line of out) emit(line);       // the one gate: tick 1 seeds, and is silent
  first = false;
}
// A tick that throws inside the interval callback is an UNCAUGHT exception, and this process dying is
// the one failure its own contract cannot express: silence means nothing changed, and a watcher that
// has exited is silent forever. So the tick body is wrapped — anything that escapes it is reported
// like any other read failure, deduped, and the next tick still happens.
let tickError = null, tickFails = 0;
const safeTick = () => {
  try { tick(); tickError = null; tickFails = 0; }
  catch (e) {
    // `first` STAYS true. A tick that threw did not finish seeding — `state`, `seenThreads` and
    // `seenEsc` are part-written at best — and clearing the flag anyway turned the entire
    // pre-existing backlog into tick-2 transitions: every thread announced, every standing hand
    // raised, every member already past both clocks convicted. Exactly the replay the header promises
    // never happens.
    //
    // And it is repeated. Reporting a persistent failure once and then falling silent is the shape
    // this whole file argues against, and here it is worst: silence is this program's word for
    // "nothing changed", so a watcher stuck failing would look like a quiet fleet forever.
    tickFails++;
    if (e.message !== tickError || tickFails % 10 === 0)
      emit(`WATCHER-ERROR tick failed (${tickFails}x): ${e.message}`);
    tickError = e.message;
  }
};
safeTick();
setInterval(safeTick, 60 * 1000);
