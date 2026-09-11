# Threadmill + Brain — CapCut Film Script (split-screen promo)

> **What this is:** a shooting document for a ~75-second split-screen promo film, to be assembled in CapCut.
> **Audience:** a mixed team — 2 mobile devs, designers, a PM, and the CEO.
> **Promise:** "Threadmill + Brain genuinely raise output." Prove it, then hint at where it's heading.
> **Tone:** techno-visionary, advertising-encouraging, confident — never desperate, never overclaiming.
>
> **Format:** split-screen every beat. **LEFT = metaphor B-roll. RIGHT = real product screen-recording.**
> **Ratio discipline: 3:1 — 75% real product / 25% metaphor-hype.** Proof dominates the frame; the
> metaphor is the accent that hooks and escalates. The metaphor only takes the full frame at the finale.
>
> **The metaphor escalation (keep it vivid — it's the spine of the hype track):**
> tractor ploughing a field → ploughs faster → morphs into a **treadmill / athletic training** →
> a basketball **dribble (bounce… bounce… bounce…)** → an **impossible ¾-court slam dunk** —
> *normally impossible, possible because of the Threadmill.* The **kierat** image underneath it all:
> agents are horses harnessed to a horse-mill, circling tirelessly, milling the work into harvest.
>
> **The three windows you will screen-record** (set up exactly as in the demo-prompt before you shoot):
> - **Window A — CLI (the Threadmill):** terminal in `/Users/m/projects/traktor`, the run reacting live.
> - **Window B — Dashboard:** browser at `http://127.0.0.1:4317` → **Dashboard** tab.
> - **Window C — Confer / Review:** same panel → **Confer / Review** tab, and **Plan Review**.

---

## Total runtime & balance

- **Target cut: ~75 seconds** (range 72–78s). A promo, not a webinar. If you must trim, cut Scene 4 first.
- **9 scenes.** Real-product is the dominant pane in **7 of 9** scenes; metaphor owns the frame in **2 of 9**
  (Scene 1 cold-open accent and Scene 8 finale) — and even those carry a product tag.
- **Measured 3:1:** of ~75s of screen time, **~56s leads with real product, ~19s leads with metaphor** = **~75/25**.

---

## Beat sheet / scene table

> Split is written **real|metaphor** as the share of attention/visual weight in that scene
> (the split-screen is always physically on screen; the number says which side the eye is pulled to,
> via size, motion, focus pull, and captioning).

| # | Time | Dur | LEFT — metaphor B-roll | RIGHT — REAL product (record exactly this) | Caption / VO line (EN) | Split | Music / tempo |
|---|------|-----|------------------------|---------------------------------------------|------------------------|-------|---------------|
| **1. Cold open — the field** | 0:00–0:07 | 7s | A tractor sits at the edge of a vast unploughed field at dawn. Engine turns over: one puff of smoke. Calm, wide, cinematic. | Window A (CLI) dark, idle, blinking cursor in `/Users/m/projects/traktor`. A messy `git status` / many open files flicker — the "chaos" frame. | **CAP:** "Your team. One repo. A hundred things at once." | **40/60** real\|metaphor | Low ambient drone. A single warm pad. Slow. |
| **2. The chaos → the safe** | 0:07–0:16 | 9s | Tractor lowers its plough into raw soil — the first clean furrow cuts through chaos. | Window A: paste **/threadmill** demo prompt; parallel **planners fan out**, decisions logging to the safe (the durable git record — survives crashes, rate-limits, re-logins). Cut to Window B as the **run appears** (one run, agents listed). | **CAP:** "One orchestrator turns the mess into a plan." / **VO:** "Meet Threadmill." | **75/25** | Pad gains a soft pulse. A heartbeat kick enters. |
| **3. The herd wakes — Control Panel alive** | 0:16–0:28 | 12s | Furrows multiply — now **many parallel furrows** ploughed at once behind one tractor. Subtle: harnessed horses circling a kierat (the herd). | Window B, **Dashboard** tab: **12+ agents under one run**, ticking at **different paces** (fast / slow / idle). Slowly scroll the run cards. Show **two agents holding a lock** + a **git thread** between them. Active / Completed / Dead sections visible; **context-fill bar charts** per-Peasant and the **save baton** indicator live in the corner. Only runs with a fresh heartbeat show as Active — dead runs don't masquerade as live. A Peasant whose context-fill bar is climbing can invoke save-clear-resume (/threadmill-scr) to shed a bloated context losslessly and restart clean — the safe holds the thread. | **CAP:** "Twelve agents. Different paces. One field." | **80/20** | Tempo steps up. A driving 4/4 sequencer comes in. |
| **4. They consult — Confer streaming** | 0:28–0:39 | 11s | The plough head sharpens itself against a stone — tools honing tools. Brief. | Window C, **Confer / Review** tab: pick the confer from the **dropdown**; **turns stream in live** (Claude × codex). Show a **second model JOIN** mid-discussion (cross-model invite — another provider weighs the plan), then the **judge verdict banner** (CONSENSUS). | **CAP:** "Models consult each other before a line is written." | **85/15** | Rhythmic, focused. Hi-hats tighten the grid. |
| **5. The human in the loop — comment the plan** | 0:39–0:48 | 9s | The farmer walks the furrow, kneels, checks the soil by hand — judgment, not replacement. | Window C → **Plan Review:** plan shown with the **confer verdict + deep-link**. **Select text → leave a margin comment** → it persists. | **CAP:** "You stay in command. Select. Comment. Decide." | **80/20** | Music holds, breath of space — a held note under the click. |
| **6. Accept → the run reacts** | 0:48–0:56 | 8s | Tractor throttles up — exhaust barks, wheels bite, it surges forward across the field. | Click **"Approve plan & execute."** Cut to **Window A (CLI):** the run **visibly reacts** — picks up `plan_approved`, acknowledges, **launches wave 1 peasants**. The browser click moved the terminal. | **CAP:** "One click. The herd moves." / **VO:** "Approve — and they're off." | **75/25** | The drop. Full kick + bass. Momentum. |
| **7. The Brain — it remembers** | 0:56–1:04 | 8s | Grain pours into a silo / barn — the harvest stored, kept, drawn on next season. | Window B/C: show a **Brain capture** surface — a decision/insight being filed (the knowledge vault), then read back into the next run's context. *(If no Brain UI is wired yet, shoot this as the silo metaphor 60% + a text card on the right: "Every decision, kept.")* | **CAP:** "And the Brain remembers — so the next run starts smarter." | **65/35** | A bright synth motif blooms over the beat — "the payoff" theme. |
| **8. The escalation — VISION** ⚑ | 1:04–1:13 | 9s | **THE MONEY SHOT.** Tractor ploughs faster → **morphs into a treadmill** (athlete running, training montage) → camera drops to a **basketball: dribble — bounce… bounce… bounce…** → the player launches from **¾ court, practically under his own basket**, and **SLAM DUNKS** the impossible shot. | A thin strip (right edge): the **🚀 deploy** motion-graphic — a remote "Threadmill" spinning up agents in the cloud. **Clearly a concept render, not a shipped button.** | **CAP:** "Coding is training. Training is sport. Normally impossible — possible on the Threadmill." | **20/80** | Build → snare roll → **the DUNK hits on the downbeat.** Peak. |
| **9. Resolve — logo & tagline** | 1:13–1:18 | 5s | The ball drops through the net; the net settles. Cut to black. | Center frame: **Threadmill logo** (replace the weak "T"), brand hues — brand-orange `#f4a259`, peasant-blue `#5fb0e6`, brain-teal `#2bb6a6`. | **CAP / TAGLINE:** *(pick one — see options)* | **50/50** (logo over a soft field) | Beat resolves to one sustained, confident chord. Out. |

**Total: ~78s.** Tighten Scenes 4 and 7 by 1–2s each to land at ~75s.

---

## The 3:1 discipline (how to keep it honest in the edit)

- **Default layout:** real product fills the **larger pane** (≈65–70% of width) for Scenes 2–7; the metaphor
  lives in the smaller pane as a synced accent. The eye should be on the screen-recording.
- **Two exceptions only**, both deliberate: **Scene 1** (cold-open hook, metaphor-led) and **Scene 8** (the
  finale escalation, metaphor-led). These are your 25%.
- **Rule of thumb:** if a viewer watched muted, they should learn **what the product does** from the right
  pane alone. The left pane should make them *feel* it. Never let the metaphor explain the product — it
  only amplifies it.

---

## ⚑ VISION scenes — label clearly, do NOT overclaim to the CEO

These beats are the **destination, not a shipped feature.** Shoot them as concept / motion-graphic and let
the caption signal "where this is heading." Do not fake a working one-click cloud deploy.

- **Scene 8 (the 🚀 deploy + remote "Threadmill")** — **VISION.** The slam-dunk + cloud-deploy strip is the
  *promise* of the direction, not a recorded product capability. Add a small on-screen tag: **"Concept — where Threadmill is heading."**
- **Scene 7 (the Brain read-back)** — **PARTIAL VISION** if the Brain UI isn't wired into the panel yet.
  If you can't record a real Brain capture/read-back, use the silo metaphor + a text card and tag it
  **"Roadmap."** Everything in **Scenes 2–6 is REAL and recordable today** — that's your proof spine; lean on it with the CEO.
- ⚑ **VISION — gated cleanup:** once the shim layer is removed and `.ledger/` migrates to `.safe/`, project setup
  gets leaner. Not shipped — label any reference **"Planned migration."**
- ⚑ **VISION — model economy:** a per-milestone model budget (e.g. fast/cheap models for grunt tasks, premium
  for confer + judge). Not shipped — label **"Roadmap."**

**Honesty framing for the CEO, one line you can say out loud:** *"Scenes two through six are a real run you
can watch live right now. Seven and eight are where we're taking it."*

---

## SHOT LIST — real-product captures (record in this order)

> **First:** generate a live run so the panels show good data. Paste the **/threadmill** demo prompt from
> [`docs/demo/2026-06-27-traktor-full-demo-prompt.md`](./2026-06-27-traktor-full-demo-prompt.md) into Window A and let it reach `PLAN-READY-FOR-REVIEW` before you start
> recording the dashboard, so the cards are populated. Start the panel once:
> `node /Users/m/projects/threadmill/skills/threadmill/bin/threadmill-panel.mjs` → open `http://127.0.0.1:4317`.

1. **SHOT A — CLI cold/idle (Scene 1).** Window A, terminal in `/Users/m/projects/traktor`, dark, idle
   cursor. Optionally a `git status` showing many changed files (the "chaos"). 5–7s of stillness.
2. **SHOT B — CLI planning fan-out (Scene 2).** Window A: paste the prompt; capture planners fanning out and
   decisions logging to the safe. Then capture Window B the instant the **run first appears**. ~8s.
3. **SHOT C — Control Panel / Dashboard alive (Scene 3).** Window B, **Dashboard** tab, a run with **12+
   agents at different paces**. Slowly **scroll the run cards**. Frame the **two agents holding a lock**, the
   **git thread** between them, the **Active / Completed / Dead** sections, the **per-Peasant context-fill bar
   charts**, and the **save baton** indicator. Only runs with a live heartbeat show as Active — confirm no
   stale "dead" run is masquerading as live before you hit record. ~12s. *(Known caveat: the dashboard
   re-renders on each SSE refresh → may flicker. Pick the calmest take.)*
4. **SHOT D — Confer streaming (Scene 4).** Window C, **Confer / Review** tab: open the confer from the
   **dropdown**; capture **turns streaming in live**, a **second model joining** mid-discussion (the
   cross-model invite), and the **judge verdict banner** (CONSENSUS). ~11s.
5. **SHOT E — Plan Review comment (Scene 5).** Window C → **Plan Review:** plan with **confer verdict +
   deep-link** visible. **Select text → type a margin comment → see it persist.** ~9s.
6. **SHOT F — Approve → CLI reacts (Scene 6).** Click **"Approve plan & execute"** in the panel, then cut to
   **Window A (CLI)** and capture the run **reacting**: `plan_approved` picked up, acknowledged, **wave 1
   peasants launching.** Record both the click and the terminal reaction (split or quick cut). ~8s.
7. **SHOT G — Brain (Scene 7, may be roadmap).** If wired: capture a **Brain capture/read-back** surface.
   If not: skip and use the silo metaphor + text card per Scene 7 note. ~8s.
8. **SHOT H — Logo plate (Scene 9).** A clean still of the **Threadmill logo** on a dark command-center
   background, brand hues, for the end plate. (No recording — a graphic.)

> **Capture tips:** record each window at native res, 60fps if possible (smooth scrolls/ticks). Hide
> personal tabs/notifications. Use a dark theme so the panes match the metaphor's cinematic palette.
> Keep mouse movements slow and deliberate — the camera reads hesitation as confusion.

---

## VOICEOVER script (clean read-through — EN)

> Read calm and confident at the start; lift energy through the middle; land the finale with a smile, not a shout.

```
(quiet)        Your team. One repo. A hundred things at once.
(warming)      Meet Threadmill — one orchestrator that turns the mess into a plan.
(building)     Twelve agents. Different paces. One field.
               They consult each other before a single line is written.
(steady)       And you stay in command. Select. Comment. Decide.
(the lift)     One click — and the herd moves.
(payoff)       The Brain remembers, so the next run starts smarter.
(peak)         Coding is training. Training is sport.
               Normally impossible… possible on the Threadmill.
(resolve)      Threadmill. Harness the herd.
```

**Read length:** ~70–75s at an unhurried promo pace. Breathe at the line breaks; let the dunk land before the tagline.

---

## CAPTION-ONLY variant (for silent autoplay — large type, one line per beat)

> Promo films often play muted. These captions must carry the whole story alone. Big, bold, center-low,
> high contrast. One line on screen per scene; punch in slightly on each.

```
1  YOUR TEAM. ONE REPO. A HUNDRED THINGS AT ONCE.
2  ONE ORCHESTRATOR TURNS THE MESS INTO A PLAN.
3  12 AGENTS. DIFFERENT PACES. ONE FIELD.
4  MODELS CONSULT EACH OTHER — BEFORE A LINE IS WRITTEN.
5  YOU STAY IN COMMAND.  SELECT · COMMENT · DECIDE.
6  ONE CLICK. THE HERD MOVES.  🚀
7  THE BRAIN REMEMBERS. THE NEXT RUN STARTS SMARTER.
8  NORMALLY IMPOSSIBLE — POSSIBLE ON THE THREADMILL.   ⚑ concept
9  THREADMILL — HARNESS THE HERD.
```

> **Silent-mode note:** in Scene 8, keep the tiny **"⚑ concept — where this is heading"** tag on screen so a
> muted CEO viewer doesn't read the dunk as a shipped feature.

---

## Music & pacing notes

The track is the escalation — it does half the persuading. Build it in five gears:

1. **Calm field (0:00–0:16):** ambient drone + one warm pad. A single heartbeat kick by Scene 2. Spacious. Cinematic.
2. **Building tempo (0:16–0:39):** a driving 4/4 sequencer enters (Scene 3), hi-hats tighten on Scene 4. Forward motion, "the machine starting."
3. **Sport-training beat (0:39–0:56):** snap into a training-montage groove. Scene 5 gets a held breath; Scene 6 is **the drop** — full kick + bass on "the herd moves."
4. **The payoff motif (0:56–1:04):** a bright synth theme blooms over the beat for the Brain — the emotional high before the peak.
5. **The dunk + resolve (1:04–1:18):** build → snare roll under the treadmill→dribble → **the DUNK lands hard on the downbeat** (Scene 8). Then everything drops away to **one sustained, confident chord** under the logo (Scene 9).

**Sync anchors (hit these exactly):**
- The **first furrow** cut = first heartbeat kick (Scene 2).
- The **judge verdict banner** appears = a clean accent / riser resolve (Scene 4).
- **"Approve" click** = the drop (Scene 6).
- The **dribble bounces** = three rim-shot/clap hits, accelerating (Scene 8).
- The **slam dunk** = the single loudest transient in the whole film, on the beat (Scene 8).
- **Logo reveal** = the sustained final chord (Scene 9).

**SFX:** tractor engine turning over (Scene 1) and barking up (Scene 6); soil/plough cut (Scene 2);
basketball bounces (Scene 8); a net swish + rim rattle on the dunk (Scene 8→9).

---

## Tagline options (suggestions — pick one for Scene 9)

1. **"Threadmill — harness the herd."**  *(my pick: ties the kierat/peasants metaphor straight to the product; confident, short, ownable.)*
2. **"From chaos to harvest."**  *(maps the film's arc exactly — Scene 1 chaos → Scene 7 silo; very on-brand with field/plon.)*
3. **"Many agents. One field. Full harvest."**  *(spells out the parallelism for the more literal CEO/PM viewer.)*

> Bonus, only if you want to lean into the finale: **"Normally impossible. Possible on the Threadmill."** —
> strong as a mid-film caption (Scene 8), riskier as the closing tagline because it foregrounds the VISION over the shipped product.

---

## Pre-shoot checklist

- [ ] Panel running (`threadmill-panel.mjs`), `http://127.0.0.1:4317` open, dark theme.
- [ ] Live run generated from the demo prompt; reached `PLAN-READY-FOR-REVIEW`; dashboard cards populated (12+ agents).
- [ ] Confirm no stale dead run shows as Active in the panel (heartbeat check).
- [ ] Three windows arranged and clean (no personal tabs / notifications).
- [ ] Metaphor B-roll sourced: tractor/field, treadmill/training, basketball dribble + ¾-court dunk, grain silo, (optional) horse-mill/kierat.
- [ ] Logo plate exported in brand hues.
- [ ] Confirm with the CEO framing: **Scenes 2–6 real today; 7–8 are vision** (tagged on screen).
