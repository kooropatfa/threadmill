# Backlog — the safe's ticket queue (`<SAFE>/backlog/`) (spec §7.3)

Every project's safe carries a **backlog**: a directory of small, self-contained ticket files that
outlive the run that created them. Deferred run items, "defer-to-backlog" anchoring decisions, and
discovered-but-out-of-scope bugs all land here. The backlog is the safe's durable cross-run queue:
it survives the end-of-run cleanup, travels with the record branch, and a future run's triage can
pick any ticket up cold — the Threadmill can launch a Peasant on a ticket in a later wave or fold
it into roadmap planning.

`<SAFE>` denotes the **resolved safe root** — the safe tooling (`safe-write.mjs`) resolves the
actual directory; never hardcode a literal path in agents, docs, or panels.

Division of labor between references: **when** to file a ticket (the fix-vs-ticket decision, the
no-repro threshold) is `references/remediation.md`; **what a ticket is** — naming, frontmatter,
lifecycle, write/read contract — is this document, and this document only. Other references point
here instead of restating the format.

The living fixture: `<SAFE>/backlog/20260711-0200-defer-auto-nudge.md` (the §8.4 auto-nudge
deferral, decision 1405) conforms to every rule below — read it side by side with this contract.

---

## Naming — `YYYYMMDD-HHMM-slug.md`

One ticket = one file, directly under `<SAFE>/backlog/` (no subdirectories):

```
<SAFE>/backlog/YYYYMMDD-HHMM-slug.md
```

- **`YYYYMMDD-HHMM`** — the ticket's **UTC creation time**, truncated to the minute. There is **no
  central id allocator**: any agent on any machine mints the name locally from its own clock, which
  is what keeps the backlog safe for multi-machine runs. The fixed-width prefix makes a plain
  byte-wise filename sort chronological — that IS the ordering contract (see Read contract).
- **`slug`** — lowercase kebab-case (`[a-z0-9-]`), descriptive, short (aim ≤ 40 chars). Uniqueness
  comes from `timestamp + slug`; a creator MUST NOT overwrite an existing ticket file — in the
  (rare) same-minute collision, pick a more specific slug.
- Filenames are **immutable**: never renamed on status change, never deleted mid-run. The filename
  stem (everything before `.md`) is the ticket's canonical id.

## Frontmatter — nine keys, all required

Every ticket opens with a YAML frontmatter block carrying exactly these required keys
(extra keys are permitted — readers pass them through, see Read contract):

| key        | type            | contract                                                                                       |
|------------|-----------------|------------------------------------------------------------------------------------------------|
| `id`       | string          | MUST equal the filename stem (`YYYYMMDD-HHMM-slug`). On mismatch the filename wins.             |
| `title`    | string          | One human-readable line; what a list view shows next to the id.                                 |
| `status`   | enum            | `open \| in-progress \| done \| rejected` (lifecycle below).                                    |
| `type`     | token           | `defect \| task` are the canonical types; other lowercase-kebab tokens are permitted and rendered verbatim. Only `defect` carries an extra rule (Repro, below). |
| `origin`   | string          | Free-form provenance: where the ticket came from. Recommended shape: `·`-separated `kind:ref` tokens, e.g. `run:<branch> · confer:<id> (deferred) · spec §8.4`. |
| `priority` | enum            | `high \| medium \| low`.                                                                        |
| `created`  | ISO-8601 UTC    | `YYYY-MM-DDTHH:MM:SSZ`; its minute MUST match the filename prefix.                              |
| `updated`  | ISO-8601 UTC    | Bumped on every edit (status flips included). Equals `created` at birth.                        |
| `cites`    | array of string | Anchors in the plan-cite grammar: a spec section (`"§8.4"`), a confirmed decision id (`"decision:1405"`), or a confer id (`"confer:<id>"`). `[]` is legal for tickets with no anchor. |

## Body — what's under the frontmatter

- **H1 title** — restate `title` (readers of the raw file get context without parsing YAML).
- **`## Repro` — MANDATORY for `type: defect`, and only for defects.** Exact steps / failing
  command + output / the line and condition. A "defect" with no repro is not a defect ticket —
  per `remediation.md`'s threshold it becomes a PR note or a `quirks` entry instead. Non-defect
  types (the fixture is a `task`) omit `Repro` entirely.
- Recommended sections, so a future agent can take the ticket cold: `## Context` (why this
  exists, what was deferred and by whom), `## Proposed approach` or `## Proposed fix` (intent +
  constraints, not code — the taker decides implementation), `## Done when` (one testable
  sentence), optionally `## Out of scope` and `## Notes`.

Worked skeleton — the frontmatter is the living fixture's, verbatim; the body is reduced to
placeholders (frontmatter is the MUST layer; body beyond Repro-for-defects is SHOULD):

