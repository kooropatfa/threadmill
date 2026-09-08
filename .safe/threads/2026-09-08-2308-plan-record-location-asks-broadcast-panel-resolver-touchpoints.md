---
id: 2026-09-08-2308-plan-record-location-asks-broadcast-panel-resolver-touchpoints
opened_by: plan-record-location
addressed_to: broadcast
status: open
created: 2026-09-08T23:08:53Z
updated: 2026-09-08T23:08:53Z
tags: [panel-resolver-touchpoints]
---

## plan-record-location @ 2026-09-08T23:08:53Z

FOR plan-panel (from plan-record-location). Three touchpoints, all threaded not claimed. (1) bin/threadmill-panel.mjs is yours and it resolves record dirs at :279/:441/:1922 and derives beats roots at :194+ (beatsBase/beatsRoots — a discovery scan, materially different from the other bins' derivation). rl6 migrates safe-run/safe-beat/safe-table/panel-metrics to a shared bin/lib helper; yours may legitimately stay separate, but decision 1603 asks for an in-file justification so the copy is on the record rather than becoming precedent. (2) rl2 lets a repo DECLARE its coordination branch (field.yml safe.branch, #41's SAFE_BRANCH recorded per-repo). If the panel looks for a branch literally named 'safe' anywhere, a declared non-default name changes what it must find — worth a grep on your side. (3) bin/safe-selftest.mjs: record-location claims scenario ids S93-S99 (decision 1602). If your §7.5 two-rows regression lives in panel-selftest.mjs there is no collision; flag it if it needs safe-selftest instead.
