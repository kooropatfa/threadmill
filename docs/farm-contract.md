# The `~/.claude/skills` farm contract

**Status:** living reference. Written by milestone `rr3` (comprehensive-repair, 2026-08-11), the
link in the rebrand chain that owns configuration and installation — the surfaces that
decide what a FRESH install and a FRESH run look like. Re-verified 2026-09-15 (`tz7`) by running
every behaviour below against FIXTURE farms; the machine's real farms were snapshotted before and
compared after, and were unchanged.

The **farm** is the set of entries under `~/.claude/skills/`. It is the user's LIVE slash-command
surface: Claude Code enumerates that directory, reads each entry's `SKILL.md` frontmatter, and that
is the whole of how a `/threadmill-…` command comes to exist. It is **machine state, not repo
state** — nothing in this repository can create, repair, or observe it by being merged.

## 1. Shape

Every farm entry is a **symlink into one checkout's `skills/` directory**:

```
~/.claude/skills/<name>  ->  <checkout>/skills/<name>
```

On this machine `<checkout>` is `/Users/m/projects/threadmill` — the MAIN clone, not a worktree.
That single fact has a consequence worth stating plainly, because it surprises people mid-run:

> **The farm serves the MAIN checkout. A Peasant's improvements do not reach the user's live
> slash-commands until promote.** This is by design. A run that repointed the farm at its own
> feature branch would ship every half-finished intermediate state straight into the user's
> command surface, and a crashed run would leave it there.

Three classes of entry, and the distinction is load-bearing:

| Class | Entries | Lifetime |
|---|---|---|
| **Canonical** | `threadmill`, `threadmill-resume`, `threadmill-report`, `threadmill-confer`, `threadmill-parallel-planning`, `threadmill-save`, `threadmill-uninstall` | permanent |
| **Short aliases** | `t-c`, `t-confer`, `t-pp`, `t-r`, `t-report`, `t-resume`, `t-s`, `t-save`, `t-scr`, `threadmill-c`, `threadmill-r` | permanent; bodies are GENERATED (§3) |
| **Legacy (pre-rebrand)** | whatever pre-rebrand entries an old install left behind | **retired — rr5 removed them; no installer re-creates them** |

The legacy class existed only so a farm installed before the rename kept answering. In the repo the
entries were real symlinks onto the canonical skills — seven of them; in the farm they were whatever
the last installer happened to create, which was **not** guaranteed to mirror the repo, and at the
time this contract was written that machine's farm carried four against the repo's seven. rr5 deleted
both sides and the installers no longer re-create them, so the class is closed. The lesson outlives
the entries: **do not assume symmetry between repo and farm; enumerate.**

**The pre-rename TRIGGER PHRASES were a different thing entirely, and they are gone too.** They lived
in SKILL.md frontmatter, were matched against what a user typed, and the area-R consensus
(`.safe/confer/2026-08-06-2324-area-r-rebrand-approach.md`, amendment 1) kept them matchable
indefinitely after the farm shims were retired — recognized, never advertised. The operator reversed
that on 2026-09-11: the phrases came off the typed surface with the rest of the old name, and nothing
in the frontmatter answers to them any more.

## 2. The failure mode this contract exists to prevent

On 2026-08-08 all **11 short alias entries were found dangling**. An installer run from an ad-hoc
temp checkout (`/private/var/folders/…/T/tm-pp-caffeinate/skills/…`) had repointed them there; when
that temp dir was deleted, every short slash-command was dead **machine-wide** — while the canonical
entries kept working, so the breakage was invisible unless you happened to type a short alias.
Ticket: `.safe/backlog/20260808-0700-alias-farm-repointed-to-temp-dir.md`.

Two properties made it expensive:

1. **A dangling symlink is silent.** Nothing errors; the command simply does not exist.
2. **A partial farm looks healthy.** Canonical entries answering is not evidence about the aliases.

So the rule:

> **Never install the farm from a temporary or ephemeral checkout.** The link target must be a
> durable clone the user intends to keep. A worktree is not a durable target either — it can be
> pruned — which is the second half of why the farm points at the MAIN clone.

**The second failure mode: an install only ever ADDED.** An entry whose skill the checkout later
renamed or dropped kept pointing at a path that no longer exists, and every subsequent install
walked past it — so the farm accumulated dead commands nothing would ever clean up. Ticket:
`.safe/backlog/20260911-0640`. Both halves are now one file (§3) and both installers run it.