```markdown
---
id: 20260711-0200-defer-auto-nudge
title: Auto-nudge an agent via inbox when it crosses the context-fill threshold
status: open
type: task
origin: "run:repair/comprehensive · confer:2026-07-10-2202-comprehensive-repair-approach (deferred) · spec §8.4"
priority: low
created: 2026-07-11T02:00:00Z
updated: 2026-07-11T02:00:00Z
cites: ["§8.4", "confer:2026-07-10-2202-comprehensive-repair-approach"]
---
# <title>

## Context
<why this ticket exists; what run/decision produced it>

## Repro            <!-- MANDATORY iff type: defect; omit otherwise -->
<exact steps / failing command + output>

## Proposed approach
<intent + constraints — not code>

## Done when
<one testable sentence>
```

## Lifecycle — `open → in-progress → done | rejected`

```
open ──► in-progress ──► done
  ▲            │    └───► rejected
  └────────────┘  (abandon / hand back)
```

- **`open`** — filed, unclaimed. The only birth status.
- **`in-progress`** — an agent has picked it up. Set it in the same step you start work; while
  `in-progress`, that agent is the ticket's sole writer. If the work rides a Threadmill run, the
  conventional branch is `<type>/<slug>`. Handing back or abandoning → revert to `open` (bump
  `updated`, note why in the body).
- **`done` / `rejected`** — terminal. `done` = shipped/landed; `rejected` = deliberately declined
  (record the reason in the body). Terminal tickets are never reopened and never deleted — the
  backlog is append-then-edit-in-place history. A genuinely resurrected item gets a NEW ticket
  whose `origin`/`cites` reference the old id.

Every transition is a single-file edit: flip `status`, bump `updated`, one atomic safe write.

## Write contract

- **Creation is ONE atomic safe write.** The complete ticket file lands in a single staged write
  (one commit) through the safe writer — never assembled across multiple commits, one ticket per
  write. There are **no dedicated backlog CLI modes**: a ticket is a plain `--stage` write.

  ```sh
  AGENT_ID=<id> node ~/.claude/skills/threadmill/bin/safe-write.mjs \
    --stage "<SAFE>/backlog/<YYYYMMDD-HHMM-slug>.md" \
    --edit-cmd "<shell that writes the full ticket file>" \
    --message "<id>: backlog — file <slug>"
  ```

- **Any agent may create a ticket** — Peasant, Threadmill, or a planner. `<SAFE>/backlog/` is
  shared-append: no ownership gate on creating a new file; the per-file sole-writer rule applies
  after creation (creator until claimed, then the claiming agent).
- **What lands here:** deferred run items (out-of-spec work in an anchored plan is never silently
  built — it is deferred here); every **defer-to-backlog anchoring decision** seeds a ticket whose
  `cites` anchor the deferral (the fixture anchors the §8.4 deferral locked by decision 1405);
  discovered out-of-scope non-blocking bugs per `remediation.md` (`type: defect`, Repro mandatory).
  Below-threshold nitpicks (no repro) do NOT become tickets — `remediation.md` owns that boundary.
- Updates (status flips, body edits) go through the same staged-write path; edit in place, bump
  `updated`, never rename or delete.

## Read contract (panels, triage, tooling)

Any consumer — the control panel's Backlog tab, Threadmill triage, ad-hoc scripts — reads by these
rules, which make the directory renderable without ambiguity:

- **Missing or empty `<SAFE>/backlog/` ≡ empty backlog** — a clean empty state, never an error.
- **Enumerate `*.md` files directly in the directory**; ignore non-`.md` entries and subdirectories.
- **Sort by filename, byte-wise.** The timestamp prefix makes this chronological; list views show
  **newest first** (descending filename). The filename — not `created`/`updated` — is the canonical
  sort key.
- **Key tickets by filename stem.** If frontmatter `id` disagrees, the filename wins.
- **Render from frontmatter:** id (timestamp prefix), `title`, `status`, `type`, `priority`,
  `origin`, `cites`. **Unknown frontmatter keys MUST pass through harmlessly** (ignore, don't
  fail) — the format may grow keys without breaking readers. Unknown `type`/`status` values render
  verbatim.
- **Tolerate legacy tickets.** Older run branches may carry pre-contract tickets (different
  timestamp shape, missing keys). They are **never rewritten or migrated**; readers render what is
  present (blanks for missing keys) and never crash on them. This contract binds tickets created
  from its adoption onward.

## Durability

The backlog is the part of the safe that is explicitly **cross-run**: the end-of-run cleanup
preserves `<SAFE>/backlog/` (tickets are the run's exportable residue, alongside lock tombstones
and field defaults). Filing a ticket is therefore the durable-capture move for anything a run
decides not to do now but must not forget.
