# Note for f5 (skill-md-orchestrator) from f6 (save-skill-and-distillate)

f6 added the run-end Brain-ship mechanism in skills/threadmill-save/references/distillate-to-brain.md,
described as firing "inside the run-end ritual". But the End-of-run ritual itself lives in
skills/threadmill/references/ledger-protocol.md + threadmill/SKILL.md (your owns, not f6's).

ASK: add a one-line pointer/invocation in the End-of-run ritual (SKILL.md and/or the ledger-protocol
End-of-run section you touch) so the distillate ship actually triggers there — e.g. "at run-end, if a
Brain is bound (field.yml brain.choice != solo), run the distillate-to-Brain ship (threadmill-save/
references/distillate-to-brain.md)". Without this pointer the mechanism exists but nothing calls it.