## 3. What may write to the farm, and what may not

- **`skills/_aliases/generate-aliases.mjs` regenerates alias BODIES inside the repo. It does not
  touch the farm** — `ensureSymlink` was removed from it by `ra4` precisely so a routine content
  regeneration can never mutate machine state as a side effect. A generator run must leave both the
  repo (`git diff` empty on a second run) and the farm byte-identical.
- **Never hand-edit `skills/_aliases/` output.** Regenerate, and confirm a second run is
  byte-identical.
- **Farm mutation is an out-of-repo write** and therefore needs the user's explicit go-ahead, every
  time — the same rule that governs writing `~/.claude/CLAUDE.md` (`claude-md.mjs`'s home-write
  exception: the tool performs the mechanics, the CONSENT is the caller's responsibility).
- **`skills/_aliases/farm-guard.mjs` is the one file this contract is enforced by**, and both
  installers run it. Three modes over one policy — "durable" means inside a git checkout and under
  no temporary root:
  - `--source <checkout>` — the link-time gate, before a single link is made. `0` durable · `3`
    REFUSED, naming the source, the reason and the fix, with nothing linked and nothing to undo.
  - `--doctor <farm>… [--source <checkout>]` — the read-only audit of §4. Never writes.
  - `--reconcile <farm>… --source <checkout> [--prune]` — the other half of the lifecycle: reports
    every entry pointing into the checkout under a name it no longer ships, classed **renamed** or
    **dropped**, and removes them only with `--prune`. An entry pointing anywhere else, a real
    directory, and a user's own working alias into the checkout are never judged.

## 4. The doctor check

It is a command now, not a shell loop to paste. It reads; it never writes.

```sh
./install.sh --check --claude          # or --codex --opencode --all --target <dir>
./install.ps1 -Check -Claude           # the same guard, same exits
```

A clean farm prints one line — `clean: N links, none dangling, none under a temporary directory` —
and exits `0`. Otherwise it names each entry and why it needs attention, distinguishing the two
states that matter:

- **dangling** — its target is gone, so the command silently does not exist;
- **temporary** — it still resolves, but the target is under a temporary root, so it will dangle at
  the next cleanup. This is the 2026-08-08 failure caught *before* it happens.

Then it prints the fix: re-running the installer relinks every entry the checkout ships, and for an
entry the checkout does *not* ship it prints the `rm` instead, because no install will ever restore
it. Exit `1` means findings. Run it **before and after** anything that could touch the farm.

Repairing one entry by hand still works — `ln -sfn <checkout>/skills/<name> ~/.claude/skills/<name>`
— and `-n` matters: without it, `ln -sf` on an existing symlink-to-a-directory creates the new link
*inside* the target instead of replacing it.

## 5. Uninstall

`skills/threadmill-uninstall/SKILL.md` prints the teardown commands. Note that the farm may hold
**more** entries than that list names — the short aliases and any pre-rebrand shims an old install
left behind — so a teardown enumerates `~/.claude/skills/` and removes every entry whose target
resolves into the threadmill checkout, rather than working from a hardcoded list that silently goes
stale. `--check` is the enumeration, and `--prune` removes the subset that points into the checkout
under a name it no longer ships.

## 6. Who does what in the rebrand chain

- **rr3 (this milestone)** — writes this contract; changes no machine state.
- **rr4** — executed the machine-side relink and owned the durable guard from the alias-farm
  ticket. **That guard exists**: `skills/_aliases/farm-guard.mjs`, reached as `install.sh --check` /
  `install.ps1 -Check`, with the behaviour §4 describes. Its reconcile half (ticket
  `20260911-0640`) landed later and is pinned by `skills/_aliases/farm-guard-selftest.mjs`, which
  the aggregate `selftest.mjs` runs as one of its five harnesses — on fixture farms only: it
  snapshots the real `~/.claude/skills` and fails on any difference.
- **rr5** — deleted the repo's pre-rebrand symlinks and the farm's pre-rebrand entries, and asserted
  at the time that the legacy trigger phrases were **still present**. That last assertion was
  reversed on 2026-09-11, when the phrases came off the typed surface too.
