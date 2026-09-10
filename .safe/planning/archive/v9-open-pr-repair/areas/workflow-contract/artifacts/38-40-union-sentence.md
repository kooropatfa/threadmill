# Artifact — the #38 ∩ #40 union sentence, derived and verified

- **Area:** `workflow-contract` · **written by:** `plan-workflow-contract` · **2026-09-09**
- **Cites:** audit `§4.2` (the run's only conflict, a trivial union), `§3.7` (#38), `§3.8` (#40), `§6` (landing order)
- **Purpose:** the executing peasant does **not** re-derive this. Paste the line below.

---

## 1. What was measured, and how

Reproduced in the main clone `/Users/m/projects/threadmill` at `gh/main` = `797a3ae`:

```
$ git merge-tree --write-tree gh/feat/commit-granularity-knob gh/feat/port-is-a-shared-resource
18950805568028757fb04020b78a563ef2ce47e3
100644 9090d49… 1  skills/threadmill/SKILL.md
100644 f22ff11… 2  skills/threadmill/SKILL.md
100644 32e4166… 3  skills/threadmill/SKILL.md
Auto-merging skills/threadmill/SKILL.md
CONFLICT (content): Merge conflict in skills/threadmill/SKILL.md
Auto-merging skills/threadmill/references/launch-modes.md
```

**One conflicted file, one conflicted hunk.** `launch-modes.md` auto-merges — confirmed by reading
the written tree: its section order comes out sane, `#### How often — commit_granularity …` (#38)
nested under the existing `### The peasant MUST commit …`, then `### A local port is a SHARED
resource …` (#40) as the next sibling anti-pattern. No hand edit is needed there.

The conflicted hunk is **`skills/threadmill/SKILL.md` line 240 on baseline** — bullet 3 of
"Classifying the request", the Regime-3 bullet. Both edits rewrite that one line and nothing else in
its vicinity. Proven mechanically rather than read by eye:

```
#38's line === baseline line with ONE substring substitution   → true
#40's line === baseline line with ONE sentence insertion        → true
```

So the two deltas are **provably orthogonal**: one replaces `atomically on its own branch**`, the
other inserts a whole sentence after the `(do NOT push; …)` parenthetical. Neither touches the
other's text. #38's two *other* `SKILL.md` hunks (baseline lines 78 and 166 — the autonomy-contract
commit rule and the Phase-1 intake question) are untouched by #40, whose SKILL.md diff is exactly
`1 insertion(+), 1 deletion(-)`.

## 2. The union line — land this verbatim

One line, no wrapping. It is bullet 3 under `## Classifying the request (Threadmill, multi-agent)`.

```
3. **Large, WITH structure** (a plan already in milestone shape — `id` / `owns` (disjoint globs) / `depends_on` (DAG) / `done_when` / `out_of_scope`): **this is what the safe is for.** Verify disjointness + DAG, create/refresh the safe, launch peasants by wave (`references/launch-modes.md`). When the ready-to-build gate is active, it applies on top of the DAG — launch approved members only (the gate note in the Phase overview above; runbook: `references/launch-modes.md` → wave gate). **Every peasant brief MUST instruct it to commit its work atomically on its own branch, at the run's `commit_granularity` — by default after EVERY file** (do NOT push; the orchestrator merges the committed branch). **Every brief that may serve or measure a build also carries its own port** — a project-wide default collides between worktrees on one machine, and a harness that measures a sibling's build reports that build's absences as findings about yours (`references/launch-modes.md` → "A local port is a SHARED resource"). Never write "don't commit, I'll collect it" — the orchestrator collects via `git merge`, which sees commits, not a dirty worktree, so an uncommitted peasant merges to *nothing* (silent empty result, green build). Full anti-pattern + recovery: `references/launch-modes.md` → "The peasant MUST commit".
```

**Checks run against that exact string:**

| check | result |
|---|---|
| carries #38's clause verbatim (`, at the run's \`commit_granularity\` — by default after EVERY file`) | pass |
| carries #40's whole sentence | pass |
| every baseline token still present except the one #38 replaces (`branch**`) | pass |
| no ASCII `->` left | pass |
| no ASCII ` - ` used as a dash | pass |

**Two deliberate typography normalisations, and they are the only edits to either author's words.**
#40 was authored with ASCII punctuation that the rest of `SKILL.md` does not use:

- `own port** - a project-wide` → `own port** — a project-wide` (em dash)
- `` `references/launch-modes.md` -> "A local port`` → `` `references/launch-modes.md` → "A local port``

Everything else is byte-identical to what its author wrote.

## 3. Ordering inside the sentence, and why

The port sentence goes **after** the `(do NOT push; …)` parenthetical and **before** `Never write
"don't commit, I'll collect it"` — exactly where #40 put it. That keeps the commit mandate and its
"don't tell it not to commit" corollary adjacent (they are one thought, and the corollary's `git
merge` explanation refers back to the mandate), and it keeps the port rule as its own independent
"and also every brief carries" clause. Inserting it at the end instead would separate the mandate
from its explanation.

## 4. The mechanic — merge, do not retype

Land it as **two merges producing one resolved commit**, not as an authored rewrite:

1. merge `gh/feat/commit-granularity-knob` (clean),
2. merge `gh/feat/port-is-a-shared-resource` — resolve the single `SKILL.md` hunk with §2 above,
3. one commit.

Rationale: it preserves both authors' commits and keeps the two PRs closable as *merged* rather than
*superseded*, which is the whole point of `§6`'s "together … rather than one of them rebasing onto
the other's conflict". Retyping the union as a fresh edit would land the same bytes and lose the
provenance.

**After step 2, `launch-modes.md` needs no hand resolution** (§1). Verify with a re-run of
`git merge-tree --write-tree HEAD gh/feat/…` against each branch tip: both must report no conflict
once the union is in.

## 5. Files that ride along on the merge — and who authors them afterwards

The two branches together touch six files. Only the two above take a hand edit; the rest arrive
verbatim and are **not** authored by the union milestone:

| file | arrives from | authored later by |
|---|---|---|
| `skills/threadmill/SKILL.md` | both (conflict) | the union milestone (`wc1`) |
| `skills/threadmill/references/launch-modes.md` | both (auto-merge) | the union milestone (`wc1`) |
| `skills/threadmill/references/field-yml-schema.md` | #38 | `wc2` — and it **must** be corrected there, see below |
| `field.yml.example` | #38 | `wc2` |
| `skills/threadmill-parallel-planning/SKILL.md` | #38 | `plan-record-location`'s tree — decision 1901 |
| `skills/t-pp/SKILL.md` | #38 (generated mirror) | `plan-record-location`'s tree — decision 1901 |

**A defect the union carries in, verified, that `wc2` must fix.** #38 inserts its
`### Commit granularity` prose section at line 42 of `field-yml-schema.md` — **inside the fenced
YAML block**, which opens at line 15 and closes at line 209 on that branch (baseline: 15 → 176).
Every other prose section in that file (`### Example profiles`, `## Approvals record`) sits *after*
the fence. So as merged, ~25 lines of Markdown render as literal YAML inside a code block, and the
`# … see "Commit granularity" below` comment points at something the reader cannot see as prose. The
union lands #38's content as its author wrote it; `wc2` relocates the section to just after the fence
(before `### Example profiles`).
