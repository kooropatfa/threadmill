# Traktor — full-capability demo run (paste-ready prompt)

A self-contained prompt that drives a **real** multi-agent Traktor run end-to-end so you can watch
**every** Control Panel capability come alive across three windows. Everything the agents do is real
(real Ledger writes, real beats at different paces, real locks, real cross-model confer, a real plan
you review) — nothing is faked.

---

## Before you paste — set up THREE windows

1. **Window A — CLI (the Traktor):** a terminal in `/Users/m/projects/traktor` where you paste the
   prompt below and the Traktor orchestrates. This is where you SEE the run react when you approve
   the plan (the signal comes back here and execution moves).
2. **Window B — Dashboard:** a browser at **http://127.0.0.1:4317** → the **Dashboard** tab. Watch
   runs/agents appear, tick at different paces, take locks, change state.
3. **Window C — Confer / Review:** the same panel, **Confer / Review** tab — watch the cross-model
   discussion stream in live; then jump to **Plan Review** to comment.

Start the panel first (once): `node /Users/m/projects/traktor/skills/traktor/bin/traktor-panel.mjs`
(it's a machine singleton — if it's already running, just open the URL).

---

## THE PROMPT (paste into Window A — it is in English on purpose)

> **/traktor** Run a full-capability DEMO of the Traktor parallel-multi-agent workflow, end to end,
> so I can watch every Control Panel surface come alive in the browser. Treat this as a real run
> (real Ledger, real beats, real locks, real confer, a real plan I will review) — not a simulation.
>
> **The work to plan & build (the demo task):** Design and implement a small, self-contained
> "URL-shortener service" toy spec — enough surface to need MANY independent workstreams so the
> fan-out is rich. Areas to cover: HTTP API (create/resolve/delete short links), storage layer,
> an analytics/click-counter, a rate-limiter, an admin dashboard page, input validation, and a test
> suite. (The point is the ORCHESTRATION, not shipping a real product — keep each piece tiny.)
>
> **Step 1 — Parallel planning.** Run this through **traktor-parallel-planning**: decompose the goal
> into research AREAS, fan out one planner per area, and produce a Ledger-ready milestone set of
> **at least 10–14 milestones** with distinct, memorable agent names (not m1/m2 — use names like
> `api-gateway`, `link-store`, `click-counter`, `rate-limiter`, `admin-ui`, `validator`,
> `test-harness`, `analytics-rollup`, `cache-layer`, `auth-tokens`, `docs-writer`, `migration`, …).
> Each milestone: disjoint `owns`, a `depends_on` DAG (several waves), testable `done_when`.
>
> **Step 2 — Cross-model confer (I want to watch it live).** Before executing, **confer the plan
> with a foreign model** via the traktor-confer skill (Claude × codex; if you can, also bring a
> second reviewer in a later turn so I see a participant JOIN mid-discussion). Run it so the turns
> stream into `<beats_dir>/confer/<id>.jsonl` + `.md` as they happen — I'm watching the Confer/Review
> tab live. Let it reach a judge verdict (CONSENSUS or LOOPING). Open it as a normal confer so it
> shows in the panel's confer dropdown. Weave the consensus into the plan.
>
> **Step 3 — Make the run VISIBLY multi-agent and alive.** Bootstrap the milestones into the Ledger
> and launch the waves so that, in the Dashboard, I can see: many agents under one run; **different
> paces** (some tick fast, some slow, some idle/blocked); agents **reporting status/steps to the
> Ledger**; at least **two agents taking a lock** on a shared resource (e.g. a shared `schema`/
> `migration` lock) and **coordinating via a git thread** ("waiting on the migration lock — ping me
> when released"); a couple reaching `working`/`blocked`/`done` so all three run-states (Active /
> Completed / Dead) and the per-agent context_fill sparklines populate. Have agents emit
> `panel-metrics --report` as they go so the context bars + the 75%/95% compact baton can show.
>
> **Step 4 — The plan-review gate (this is the loop I care about).** Surface the post-AI-review plan
> in **Plan Review** with the confer verdict + a deep-link to its discussion. STOP there and signal
> `PLAN-READY-FOR-REVIEW` — do NOT execute past planning yet. Wait for my approval.
>
> **Step 5 — React to my approval (I'll watch Window A).** I will read the plan in the panel, select
> text and leave margin comments, then click **"Approve plan & execute"** (or send "approve" as the
> user). When that approval lands, the run in THIS CLI window must visibly react — pick up the
> `plan_approved` signal, acknowledge it, and move from planning into execution (start the first
> wave's peasants). I want to see, in the terminal, that my click in the browser moved the run.
>
> Keep me oriented: render the status table on each monitor pass, and tell me exactly which panel
> tab to look at at each step. All work/commits/Ledger in English. Engine noises welcome.

---

## What each window should show, step by step (your viewing guide)

| Step | Window A (CLI) | Window B (Dashboard) | Window C (Confer/Review) |
|---|---|---|---|
| 1 Planning | parallel planners fan out, decisions logged | (run appears once bootstrapped) | — |
| 2 Confer | "conferring the plan with codex…" | — | **dropdown** picks the confer; **turns stream in live**; a model **joins**; **judge verdict** banner |
| 3 Launch waves | status table, agents by wave | **many agents, different paces**; locks held; a **thread** between two agents; context_fill **sparklines**; Active/Completed/Dead sections | — |
| 4 Gate | "PLAN-READY-FOR-REVIEW — waiting" | — | Plan Review shows the plan + **"post-AI-review: verdict"** + deep-link |
| 5 Approve | **the run reacts here** — approval picked up, execution starts | agents start moving | — |
| 5 Review | — | **Plan Review**: select text → margin comment → it persists | — |

---

## Notes / honest caveats
- A real ~12-agent run takes time and consumes model tokens (you chose real over fixtures). If you
  want a fast, deterministic, zero-token rehearsal of the SAME panel surfaces, ask for the "dummy
  fixture" variant and I'll generate a seed script instead.
- **Known gap this demo will expose (already on the backlog):** the dashboard currently does a full
  re-render on each SSE refresh → the views **flicker** while agents tick. That's the next fix
  (patch-in-place instead of rebuild). The demo still works; just expect the flicker until that lands.
- The compact baton (75%/95%) only lights up once agents actually report a high `context_fill` via
  `panel-metrics --report` — the prompt asks them to, but on a short demo they may not reach 75%.
- `/api/messages/send` + plan-approval write durably to `.ledger/threads/` + `.ledger/planning/`
  even without a `run.json`, so the approval loop works for this Auto-in-session run.
