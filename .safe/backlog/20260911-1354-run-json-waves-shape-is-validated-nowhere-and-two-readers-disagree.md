---
id: 20260911-1354-run-json-waves-shape-is-validated-nowhere-and-two-readers-disagree
title: "run.json `waves` has a canonical shape nobody validates, and this run's two new readers disagree on the legacy one"
status: open
tracked_by: "unassigned"
type: defect
priority: low
created: 2026-09-11T13:51:00Z
updated: 2026-09-11T13:51:00Z
origin: "run:clear-the-shelf · cs14 /simplify (altitude agent)"
cites: ["backlog:20260911-1100-safe-table-header-renders-undefined-wave", "backlog:20260811-0200-scr-audit-assumes-the-saver-is-a-peasant"]
---
id: bk-run-json-waves-shape-is-validated-nowhere
slug: run-json-waves-shape-is-validated-nowhere-and-two-readers-disagree
scope: The canonical `waves` shape is `{current, total, members, launched}` (safe-protocol.md →
  run.json). safe-table's `waveCell` (cs2, backlog 1100) labels the old `{w1: [...]}` shape
  "non-canonical"; scr-audit's `roster()` (cs4, backlog 0811-0200) ACCEPTS it as a roster source. The
  one writer, safe-write's `--run` fold, checks nothing, so every reader keeps its own tolerance.
owns:
  - skills/threadmill/bin/safe-write.mjs (the --run fold's validation only)
  - skills/threadmill/bin/scr-audit.mjs (roster) and skills/threadmill/bin/safe-table.mjs (waveCell)
done_when: The --run fold refuses (or normalises, loudly) a non-canonical `waves`, and the two
  readers share one normaliser — or the legacy shape's acceptance is decided once and both readers
  follow it — with a scenario per shape.
out_of_scope:
  - Migrating records already on disk (a reader must still NAME an old shape, as waveCell does).
  - The wave runbook itself.
  - run.json's other fields.

## Repro

`rg -n "waveCell|function roster" skills/threadmill/bin/safe-table.mjs skills/threadmill/bin/scr-audit.mjs`
— one reader calls `{w1:[…]}` non-canonical, the other reads members out of it.

## Proposed fix

A small shared normaliser (`bin/lib`, inert) that returns `{canonical, current, total, members,
note}`; both readers use it; the fold warns (or refuses behind the fold's existing validation) on a
non-canonical write. Refusing is a behaviour change — decide it with the orchestrator's owner.
