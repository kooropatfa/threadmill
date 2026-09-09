---
id: 1901-workflow-contract-tpp-files-in-the-union-merge
area: workflow-contract
raised_by: plan-workflow-contract
created: 2026-09-09T00:00:00Z
status: confirmed
recommended: union-carries-them-verbatim
chosen: union-carries-them-verbatim
confirmed_by: user (batch review 2026-09-09, by recommendation)
confirmed_at: 2026-09-09T00:00:00Z
affects_milestones: [wc1]
artifact: areas/workflow-contract/artifacts/38-40-union-sentence.md
options:
  - key: union-carries-them-verbatim
    label: "wc1's merge lands #38's `threadmill-parallel-planning/SKILL.md` + `t-pp/SKILL.md` hunks verbatim; plan-record-location's prose-resolver milestone depends_on wc1"
    tradeoff: "A merge of a branch is a merge of the whole branch — you cannot land 4 of #38's 6 files and still call the PR merged. wc1 authors nothing in those two files, so record-location remains their only *author*; the two hunks live in different regions (#38's intake paragraph near line 110; the resolver one-liners at 253/289/356 plus the mirror), so a later edit there is an append-distance apart, not a conflict. Cost: the files appear in wc1's merge commit without being in wc1's `owns`. Recommended."
  - key: record-location-lands-38
    label: "plan-record-location performs the whole #38 merge, wc1 only resolves the SKILL.md hunk on top"
    tradeoff: "Keeps ownership textbook-clean: every file #38 touches has exactly one area behind it. But it hands the run's most order-sensitive step (§4.2's union, which wave 0 rehearses) to the area that owns none of the conflict, and splits one merge across two agents' branches. Rejected as a worse seam than the one it removes."
  - key: cherry-pick-around-them
    label: "wc1 cherry-picks only #38's four in-area files; the t-pp hunks land separately in record-location"
    tradeoff: "Preserves `owns` disjointness exactly. It also means neither PR can be closed as *merged* — the same 'merged reads as fixed / not-merged reads as rejected' problem the confer solved for #36/#42 — and it re-types an author's work. Rejected."
---
## Decision
#38 touches six files. Two of them — `skills/threadmill-parallel-planning/SKILL.md` and its generated
mirror `skills/t-pp/SKILL.md` — are `plan-record-location`'s surface per the plan index's owns hint,
not this area's. Landing the §4.2 union means merging #38 whole, so those two files move in a commit
this area makes. Who carries them?

## Why this matters now
`wc1` is the milestone that lands the union, and the union is a merge, not an authored edit. If the
answer arrives at merge time instead of now, either two agents merge the same branch or one of them
hand-retypes another agent's paragraph.

## Recommendation & assumption (planning proceeds under this)
`union-carries-them-verbatim`. `wc1` lists both files under **`expected_coordination`, never `owns`**,
and its `out_of_scope` states explicitly that it authors no content in them. Threaded to
`plan-record-location` so its prose-resolver milestone can set `depends_on: [wc1]` rather than
discovering the files already moved.

Note for whoever confirms: #38's intake paragraph asserts that `/t-pp` stamps `commit_granularity`
onto the planning index, while `references/planning-safe.md` carries no such field and this run's own
`index.md` does not have it. That gap is `wc2`'s to close, in `planning-safe.md` — landing #38's claim
without it would leave a second knob-in-prose-only, which is the defect class this run repairs.
