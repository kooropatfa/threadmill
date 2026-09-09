---
id: 1503
area: rebrand
slug: resume-compat-during-rebrand
status: confirmed
chosen: shims-first-removal-last
confirmed_by: marek
confirmed_at: 2026-08-06
options: [shims-first-removal-last, big-bang-rename]
recommended: shims-first-removal-last
affects_milestones: [area-R-all]
---
HARD constraint: /t-resume (and every handoff written during the repair) must work at EVERY
commit of the rebrand. Therefore: every rename lands with a back-compat shim in the same atomic
commit (old skill name → alias, old env var → read-both, old schema key → read-both/write-new,
old bin path → symlink); shims are removed only by the FINAL area-R milestone, after the citer
sweep proves zero remaining consumers. A continuator resuming mid-rebrand from a pre-rename
handoff must find every old entry point still answering.
