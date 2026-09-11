---
id: cs6
slug: the-reference-shelf-defers-to-one-branch-model
area: docs
depends_on: []
owns:
  - docs/feature-catalog.md
  - docs/traktor-purge-allowlist.md
  - skills/threadmill/references/field-yml-schema.md
  - skills/threadmill/references/remediation.md
  - skills/threadmill/references/confer-protocol.md
  - skills/threadmill/references/peasant-comms.md
  - skills/threadmill-parallel-planning/references/**
done_when: The ticket's repro — `rg -n 'default branch'` over the six files it names — returns only sentences that are true about the repository's default branch (none describing where the record lives), every changed sentence DEFERS to safe-protocol.md → *Where the safe lives* instead of restating it, peasant-comms.md tells a member to pin an absolute path wherever sandboxed and unsandboxed calls must share a `$TMPDIR` file, and docs/traktor-purge-allowlist.md asserts nothing rr5 falsified.
cites:
  - "backlog:20260910-2210-branch-model-drift-in-the-unowned-reference-documents"
  - "backlog:20260910-2230-tmpdir-differs-inside-and-outside-sandboxed-bash"
  - "backlog:20260812-0200-code-review-remaining — the purge-allowlist item only"
  - "decision:1304"
  - "decision:1601"
---
## Scope

Third generation of the same remainder: six reference documents still say the record lives "on the
default branch". Word-level, deferring — never restating. The pointer form is settled twice over; the
ticket's *Proposed fix* gives the replacement per sentence class (record location · anti-pattern
nouns · auto-detection · durability claims qualified on the `safe.push` mirror). Its closing note
applies to you: `owns` is scoped by DIRECTORY this time — sweep all of
`skills/threadmill-parallel-planning/references/`, not just the two lines the repro found.

Plus two truths that live in the same shelf:

- **`$TMPDIR`** is not one path — a file written in a sandboxed call and read in an unsandboxed one comes
  back empty, silently. One line in `peasant-comms.md`; the dispatch brief template is in cs1's
  `launch-modes.md`, so send cs1 the sentence.
- **`docs/traktor-purge-allowlist.md`** asserts two things rr5 falsified (`--check-traktor` as a live
  alias; the panel probing the traktor bin path). A future purge audit trusts this file.

## Out of scope

- Re-opening the branch model (locked: 0101-B/0102-A, 1302/1303/1304, ladder 1601, base 1503).
- `skills/threadmill/SKILL.md` and `references/safe-protocol.md` — the source you defer to.
- `handoffs.md` (cs4) and `launch-modes.md` (cs1).
- Renaming the `safe/<slug>-planning` convention.

## Expected coordination

Send cs1 one sentence for the dispatch brief template (`safe-write.mjs --send cs1 --topic tmpdir-brief-line`).
cs7 may thread you if it changes the fill-signal contract that `peasant-comms.md` states — apply its
wording or reply with a reason.
