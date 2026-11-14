---
id: 0001-planner-panel-tab
area: view
raised_by: planner
created: 2026-11-14T00:10:00Z
status: confirmed
recommended: both
chosen: both
confirmed_by: Marek (AskUserQuestion)
confirmed_at: 2026-11-14T00:24:00Z
affects_milestones: [view3]
artifact: null
options:
  - key: both
    label: Strona i zakładka w panelu, z tego samego kodu
    tradeoff: jeden dodatkowy milestone (około godziny); strona działa bez serwera, zakładka pokazuje żywy stan biegów
  - key: page-only
    label: Sama strona, zakładka później
    tradeoff: najszybciej; mapa nie widzi żywych agentów i trzeba ją generować poleceniem
  - key: panel-only
    label: Sama zakładka w panelu
    tradeoff: jedno miejsce; nie otworzy się, gdy panel nie działa, na przykład przy pełnym dysku
---
## Decision
Czy mapa worktree ma być też zakładką w panelu Threadmill, a nie tylko osobną stroną?

## Why this matters now
On 2026-11-13 the owner chose "page in the browser" and the panel tab was written down as a
non-goal for v1. On 2026-11-14 he asked: "we have Threadmill and its whole panel - can the panel
not show what is going on with the worktrees?" He was told yes and what it costs, and had not
answered when the session was saved. It changes the `view` area: a third milestone that owns
`skills/threadmill/bin/panel/worktrees.js` and makes three surgical edits in shared files
(`panel/index.html`, `panel/app.js`, one route in `threadmill-panel.mjs`).

## Recommendation & assumption (planning proceeds under this)
Both. The view is built once as a module that reads the inventory JSON; the page embeds the data,
the tab fetches it from `GET /api/worktrees`. The tab reads the LAST SAVED inventory and has a
refresh button - a scan takes minutes and the panel has overheated the machine before. v1 tab is
read-only with the same "copy plan" as the page; action buttons come only after `park` has proven
itself on real directories. The Backlog tab (378 lines, read-only) is the model to follow.

## Confirmed
Owner chose `both` on 2026-11-14. Correction carried to him with the plan: the tab shows the last
saved map (with a refresh button), not live state, and `view3` is closer to two hours than one.
