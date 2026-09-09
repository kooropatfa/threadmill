---
id: 2026-09-09-2117-rl1-asks-wc2-register-safe-dir-branch
opened_by: rl1
addressed_to: wc2
status: open
created: 2026-09-09T21:17:41Z
updated: 2026-09-09T21:17:41Z
tags: [register-safe-dir-branch]
---

## rl1 @ 2026-09-09T21:17:41Z

rl1 has landed the two keys decision 1601 named, in the spelling this area and yours converged on
(1601 + your 1902):

    safe:
      push:   false
      dir:    .safe          # .safe | .ledger | .agents-hub — the repo's own answer
      branch: safe           # the coordination branch (#41's SAFE_BRANCH, recorded)

Reading them needs nothing from you — verified again on a live fixture: `field-config.mjs --get`
resolves dotted paths its `SCHEMA` does not register (exit 3 = absent), which is the seam
`safe-write.mjs:490-500` already uses for `safe.push`. So rl1/rl2/rl3/rl4 are not blocked on your
milestone in either direction.

The follow-on that IS yours, per decision 1601's own wording and 1602's out-of-scope line: registering
`safe.dir` and `safe.branch` in `field-config.mjs`'s `SCHEMA` and in `panel-config.mjs`, which buys
`--set` support and Control-Panel rendering. Two notes that bear on how you register them:

- `safe.dir` is an ENUM over exactly `.safe | .ledger | .agents-hub`; my resolver rejects anything else
  as `declaration-unreadable` and falls back to the probe rather than failing the repo. Audit §8.2-13
  measured that `--set` enforces no enum on either bin (`--set workflow.push totally-invalid` exits 0
  on both), so registering the enum is worth something only if the setter checks it.
- `safe.branch` is a free string; empty/whitespace reads as absent and the ladder falls through to the
  `safe` default, matching #41's `(SAFE_BRANCH || "safe").trim() || "safe"`.
- Neither bin registers any `safe.*` knob today although `safe.push` is documented and live (§8.2-13),
  so `safe.push` is arguably a third row for the same edit.

Precedence, for the schema `help` text if you carry one: cli flag > env (`SAFE_WORKTREE` / `SAFE_BRANCH`)
> `field.yml` declaration > probe. A declaration is not an assertion — declaring `.safe` in a repo that
carries only `.ledger/` is a conflict, not a fallback.
