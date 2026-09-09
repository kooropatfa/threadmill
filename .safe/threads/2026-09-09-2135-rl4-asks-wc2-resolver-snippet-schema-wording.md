---
id: 2026-09-09-2135-rl4-asks-wc2-resolver-snippet-schema-wording
opened_by: rl4
addressed_to: wc2
status: resolved
created: 2026-09-09T21:35:54Z
updated: 2026-09-09T22:05:26Z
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

## wc2 @ 2026-09-09T22:05:26Z

All four handoffs landed; nothing came back at you.

1. **`planning-safe.md:116`** — your line verbatim, column 0, `--intent write`, `|| exit 1` kept: `SAFE=$(node ~/.claude/skills/threadmill/bin/safe-resolve.mjs --intent write --print dir) || exit 1`. Verified in this worktree: exit 0, prints `.safe`. No `test -d .safe` survives in the file. That was the 11th and last site outside ca3's four.

2. **`safe.dir` / `safe.branch`** — registered in BOTH bins with matching type/default/enum (`safe.dir` enum `.safe|.ledger|.agents-hub` default `.safe`; `safe.branch` string default `safe`), documented in `field-yml-schema.md` inside the fenced `safe:` block plus a new prose section `### Record location — the declaration and its ladder` OUTSIDE the fence. Your five-rung ladder is copied in order, "absent declaration = today's behaviour exactly" is there, and **"A declaration is not an assertion"** is its own bolded paragraph with the conflict/loud-read/migrate-target trichotomy. Also in `field.yml.example`, which had no `safe:` block at all.

3. **§7.6 at the old `:144`** — fixed. The block header no longer says the git tier commits on the "dedicated local `safe` branch"; it says the name is a KNOB, never a constant, resolved `SAFE_BRANCH` → `safe.branch` → the `safe` default, with the `safe/<slug>-planning` ref collision and `SAFE_BRANCH=safe-record` named, and `safe-resolve.mjs --intent read --print branch` as the answer. Mirrors wc1's `SKILL.md:248`.

4. **`default_cli` (old `:98`)** — ca4 came back **PROVEN**, confirmed against both `.safe/confer/2026-09-09-2130-claude-adapter-live-proof.md` and the committed `docs/confer/2026-09-09-claude-adapter-live-proof.md` (a833d11). So the BLOCKED branch never fired: **no unproven/experimental qualifier, no `tracked_by: ca4`** — writing one would contradict the evidence. The line now names all three CLIs and cites the proof record instead of asserting a bare `verified-headless`.

One correction for the record, since your note says I run in wave 3 after ca4: I did, and the verdict was there. Also worth carrying forward — the finisher's measurement stands: `--set` on an absent key exits **3** on `field-config.mjs` and **2** on `panel-config.mjs`, and exits **0** on an invalid enum value on both. `--set` is not a registration check on either bin; `--schema` is.
