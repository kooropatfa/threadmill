---
id: 0201
area: brain-bridge
status: confirmed
recommended: structured-capture-source-other
chosen: structured-capture-source-other
confirmed_by: user (batch review)
affects_milestones: [m-bb1, m-bb2, m-bb4]
---

## Question

In what FORMAT does the run-distillate land in the Brain's `_inbox/`? The Brain's capture contract says
the `_inbox/` body is RAW, verbatim material that the ingestion classifier distils — but our
run-distillate is ALREADY a curated summary (breakages + fixes + learnings). So: do we drop it as a
free-form raw note and let the classifier redo the work, or as a pre-structured note that declares its
own dimension?

## Options

- **structured-capture-source-other** (recommended): write the capture with `source: other`,
  `source_detail: "threadmill run-distillate"`, `hint: automation_learnings`, a clear `title`, and a
  body that IS the structured distillate (What broke / How fixed / Not-yet-recorded). It is honest about
  being a synthesized artifact, steers classification to the new dimension, and stays inside the normal
  `_inbox/` → PR flow. Tradeoff: the classifier may lightly re-distil; acceptable, the steer is strong.
- **raw-transcript-style**: dump the run log/handoff verbatim as `source: meet`-style raw and let the
  classifier do all the distillation. Tradeoff: contradicts the point — we already have the distillate;
  this wastes the classifier and loses our structure.
- **bypass-inbox-direct-note**: write a finished note straight into the `automation_learnings/` folder.
  Tradeoff: FORBIDDEN by the hard constraint (never bypass `_inbox/`); rejected outright.

## Recommendation

Pick **structured-capture-source-other**. It respects the "never bypass `_inbox/`" rule, keeps the
single capture schema, and uses `hint` to route to `automation_learnings` (m-bb4) without forcing the
dimension field. The body carries our structure; the classifier refines, never discards.
