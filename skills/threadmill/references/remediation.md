# Remediation loop — fix what you detect → ticket → escalate (section 4d)

By default, an agent (Threadmill or Peasant) **fixes everything it detects** — bugs, errors, problems in
any role, not only its own workflow. Everything it finds is, by default, its to fix. The only
exceptions are the stop-and-ask boundary below. Self-improvement (fixing a flaw in the agent's own
workflow so it can't recur) is **one branch** of this loop, not the whole of it.

**Start signal:** any detected error — `last_exit_code != 0`, a failing test/CI, a `human-escalations/`
entry, a caught hang (`peasant-comms.md`), an inconsistency noticed in another module, a broken link,
a flaky check. On any of these, walk the decision below in order.

---

## 1. Is it a flaw in MY workflow? → fix + persist (self-improvement)

A workflow flaw is the agent's own *way of working* failing, not the product. Examples:
- ran an interactive command in the foreground (hung on a prompt — catalogue C3);
- skipped `safe-run.mjs` and so didn't notice a command failed (C1);
- blocked on a thread while holding a lock (a deadlock contributor — `safe-protocol.md` 4a prevention);
- forgot `quiet_until` before a long build (caused a false dead-peasant alarm);
- skipped the fence re-check before DDL (4b);
- a branch-switch / stray-branch mishap mid-session (verify the branch before *every* commit, not after).

If yes:
1. **Root-cause** — the actual cause, not the symptom (`superpowers:systematic-debugging` where
   `[cap:superpowers]` is present; otherwise reproduce, bisect, and state the cause in one sentence
   before fixing).
2. **Fix it now**, within the autonomy contract and worktree isolation.
3. **Persist so it can't recur**, by durability:
   - repo-specific gotcha → a `quirks` entry in `field.yml` (the next session reads it);
   - a gap in a contract rule or a bug in the tooling → **the self-improvement route** below: a PR
     against the tool's own repo;
   - a cross-session pattern worth remembering → project memory;
   - durable knowledge / "why" → the Brain (section 4 below).
4. **Log** the self-fix (section 4).

**The orchestration loop itself is not exempt.** A flaw detected in the loop that runs the run —
e.g. minute-cadence commits landing on the record branch (`safe-protocol.md` → *Where the safe
lives*), a monitor that wakes only on events (and so never notices silence), bin tooling silently
assumed to exist in the consumer repo — is a category-1 workflow flaw like any other. Fix forward
via the safe protocol: move minute-grade telemetry to the beat tier, run the tooling preflight
before relying on bin scripts (`safe-protocol.md`), and take the self-improvement route below for the
skill-side fix.

### The self-improvement route — one route, a PR against the tool's own repo

A defect in the tooling itself — a Threadmill bin, a reference rule that contradicts the code, a
skill instruction that misleads, a Brain pipeline step — is fixed **in the tool's own repository**,
never in place:

1. **Open a PR against the repo that owns the tool** (`kooropatfa/threadmill` for the engine and its
   skills, `kooropatfa/brain` for the Brain engine or knowledge pipeline). The PR carries all three:
   the **writeup** (what was observed, exact file / line / command, the reproduction, why it is
   wrong), the **fix**, and a **regression test** that fails without the fix.
2. **The agent opens it; a human lands it.** Never merge or approve your own tooling PR.
3. **Never hand-edit the INSTALLED skill copy** (`$THREADMILL_SKILL_ROOT`, e.g.
   `~/.claude/skills/threadmill`). An in-place edit is unreviewed, untested, invisible to every other
   machine, and silently overwritten by the next update. Work around the defect in your own run if you
   must, and say so in the PR.
4. **Record the event as well.** A `human-escalations/` entry (`type: self-improvement`, section 4)
   records *that* it happened and links the PR; the PR carries the fix. The escalation is the audit
   trail, never a substitute for the PR.

This is the same obligation `references/handoffs.md` → *Obligation to escalate suspicions* states from
the handover side; there is one route, not two.

---

## 2. Any other detected bug/error → scope + blocking decision

For a bug that is not your-own-workflow (feature, domain, infra, another role), decide by **scope** and
whether it **blocks finishing the current task**:

- **In scope of the current ticket** → just fix it now (autonomy contract + worktree isolation), atomic
  commit, like any other work.
- **Out of scope BUT it blocks finishing the current task** → the fix becomes part of the (shared)
  task: fix now, on the same branch / in the same commits, and note in the PR that it was necessary to
  finish. Do not spin a separate ticket for something you had to fix to ship the current one.
- **Out of scope AND non-blocking** → **file a new safe-ready ticket** ("Filing a discovered
  ticket" below) instead of quietly folding it into the current commit. This protects atomic
  commits and scope cleanliness.

**The deterministic blocks-vs-not test** (so the boundary isn't fuzzy — and to prevent scope-creep):
ask *"Can my `done_when` be met without this fix?"*
- **Yes** → it's non-blocking → **ticket** (even if the fix looks small — small + unrelated still
  pollutes the PR).
- **No** → it's blocking → **fix in the shared task.**

Do **not** rationalize unrelated work as "blocking" to justify enlarging the PR. If you're unsure
whether it blocks, default to **ticket** — a tracked follow-up is cheaper to undo than a polluted PR.

**`owns`-collision check (multi-agent):** before touching a fix, check whether the buggy file falls
under **another agent's `owns` glob** (read from `agents/*.json`). If it does, you do **not** edit it
directly even if you could — open a thread to that agent, or file a ticket addressed at their scope.
Editing another agent's `owns` is on the stop-and-ask list. (Single-agent run: no other `owns`, so
this never triggers.)

---

## 3. Stop-and-ask boundary (the only exceptions to "fix it yourself")

Escalate / open a thread instead of acting when the fix requires:
- a **product decision** or a change to a feature's **behavior**;
- an **irreversible act** (the autonomy-contract stop-and-ask list in `SKILL.md`, long form in `references/phases.md`);
- changing the **shared skill** (that goes through the self-improvement route above — a PR a human
  lands, never an edit in place) or **`field.yml`** knobs (a `quirks` entry is the one sanctioned
  self-edit; anything else is proposed via `human-escalation`);
- touching **another agent's `owns`** glob in a colliding way.

Everything else: fix it. This *extends* the autonomy contract's default-to-acting — it does not loosen
the stop-and-ask list. Irreversible and product decisions still go to the user.

---

## 4. Document everything (hard)

Every remediation leaves a trail, sized by durability:

- **Brain — durable knowledge & decisions** (root-cause, the "why," repeatable patterns). The Brain is
  a dedicated vault repo mounted **read-only** (submodule pinned to a commit), so you never commit to
  it from the product repo. **You open a PR against the Brain repo, decoupled from the code PR** — the
  accepted mechanism from `docs/brain-org-roles-and-rhythm.md` §2 (lines 28–29) and §7 (line 141):
  *"Knowledge edits open a PR against the Brain repo, decoupled from code PRs."* File the note into the
  matching dimension (`technical/`, `product/`, …) per the vault structure in that doc's §7; if a
  decision was made/reversed, it's an ADR in `decisions/`. If a Brain repo isn't wired up in this
  project yet, record the durable note in project memory and say so in the escalation, so it can be
  PR'd into the Brain once it exists.
- **`human-escalations/<ts>-<type>-<topic>.md` — operational audit** (always, for any remediation), with
  `type` one of `self-improvement | bug-fixed | bug-filed | blocking-fix`:

  ```markdown
  ---
  type: bug-filed            # self-improvement | bug-fixed | blocking-fix | bug-filed
  agent: m3
  created: 2026-06-05T15:20:00Z
  ref: .safe/backlog/2026-06-05-1520-null-deref-in-parser.md     # ticket / commit / brain-PR
  ---
  # What
  <one line: what was detected>
  # Root cause
  <the actual cause, not the symptom>
  # What I did
  <fixed now in shared task | filed ticket | opened tool-repo PR (link) | opened Brain PR>
  # Persisted where
  <quirks / memory / Brain PR link / ticket path>
  ```
- **Ticket in `backlog/`** (case 2c) + **`quirks` in `field.yml`** (repo gotcha) + **project memory**
  (cross-session pattern) — by durability, as above.

---

## Filing a discovered ticket (`<SAFE>/backlog/`)

The ticket format is defined **once**, in **`references/backlog.md`** — naming
(`YYYYMMDD-HHMM-slug.md`, UTC), the nine-key frontmatter
(`id/title/status/type/origin/priority/created/updated/cites`), the lifecycle, and the atomic
write/read contract. This section defers to that contract and adds only the remediation-specific
rules:

- A discovered bug files as **`type: defect`**, and **a defect requires a real, reproducible bug —
  its `## Repro` section is mandatory** (exact steps / failing command + output / the line and
  condition). No repro → not a ticket: cosmetic nitpicks become a note in the PR or a `quirks`
  entry instead (this is the threshold that prevents a flood of low-value tickets).
- Make it safe-ready for a cold pickup: `## Proposed fix` (the most likely fix, as intent +
  constraints — not code; the taker decides implementation), `## Done when` (one testable
  sentence), and `## Out of scope` bullets.
- Set `origin` to the discovering context (e.g. `run:<branch> · agent:<id>`) and `cites` to
  whatever anchors the finding (spec section, decision id) — `[]` if none.

The Threadmill sees `backlog/` during triage and can launch a peasant on a ticket in a future wave, or
fold it into roadmap planning.

---

## Threadmill-specific: the fleet learns

When the Threadmill sees a **repeated** pattern across peasants (e.g. three different peasants caught on
the same cause — say all three ran an interactive command in the foreground, catalogue C3), it treats
that as a flaw in the **brief it issues to peasants**, not three isolated incidents. It:
1. fixes the brief for the next wave (e.g. adds "never run interactive commands in the foreground; use
   `safe-run.mjs`" to the launch instructions);
2. logs a `self-improvement` escalation;
3. if the lesson is durable, opens a Brain PR so the knowledge outlives this run.

This closes the loop: individual peasants self-remediate, and the orchestrator improves the system that
produces them.
