# A finished Peasant kept announcing a handover item the Threadmill had already done

**Reported:** 2026-09-16, from a nine-lane Threadmill run on familyhub (payment register).
**Severity:** a human reads a completed step as outstanding and can repeat it. The step in this case
was "apply migration X on the staging database" - re-applying a migration is the operation the skill
already devotes a whole traps table to. The noise (four identical reports in an hour) is the smaller
half.
**Status:** fixed in the skill text - `references/handoffs.md` gains a **Handover items** section with
owners and ticks, `references/peasant-comms.md` gains "a finished member's report is a snapshot".

## What happened

A Peasant (lane b02) finished its milestone, opened its PR, and its closing report ended with:

> One human step remains: apply `20261126000000_...` to bs-stg singly via `apply_migration`, then run
> the `pg_proc` check in its header.

The orchestrator did exactly that within minutes, and verified it (`select 1 from pg_proc ... ->` 1,
and the row present in `supabase_migrations.schema_migrations`). But the agent had also armed several
waiters against logs whose jobs had ended; each one timing out woke it again, and **each wake-up
re-emitted the same closing snapshot** - including the "one human step remains" line. It arrived four
times over the following hour. The agent was not wrong at the moment it wrote it; it simply had no way
to learn that the item was done, and no place to look.

The orchestrator had to say "this is stale, it is already applied" to the user each time - and the
user's objection was the right one: **this must not be able to happen.**

## Why the existing rules did not cover it

- The handoff had a "Notes for a successor" section and a per-agent table, but **no place where an
  item owed BY the orchestrator TO a member lives with a state**. The item existed only in the
  member's chat report, which is immutable and re-deliverable.
- Nothing told a woken member to re-read the record before restating its closing lines.
- Nothing told the Threadmill to treat a re-delivered report as an echo rather than as current state.

## The fix

`references/handoffs.md` - new **Handover items** section: every item a member cannot do itself
(remote migration, deploy, secret, a proof needing a credential the member must not hold) is written
there as an unchecked checkbox with an owner and the check that proves it done. The member writes it
before reporting; the Threadmill ticks it in the same step it performs it, with what it measured.

`references/peasant-comms.md` - new **2b**: a finished member's report is a snapshot, not a status. On
any wake-up after finishing, re-read Handover items and stay silent about ticked lines; the Threadmill
compares an incoming report against the ticks before relaying it; kill your own armed waiters when you
finish, so the echoes stop at the source.

## Related

- `docs/bugs/2026-09-16-name-based-wait-loops.md` - the waiters that produced these wake-ups.
- The traps table in the production runbook of the affected project exists precisely because
  re-applying a migration is not safe in general; that is why a stale "apply this" line is a hazard
  and not just chatter.
