# Checklist — run `clear-the-shelf`

Base: `run/clear-the-shelf` (forked from `main@34a850f`) · anchored on `.safe/backlog/` · predecessors: PR #44, PR #47, PR #48

## Wave 0 — orchestrator pre-flight
- [x] PR #48 already merged; `main == gh/main == 34a850f`; `/threadmill-resume` found nothing dead (twice)
- [x] archive the close-the-books record to `planning/archive/v11-close-the-books/` (by hand — backlog 20260911-1120)
- [x] triage the TEN tickets that carried no status at all (contract frontmatter + verdict re-checked on main@34a850f; 9 open, 1 written off)
- [x] file the three gaps wave 0 found: 20260911-1100, 20260911-1110, 20260911-1120
- [ ] install 10 milestones, seed agent files, open the handoff
- [ ] create wave-1 worktrees, stamp dispatch, launch

## Wave 1 — eight members, independent
### cs1 — the-record-refuses-to-write-into-a-merge
- [x] worktree + branch created by the orchestrator (`cs1/the-record-refuses-to-write-into-a-merge`)
- [x] milestone work complete (atomic commits, NO push)
- [x] `done_when` verified on the collected tree — gate exit 0; safe-selftest 122/122; red-before captured per scenario (S102-cs1, S103-cs1); opener/receipts/MID-MERGE re-read on the collected tree
- [x] backlog tickets it closes STAMPED at collection (20260911-0010, 20260911-1120, 20260808-0600, 20260812-0200 S91) — 20260911-0010, 20260911-1120, 20260911-1130, 20260808-0600, 20260911-0220 → fixed/cs1; 20260910-2230 → fixed/cs6+cs1 (both halves now in); 20260812-0200 S87 item → noted, with the ticket's S91→S87 mislabel corrected
- [x] collected into the run branch (throwaway worktree + ff) — b9cbe27 (throwaway worktree + ff; provenance asserted)
### cs2 — the-table-reads-the-same-from-anywhere
- [x] worktree + branch created by the orchestrator (`cs2/the-table-reads-the-same-from-anywhere`)
- [x] milestone work complete (atomic commits, NO push)
- [x] `done_when` verified on the collected tree — gate exit 0; safe-selftest 122/122; four scenarios each proven red by committing one concern at a time; three-location live render compared
- [x] backlog tickets it closes STAMPED at collection (20260811-0230, 20260808-0400, 20260911-1100) — 20260811-0230, 20260808-0400, 20260911-1100 → fixed/cs2; plus the orchestrator's idle-dot request (thread 2026-09-11-0148) folded in as a fourth display band `I`, gated on launch EVIDENCE and pinned in both arms — no ticket existed, so it is recorded here
- [x] collected into the run branch (throwaway worktree + ff) — b9cbe27 (throwaway worktree + ff; provenance asserted)
### cs3 — two-bins-that-resolve-by-coincidence
- [x] worktree + branch created by the orchestrator (`cs3/two-bins-that-resolve-by-coincidence`)
- [x] milestone work complete (atomic commits, NO push)
- [x] `done_when` verified on the collected tree — gate exit 0; safe-selftest 121/121; red-before 118/121 with exactly 3 FAIL (S1c-cs3, S1d-cs3, S68b-cs3)
- [x] backlog tickets it closes STAMPED at collection (20260808-0300, 20260808-0500) — 20260911-0140, 20260808-0300, 20260808-0500 → all fixed/cs3 (0140 added at collection on cs3's own flag — it was missing from this line)
- [x] collected into the run branch (throwaway worktree + ff) — 802fb9e (with cs4, one gate; provenance asserted per branch)
### cs4 — the-audit-knows-the-orchestrator
- [x] worktree + branch created by the orchestrator (`cs4/the-audit-knows-the-orchestrator`)
- [x] milestone work complete (atomic commits, NO push)
- [x] `done_when` verified on the collected tree — gate exit 0; scr-audit --selftest 61 PASS; both live handoffs behave (FAIL / PASS) on the collected tree
- [x] backlog tickets it closes STAMPED at collection (20260811-0200, 20260911-1110, 20260812-0200 proposals doc) — 20260811-0200, 20260911-1110 → fixed/cs4; 20260812-0200 proposals-doc item → noted
- [x] collected into the run branch (throwaway worktree + ff) — 802fb9e (with cs3, one gate; provenance asserted per branch)
### cs5 — the-farm-cannot-point-at-a-temp-dir
- [x] worktree + branch created by the orchestrator (`cs5/the-farm-cannot-point-at-a-temp-dir`)
- [x] milestone work complete (atomic commits, NO push)
- [x] `done_when` verified on the collected tree — aggregate exit 0 with five harnesses (83.8s); farm-guard 25/25, red-before 13/25 with 12 FAIL; install.ps1 is a line-for-line mirror and is UNTESTED here — no PowerShell host exists in this environment (recorded, not hidden)
- [x] backlog tickets it closes STAMPED at collection (20260808-0700) — 20260808-0700 → fixed/cs5; it also FOUND 20260911-0640 (four dangling entries live on this machine) and 20260911-0637's doc gap, both filed
- [x] collected into the run branch (throwaway worktree + ff) — b9cbe27 (throwaway worktree + ff; provenance asserted)
### cs6 — the-reference-shelf-defers-to-one-branch-model
- [x] worktree + branch created by the orchestrator (`cs6/the-reference-shelf-defers-to-one-branch-model`)
- [x] milestone work complete (atomic commits, NO push)
- [x] `done_when` verified on the collected tree — gate exit 0 (4 PASS, safe-selftest 118/118); repro `rg 'default branch'` → zero hits on the collected tree
- [x] backlog tickets it closes STAMPED at collection (20260910-2210, 20260910-2230, 20260812-0200 purge allowlist) — 20260910-2210 → fixed/cs6; 20260910-2230 → half (cs1 owns the brief-template line); 20260812-0200 purge-allowlist item → noted
- [x] collected into the run branch (throwaway worktree + ff) — f14a160 (throwaway worktree + ff; provenance asserted)
### cs7 — an-estimated-zero-is-unknown
- [x] worktree + branch created by the orchestrator (`cs7/an-estimated-zero-is-unknown`)
- [x] milestone work complete (atomic commits, NO push)
- [x] `done_when` verified on the collected tree — gate exit 0; panel-selftest 90/90, safe-selftest 119/119 on its branch; four fixture assertions + the baton + item-5 assertions each proven red against the pre-change code; the traktor refusal re-run on the collected tree
- [x] backlog tickets it closes STAMPED at collection (20260812-0200 fill-chain items) — 20260812-0200 → five fill-chain items closed (ticket stays open for cs8's three); the purge-allowlist re-wording it was handed landed in d11c11e
- [x] collected into the run branch (throwaway worktree + ff) — b9cbe27 — with ONE conflict, resolved by the collector: cs7 edited docs/traktor-purge-allowlist.md from a fork point that predated cs6's rewrite of the same block. cs7's text already incorporated and credited cs6's correction, so cs7's block was kept and cs6's other edits in that file (merged cleanly elsewhere) were preserved and verified present. My handover should have told cs7 to base the edit on the collected tree — recorded in the handoff.
### cs10 — subtree-scoped-safe-is-a-decision-first
- [x] worktree + branch created by the orchestrator (`cs10/subtree-scoped-safe-is-a-decision-first`)
- [x] RFC complete (atomic commits, NO push)
- [x] `done_when` verified on the collected tree — the RFC exists on the collected tree with all six required sections, the options table and the paste-ready decision entry; no code changed (`git diff --name-only` = exactly the one file); zero UNVERIFIED markers
- [x] decision escalated to the user (human-escalations/); 20260807-2245 stamped with the RFC as tracked_by — pending in this same pass — human-escalations/ entry + the run report; 20260807-2245 stays OPEN with the recommendation attached
- [x] collected into the run branch (throwaway worktree + ff) — b9cbe27 (throwaway worktree + ff; provenance asserted)

## Wave 2 — after cs1 + cs3 + cs4
### cs8 — one-definition-each
- [x] worktree + branch created by the orchestrator (`cs8/one-definition-each`)
- [x] milestone work complete (atomic commits, NO push)
- [x] `done_when` verified on the collected tree — gate exit 0 with five harnesses; safe-selftest 136/136; per-item red-before by reverting one fix at a time in scratch clones (exactly one scenario fails each)
- [x] backlog tickets it closes STAMPED at collection (20260812-0100, 20260812-0200 safe-write items) — 20260812-0100 → fixed/cs8 (panel-config: parity gate is the single source — reason recorded); 20260812-0200 → fixed (all eleven items: cs1, cs4, cs6, cs7, cs8); found 20260911-0720/0730 (the raw NUL byte that hid a fourth parse from every grep) → cs12
- [x] collected into the run branch (throwaway worktree + ff) — ab7ac82 (throwaway worktree + ff; provenance asserted) — after two session-limit deaths, one of them its own

## Wave 3 — after cs6 + cs7 + cs8
### cs9 — one-nudge-per-crossing
- [x] worktree + branch created by the orchestrator (`cs9/one-nudge-per-crossing`)
- [x] milestone work complete (atomic commits, NO push)
- [x] `done_when` verified on the collected tree — gate exit 0 (five harnesses); S111–S114-cs9 the only four red against the pre-change code (136/140); knob on both surfaces + documented, verified on the collected tree
- [x] backlog tickets it closes STAMPED at collection (20260711-0200) — 20260711-0200 → fixed/cs9 (default OFF, one nudge per real crossing, estimates never count); filed 20260911-0900
- [x] collected into the run branch (throwaway worktree + ff) — eb02fbd (throwaway worktree + ff, one retry after the tip moved; provenance asserted)

### cs11 — the-documents-catch-up-and-the-rebrand-closes  (added at wave-2 collection; re-scoped under R5 before dispatch)
- [x] worktree + branch created by the orchestrator BEFORE the brief (`cs11/the-documents-catch-up-and-the-rebrand-closes`)
- [x] milestone work complete (12 atomic commits, NO push)
- [x] `done_when` verified on the collected tree — gate exit 0 (five harnesses, S90 green); farm-guard 43/43 (red-before 30/43); installers 0 traktor; stale quote 0; band I present; count 27 = doc 27; 0 trigger-phrase lines changed vs main
- [x] backlog tickets it closes STAMPED at collection — 20260911-0625 → fixed/cs11; 20260911-0640 → fixed (operator half a + cs11 half b); cs7 threads 0642/0658 + cs11's 0914 resolved; filed 0906, 0907, 0912
- [x] collected into the run branch — c23937b (throwaway worktree + ff, one retry; provenance asserted)
### cs12 — the-readers-ask-who-owns-the-record  (added at wave-2 collection; extended with the panel before dispatch)
- [x] worktree + branch created by the orchestrator BEFORE the brief (`cs12/the-readers-ask-who-owns-the-record`)
- [x] milestone work complete (atomic commits, NO push) — 13 atomic commits; renumbered its scenarios to S115–S118-cs12 because cs9 was collected first holding S111–S114
- [x] `done_when` verified on the collected tree — gate exit 0 (five harnesses, safe-selftest 140/140); red-before 135/140 with exactly its five failing; cs10's repro re-run on the collected tree: INHERITED first, rows visible, --dead exit 10; 0 NUL bytes; the norm present and Where-the-safe-lives untouched
- [x] backlog tickets it closes STAMPED at collection (20260911-0715, 20260911-0615, 20260911-0730, 20260911-0720) — 0715, 0615, 0730, 0720 → fixed/cs12; filed 0915 and 0930
- [x] collected into the run branch (throwaway worktree + ff) — db86954 (throwaway worktree + ff; provenance asserted)

### cs13 — the-loose-ends-this-run-found  (wave 4, added after 12/12)
- [x] worktree + branch created by the orchestrator BEFORE the brief (`cs13/the-loose-ends-this-run-found`, fork e1d405b)
- [x] milestone work complete (19 atomic commits, NO push)
- [x] `done_when` verified on the collected tree — gate exit 0 (five harnesses); safe-selftest 148, panel-selftest 93; S119–S122-cs13 + the 0906 assertions each red before their fix
- [x] backlog tickets it closes STAMPED at collection — 0900, 0915, 0906, 0907, 0912, 0930 → fixed/cs13; filed 1320, 1321
- [x] collected into the run branch — f788597 (throwaway worktree + ff; provenance asserted)

### cs14 — the-finisher  (wave 5: the pr_gate over the whole run)
- [x] worktree + branch created by the orchestrator BEFORE the brief (`cs14/the-finisher`)
- [x] /simplify + /code-review over main...HEAD; Critical/Important fixed or rebutted
- [x] cs13's stale docs true; 1321 fixed; 1320 fixed or reasoned — /simplify + /code-review over main...HEAD; 3 behaviour-changing fixes, 2 kept after an INDEPENDENT re-review, 1 REVERTED (ead6cde) because it overturned cs1's recorded opener contract; every Minor filed as a ticket, one rebutted with its reason
- [x] collected into the run branch (throwaway worktree + ff) — 1321 + 1320 fixed (cs14 stamped these itself — normally the collector's job; verified at collection); purge-allowlist entry 8 + count 28 and bin-architecture's two lib rows are true on the tree; 20260911-1720 filed with the reverted fix's fixture

## Run end
- [x] aggregate selftest exit 0 on the run branch (unsandboxed — panel-selftest binds a port) — five harnesses at every one of the 14 collections
- [x] `/simplify` → `/code-review` on the run branch; Critical/Important fixed — cs14, incl. one self-revert
- [x] run PR opened; definition of done (checks · comments · review) holds — #51, stated explicitly rather than claimed green: 0 CI workflows, review not required, 0 comments
- [x] PR merged to main (standing authorization); main checkout synced — 35f6d12; the live skill is this tree and its aggregate passes (five harnesses)
- [x] final handoff passes the fs-context check (20260911-1110) — committed only after `scr-audit --fs-context` returned PASS
