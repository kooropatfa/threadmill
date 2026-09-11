---
id: 20260911-0730-a-raw-nul-byte-hides-the-panel-from-every-grep
title: "threadmill-panel.mjs carries ONE raw NUL byte, so rg and grep treat the largest bin as binary and every text audit of bin/** silently skips it"
status: open
tracked_by: "unassigned — the panel's owner (threadmill-panel.mjs is cs7's, then cs9's this run); cs8 found it and does not own the file"
type: defect
priority: medium
created: 2026-09-11T07:40:00Z
updated: 2026-09-11T08:40:00Z
origin: "run:clear-the-shelf · found by cs8 at 07:39Z — S105-cs8's one-definition audit found a copy of the identity parse that rg, grep and the wave-0 triage had all missed"
cites: ["backlog:20260812-0100-finisher-deferred-consolidation", "backlog:20260911-0720-the-panel-keeps-a-fourth-agent-id-parse"]
---
id: bk-a-raw-nul-byte-hides-the-panel-from-every-grep
slug: a-raw-nul-byte-hides-the-panel-from-every-grep
scope: One literal 0x00 byte sits inside a template literal in `threadmill-panel.mjs` (byte 117000,
  the confer-transcript de-dup key `${cdir}<RAW 0x00>${conferId}`, ~line 1957, present since at least
  488203c). It is a correct separator at runtime, but it makes every line-oriented search tool
  classify the whole 196 KB file as BINARY — and they then skip it SILENTLY, at exit 0 or with a
  plain "no match". Every grep/rg-based audit, triage or reviewer sweep over `bin/**` is therefore
  blind to the largest bin in the tree.
owns:
  - skills/threadmill/bin/threadmill-panel.mjs
  - skills/threadmill/bin/panel-selftest.mjs
done_when: `rg -l 'agent-id' skills/threadmill/bin/` lists threadmill-panel.mjs, and a selftest asserts
  that no file under skills/threadmill/bin/** contains a 0x00 byte.
out_of_scope:
  - Any change to the panel's confer de-dup behaviour (the key's VALUE must stay byte-identical).
  - Adopting lib/session-id.mjs in the panel (that is 20260911-0720).
  - Re-auditing every earlier grep-based triage for what it may have missed (file findings as they surface).

## Repro (read-only, on run/clear-the-shelf @ 7b2dc30 or later)

```sh
cd skills/threadmill/bin
rg -l 'agent-id' .                        # 8 files, exit 0 — threadmill-panel.mjs is NOT listed
rg -n 'agent-id' threadmill-panel.mjs     # "binary file matches (found \0 byte around offset 117000)" — no line
grep -n 'agent-id' threadmill-panel.mjs   # (ugrep 7.8.4, the installed grep) NO OUTPUT, exit 1 = "no match"
rg -n -a 'agent-id:\\s\*' threadmill-panel.mjs   # 1381: the parse — it was there all along
git grep -n 'agent-id:\\s\*' -- threadmill-panel.mjs   # also finds it
```

## Why it matters (measured, not hypothetical)

Backlog 20260812-0100's wave-0 triage counted THREE copies of the `.agent-session.md` identity
parse (scr-audit, safe-write, lib/ownership). There were FOUR: the fourth is in the panel's
`classifyOwnershipMirror` (threadmill-panel.mjs:1381), and it went uncounted because the tool the
triage used cannot see the file. S105-cs8 found it only because it reads `bin/**` with `fs` instead
of shelling out — and its comment now says so. S94's record-dir audit also reads with `fs`, so it is
not affected; any future audit that greps is.

## Proposed fix

Replace the raw byte with its JS escape in the template literal — `${cdir}\u0000${conferId}` —
which yields the IDENTICAL runtime string, so the de-dup keys and every Map lookup are unchanged,
and the file becomes text again. Then add the guard (panel-selftest, or a sibling of safe-selftest
S99): walk `skills/threadmill/bin/**` with `fs` and assert no file contains byte 0x00 — so the next
raw control byte is caught at the commit that introduces it, not by the next audit that misses it.
