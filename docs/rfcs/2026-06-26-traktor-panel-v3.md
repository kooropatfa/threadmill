# RFC — Threadmill Control Panel v3: close the live-control loop

> **Status:** proposed (2026-06-26). Author: Threadmill (session velvet-knitting-cookie).
> **Context:** v1 + v2 of the panel are built, committed on `main` in `/Users/m/projects/traktor`,
> and live at http://127.0.0.1:4317. The user reviewed the running panel and found four gaps. This
> RFC turns those findings into a v3 scope. Companion handoff:
> `docs/handoffs/2026-06-26-panel-v3-findings.md`.

## The four findings (verified in code, with root cause)

### F1 — Header stat chips "RUNS / LIVE / WARN / DEAD" are dead placeholders
**Symptom (user):** "Co to za tryby? O chuj tu chodzi?" — they look like mode toggles or a legend.
**Root cause (verified):** `panel/index.html` renders a stat-chip cluster (`#stat-runs/#stat-live/
#stat-warn/#stat-dead`) as em-dash placeholders; `panel/app.js` has ZERO code populating them
(`rg stat-runs app.js` → 0). So they always show `—` and read ambiguously (legend vs counter vs
toggle).
**Fix (small):** `app.js` (or dashboard.js) computes the totals from `/api/ledger` (count of runs;
sum of agents whose dot is GREEN→live / YELLOW→warn / RED→dead across all runs) and writes them
into the chips on each ledger refresh + SSE beat. Make them visually unambiguous **counters**
(number + label), not dots that mimic the status legend. Decide: keep as live counters (recommended)
OR remove the cluster. Effort: S (one file, ~20 lines + a clearer chip style).

### F2 — "Wyślij wiadomość" form fails with 400
**Symptom (user):** "samo wysyłanie formularza nie działa. Zjebane jest." → `Nie wysłano:
/api/messages/send → 400 (run has no resolvable base branch)`.
**Root cause (verified):** `/api/messages/send` (and `/api/compact`) shell out to `ledger-write
--send`, which REQUIRES a `run.json` with a base branch (via `ledgerWriteContext` → `resolveBase`).
This run has **no `.ledger/run.json`** (this run was built Auto in-session and never wrote
one — a deliberate v1 shortcut). So `resolveBase` returns null → structured 400. The UI is correct;
the data precondition is missing.
**Fix (small, two options — do BOTH):**
- (a) **Server fallback:** when a run has no `run.json`, fall back to `LEDGER_BASE` env, else the
  repo's actual default branch (`git symbolic-ref` / `git rev-parse --abbrev-ref origin/HEAD`),
  else `main`. So messaging works for any discovered run, `run.json` or not. (m1 / threadmill-panel.mjs)
- (b) **Write a real `run.json`** for the panel's own run so it's a first-class run (also unblocks
  /api/compact for it). Either via `ledger-write --run` or a tiny seed.
Effort: S. **(a) is the principled fix** — the panel must not assume every run is "complete".

### F3 — Plan approval does not trigger execution
**Symptom (user):** "jak mówię 'akceptuję plan, wykonaj' — to ma przejść do wykonania planu agent
stąd. I to ma działać." Today the message is just recorded as a Ledger thread; nothing executes.
**Root cause (by design, MVP limit):** the plan-gate is **signal-only** (`attention:
PLAN-READY-FOR-REVIEW` + a thread). Actually *running* the plan requires a **live Threadmill process**
on the other end that (i) watches for an approval signal, (ii) bootstraps the milestones, (iii)
launches peasants by wave. The panel server is a thin read/signal layer; it does not spawn agents.
**Fix (LARGE — the real v3 headline):** close the loop. Options, in order of ambition:
- **v3a (approve → durable signal):** a dedicated "Zatwierdź plan i wykonaj" button (not the generic
  message form) that writes a structured approval (`status: plan_approved` / a `plan-approval`
  thread `--resolve`) AND fires the attention flag a watching Threadmill consumes. Still needs a live
  Threadmill, but the contract is explicit + durable. Effort: M.
