# The resume anchor guard strands the SAME agent after an account switch

**Filed:** 2026-09-11
**Reported from:** a real multi-wave run (`grafik dwoch sal`, wave 2) on `familyhub`, where the
orchestrator hit a session limit, the user re-logged into another account to continue **the same
conversation**, typed `/t-r` - and was told to `cd` somewhere else and start over.
**Severity:** `/t-r` refuses the one case it exists for. It aborts with zero writes, which is safe,
but its only remedy is to open a **new** session in another directory - losing exactly the context
`/t-r` was supposed to spare. The user's words: *"przelogowalem sie na inne konto i chce zebys
kontynuowal prace tutaj jako ten sam agent a /t-r mialo pomoc ci w nieszukaniu kontekstu"* - "I
switched accounts and want you to continue here as the same agent; /t-r was supposed to save you
from re-discovering context."
**Status:** OPEN - the defect is live on `main`.
This report is knowledge, NOT a fix: merging it closes no defect. The step it asks to change is
**LOCKED by a user decision (2026-07-02)**, so the fix is a decision for the owner, not something a
reporting agent gets to apply. Only the change that actually lands the fix writes a `Fixed by:` line.
**Related:** `docs/bugs/2026-07-10-isolation-worktree-detaches-peasants.md` (why the Threadmill
creates worktrees itself - which is how an orchestrator ends up writing into a checkout that is not
its own cwd).

## What happened

The orchestrator session was launched in a Superset worktree:

```
session cwd : /Users/m/.superset/worktrees/familyhub/confusion-fluorine
```

That checkout was unusable as the run's integration branch: it sat on a branch whose PR had just
merged, and two other sessions were working in it. So, following the skill, the orchestrator created
a dedicated integration worktree, merged every Peasant into it, and wrote the run handoff **there**:

```
integration : /Users/m/projects/familyhub-worktrees/gds-wave-2   (branch gds-wave-2)
handoff     : docs/handoffs/2026-09-11-grafik-dwoch-sal-fala-2.md
Repo (ABS)  : /Users/m/projects/familyhub-worktrees/gds-wave-2
```

Every write went to `gds-wave-2` through absolute paths; the session never needed to leave its
original cwd to do correct work. Four Peasants landed, all gates green.

Then the orchestrator hit a session limit. The user switched accounts and typed `/t-r` in **the same
conversation**. The runbook's step 4 compared `Repo (ABS)` with the session's toplevel:

```
realpath handoff : /Users/m/projects/familyhub-worktrees/gds-wave-2
realpath here    : /Users/m/.superset/worktrees/familyhub/confusion-fluorine
```

Different, and not a registered worktree of the run -> `REPO ANCHOR MISMATCH - resume ABORTED`, with
`cd /Users/m/projects/familyhub-worktrees/gds-wave-2` as the only way forward.

Nothing was wrong with the checkout. The agent was the same agent, with the whole run in context,
sitting exactly where a re-login puts a Claude Code session. The guard fired on a false positive and
the prescribed remedy destroys the thing resume is for.

## The bug, in three layers

### 1. The template asks for the fact the guard needs - and nothing reads it

`skills/threadmill/references/handoffs.md:46` carries this bullet in the mandatory
`## Filesystem context` block:

```
- **This session's cwd is NOT the repo:** `<abs path of what it actually is>`  <!-- state it whenever true -->
```

That is precisely the datum that distinguishes "a `/clear` dropped me somewhere random" (the case the
guard exists for) from "I am the author of this handoff, back in the cwd I wrote it from" (the case it
refused). Measured: **nothing in the tree consumes it.**

```
$ rg -n "session.s cwd is NOT|This session's cwd" .
./docs/handoffs/2026-07-01-confer-plan-panel.md:5
./skills/threadmill/references/handoffs.md:46
```

Not the resume runbook, not `scr-audit.mjs`, not any bin. The bullet is write-only documentation.
The handoff format anticipates the split between session cwd and run repo; the guard that reads that
same block acts as if the split cannot exist.

### 2. The escape hatch cannot fire for the orchestrator

Step 4 lets a mismatched checkout through only if it is a **registered worktree of the run**: some
`agents/*.json` names it as `worktree`, or `./.agent-session.md` names an agent. Both predicates
describe **Peasant** worktrees.

The orchestrator has none: the skill says the Threadmill "never owns a worktree of its own". So when
the Threadmill's session cwd differs from `Repo (ABS)` - which it does **by construction** whenever
the integration branch lives in a worktree the Threadmill created, rather than in the checkout it was
launched from - there is no predicate under which the orchestrator can pass its own guard.

