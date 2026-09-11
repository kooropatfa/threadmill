# Handoff — Fleet-class self-remediation must propagate to live peers (not just persist)

> **For the agent fixing the `threadmill` skill.** This is a real protocol gap caught in a live run, not
> a hypothetical. It must be fixed. The handoff is self-contained: it states the problem, the exact
> root cause with file/line anchors, the design decision already made (with the human), and a
> concrete, testable implementation across the skill's files. You should be able to execute it
> without further context — but read the "Why" so you don't fix only the symptom.

---

## 0. TL;DR

When a Peasant self-remediates a problem that is **environmental / fleet-class** (every parallel
agent on the same machine/run will hit it too — a broken `gh` token, `GH_TOKEN` shadowing the
keyring, the machine sleeping, a missing `_hub` worktree), today's skill tells it to **persist the
fix** so it can't recur — but **every persistence channel is passive** (`field.yml` quirks, a Brain
PR, project memory, an escalation file). **None of them actively wakes the other agents working
right now.** So agent A fixes itself, says nothing, drives on; agents B…N each slam into the
identical wall and re-diagnose from scratch — often wrongly.

**The fix:** add a distinct remediation branch — *fleet-class fix* — that **does two things at once**:
1. **Propagate actively** — open a `broadcast` hub thread ("I hit X, here's the fix, apply it to
   yourself") that every agent reads at boot-triage **and** at each wakeup, *before* it can hit X.
2. **Persist durably** — append the env fix to the **Threadmill env-quirks note**
   (`docs/agent-env-quirks.md` in the threadmill repo, alongside the skill), not only to `field.yml`.

Decisions already locked with the human (do not re-litigate): **durable knowledge → the Threadmill
env-quirks note** (`docs/agent-env-quirks.md` — env-quirks are fleet/machine knowledge, NOT product
knowledge, so they live with Threadmill, not in a per-project Brain); **active propagation → broadcast
thread consumed at boot-triage AND every wakeup**.

> **Note — this supersedes an earlier draft assumption.** An initial version of this handoff said the
> env-quirks note should live in the Brain. The human corrected that: the Brain is reusable *per
> project* and holds *product* knowledge; environment quirks are about the *agent fleet / machine* and
> would not (and should not) travel to another project's Brain. They belong in the threadmill repo.

---

## 1. What actually happened (the incident)

A 6-agent run (`m1`…`m6`) building the Hooper Brain. Two Wave-1 peasants, `m1` and `m2`, both needed
`gh`/`git` to push and open PRs.

- **`m1`** found its `gh` credential worked from the keyring and merged its PR cleanly. It did the
  standard thing: finished, set `status: done`. It did **not** broadcast anything about auth, because
  *from m1's point of view nothing broke* — its keyring token was simply valid.
- **`m2`** hit `gh auth status` → "token invalid", `git` → "Device not configured", and `gh` raising
  `tls: failed to verify certificate: x509: OSStatus -26276`. m2 spent a full diagnostic cycle and
  concluded **"TLS / system trust-store failure"** — which was **wrong**: m1's `gh` was talking to
  the *same* `api.github.com` from the *same* machine at the same moment with no cert problem. The
  real cause was almost certainly a stale `GH_TOKEN`/`GITHUB_TOKEN` env var **shadowing the keyring**
  (m1 read from `(keyring)`, m2 from `(default)`), which also explains why m2's device-flow re-login
  didn't help (device-flow writes the keyring; the env var keeps overriding it).
- The human noticed and asked m1 to talk to m2 **through the hub**. m1 opened a `broadcast`-style
  thread to m2 with the correct diagnosis and a 3-command triage. **But that only happened because a
  human manually brokered it.** The protocol never made m1 do it.

**The damage pattern, generalized:** N agents, one environmental fault, N independent (re-)diagnoses,
at least one of them wrong, and a human forced into the loop to relay between agents that share a hub
and *could* have talked. That is exactly the failure the hub exists to prevent.

---

## 2. Root cause in the skill (precise anchors)

The editable skill is symlinked: `~/.claude/skills/threadmill → /Users/m/projects/threadmill/skills/threadmill`.
Edit the files under `/Users/m/projects/threadmill/skills/threadmill/`.

1. **`references/remediation.md` §1 ("Is it a flaw in MY workflow? → fix + persist")** — its step 3
   "Persist so it can't recur" lists four channels: `field.yml` quirks, a proposed SKILL change via
   escalation, project memory, the Brain. **All four are write-and-forget. None notifies a live
   peer.** The section also frames self-remediation as *"a flaw in MY workflow"* — which **miscategorizes
   environmental faults**: a broken token isn't m2's *way of working*, it's the shared environment.
   There is no branch for "this will hit my peers too."

2. **`SKILL.md` self-remediation section (around line 206)** mirrors the same passive list
   (`quirks` / propose-SKILL / memory / Brain) and the same MY-workflow framing. Same gap.

3. **`references/hub-protocol.md` boot-triage (lines 72–74)** *does* tell an agent to read
   `addressed_to: broadcast` open threads at boot — **so the consumption half of the mechanism already
   exists.** What's missing is (a) the **production** half (remediation never tells a fixer to *emit*
   a fleet-class broadcast) and (b) **re-triage at every wakeup, not only at session boot**, so a
   long-running agent picks up a broadcast that lands mid-run.

