---
confer_id: 2026-07-02-1359-meeting-controls-plan
subject: [.safe/planning/index.md, .safe/planning/milestones/m1-docs-contract.md, .safe/planning/milestones/m2-pp-anchoring.md, .safe/planning/milestones/m3-bootstrap-stamp.md, .safe/planning/milestones/m4-protocol-enforcement.md]
participants: [claude, codex]
models: { claude=claude-fable-5, codex=gpt-5.5 }
mode: auto
status: consensus
turns: 5
created: 2026-07-02T13:59:41Z
closed: 2026-07-02T14:05:12Z
linked_artifact: .safe/planning/index.md
---

## Decision / consensus
Pre-dispatch review of the SAFE-READY meeting-controls plan (4 milestones: m1 docs-contract, m2
pp-anchoring, m3 bootstrap-stamp, m4 protocol-enforcement). Verdict: **the milestone partition and
enforcement architecture stand** (launch-time gating + Phase-0 boot step 8; m1→{m3,m4}, m2
independent with names pinned by decisions), but five contract edges were tightened before
dispatch so m3 and m4 cannot implement incompatibly:

1. **Mid-flight stale spec (the one real enforcement hole codex found):** an approved Peasant
   already past boot re-verifies its approval at every **material transition** — the existing
   ≥10-min safety fold and the PR gate — not instantly and not only at next boot. Failed re-check
   ⇒ `waiting_for_human` + `blocked_on approval:<id>`. Explicit sentence: "a mid-flight spec edit
   stops the Peasant at its NEXT material transition, not instantly." Uses only existing hook
   points; strengthens decision 0503 (bounded-interval detection).
2. **Fail-closed rule:** when `workflow.ready_gate` is non-empty, an agent file lacking `approval`
   metadata counts as UNMET approval — closes the stale-paste-block / hand-written-agent-file /
   pre-gate-seed bypass. Gate `[]`/absent ⇒ exactly today's behavior.
3. **Approval record frozen precisely (m1):** filename `<SAFE>/approvals/<id>-<slug>.json`
   (read-both safe-dir resolver); top-level `{schema_version: 1, id, slug, spec_path,
   escalated: [], approvals: {<tier>: {by, at, via, spec_sha, note}}}` — map keyed by tier,
   `status` DERIVED never stored; `spec_sha` = sha256 over the exact file bytes at `spec_path`;
   derived status: `ready` iff every effective-required tier's entry sha matches current spec sha,
   `stale` iff any mismatches, else `pending`.
4. **Escalation semantics:** effective required tiers AT ANY CHECK = stamped `approval.required`
   (bootstrap union: field.yml ∪ milestone `approval:` ∪ CLI adds-only) ∪ the record's
   `escalated`. Engineer escalates by adding a tier to `escalated` via the same printed safe-write
   one-liner. Bootstrap UNAPPROVED line, boot step 8, fold re-check and wave gate all evaluate the
   SAME effective set.
5. **Execution provenance (minimal):** dispatch/resume briefs MUST carry `spec_path` + the
   planning index path; boot step 8 instructs the Peasant to read its milestone doc (incl.
   `cites:`) before first code. Full `cites:` carry-through into agent files stays backlog.

## Key tradeoffs considered
- **Instant mid-flight revocation vs transition-bound re-check** → transition-bound chosen: no new
  clock, consistent with the safe's eventual-consistency model; the cost (a stale Peasant works
  ≤10 min more) is bounded and acceptable.
- **"Edits after launch don't interrupt until next boot" (weaker) vs fold/PR re-check (stronger)**
  → stronger chosen; the weaker reading would have quietly weakened decision 0503.
- **Array of tier entries vs map keyed by tier** → map: deterministic, no duplicate-tier ambiguity,
  no redundant `tier` field inside entries.
- **Carrying `cites:` into agent files now vs briefs pointing at the spec** → briefs now (zero new
  agent-file fields), carry-through deferred to backlog — planning-tier citation gate already
  covers authoring; execution needs only provenance pointers.
- **m2→m1 DAG edge for name safety** → rejected (both sides): names are pinned by confirmed
  decisions 0601/0602; an edge would serialize independent doc work for no real risk reduction.

## Unresolved / deferred
- `cites:` carry-through into `agents/<id>.json` (backlog; tolerate-and-ignore holds until then).
- Board/Slack/PM delivery of approval asks — PARKED until the team board exists (terminal is the
  delivery channel; built into the gate design).

## Provenance
Full transcript (ephemeral, off-git): /tmp/claude/safe/threadmill-repairs-and-solutions/confer/2026-07-02-1359-meeting-controls-plan.md
Turn-by-turn signal log: 2026-07-02-1359-meeting-controls-plan.jsonl (gone with the machine)