In this run the predicates were doubly dead, because the run was orchestrated in-session with no
`run.json` and no agent files (layer 3 covers why that was partly the orchestrator's own doing). But
even a run with complete dispatch bookkeeping registers only Peasant worktrees. The orchestrator
resuming from its launch cwd is unrepresentable.

### 3. The remedy assumes `cd` moves the session. It does not.

The abort block ends in `cd <repo-abs>` and "re-run /threadmill-resume there". The runbook adds:
**NO AUTO-CD, NO IN-PLACE OVERRIDE (LOCKED).**

In Claude Code, the shell cwd resets to the session's original cwd after every command. There is no
`cd` the user can type that relocates the conversation. "Re-run there" in practice means **start a new
session in that directory** - a cold agent re-reading the handoff. For a Peasant worktree, or for a
genuinely lost `/clear`, that is acceptable. For the same agent after a re-login, it converts a
lossless resume into a lossy one, which is the opposite of the command's purpose.

## What the orchestrator got wrong, stated plainly

The tool bug stands without these, but they made it fire harder and they are the reporter's own:

- **The handoff omitted `This session's cwd is NOT the repo`.** The template says "state it whenever
  true". It was true and it was not stated.
- **The handoff listed the orchestrator's own session cwd under `Do NOT write these siblings` - and
  the entry was TRUE, which is the interesting part.** Two other sessions really were working in that
  checkout, and the orchestrator really never wrote a file there: every write went to `Repo (ABS)`.
  So "resume from here" and "never write here" were both correct at once. What the handoff failed to
  say is that the two coexist - the missing `This session's cwd is NOT the repo` bullet is what would
  have reconciled them. Without it, the resume guard read the list as corroboration that the cwd was
  wrong.
- **No agent files were written**, following the precedent of the run's previous wave, which
  documented "no `run.json`, no `agents/` - orchestrated in-session". The skill's dispatch bookkeeping
  asks for them.

None of these is caught today. `scr-audit.mjs` checks that `Repo (ABS)` exists and is absolute
(`scr-audit.mjs:522-524`). It does not notice that the author's own cwd appears in the `Do NOT
write` list with no bullet explaining how the author can both resume from it and not write to it -
an under-specified handoff that is detectable from the file alone. Note that the listing itself is
NOT the defect: forbidding writes to the author's cwd is legitimate whenever other sessions share it.

## What the guard protects, which any fix must keep

The guard exists because a `/clear` drops a successor into an arbitrary cwd and a successor that acts
before re-anchoring writes real work into the wrong checkout. That failure is real and the guard is
right to refuse it. The false positive here is narrow: **the resumer is sitting in the exact cwd the
handoff declares as its author's session cwd.** Nothing about that case is ambiguous - the author
asserted it in writing - and the danger (writing into cwd) is avoidable without leaving cwd, by
directing every write at `Repo (ABS)` with absolute paths.

## Proposed fix - for the owner to decide

Offered as a direction, not applied, because step 4 is LOCKED:

1. **Read the bullet the template already mandates.** In step 4, after the realpath compare fails,
   read `This session's cwd is NOT the repo`. If `realpath(<declared session cwd>)` equals the
   resumer's realpathed toplevel, this is the author's own session: **continue**, and print one
   line - `session cwd is the declared author cwd; every write targets <repo-abs> by absolute path`.
   A mismatch against both anchors still aborts, exactly as today.
2. **Make the author write it.** `scr-audit.mjs` refuses a save whose `Repo (ABS)` differs from the
   author's toplevel unless `This session's cwd is NOT the repo` is present and equals that toplevel.
   Today the bullet is optional in practice; this makes it mandatory exactly when it is load-bearing.
3. **Lint the under-specification, not the listing.** When the author's own toplevel appears under
   `Do NOT write these siblings`, `scr-audit.mjs` requires `This session's cwd is NOT the repo` to name
   it. It must NOT refuse the listing itself: a shared checkout is a legitimate no-write zone for its
   own author, and a lint that forbade it would push authors to drop a true warning to pass the gate.
4. **Move step 4 into a bin**, next to `safe-ownership.mjs`, so the anchor decision is computed
   rather than executed by an agent reading prose. Step 5 already works this way (decision 1001) and
   is the reason step 5 has no comparable false positive in this report.

Regression test for 1-3, from this incident: a handoff with `Repo (ABS) = A`, declared session cwd
`= B`, resumer toplevel `= B` must **continue**; resumer toplevel `= C` must **abort**; a save by
author `B` that lists `B` under `Do NOT write` **without** the session-cwd bullet must be
**refused**, and the same save **with** the bullet naming `B` must **pass**.

## Evidence

- Handoff: `familyhub` repo, branch `gds-wave-2`, `docs/handoffs/2026-09-11-grafik-dwoch-sal-fala-2.md`
  (commits `690e9f76`..`bb371611`).
- The abort was issued at 2026-09-11 09:49 CEST, after the orchestrator hit a rate limit (HTTP 429,
  `req_011CewH4xM67aceNJDRNRFxm`) at roughly 09:44.
- The one uncommitted change found at resume time was the orchestrator's own last edit to that
  handoff, made seconds before the limit - verified by diff and by the user's own terminal, not a
  Peasant's work. It was committed after the account switch as `bb371611`.
