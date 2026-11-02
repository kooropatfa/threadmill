# Work in public — work item, status at the origin, pings, sign-off

The team must be able to see **what** an agent is working on, **why**, and **how far along** it is,
without asking the operator. Threadmill's safe makes the work durable; this contract makes it
**visible**. It applies to every run, single-agent or multi-agent. In a multi-agent run, the
Threadmill owns all outward messages. Peasants never post to humans directly: they surface
transitions through the safe, and the Threadmill relays them.

Knobs: `field.yml visibility:` (schema in `field-yml-schema.md`). With the block absent, the
defaults below apply.

## 1. Anchor the work to a work item (entry, at most one question)

Before Phase 2 (worktree), resolve the **work item**: the issue, story or ticket the work belongs to.

1. **Look first, ask second.** In this order, look for:
   - the prompt itself: a URL, `#123`, `ABC-60`;
   - the branch name;
   - the Slack thread or issue the request came from;
   - an existing PR for the branch;
   - the newest handoff.

   If you find one, record it and **don't ask**.
2. **Not found → ask once**, folded into the entry gate (never mid-run). Ask: *which story/ticket is
   this — link? or should I open an issue for it?* Offer three options: paste a link · open one for
   me (`gh issue create` on the repo, or the connected tracker) · no ticket (private spike).
3. **"No ticket" is honored, and recorded** as `work_item: none (<reason>)`. It is never silently
   dropped.
4. **Record it everywhere a reader lands:**
   - the handoff header (`references/handoffs.md`);
   - `.agent-session.md`;
   - `resume.work_item` in the agent file;
   - the PR body (`Closes #N`, or the ticket link on the first line).

## 2. Report status where the context came from

The **origin** is where the request was born: a Slack thread, an issue, a PR comment. Status goes
**back to the origin, threaded**, and to the work item when that is a different place.

- **Report on material transitions only:**
  1. started (one line: plan + branch);
  2. PR opened (link);
  3. blocked or needs a decision (what, from whom);
  4. done (merged, deployed, or handed over).

  Never post routine progress. The safe and the beat tier carry that.
- One thread per piece of work: reuse the origin thread, don't start a new one.
- Record the origin (`origin: slack:<channel>/<thread_ts>` · `issue:<url>` · `pr:<url>`) in the
  handoff so a successor session reports to the same place.

## 3. Ping the people who are waiting

**Stakeholders** are:
- whoever asked;
- whoever is blocked by this work (named in the thread or ticket, or a `depends_on` owner);
- the assigned or requested reviewers;
- anyone the operator names.

Collect them at entry and keep the list in the handoff.

**@-mention them the moment there is something for them:**

| Event | Who |
|---|---|
| ready for **review** (PR open, finisher done) | reviewers |
| ready to **use** (merged / deployed / released) | requester + everyone blocked by it |
| ready to **take over** (handoff written) | the person taking over |
| **blocked on them** (a decision, access, an answer) | that person only |

Rules:
- One ping per event per person, in the origin thread, on the PR, or on the ticket.
- Never DM someone who is not already part of the conversation without asking the operator.
- Never ping for routine progress.

## 4. Sign what you send on the operator's behalf

Every message to a human that goes out through the operator's account ends with a signature line.
This covers Slack messages, PR and issue comments, and review replies.

```
— Marek's Claude
```

- Template: `visibility.sign_off` (default `"{first_name}'s Claude"`).
- `{first_name}` comes from `git config user.name` (first word).
- Commits and PR descriptions already carry the harness attribution trailers. They do not need the
  signature, but a PR **comment** does.
- Never post in a way that reads as the operator writing personally.

## 5. Authorization and degraded mode

- **Pre-authorized** (no confirmation needed while `visibility.report_to_origin` / `visibility.ping_stakeholders` are true — the default): replies in the origin thread;
  comments on the run's own PR and work item; @-mentions of the stakeholders above.
- **Ask first:** a new channel, a DM to someone outside the conversation, or a message to an
  external party. These count as outward-facing actions under the autonomy contract.
- **Missing capability** (no Slack connector, tracker not reachable, `gh` not authenticated): never
  fail the run, and never skip silently.
  1. Write the exact message, already signed, into the handoff's `## Outbox` section, with its
     destination (`- to: <origin> — "<message> — <Name>'s Claude"`). With nothing pending, the
     section holds the single line `- none`.
  2. Tell the operator in one line where to post it, or which connector to connect.

  `/threadmill-resume` surfaces a non-empty Outbox to the operator first.
- See the capability matrix in `agent-runtime-adapters.md` (`[cap:post_to_chat]`, `[cap:tracker]`).
