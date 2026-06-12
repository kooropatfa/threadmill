# Run handoffs — the resume contract (`docs/handoffs/` in the working repo)

A **run handoff** is the one document a successor agent needs to take over a run cold — after a
restart, a context reset, an account switch, a machine change, or a human deciding to continue
tomorrow. The Ledger answers "what is every agent doing *right now*"; the handoff answers "what is this
whole run *about*, where does it stand, and what happens next." Both must exist; neither substitutes
for the other.

**The test of a good handoff:** a fresh agent that reads ONLY the handoff and then runs the Phase 0
boot ritual can continue the run without asking the user a single re-discovery question.

---

## Where it lives (hard rule)

```
<working repo>/docs/handoffs/<YYYY-MM-DD>-<slug>.md     # committed; travels with the project
```

- **Always in the repo the run works on** — the handoff must travel with the project, so any future
  agent opening that repo finds it. Never in a user-home folder, never in a scratch dir, never only
  in the chat. Traktor deliberately keeps **no local state outside the repo**: the profile is
  `field.yml` (repo root), coordination is `.ledger/` (default branch), worktrees are siblings
  (`../<project>-worktrees/`), and the handoff is `docs/handoffs/` — all of it in or beside the repo,
  nothing in `~`. (When the traktor skill repo is itself the project being worked on, the same rule
  puts its handoffs in its own `docs/handoffs/` — that is the rule applying, not an exception.)
- **Multi-agent run:** the handoff lives **on the default branch**, written via `bin/ledger-write.mjs`
  (`--stage docs/handoffs/<file> --edit-cmd … --message "ledger(traktor): handoff — <what changed>"`),
  same as every Ledger write — so a successor sees it regardless of any feature branch's state.
- **Single-agent run (no Ledger):** the handoff lives in the agent's worktree on the feature branch,
  committed with normal atomic commits (the agent created it, the agent owns it).

## Who writes it (single writer)

- **Multi-agent run → the Traktor, only the Traktor.** Peasants never edit the run handoff; their
  state flows through heartbeat + beacon + threads, and the Traktor distills it. (A peasant that
  wants something recorded for a successor says so in a thread; the Traktor folds it in.)
- **Single-agent run → the agent itself.** You are your own orchestrator.

## What it contains (shape)

STATUS first — a successor must get the picture from the first screen:

```markdown
# Handoff — <run title>

## STATUS (updated on every material transition)
- Last updated: <UTC ISO> by <agent-id>
- Phase/wave: <e.g. wave 2 of 3 running>
- Orchestra: m1 done ✅ · m3 working (implementing event bus) · m4 blocked on m3 ⏳
- Blocked on / waiting for: <nothing | the concrete thing>
- Next step: <the single next action a successor would take>

## The ask (distilled intent)
<what the user actually wants, including decisions already locked — so nobody re-litigates them>

## Task list
- [x] done things   - [ ] open things (checkboxes, terse)

## Decisions made (and why)
<one line each; link threads/ADRs/escalations instead of restating them>

## Notes for a successor
<gotchas, out-of-scope files, where non-obvious things live, what NOT to touch>
```

- The **Orchestra** line duplicates nothing: it is the Traktor's *distillation* (one line per
  milestone), not the raw table — the live table comes from the Ledger on demand.
- Link, don't restate: threads, escalations, backlog tickets, `checklist.md` carry their own detail.
- Keep it under ~2 screens. A handoff that needs scrolling to find "next step" has failed its test.

## Update cadence (Traktor duty)

Update + commit the handoff on **every material transition**: run start (create it — wave 0, before
launching anyone), a wave launched, a milestone flipping `done`, a deadlock broken / lock taken over,
a `human-escalations/` entry, a decision made with the user, a change of plan, run end. Between
material transitions the ~60s monitor cadence does NOT rewrite the handoff (that's the Ledger's job) —
but if a monitor pass changes your *understanding* of the run ("m4 is hung, restarting it"), that is
material: fold it in.

**This session-you also obeys it.** The Traktor's own context can reset like anyone's; write the
handoff as if the next reader knows nothing you haven't committed.

## Relationship to the other state files

| File | Question it answers | Writer | Lifetime |
|---|---|---|---|
| `docs/handoffs/<date>-<slug>.md` | what is this run, where does it stand, what's next | Traktor (or solo agent) | until work done → cleanup |
| `.ledger/agents/<id>.json` | what is agent X doing right now | each agent | the run |
| `.ledger/checklist.md` | which roadmap boxes are ticked | each agent, own section | the run |
| `.agent-session.md` | who am I, my worktree/branch/db facts | each agent, own worktree | the worktree |
| `.ledger/threads/` | agent↔agent conversations | opener (+repliers) | the run |

## Cleanup ritual (handoffs must not accumulate)

A handoff describes **in-flight** work; once the work is finished it is noise that misleads the next
reader. Rules:

1. **Finished = the handoff's own task list is fully done** (work merged/promoted/abandoned — not
   merely "quiet for a while").
2. **Ask the user first, always:** *"Handoff `<file>` describes finished work — delete it?"* Never
   delete a handoff silently; never delete one you didn't verify is finished.
3. On a yes → `git rm` it, one atomic commit (`docs: remove finished handoff <slug>`). Git history
   keeps the full record; no archive folder needed. (User prefers keeping it? Move it to
   `docs/handoffs/archive/` instead — their call, once per project, record it in `field.yml` quirks.)
4. **Boot-time scan:** at run start (and at boot-triage), glance over `docs/handoffs/` — any handoff
   describing work that is verifiably done goes on the cleanup-proposal list in your first report to
   the user. This is how stale handoffs actually get removed: every boot is a sweep.

## Anti-patterns

- **Writing the handoff only at the end of a session.** A handoff written when things are wrapping up
  is a memoir; the value is the one updated *while* things are messy — that's the one that survives a
  crash. Create at run start, update at every material transition.
- **Status only in chat.** Chat dies with the session. If it matters for a successor, it goes in the
  handoff (or a thread the handoff links).
- **A handoff per agent.** One run = one handoff (the Traktor's). Per-agent facts live in
  `.agent-session.md` and `agents/<id>.json`.
- **Putting the live status table in it.** The table is regenerated every monitor pass from the Ledger;
  the handoff carries the distilled Orchestra line + next step, not a snapshot that's stale in a minute.