4. **No concept of a "fleet-class fix"** anywhere, and **no env-quirks knowledge location** — the
   Brain is mentioned as a persistence target but there's no named note for environmental fixes that
   future agents read at boot.

**In one line:** the skill knows how to *persist* a self-fix and how to *consume* a broadcast, but
never connects the two for environment-class problems, and never makes propagation mandatory.

---

## 3. Design decisions already made (locked)

| Question | Decision | Why |
|----------|----------|-----|
| Where does durable "how to fix X" knowledge live? | **Threadmill env-quirks note**: `docs/agent-env-quirks.md` in the threadmill repo, alongside the skill. (A stub already exists.) | Env quirks are **fleet/machine** knowledge, not product knowledge — they must NOT live in a per-project Brain (which is reusable per project and would not carry them across). They belong with Threadmill. `field.yml` is repo config, not a knowledge base. |
| How does a fixer actively notify live peers? | **`broadcast` hub thread, `status: working`, NO `blocked_on`** (so it creates no wait-for edge → cannot deadlock). Every agent applies it at **boot-triage and at each wakeup**, *before* hitting the problem. | Purely file-based, async, no central bottleneck. Reuses the existing broadcast-consume path; just adds the produce side + wakeup re-triage. |

Both are the **recommended** options the human picked. Implement exactly these; don't substitute a
`known-fixes/` hub dir or a `field.yml`-only approach.

---

## 4. What to change (concrete, testable)

> Follow `superpowers:writing-skills` for the edits. Keep the skill's terse voice. Don't bloat SKILL.md
> — put mechanics in `references/`, leave a one-line pointer in SKILL.md.

### 4.1 `references/remediation.md` — add the fleet-class branch

Insert a new subsection (between §1 self-improvement and §2 scope decision), e.g. **"§1b — Is it
fleet-class? (will my peers hit it too?) → propagate + persist."** Required content:

- **Definition / test.** A fix is **fleet-class** when the cause is in the *shared environment*, not
  this agent's code or workflow — so any parallel agent on the same machine/run will hit the identical
  fault. Litmus: *"If a sibling agent ran my last failing command right now, would it fail the same
  way for the same reason?"* yes → fleet-class. Canonical examples: broken/expired `gh` token,
  `GH_TOKEN`/`GITHUB_TOKEN` env shadowing the keyring, machine sleeping (every heartbeat stale at the
  same timestamp — see `peasant-comms.md` D2), missing/!shared `_hub` worktree, a toolchain/runtime
  absent, a proxy/cert/network condition, a rate-limit hitting a shared account.
