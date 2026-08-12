---
id: ra0
slug: absorb-pr25-pr26-completeness
area: scr-save
depends_on: []
owns:
  - docs/proposals/2026-07-11-handoff-completeness-and-escalation.md
  - docs/proposals/2026-07-11-tscr-completeness-impl.md
done_when: Both proposal docs from pr/25 and pr/26 are landed on the run branch (merge or verbatim materialization via `git show pr/25:<path>` — merge-tree pre-check showed conflicts, so distillation is expected), and a committed absorption note maps every §12.1-§12.5 rule to the ra-milestone that carries it into the normative files, with zero dropped detail (the PRs' own instruction).
cites: ["§12 — PRs #25/#26 absorption; 'merging agent distills/unifies; do not fork; do not drop detail'"]
out_of_scope:
  - The normative edits themselves in references/handoffs.md (ra1 carries §12.1/§12.2/§12.5 there)
  - The scr runbook 5-point gate + pre-write items (ra4 carries §12.3/§12.4 there)
  - scr-audit.mjs machine checks (ra3 — the #25 proposal's audit extension is #22's, already ra3's scope)
  - Closing PRs #25/#26 on GitHub (integration-time: close-with-comment "absorbed in <run>", like #22)
expected_coordination:
  - ra1, ra3, ra4 gain depends_on ra0 — they distill the absorbed content into their owned files
  - pr/25 also touches references/handoffs.md and pr/26 touches threadmill-save/SKILL.md with CONFLICTS vs the run branch — ra0 lands only the two NEW proposal docs verbatim; the conflicting normative hunks are carried by ra1/ra4 as distillation input (read from `git show pr/25:skills/threadmill/references/handoffs.md` etc.), never as a blind merge
  - thread to C (dispatch-contract): §12.5 STOP-and-document overlaps rc4's durable-capture contract — handoffs.md section (A) cross-references SKILL.md contract (C); align wording
---
## Scope
Absorb PRs #25 + #26 as planning input made durable: land their two proposal docs on the run branch verbatim, extract the normative deltas (§12.1-§12.5) and write a short absorption note mapping each rule to its carrying milestone (ra1: completeness-mandatory + dual-detail + per-CLI mapping + escalation section in handoffs.md; ra4: 5-point verify gate + pre-write items 5-6 in the scr runbook; ra3: audit checks — already scoped via #22). The PR branches conflict with the run branch on the shared files, so the normative hunks travel as distillation input to ra1/ra4, not as a merge — exactly the "merging agent distills/unifies" instruction both PRs carry.
