# Shapes - the registry envelope, the provenance events, the `origin` and `about` blocks

A sketch for agreement across areas, not an implementation. Every value below is invented.
`prov1` owns section 1. `prov2` and `prov3` share sections 2-5: one reads what the other writes,
and this file is the contract between them, so neither looks inside the other.

## 1. The registry (`prov1`)

One file per repository: `<common git dir>/threadmill/worktree-registry.jsonl` (the path named in
the confer, turn 1). Append-only, one JSON object per line. It sits in the common git dir, so
every worktree of the repository resolves to the same file and removing a worktree does not
remove its lines. It is never part of a commit and never pushed. It does not survive a re-clone.

The envelope is three fields. The registry module understands these and nothing else:

```json
{ "v": 1, "ts": "2026-11-14T09:12:44.118Z", "kind": "provenance" }
```

- `v` and `ts` are stamped by the writer. `ts` is when the line was written, never a birth date.
- `kind` is given by the caller from a closed, exported list and names the owning area:
  `provenance` (mine) or `action` (the actions area, settled in its thread A1 and its answer to
  my T4: `op` = `slim | park | unpark`, `phase` = `prepared | completed | rolled-back`, `op_id`,
  and a payload per op and phase, as in `areas/actions/artifacts/shapes.md` section 3).
- Every other field on the line belongs to that owner. The registry carries it untouched and
  validates none of it. Both areas use the names `worktree_id` and `path` (and an optional `by`);
  that is a convention, not something the writer enforces.
- A line above 1 MiB is refused before anything is written. Long lists (slim targets, a park
  manifest) live in a file the event names by path and hash.

**The directory is shared.** `<common git dir>/threadmill/` holds the registry file, the
registry's own short-lived append guard, and the actions area's exclusive lock entry (one acting
run per repository). The registry module exports the directory and the names it reserves; the
actions lock takes a different name. An append never takes the actions lock and never waits for
it, so `map` can record while a `park` runs.

**`io` is public.** The exported append and read take an `io` option (precedent:
`lib/session-id.mjs`), so another area's cases can make a journal write fail and prove nothing
was removed.

What the writer promises (agreed in actions thread A1):

| Promise | Why |
| --- | --- |
| An append is whole or absent | a full disk must not leave half a line that hides the next one |
| Appenders in different processes never interleave or lose a line | two `map` runs and a `park` can overlap |
| It returns only after the line is synced to disk, and the directory too when the file is new | C2: `prepared` is durable before anything is removed |
| Every failure is thrown; nothing is retried silently | "journal failed" must leave the directory in place |
| Nothing is ever rewritten, truncated or compacted | append-only is what makes a concurrent reader safe |

What the reader promises: every complete event, in file order. A missing file is "nothing
recorded yet" and says so. An unreadable file raises. A fragment left by a failed append is
returned flagged as torn - also on later reads, after more lines were appended behind it - and is
never an event. Any other unparseable line, and a line written by a newer `v`, raises.

## 2. Provenance events (`prov3` writes, `prov2` reads)

All carry `kind: "provenance"`, `event`, `worktree_id`, `path`, `branch`, `head` (full OID or
null) and `by` (`tool`, plus `member` or `session` when known).

`event: "declared"` - Threadmill states what a worktree is. Written by the `born` verb: by the
dispatch step at the moment of creation (`--at-birth`), or later by the end-of-run command from
the facts it read in the agent file:

```json
{ "event": "declared", "at_birth": true, "born_at": "2026-11-14T09:12:40Z",
  "role": "member", "run": "2026-11-14-example-run", "member": "m3", "milestone": "login",
  "scope": "the member's scope line", "base": "run/example",
  "parent": { "path": "/abs/orchestrator/checkout", "worktree_id": "hex-or-null" } }
```

`role` is `member` (an agent file's `id` was given) or `record-checkout` (no member, milestone or
scope). `born` appends nothing when this incarnation already has a `declared` with the same
facts; with different facts it appends one line with `at_birth: false`, which ranks below the
at-birth record and shows in `claims[]`.

`event: "observed"` - written by `map` the first time it sees a worktree: the `origin` and
`about` blocks of that scan, minus `sources`, `activity_signals` and anything bulky:

```json
{ "event": "observed",
  "born": { "at": "2026-10-02T08:14:00Z", "source": "admin-dir" },
  "commissioner": { "key": "worktree:hex-of-parent", "kind": "worktree", "name": "parent-name",
                    "source": "transcript", "confidence": "high", "session": "6f1c2a9e" },
  "about": { "headline": { "text": "first 200 characters of the ask", "source": "transcript" } } }
```

`event: "noted"` - the owner's own line (decision `0202`):

```json
{ "event": "noted", "text": "what the owner says this worktree is" }
```

No provenance event follows a worktree through `unpark`. Actions' own event carries the link,
and `prov2` reads exactly these fields of it (their answer to my T4):

```json
{ "kind": "action", "op": "unpark", "phase": "completed", "op_id": "<the park's op_id>",
  "worktree_id": "hex-of-the-new-one", "path": "/abs/wt",
  "parked": { "op_id": "<the park's op_id>", "worktree_id": "hex-of-the-parked-one", "path": "/abs/old" } }
```

plus the `ts` of the `park` `completed` line with that `op_id`, which bounds the records carried
over (section 5).

Under decision `0201` option `pointer`, text derived from a prompt is left out of `observed`;
the session id and the date stay.

## 3. The `origin` block (key reserved by inventory; `prov2` returns it per worktree)

