# Waiting for a long gate with `pgrep -f <script name>` kept lanes asleep for half an hour

**Reported:** 2026-09-16, from a nine-lane Threadmill run on familyhub (payment register).
**Severity:** wasted sessions and a status table that lies - a lane looks busy long after its work
finished. Nothing is corrupted.
**Status:** skill text fixed (`references/peasant-comms.md`, clock 1, long operations).

## What was observed (agent's own report, trusted as an observation)

A Peasant waited for its own long gates with:

```sh
until ! pgrep -f 'verify-migrations.sh'; do sleep 30; done
```

It found a dozen such loops still sleeping **25-38 minutes** after the gates they waited for had
finished, and killed them by PID while freeing its ports. Sibling lanes in the same run were running
the same gate script (`verify-migrations.sh`, each on its own Postgres port), so the string was not
unique to the waiter's own job.

## What I could and could not reproduce (orchestrator, same machine, sandboxed harness)

- **Could not** reproduce the "pattern matches the waiter's own command line" explanation: a loop
  whose own `zsh -c` arguments contain the pattern exits immediately.
- **Could not** reproduce a cross-process match either: with a live `zsh -c "sleep 25 #
  verify-migrations.sh lane-other"` running, `pgrep -f 'verify-migrations.sh'` returned **0** matches,
  while `ps -eo args` showed that process' full argument list. So under this harness `pgrep -f` may see
  nothing at all, which makes a name-based wait fall through EARLY rather than hang.

So the precise mechanism behind the 25-38 minutes is **not established**, and the writeup does not
claim one. What is established, and is enough to change the guidance: **the exit condition of a
name-based wait is not tied to the job the agent started.** Depending on what else carries that name
and what `pgrep` can see, it can hang or it can return instantly - both are wrong answers about your
own job.

## The rule that replaced it

1. Wait on the job you started: `run_in_background`, or a recorded PID polled with `kill -0`.
2. Or wait for a marker the job appends last (`echo "<step> exit=$?" >> "$LOG"`), which belongs to one
   job and cannot be satisfied by a sibling lane.
3. If a name is unavoidable, make the pattern unique to the lane (own log path, own port, own scratch
   dir) - never the bare script name every lane shares.

Plus: bound every loop and report TIMEOUT at the cap (the same run lost a Peasant for 14.5 h to an
uncapped `until [ -f <marker> ]`), and clean up by recorded PID - `pkill -f` is already forbidden and
had killed a sibling's build earlier in this project.
