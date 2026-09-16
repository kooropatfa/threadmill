# Naming decision record — the 2026-06-27 branding brief, and what it decided

> **Status: SETTLED, and retired into the record on 2026-09-16.** This was written as prep-only
> material for a branding session that had not yet happened. The session happened, the questions
> below were answered, and the rename was executed — so this is no longer an input to a decision,
> it is the record of one. Everything from "Why this exists" down is preserved **verbatim as it was
> written on 2026-06-27**, deliberations and dead ends included: it is the evidence of how the name
> was chosen, and rewriting it would produce a brief that deliberates whether to keep the name it
> already settled on.
>
> **It therefore keeps the retired name throughout, on purpose** — the same rule that governs
> `docs/traktor-removal.md` (its own entry 11): a document whose SUBJECT is the retired name keeps
> it. The run that removed the name everywhere else left all fourteen occurrences here for exactly
> that reason. **Do not sweep this file.**

## What was decided (added 2026-09-16 — everything below this section predates it)

| the brief asked | what happened |
|---|---|
| **Q1** — keep the current name, or rebrand? | **Rebranded: direction C.** The original coinage was revived and narrowed. The product is **Threadmill**. |
| **Q2** — which English rendering of the kierat metaphor? | Moot once C won. The name carries the mill directly, so no capstan/harness coinage was needed. |
| **Q5** — literal logo or abstract mark? | **Abstract.** A containment diamond, a glowing core and a small orbiting node on a radial spoke, in the brand orange `#f4a259`. `skills/threadmill/bin/panel/favicon.svg` is its favicon-scale bake; `panel/index.html` carries the in-page mark. The "T" placeholder is gone. |
| **Q6** — do the peasants survive the rename? | **They did.** So did `field.yml`, the waves, the milestones, the harvest and the voice. The metaphor system was extended, not replaced — which is what this brief argued for. |
| deliverable 4 — the rename impact map | Executed rather than mapped: the bins (`*-panel.mjs` → `threadmill-panel.mjs`), the skill and its trigger phrases, the panel header (now `Threadmill Control Panel`), and the brand CSS alias folded into `--brand` (the hex is unchanged). The **Ledger** named throughout below was separately renamed to **the safe**. |

**Q3 and Q4 were never answered.** Whether the audience is EN-first or PL-first, and whether this is
a public product or internal tooling, did not block the rename and remain open — they matter again
the moment anyone markets it.

On 2026-09-11 the operator went further than this brief contemplated and had the retired name removed
from the repository entirely, **including the dated records**. What that removed, and what it
deliberately kept, is enumerated in `docs/traktor-removal.md`.

## Why this exists
The product is a coordination layer that runs many AI coding agents in parallel on one repo
(orchestrator + workers, a git-backed Ledger, a live Control Panel). The current name is **Traktor**.
The user wants to revisit the name/brand/logo — the "T" placeholder logo is weak — and a rich
metaphor has emerged worth designing around. The constraint: **the name must work on the
English-language market**, and ideally extend the metaphor the product already lives in.

## The story so far (verbatim intent, captured)
- **Threadmill** — the original, larger project: a "thread-mill", a multi-threaded MILL that grinds
  the company's tasks/tickets. Too big in scope, didn't get buy-in, shelved. (Note: "threadmill" also
  evokes *treadmill* — endless running in place.)
- **Conductor / Konduktor** — considered for this smaller parallel-orchestration tool. Double meaning
  the user liked: *conductor* = orchestra conductor (orchestrates) AND *konduktor* = train conductor
  (directs how the train runs). **BURNED / unavailable** — Microsoft + 3-4 other dev tools already use
  "Conductor". Ruled out.
- **Traktor** (current) — a tractor does heavy, intensive work **in the field** and **brings the
  harvest (plon)**. That's the working idea behind the current logo.

## The strongest metaphor the user surfaced — KIERAT (the gold)
- **Threadmill → Polish "kierat"** = a horse-mill / treadwheel: a machine to which you **harness
  horses or farmhands (parobki)** who walk in a circle, driving the work.
- This maps perfectly onto the product: **we harness AGENTS (parobki/peasants) to the kierat**; the
  Traktor is the kierat / its master; the parobki (agents) **walk the wheel endlessly, grinding the
  work / milling the threads (tasks)**. "Treadmill" also = training/endless motion.
- This is a coherent, original metaphor SYSTEM: **kierat + parobki + traktor + plon (harvest) +
  milling the threads of work.** It is partly ALREADY in the product (see below).

## Existing brand assets / metaphor already in the codebase (don't start from zero)
The agricultural metaphor is already wired in — a rename/rebrand extends it, not replaces it:
- Skill `traktor`: orchestrator = **Traktor**, workers = **Peasant (parobek)**, work record = **the
  Ledger**, project profile = **`field.yml`** (the field), units of work = **milestones / waves**.
