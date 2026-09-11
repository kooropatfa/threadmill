---
id: tz4
slug: the-dated-record-is-rewritten
area: docs
depends_on: []
owns:
  - docs/handoffs/**
  - docs/rfcs/**
  - docs/audits/**
  - docs/bugs/**
  - docs/demo/**
  - docs/branding/**
  - docs/proposals/**
  - docs/superpowers/**
  - docs/feature-catalog.md
  - docs/farm-contract.md
  - docs/agent-env-quirks.md
  - docs/the-brain-concept.md
  - docs/brain-org-roles-and-rhythm.md
  - docs/system-demo.html
  - docs/system-demo.pl.html
  - docs/hooper-workflow.html
done_when: No case-insensitive `traktor` remains under `docs/` (outside the two purge-allowlist files tz1 owns) EXCEPT occurrences where the word is DATA rather than prose — a git branch, tag, commit subject, run id, worktree path or filename that actually existed — and every such survivor is listed in the report with the command that proves it is real (e.g. `git rev-parse`, `git log --format=%s`). Every HTML doc still renders and its links resolve.
cites:
  - "decision:user 2026-09-11 — remove traktor everywhere, including the dated records"
  - "decision:1202/1203 — the stance this deliberately overrides"
---
## Scope

About twenty dated records — handoffs from June to August, RFCs, audits, bug writeups, the demo script,
the branding brief, the superpowers specs — plus a handful of living documents. The operator has asked
for the word to go from all of them.

**State the cost once in your report, then do it.** Decisions 1202/1203 kept dated records verbatim on
the argument that *a dated record that gets retroactively edited is no longer a record*. This milestone
overrides that on the operator's explicit instruction, twice given. What it costs is evidentiary: a
2026-06 handoff will describe a system by a name that system did not have that month.

**The one line you may not cross is prose vs data.** You may rewrite any sentence. You may NOT rewrite
a string that names something real: a git branch (`traktor-v7-smooth-chat-rebrand`,
`improve/traktor-confer`), a commit subject quoted from history, a run id, a worktree path, a filename
on disk. Renaming those makes the record describe a world that never existed — which is worse than the
word. Every one you keep goes in the report with the command that proves it exists.

- Prefer rewriting to deleting: a sentence about "the Traktor orchestrator" becomes a sentence about
  the orchestrator. Do not delete paragraphs to make a grep pass.
- The three HTML files are user-facing; check they still render (open the file, look for broken markup)
  and that no anchor or link text breaks.
- `docs/bugs/2026-07-04-bootstrap-agents-safedir-audit.json` is machine-shaped — if the word sits in a
  key or an id there, that is data; say so.

## Out of scope

- `docs/traktor-purge-allowlist.md` and `docs/ledger-purge-allowlist.md` — `tz1` retires them.
- Anything under `skills/` — `tz1`, `tz2`, `tz3`.
- `.safe/` in any form. **Never edit the record from a worktree** — the orchestrator rewrites the
  record's own prose through `safe-write`; a member that commits `.safe/` from its branch clobbers live
  coordination state.
- Renaming any file whose name contains the word, unless nothing references it (say which you renamed).

## Expected coordination

None — your files are disjoint from tz1's and tz2's. If you find the word inside a fenced code block
that quotes a real command or output, that is data: keep it and list it.