- **Two mandatory actions, in one motion:**
  1. **Propagate (active):** open `threads/<ts>-<id>-asks-broadcast-<topic>.md`,
     `addressed_to: broadcast`, **`status: working`** for the opener, **no `blocked_on`** (FYI, not a
     request — zero wait-for edge, cannot deadlock). Body must contain: **Symptom** (the exact error
     other agents will see, verbatim — e.g. the `OSStatus -26276` string), **Root cause** (what it
     really is, with the evidence that rules out the obvious-wrong cause), **Fix** (copy-paste
     commands), and **Verify** (how a peer confirms it worked). One commit via `bin/hub-write.mjs`.
  2. **Persist (durable):** append an entry to the **Threadmill env-quirks note**
     (`docs/agent-env-quirks.md` in the threadmill repo). Same Symptom/Cause/Fix/Verify/First-seen shape.
- **Do NOT mark yourself blocked** and do NOT wait for acknowledgement — propagation is fire-and-continue.
- Cross-link: "self-improvement (§1) persists; **fleet-class (§1b) persists *and* propagates** — the
  difference is whether peers are exposed *right now*."

### 4.2 `SKILL.md` — extend the self-remediation list + one-line pointer

In the self-remediation section (~line 206), add a fleet-class line to the decision order, e.g.:

> 1b. **Is it fleet-class** (a shared-environment fault every parallel agent will also hit)? → **fix
>     now, then in one motion (a) broadcast the fix to all agents** (`addressed_to: broadcast`,
>     `status: working`, no `blocked_on`) so peers apply it *before* they hit it, **and (b) persist it
>     to the Threadmill env-quirks note (`docs/agent-env-quirks.md`).** Active propagation, not just
>     passive persistence (`references/remediation.md` §1b).

Keep it to a couple of lines; the mechanics live in `remediation.md`.

### 4.3 `references/hub-protocol.md` — close the consumption side

- **Boot-triage (lines 72–74):** add that a `broadcast` thread tagged as a **fleet-class fix** must be
  **applied to the agent's own environment immediately if not already applied** (idempotent — check
  before acting), not merely "decide if in scope." A fleet-class broadcast is in scope for *everyone*.
- **Add explicit wakeup re-triage:** state that boot-triage **also runs on every wakeup**, so an agent
  that was already running when the broadcast landed still picks it up. (Today it's framed as a
  session-start ritual; make "and every wakeup" explicit for broadcasts.)
- Optionally define a frontmatter tag, e.g. `kind: fleet-fix`, so these threads are unambiguous to
  scan and so the consume-side check ("apply if not applied") keys off it.

### 4.4 Threadmill env-quirks note (the persistence target — STUB ALREADY EXISTS)

A stub is already in place: **`docs/agent-env-quirks.md`** in the threadmill repo, seeded with the
`gh`-auth quirk and the entry shape (**Symptom / Root cause / Fix / Verify / First seen**). Your job:
(1) wire the boot ritual / Phase 2.5 environment bootstrap to **read it and apply relevant fixes**
before work starts, so a fix learned in run N is available at boot in run N+1; (2) reference it from
`remediation.md` §1b as the durable persistence target. Do **not** move it into a Brain — env quirks
are fleet/machine knowledge, not product knowledge (see §0 note).

### 4.5 (Recommended) seed `field.yml` `quirks` with the `gh`-auth case now

As a per-repo stopgap, add a `quirks` entry to the consumer repo's `field.yml` capturing the
`gh`/`GH_TOKEN` diagnosis (Symptom/Cause/Fix/Verify from §1 above). This is the stopgap; the durable,
cross-run home is the Threadmill env-quirks note (`docs/agent-env-quirks.md`, §4.4).

---

## 5. Acceptance criteria (how to know it's fixed)