- **v3b (panel can launch):** the server gains an **opt-in executor**: on approval it spawns
  `threadmill`/`bootstrap-agents` + peasant launches for that run (Auto launch from the panel). This is
  the "remote Threadmill" seam made real on localhost — powerful but the biggest surface (process
  spawning, lifecycle, safety). Effort: L. Gate behind an explicit `field.yml` knob
  (`panel.allow_launch: false` default).
**Recommendation:** ship v3a now (durable approval contract), design v3b as the path to the
server-hosted remote Threadmill. The user clearly wants v3b eventually ("ostatecznie remote").

### F4 — Confer / Review shows "No turns yet" — no inter-model discussion
**Symptom (user):** confer tab shows only a header + an empty PWNED transcript; "dyskusji żadnej nie
ma… między-modelowa nie działa?"
**Root cause (NOT a bug):** the confer tab works correctly — it renders what exists. The only confer
on the machine is **`PWNED`**, a leftover security-test fixture: `status: open`, **0 turns** (empty
`.jsonl`). No real cross-model confer has been run (`no non-empty confer .jsonl on the machine`).
The confer tab is a **viewer**, not a launcher — it shows a discussion live only once one is started
(via the `threadmill-confer` skill: Claude ↔ codex/gemini). So "No turns yet" is the truthful empty
state, not a failure.
**Fix (mix):**
- **Clarify the empty state (S):** when a confer is `open` with 0 turns, say so explicitly ("ten
  confer został otwarty, ale żaden model jeszcze nie zabrał głosu — uruchom dyskusję przez
  /threadmill-confer") + maybe hide/flag the stale `PWNED` fixture (it's a test artifact). And remove
  the `PWNED` fixture from /tmp.
- **Optional (M):** a "start confer" affordance in the panel (kick `confer.mjs --open` + the
  cross-model exchange) so the user can launch a review from the UI, not just watch it. This pairs
  with F3's executor seam.
- **Verify the pipeline (S):** actually run one real `/threadmill-confer` so the tab shows live turns,
  participant-joined, judge verdict — to confirm end-to-end the rendering is correct (it's only ever
  been tested against fixtures).

## Suggested v3 plan shape (Ledger-ready, for a future run)
- **m-v3-1 fix-header-counters** — owns `panel/app.js` (+ minor index.html/styles): populate
  RUNS/LIVE/WARN/DEAD from /api/ledger; unambiguous counter styling. [F1, S]
- **m-v3-2 messaging-base-fallback** — owns `threadmill-panel.mjs`: resolve base from run.json → env →
  git default → main; messaging/compact work without run.json. [F2, S]
- **m-v3-3 plan-approval-contract** — owns `panel/comments.js` + a route in `threadmill-panel.mjs`: a
  real "approve & execute" action writing a durable `plan_approved` signal a Threadmill consumes. [F3
  v3a, M]
- **m-v3-4 confer-empty-state + verify** — owns `panel/confer.js`: honest open-but-no-turns state,
  flag/remove the PWNED fixture; + a manual end-to-end `/threadmill-confer` run to confirm live render.
  [F4, S]
- **m-v3-5 (stretch) panel-executor** — owns a new opt-in launch path in `threadmill-panel.mjs` gated by
  `field.yml panel.allow_launch`: approve → bootstrap + launch peasants; "start confer" button. The
  localhost beachhead for the remote Threadmill. [F3 v3b + F4 launcher, L]

Disjoint owns, roots m-v3-1/m-v3-2/m-v3-4 (no deps), m-v3-3 → m-v3-2, m-v3-5 → m-v3-3.

## Out of scope for v3
- Full remote/multi-machine Threadmill (still future; m-v3-5 is the localhost precursor).
- Exact token measurement from the model API (context_fill stays an estimate).
- Auth / multi-user hosting (localhost only).