```json
"origin": {
  "born": { "at": "2026-10-02T08:14:00Z", "source": "admin-dir" },
  "first_observed": "2026-11-14T09:12:44Z",
  "role": "member",
  "cut_from": { "ref": "run/example", "at": "2026-10-02T08:14:00Z" },
  "commissioner": {
    "key": "run:2026-11-14-example-run", "kind": "run", "name": "2026-11-14-example-run / m3",
    "run": "2026-11-14-example-run", "member": "m3", "milestone": "login",
    "parent_worktree": { "id": "hex-or-null", "path": "/abs/orchestrator/checkout" },
    "source": "registry-declared", "confidence": "recorded", "unknown_reason": null
  },
  "claims": [],
  "sources": {
    "registry": { "status": "ok" }, "safe-record": { "status": "ok" },
    "transcripts": { "status": "ok" }, "nesting": { "status": "ok" },
    "plan-index": { "status": "unavailable", "reason": "no-base" },
    "paradev": { "status": "unavailable", "reason": "no-database" }
  },
  "activity_signals": [ { "source": "session", "at": "2026-11-13T17:02:11Z" } ]
}
```

- `commissioner.key` is the stable group key: `run:<run id>` for a Threadmill member or a record
  checkout, `worktree:<id>` when a parent worktree is known, `session:<id>` for a session that
  sat outside every registered worktree, `owner:<app>` for a workspace opened in an app,
  `unknown`. `kind` is the key's prefix. `name` is a proper name, untranslated.
- `role` is `member`, `record-checkout` or null, from the agent records or a `declared` event.
  It is the richer kind the view shows; inventory's name-only `record_checkout` flag stays the
  verdict's input.
- `cut_from` comes from the branch's first reflog entry while git still keeps it; null after.
- `activity_signals` is what inventory asked for (its thread T1.2): the last write of a session
  whose working directory is this worktree, and a member's last heartbeat from its agent record.
  It is the ONE part of my output that the verdict reads. When the transcript directory exists
  but cannot be listed, the collector throws, so the row's verdict is `unknown` (keep).

## 4. The `about` block (key reserved by inventory; `prov2` returns it per worktree)

```json
"about": {
  "headline": { "text": "the member's scope line", "source": "registry-declared", "confidence": "recorded" },
  "note": null,
  "member": { "run": "2026-11-14-example-run", "member": "m3", "milestone": "login", "scope": "..." },
  "plan": { "title": "...", "next_step": "...", "file": ".safe/planning-x/index.md", "head_oid": "full-oid" },
  "ask": { "text": "first 200 characters of the first prompt", "source": "transcript", "session": "6f1c2a9e" }
}
```

`headline` is chosen here, from my sources only, in this order: the owner's note, the member's
scope, the title of a plan index this branch itself changed, the commissioner's ask, the first
prompt of the worktree's own earliest session. Null when none exists; the view then falls back
to what inventory holds (PR title, last commit subject), in one place of its own.

Closed lists, exported so a reader can prove it labels every value:

- `commissioner.kind`: `run`, `worktree`, `session`, `owner`, `unknown`
- `role`: `member`, `record-checkout` (null when neither)
- `source`: `registry-declared`, `registry-note`, `registry-observed`, `safe-record`,
  `plan-index`, `transcript`, `own-session`, `paradev`, `nesting`
- `confidence`: `recorded` (written down by Threadmill or by the owner), `high` (first-hand or
  structural evidence), `medium` (circumstantial, shown as such)
- `born.source`: `declared`, `admin-dir`, `directory`, `reflog`
- `unknown_reason`: `no-trace`, `predates-transcripts`, `source-failed`
- source status: `ok`, `unavailable` (not on this machine), `error` (there, but unreadable)

## 5. Which claim becomes the answer, and which records apply

One table, in one place. Every other claim stays in `claims[]`; a disagreement is shown.

| Rank | Claim | Confidence |
| --- | --- | --- |
| 1 | `declared` in the registry (`at_birth: true` before a later one) | recorded |
| 2 | an agent record whose `worktree` AND `branch` both match | high |
| 3 | a session that named the path before it existed or within minutes of its birth | high |
| 4 | a Paradev row for this path, created near the birth time | high |
| 5 | the path lies inside another registered worktree (parent only, no session) | high |
| 6 | an agent record matching the branch only; a session alive at birth whose first mention falls inside the day-and-a-half window | medium |
| 7 | none of the above | `unknown`, with the birth date and a reason code |

A claim snapshotted in `observed` keeps the rank it had when observed, and the answer is the
best-ranked claim across the registry and a fresh reconstruction. So a second look can improve an
answer and can never weaken one. A `noted` event replaces the headline only.

**Incarnations.** Inventory's id is reused when a new worktree takes a removed one's name
(inventory's answer to my T1: the id is the same on every scan and nameable after removal, and
does NOT tell incarnations apart). So a record answers for the current worktree only if the
worktree was born no later than the record was written. An `unpark` link (section 2) carries
over the records of the parked worktree it names that were written no later than that park's
`completed` line. Birth is the EARLIEST of the admin directory's creation time, the directory's
creation time and the first surviving HEAD reflog entry: each of the three can only drift later
(git expires old reflog entries, a directory can be moved), never earlier.

**What other areas import from provenance:**

- `prov2`, read side, pure: the join function - registry events in (as the caller read them
  through `prov1`), a worktree id and a moment in, the recorded `origin` and `about` out. act3's
  `parked` collector calls it for every parked entry. And the closed lists above.
- `prov3`, write side: the recording function `map` calls with the scanned inventory, returning
  one result per repository. Everyone else reaches the write side through the verbs `born` and
  `note`.