- [ ] `remediation.md` has a clearly-named **fleet-class** branch with the litmus test, the
      `gh`-auth example, and the **two mandatory actions** (broadcast + env-quirks note), explicitly
      stating no `blocked_on` / no waiting.
- [ ] `SKILL.md` self-remediation order includes the fleet-class step pointing at `remediation.md` §1b.
- [ ] `hub-protocol.md` boot-triage (a) treats a fleet-class broadcast as in-scope-for-all and
      "apply if not yet applied", and (b) runs on **every wakeup**, not only session start.
- [ ] `docs/agent-env-quirks.md` (the stub) is wired into boot/Phase-2.5 (agents read + apply it)
      and referenced from `remediation.md` §1b as the durable persistence target.
- [ ] A `field.yml` `quirks` stopgap for the `gh`/`GH_TOKEN` case exists.
- [ ] **Walkthrough test passes:** trace the incident through the *amended* skill and confirm that
      m1, upon resolving its own auth, would be **required** by §1b to broadcast + persist, and that
      m2 at its next wakeup-triage would **auto-apply** the fix before re-diagnosing. If the amended
      text doesn't force both, it's not done.

---

## 6. Out of scope / guardrails for the fixer

- **Don't** build a daemon, a central notifier, or have the Threadmill poll-and-relay — the human chose
  the file-based broadcast + boot/wakeup-triage path precisely to avoid a central bottleneck.
- **Don't** put fleet fixes in a new `known-fixes/` hub dir or in `field.yml` *instead of* the Threadmill
  env-quirks note — the hub is ephemeral per run; `docs/agent-env-quirks.md` is the durable cross-run
  memory. (A `field.yml` quirk is only the per-repo stopgap in §4.5.) And **don't** route them into a
  per-project Brain — they're fleet/machine knowledge, not product knowledge (§0 note).
- **Don't** make the broadcast a blocking request (`status: broadcasting_help` + `blocked_on`) — that
  would create wait-for edges and risk the very deadlocks `hub-protocol.md` §4a guards against. It is an
  FYI: `status: working`, no `blocked_on`, fire-and-continue.
- **Don't** edit the shared skill silently from inside a run — per `remediation.md` §1, skill changes
  are user-facing; propose/execute them deliberately (this handoff *is* that deliberate change),
  pairing with `superpowers:writing-skills`.

---

## 7. Reference: the broadcast thread m1 *should* have auto-emitted

Concrete shape to model the §1b mechanic on (m1 actually sent a targeted version of this only after a
human asked):

```markdown
---
id: 2026-06-09-0040-m1-asks-broadcast-gh-auth-fix
opened_by: m1
addressed_to: broadcast
kind: fleet-fix
status: open            # opener's own agent status stays `working`, blocked_on: null
created: 2026-06-09T00:40:00Z
tags: [auth, gh, tls, fleet-fix]
---

## m1 @ 2026-06-09T00:40Z

FLEET-CLASS FIX — apply to yourself before you push/PR. Not blocking anyone.

**Symptom:** `gh auth status` → token "invalid"; `git` → "Device not configured"; `gh` may raise
`tls: failed to verify certificate: x509: OSStatus -26276`.

**Root cause (NOT TLS):** a stale `GH_TOKEN`/`GITHUB_TOKEN` env var shadows the keyring credential
(`gh` prefers env over keyring). Evidence it's not the trust store: a sibling agent's `gh` reaches
the same `api.github.com` from the same machine with no cert error. Device-flow re-login doesn't help
because it writes the keyring while the env var keeps overriding it.

**Fix:**
    echo "GH_TOKEN=[$GH_TOKEN] GITHUB_TOKEN=[$GITHUB_TOKEN]"   # if either is non-empty:
    unset GH_TOKEN GITHUB_TOKEN

**Verify:** `gh auth status` flips to `(keyring)` and `gh api rate_limit` returns 200.
```
