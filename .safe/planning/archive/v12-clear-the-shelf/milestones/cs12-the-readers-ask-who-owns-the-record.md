---
id: cs12
slug: the-readers-ask-who-owns-the-record
area: record-resolution
depends_on:
  - cs8
owns:
  - skills/threadmill/bin/safe-table.mjs
  - skills/threadmill/bin/safe-write.mjs
  - skills/threadmill/references/safe-protocol.md
  - skills/threadmill/bin/threadmill-panel.mjs
done_when: safe-table classifies the record it resolved and says so — an `inherited` verdict prints the verdict, the reason and the classifier's `cd_hint` instead of presenting the foreign run as live, and exits non-zero under `--dead`; the panel carries no raw NUL byte (so `rg` reads it as text) and its `.agent-session.md` identity parse imports `bin/lib/session-id.mjs` instead of keeping a fourth copy; the run opener resolves every still-open thread whose `opened_by` belongs to the run it archives, stamping a one-line reason; and `references/safe-protocol.md` states the norm that any reader of a record asks the classifier before presenting it as the run — each pinned by a selftest scenario, the first over a record whose `base_branch` does not match the rendering checkout.
cites:
  - "backlog:20260911-0715-readers-that-never-ask-who-owns-the-record"
  - "backlog:20260911-0615-finished-runs-leave-their-threads-open"
  - "backlog:20260911-0730-a-raw-nul-byte-hides-the-panel-from-every-grep"
  - "backlog:20260911-0720-the-panel-keeps-a-fourth-agent-id-parse"
  - "decision:1001"
  - "decision:1402"
---
## Scope

Two leftovers of the same shape: a reader that presents state it never checked, and a run that leaves
its conversations open for everyone after it.

- **`safe-table` must ask (`20260911-0715`, the load-bearing one).** Measured by cs10 from the main
  checkout: the table prints `wave undefined/undefined` and **seven green rows of a finished foreign
  run, exit 0, no marker**, while the classifier one import away answers `inherited` /
  `branch-mismatch`. This is the reader the silent-peasant decision tree and every resume consult
  FIRST, so a confident wrong answer here is the worst available shape. Mirror what the panel already
  does under decision 1402: stay VISIBLE about the ghost, do not hide it — print the verdict, the
  reason and the `cd_hint`, and make `--dead` exit non-zero rather than reporting a foreign run's
  members as alive.
- **The opener closes its predecessor's threads (`20260911-0615`).** Fifteen threads from finished,
  archived runs still read `status: open`, eleven of them `addressed_to: broadcast`, so every member's
  Phase 0 step 7 triage inherits them on every boot — this run's eight members each paid that cost.
  Take option (a) of the ticket: cs1's `--run --open` already walks the record it archives, so it can
  stamp `status: resolved` with `closed with run <run_id>` on every still-open thread whose
  `opened_by` belongs to that run. Leave thread bodies verbatim; the file stays where it is.
- **The panel, which is a record reader too (`20260911-0730`, `20260911-0720`) — added at wave-3 dispatch.**
  cs8 found `threadmill-panel.mjs` carries ONE raw NUL byte (byte ~117000, inside the confer de-dup
  key near `:1957`), so `rg` skips the file silently and `grep` reports no match: every text audit
  of `bin/**` has been blind to the largest bin. That blindness is how the wave-0 triage counted three
  identity parses when there were four — the fourth is `classifyOwnershipMirror` at `:1381`. Replace
  the NUL with its escape (behaviour-identical), then adopt `bin/lib/session-id.mjs`. **Remove
  `S105-cs8`'s written panel exemption in the same change** — cs8 wrote it to fail once the panel
  adopts the lib, so it will tell you when you are done. Out of scope: the panel's own `beatsDirFor`.
- **The norm, so the class cannot quietly re-open.** Option A of the subtree-scoped-safe RFC is only
  honest if "a new record reader asks the classifier" is a written rule rather than a review habit.
  One paragraph in `references/safe-protocol.md`, in the section about reading the record. **Do not
  touch its *Where the safe lives* section** — fc6 settled that and four documents defer to it.

## Out of scope

- The classifier's rules (decision 1001) and its exit-code contract — you consume them, never change
  them.
- Deleting, moving or rewriting any thread body, and any archived record.
- The row/header/band work cs2 landed, except where your verdict line sits above it.
- `bin-architecture.md` (cs11's) and `field-yml-schema.md` (cs9's).
- Re-opening the record model — the RFC's recommendation stands or falls with the user, not with you.

## Expected coordination

`cs8` is collected before you start and hands you `safe-write.mjs`: read its NOTES FOR COLLECTION,
because its consolidation moves `resolveSafeDir`/the identity parse into `bin/lib/` and your
classifier call should import from wherever it left them, not re-derive. `cs11` runs beside you and
owns `bin-architecture.md`; if your norm paragraph needs a pointer from there, thread cs11.
