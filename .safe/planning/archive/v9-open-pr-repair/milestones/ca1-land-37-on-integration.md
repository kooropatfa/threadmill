---
id: ca1
slug: land-37-on-integration
area: confer-adapter
depends_on: []
owns:
  - skills/threadmill/bin/confer.mjs
  - skills/threadmill/bin/panel/confer.js
done_when: On the run branch (`planning/open-pr-audit` — decision 1503; never `main`), `node skills/threadmill/bin/safe-selftest.mjs` and `node skills/threadmill/bin/panel-selftest.mjs` both report 0 FAIL — run `panel-selftest.mjs` with the Bash sandbox disabled, because it cannot bind a port otherwise and a run reporting `could not start the panel server on any ephemeral port` is a sandbox result, not a red suite — `env -u SAFE_BEATS_DIR -u LEDGER_BEATS_DIR node skills/threadmill/bin/confer.mjs --status any-id` exits 3 with no `ReferenceError`, and re-running `node skills/_aliases/generate-aliases.mjs` leaves `git status` clean — with nothing pushed or promoted to `main`.
cites:
  - "§3.4 — #37 Claude Code as a confer participant: HIGH, dead on arrival, verified; lands only after #43; the feature is wanted, the branch must not land alone"
  - "§4.1 — ordering is forced: #43 before #37, so a knowingly-unrunnable confer bin never sits on main"
  - "§3.1 — the undefined `recordedBeatsDirFor` call and the env mask that hides it (the smoke this milestone runs)"
  - "§5 — integration proof: the seven merge cleanly and are jointly green; suites grow, nothing regresses"
  - "§6 — recommended landing order (#43 first, alone; #37 after it)"
  - "decision:1503"
  - "decision:1800"
  - "decision:1801"
  - "decision:1804"
---
## Scope
Land #37 onto the run branch — never `main` (decision 1503) — after wave 0 lands #43: merge, keep the commit atomic, then prove the combined tree with both shipped harnesses and with `confer.mjs --status` run with `SAFE_BEATS_DIR`/`LEDGER_BEATS_DIR` deleted. Verify the three confer alias mirrors are byte-exact `generate-aliases.mjs` output. Own the merged bin and the panel confer view; promote nothing.

- **Verified preconditions, do not re-litigate.** #37 and #43 auto-merge (§4.1); #37 does **not** edit
  `beatsDir()` — its call site sits at line 91 only because three header-comment lines were added
  above it (reproduced; the artifact records the audit's wording on this).
- **The merge is atomic and carries all 13 of #37's files.** This milestone authors edits only inside
  its two globs; every later edit to `references/confer-protocol.md`, the four confer SKILL docs and
  `safe-selftest.mjs` belongs to ca3/ca2, and four of #37's files belong to peer areas (threads below).
- **Never claim a count.** Assert `0 FAIL` from the suites, not `94/94` — a hardcoded number rots and
  wave 0 is still moving the baseline.
- **The unset-env smoke is the point**, not a formality: a suite that exports the mask proves nothing
  about the path an operator walks (§4.5). Exit 3 = the documented not-found, which is success here.
- Mirrors are **generated**: the check is "regenerate, then `git status` is clean", not a diff review.
  Verified during planning that #37's three mirrors are already byte-exact generator output.
- **`confer.mjs`'s `recordedBeatsDirFor` copy is this milestone's to port**, not `record-location`'s:
  anchor §8.4 assigns the file here and §8.1-6 makes the port a semantic unification rather than a
  copy deletion. It can only be performed **after rl1 publishes `bin/lib`**, and this milestone must
  not take `depends_on: rl1` — that edge does not cycle, but it moves ca1 out of wave 0 and with it
  the locked #43 → #37 landing order that ca4, ca2, ca3 and pn1 all queue behind. **So the port lands
  as a follow-on carried by ca1 itself**, on the same run branch once rl1 is in, recorded now
  as a backlog entry with `tracked_by: ca1` — never `fixed_by:` until it merges. rl6 records the same
  disposition in wc3's `references/bin-architecture.md`.

## Out of scope
- promoting anything to `main` — `promote: ask-each-time`, and decision 1800 puts the label, not the
  merge, on the critical path
- running a live `--with claude` round or spending any model quota — that is ca4, deliberately
- adding or changing scenarios in `safe-selftest.mjs` (ca2) or wording in the confer docs (ca3)
- landing #43 or rehearsing the #38+#40 union — orchestrator-owned wave 0
- editing `README.md`, `field.yml.example`, `skills/threadmill/SKILL.md` or
  `references/field-yml-schema.md` beyond what the merge carries verbatim — peer-area files

## Expected coordination
- **depends on wave 0**: #43 must be landed first (§4.1). Until it is, the merged bin cannot start
  without the env mask exported, so this milestone cannot honestly report its own `done_when`.
- ca2 and ca4 both depend on this milestone: ca2 gates the surfaces it lands, ca4 exercises them.
- thread → `plan-panel`: `bin/panel/confer.js` ownership + the behavioural host-neutral assertion in
  `panel-selftest.mjs` (fixture: participants `[codex, claude]` → codex renders as the main bubble),
  per decision 1804.
- thread → `plan-workflow-contract`: #37's three-line edit to `skills/threadmill/SKILL.md` (confer
  prose) auto-merges with the #38+#40 union and is semantically independent (§4.2) — confirm before
  they land the union; plus `field.yml.example` adapter parity (decision 1801).
- thread → `plan-record-location`: #37 edits `references/field-yml-schema.md`'s `multi_agent.confer`
  block, including line 98's `verified-headless` grouping for `claude` (decision 1801).
