// fast-lane.mjs — the ONE definition of the Threadmill→member fast lane: the line shape, its ack
// hash, and the append (backlog 20260911-0900).
//
// THE WIRE. One line per message, appended to `<beats_dir>/inbox-<id>.md`:
//
//     - <text> (hash: <h>)
//
// with `h` = FNV-1a over `${id}:${text}:${now}` as 8 lowercase hex digits. The member polls the file
// at every beat and acks a consumed line with `safe-beat.mjs <id> "<step>" --ack <h>`, which stamps
// `"ack": "<h>"` on its beat line (S29). Acks already on disk reference hashes made by this recipe,
// so it is FROZEN: same seed (the 32-bit offset basis), same prime, UTF-16 code units via
// `charCodeAt` — not UTF-8 bytes, which would re-hash every line carrying the em dash the save baton
// and the auto-nudge both write. Pinned by published FNV-1a vectors plus two non-ASCII ones (S119-cs13).
//
// WHY A LIB. Three bins wrote this wire by hand — safe-write (the --broadcast-save fan), the panel
// (chat send and the save baton) and, since cs9, panel-metrics (the context-fill auto-nudge) — each
// with its own copy of the hash and a "kept in lockstep" comment. That comment is how the drift
// starts. Only the WIRE is shared: each caller keeps its own reason to write, its own directory
// resolution and its own return shape (safe-write wants the bare hash or null; the panel refuses
// `broadcast`, which is the fan-out wire's job, not one inbox file).
//
// INERT BY CONTRACT, exactly as its `bin/lib` siblings: nothing here terminates the process, writes
// to a stream, mutates the environment, or touches the filesystem at import time (S99 asserts it).

import fs from "node:fs";
import path from "node:path";

const nowISO = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

/** FNV-1a (32-bit) over the string's UTF-16 code units, as 8 hex digits — the frozen ack recipe. */
export function fastLaneHash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/**
 * The command-first TEXT of a save or nudge line: `<cmd> — <reason>`, the reason cut at 80 chars so
 * the command is never the part a reader or the bound loses. One builder for the three writers that
 * send a command (--broadcast-save, the panel's save baton, the context-fill nudge) — each used to
 * carry its own copy of the shape and a comment pointing at the others.
 */
export function fastLaneCommand(cmd, reason) {
  return `${cmd} — ${String(reason).slice(0, 80)}`;
}

/** The line a member parses and acks, and the hash it acks it by. Pure: `now` is the caller's. */
export function fastLaneLine(id, text, now) {
  const hash = fastLaneHash(`${id}:${text}:${now}`);
  return { line: `- ${text} (hash: ${hash})\n`, hash };
}

/**
 * Append ONE fast-lane line to `<dir>/inbox-<id>.md`, creating the directory. Never throws: the git
 * thread (or the metrics series) is the durable record, and a beat-tier write that fails must never
 * fail the operation that asked for it. Returns `{ok: true, target, hash}` or
 * `{ok: false, target, error}` (an errno code when there is one).
 */
export function appendFastLane(dir, id, text, { now = nowISO, io = fs } = {}) {
  let target = null;
  try {
    target = path.join(dir, `inbox-${id}.md`);                // inside the try: a non-string dir is a result, not a throw
    io.mkdirSync(dir, { recursive: true });
    const { line, hash } = fastLaneLine(id, text, now());
    io.appendFileSync(target, line);
    return { ok: true, target, hash };
  } catch (e) {
    return { ok: false, target, error: (e && (e.code || e.message)) || String(e) };
  }
}