- The Traktor has a documented **character / voice**: first-person, agricultural-meets-IT, engine
  noises in the user's language (PL `pyr pyr pyr`, EN `brrm`), "hitching up more peasants"
  (`podpinam więcej parobków`), straining like a machine through a heavy field (`dużo do
  przeorania`, `warczy, kopci, prycha`). (Defined in the user's global CLAUDE.md working agreements.)
- The Control Panel UI already labels things `RUN`, project, **peasant** icon, **traktor** logo slot.
- "conductor.build" appears ONLY as a named competitor the skill defers to — not our brand.

## Candidate directions (to evaluate in the session — NOT decided)
A. **Keep "Traktor", strengthen it.** Lean fully into tractor + field + harvest. Logo = a tractor
   pulling N parallel furrows (= many agents working in parallel). Pros: already shipped, voice
   exists, simple. Cons: "traktor" is a common word (collision risk: e.g. Native Instruments Traktor
   DJ software — check trademark/market overlap on the EN market).
B. **Rebrand to a "kierat"-family name.** Build the brand on the horse-mill/treadwheel: parobki
   harnessed to the wheel, milling tasks. Needs an EN-market-friendly rendering (English speakers
   don't know "kierat" — find an English word/coinage that carries it: e.g. *millwheel, treadwheel,
   the Mill, Harness, Yoke, Furrow, Tread, Capstan* — a capstan is the maritime equivalent of a
   kierat, English-native and evocative). Pros: most original/ownable, fits the existing peasant
   metaphor. Cons: more work, needs name validation.
C. **Threadmill, revived & narrowed.** Reuse the original name now that scope is small. "Mill that
   grinds the threads of work." Pros: the user's own coinage, the thread/mill duality. Cons: treadmill
   confusion; may carry the baggage of the shelved big project.
D. **A fresh coinage that keeps the system.** Invent a short, ownable name evoking
   harness/wheel/field/parallel-work (made-up or compound), keeping peasants + harvest as the world.

## What the session must produce (deliverables — for later)
1. A chosen **name** (validated: available on the EN market — quick trademark/npm/domain/GitHub-org
   sanity check, not legal counsel).
2. The **metaphor system** locked (what the orchestrator is, what the workers are, what the work
   record / field / harvest are) — consistent with the voice already in the skill.
3. A **logo concept** + a generation prompt for a specialist image model (the user asked for this) —
   matching the Command Center aesthetic the panel already uses (dark, neon, frosted, peasant-blue
   #5fb0e6 / brain-teal #2bb6a6 / traktor-orange #f4a259, Geist). The "T" placeholder gets replaced.
4. A **rename impact map** IF we change the name: the skill name + triggers, `field.yml`, the bins
   (`traktor-panel.mjs` etc.), the panel header/voice, the user's global CLAUDE.md working agreements,
   READMEs, this repo's name. (Scope the blast radius before committing — a rename is wide.)

## Open questions to settle in the session (do NOT answer now)
- Q1. Keep **Traktor** (direction A) or rebrand (B/C/D)? (The rename blast radius is large — weigh it.)
- Q2. If rebrand: which English-market rendering of the kierat metaphor? (capstan / mill / harness / …)
- Q3. Is the audience EN-first, PL-first, or both? (decides how hard the EN-market constraint binds)
- Q4. Is this product going to be **public/named externally** (then trademark/availability matters a
  lot) or internal tooling (then the name is mostly flavor)?
- Q5. Logo: literal (a tractor/wheel) vs abstract mark (parallel furrows / a turning wheel of agents)?
- Q6. Do peasants/parobki stay the worker name regardless of the top-level name? (it's deeply wired
  and the user said "żeby nie przemianowywać" — likely keep.)

## Logo prompt — DRAFT seed (refine in the session; here so it's ready)
> A logo mark for a developer tool that orchestrates many AI coding agents working in parallel — a
> "kierat" (horse-mill / treadwheel) where harnessed workers ("peasants") walk a wheel, milling the
> threads of work; the orchestrator is the tractor that pulls the heavy field-work and brings the
> harvest. Modern, minimal, geometric, symbolic — NOT illustrative, NOT 3D, no text. Convey
> PARALLEL WORKSTREAMS being pulled/turned by one orchestrator: e.g. a tractor pulling N parallel
> furrows, OR a turning wheel with N spokes (the parobki) around a hub (the traktor). Flat vector,
> single confident silhouette legible at 24px, transparent background, white/monochrome for CSS
> tinting. Aesthetic: dark "command center", neon glow, Lucide/Vercel-Geist iconography; brand hues
> available — traktor-orange #f4a259, peasant-blue #5fb0e6, brain-teal #2bb6a6. (For a specialist
> image model — DALL·E / Midjourney / a logo-specialist GPT.)

## How we'll run it (when we start — not now)
Likely a focused brainstorming → a couple of name+logo directions → quick availability sanity-check →
one logo prompt → (separately, if a rename is chosen) a Ledger-ready rename-impact milestone set.
This brief is the input. **We start only when the user says go.**
