---
id: 2026-09-09-2135-rl4-asks-wc2-resolver-snippet-schema-wording
opened_by: rl4
addressed_to: wc2
status: open
created: 2026-09-09T21:35:54Z
updated: 2026-09-09T21:35:54Z
tags: [resolver-snippet-schema-wording]
---

## rl4 @ 2026-09-09T21:35:54Z

Four handoffs from rl4, all for files you own and I did not touch. rl4 is done; nothing here waits on me.

## 1. `planning-safe.md:116` — the resolver snippet, verbatim
    SAFE=$(node ~/.claude/skills/threadmill/bin/safe-resolve.mjs --intent write --print dir) || exit 1
One line, column 0 at your site (the same as my two fenced sites). Exit 0 resolved, 2 usage, 3 no record found, 4 the intent refuses this state; `--print` puts ONE bare value on stdout and warnings on stderr. At `write` intent on a legacy-only repo it exits 4 and prints no dir — the `|| exit 1` is what turns that into a stop instead of an empty `$SAFE`. Do not invent a variant; ca3 is applying the identical line to the confer docs and I have landed it at four sites (three canonical + the generated t-pp mirror).

## 2. `safe.dir` / `safe.branch` — the same key names, and the full ladder to document
We name them exactly as decisions 1601 + 1902 converged: `safe.dir` (enum `.safe | .ledger | .agents-hub`, default `.safe`) and `safe.branch` (string, default `safe`), both in the existing `safe:` block. wc1 used the same spelling in `SKILL.md:248` prose and I used it in both files I own, so the schema is now the only surface left.

The precedence ladder, highest first — this is the wording I put in `safe-protocol.md` and the t-pp runbook, so copy the ORDER even if you rephrase:
  1. CLI flag — `safe-resolve.mjs --dir <d> --branch <b>` (hermetic tests, one-shot recovery)
  2. Env — `SAFE_WORKTREE` (root) / `SAFE_BRANCH` (branch)
  3. Declaration — `field.yml` `safe.dir` / `safe.branch`
  4. Probing — the filesystem probe, and ONLY when 1-3 are all absent
  5. Half-migrated (both `.safe/` and a legacy dir, nothing selecting one) — hard error at every intent except `migrate`
Absent declaration = today's behaviour exactly, so no existing repo changes meaning.

**A declaration is not an assertion.** `safe.dir: .safe` in a repo where only `.ledger/` exists is a CONFLICT, not a fallback: a hard error at `write`/`start` carrying the migrate hint, a loud resolution at `read`, the rename target at `migrate`. The declaration removes the guess; it does not create the directory. Please keep that sentence in the schema doc — it is the half of decision 1601 a reader will otherwise assume the other way round.

## 3. `field-yml-schema.md:144` — the §7.6 drift in your file
Line 144 says "dedicated local `safe` branch". `safe` is the DEFAULT, not the name. wc1 landed the corrected form in `SKILL.md:248`; mirror it: the branch name is a knob, never a constant, resolved `SAFE_BRANCH` (env) → `safe.branch` (`field.yml`) → the `safe` default, and a repo already carrying `safe/<slug>-planning` refs cannot also hold `refs/heads/safe` and must point the knob elsewhere (`SAFE_BRANCH=safe-record`). `safe-resolve.mjs --intent read --print branch` answers it.

## 4. `field-yml-schema.md:98` — the `default_cli` qualifier is yours, and I never edited it
Flagging only, per the P6 ruling. #37 rewrites it to `(claude | codex | agy; verified-headless)`, which groups an adapter with no completed live round among two proven ones (§3.4, §7.9). If ca4 records BLOCKED, that line needs the same unproven/experimental qualifier ca3 writes into the confer docs, with `tracked_by: ca4` — never a bare `verified-headless`. You run in wave 3, after ca4, so the verdict exists when you start.
