---
id: 20260909-2300-archive-deletes-the-shared-beat-tier-of-a-live-run
title: /api/runs/archive targets the beat tier by repo slug, so archiving one run of a repo deletes the other's live beats
status: fixed
type: bug
origin: "run:planning/open-pr-audit · milestone:pn1-coord-record-dedup-and-run-identity · decision:1704-panel-beat-tier-slug-collapse"
priority: medium
fixed_by: fc4  # run finish-the-class, PR #47
created: 2026-09-09T23:00:00Z
updated: 2026-09-10
cites: ["§8.2-7", "decision:1700-panel-beats-attachment-after-dedup", "decision:1704-panel-beat-tier-slug-collapse"]
---
# Archiving one run of a repo deletes the beat tier every run of that repo is writing

## What it is

`POST /api/runs/archive` takes a repo **slug**, and `archiveOneRun(slug)` recomputes its target as
`beatsDirFor(slug)` — the repo-keyed shared tier — then `fs.rmSync(resolved, {recursive: true})`.
`pickRun(slug)` is called there too, but only to choose where the archival LOG line is appended; it
has no say in what gets deleted. So with two concurrent runs of one repository, archiving either one
removes the single directory **both** are beating into.

## Why it is recorded now and not fixed here

This is decision 1704's defect seen from the delete side: the tier is keyed on the repo, not on the
run, so there is no per-run subtree for the route to delete even if it wanted one. `pn1` fixed the
*read* side under decision 1700 — the shared tier now attaches to every row of a repo, so a live run
of a multi-run repo reads `active` instead of `dead` and is therefore no longer offered to a human as
an archivable corpse. That removes the invitation the audit flagged (§8.2-7), and it is the whole of
what `pn1` was scoped to do; it does not make the route safe if someone archives a live run anyway.

Nothing here is a regression from `pn1`'s change: the route behaved exactly this way when a repo
produced one row, and one row is still the common case.

## What would close it

Either of, in order of preference:

1. **Key the tier per run** (decision 1704 proper — `run.json.local_beats_dir` already exists and is
   honoured by four bins, and the panel now reads it as its first precedence). Then the archive
   target is that run's own dir and the question disappears.
2. **Refuse to archive a slug with a live run.** The panel already computes `liveRunKeys()`; the
   route could 409 when any discovered run of the slug reads `state: "active"`. Cheap, but it is a
   guard over a wrong target rather than a right one.

## Related

- `20260909-0100-beat-tier-keyed-on-repo-not-run.md` — the storage-layer parent of this ticket.

## Fixed

Closed by `fc4` in run `finish-the-class` (PR #47). the route resolves ONE run and takes its target from that run's own row; a SHARED tier is no longer removed at all (only per-agent artifacts that run accounts for, scope: run-files, 409 when nothing is attributable); ambiguity is refused with both run_ids named. Verified to bite: the pre-fix panel frees 1904 bytes and leaves the tier missing.

Stamped by the orchestrator at run close, after verifying the evidence on `main` — the previous
close left every one of these reading `open` while the code was already merged, which is the exact
`tracked_by:`/`fixed_by:` discipline this run locked and then failed to apply to itself.
