// session-id.mjs — the ONE parse of "who is this checkout's agent", i.e. the `agent-id:` line of a
// worktree's `.agent-session.md` (backlog 20260812-0100).
//
// WHY THIS IS A LIB AND NOT THREE REGEXES
// The same three-token pattern — `/^-?\s*agent-id:\s*(\S+)/m` against `<dir>/.agent-session.md` —
// was written out THREE times, in three files that answer three different questions with it:
//
//   safe-write.mjs   resolveSelfId()  AGENT_ID → this cwd's session file → ""      (the SENDER)
//   scr-audit.mjs    resolveSelfId()  --agent → AGENT_ID → this cwd's session file → null  (the AUDITED)
//   lib/ownership.mjs classify()      a GIVEN checkout's session file → null   (rule 5's predicate)
//
// The regex agreed in all three by luck, not by construction: it is hand-written in each, and the
// leading `-?` (the line appears both as a bare key and as a `- agent-id:` list item in the wild)
// is exactly the kind of tolerance one copy would have acquired and the others would not. The
// PRECEDENCE LADDERS above it, however, genuinely differ and must keep differing — `ownership.mjs`
// may not consult `AGENT_ID`, because it is classifying a checkout, not identifying its caller, and
// an orchestrator's env would make every checkout look like its own. So the FILE PARSE is what is
// shared, and the ladder is offered separately for the two bins that do share one.
//
// THE SENTINELS ARE THE CALLERS' OWN. `safe-write` needs `""` (its `agentId` is interpolated into
// commit messages) and `scr-audit` needs `null` (it dies on a missing id). This module answers
// `null` for "no id here" and each caller keeps the sentinel its own code reads — a lib that forced
// one of them would be a behaviour change dressed as consolidation.
//
// INERT BY CONTRACT, exactly as `record-location.mjs` and `beats-dir.mjs`: nothing here terminates
// the process, writes to a stream, mutates the environment, or touches the filesystem at import
// time (S99 asserts it behaviourally).

import fs from "node:fs";
import path from "node:path";

/** The per-worktree session file every Peasant writes in Phase 3. */
export const SESSION_FILE = ".agent-session.md";

/**
 * The `agent-id:` line, as all three copies spelled it. `-?` accepts the list-item form
 * (`- agent-id: cs8`) as well as the bare key; `\S+` stops at the first whitespace, so a trailing
 * comment or a CRLF cannot become part of the id.
 */
export const AGENT_ID_LINE = /^-?\s*agent-id:\s*(\S+)/m;

const DEFAULT_IO = { readFile: (p) => fs.readFileSync(p, "utf8") };

/**
 * The id a checkout declares for itself, or `null`. Unreadable/absent/malformed are all the SAME
 * answer — `null` — because no caller has ever distinguished them and a lib that started to would
 * hand three bins a new failure mode.
 *
 * @param {string} dir  the checkout root (the session file sits directly inside it)
 */
export function sessionAgentId(dir, { io = DEFAULT_IO } = {}) {
  if (typeof dir !== "string" || !dir) return null;
  let text;
  try { text = io.readFile(path.join(dir, SESSION_FILE)); }
  catch { return null; }                                  // no session file, or unreadable
  if (typeof text !== "string") return null;
  const m = text.match(AGENT_ID_LINE);
  return m ? m[1] : null;
}

/**
 * The CALLER-identity ladder the two bins share: an explicit flag, then `AGENT_ID`, then the
 * checkout's own session file. `null` when nothing answers — the caller supplies its own sentinel.
 *
 * Both tiers above the file are TRUTHY tests, not `in`/`!== undefined` tests, because that is what
 * both bins did: an `AGENT_ID=` set to the empty string falls through to the session file rather
 * than resolving to an empty id that would land in a commit message.
 *
 * `explicit` is `scr-audit`'s `--agent`; `safe-write` has no such flag and simply omits it.
 */
export function resolveAgentId({ explicit = null, env = process.env, cwd = process.cwd(), io = DEFAULT_IO } = {}) {
  if (explicit) return explicit;
  if (env && env.AGENT_ID) return env.AGENT_ID;
  return sessionAgentId(cwd, { io });
}
