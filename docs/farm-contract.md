# The `~/.claude/skills` farm contract

**Status:** living reference. Written by milestone `rr3` (comprehensive-repair, 2026-08-11), the
link in the Traktor → Threadmill chain that owns configuration and installation — the surfaces that
decide what a FRESH install and a FRESH run look like.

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
| **Legacy `traktor*`** | whatever `traktor*` entries a pre-rebrand install left behind | **mechanical shims — rr5 removes them** |

The legacy class exists only so a farm installed before the rename keeps answering. In the repo
they are real symlinks (`skills/traktor -> threadmill`, and six siblings); in the farm they are
whatever the last installer happened to create, which is **not** guaranteed to mirror the repo. On
this machine the farm carries four (`traktor`, `traktor-parallel-planning`, `traktor-report`,
`traktor-resume`) while the repo carries seven. Do not assume symmetry; enumerate.

**The `/traktor-*` TRIGGER PHRASES are a different thing entirely and they do NOT expire.** They
live in SKILL.md frontmatter, are matched against what a user types, and stay matchable
indefinitely — recognized, never advertised. See `docs/traktor-purge-allowlist.md` §1 and the
area-R consensus (`.safe/confer/2026-08-06-2324-area-r-rebrand-approach.md`, amendment 1). Deleting
a farm *entry* named `traktor*` at rr5 does not touch them.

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

## 4. The doctor check

Two commands. Run them **before and after** anything that could touch the farm, and compare.

```sh
# 1. Inventory: every entry and its target.
for e in ~/.claude/skills/*; do
  printf '%-30s -> %s\n' "$(basename "$e")" "$(readlink "$e" || echo '(not a symlink)')"
done

# 2. Health: an entry that does not resolve to a READABLE SKILL.md is broken.
#    (A symlink to an empty directory resolves fine and still serves nothing — check the file.)
for e in ~/.claude/skills/*; do
  [ -r "$e/SKILL.md" ] || echo "BROKEN: $(basename "$e") -> $(readlink "$e")"
done
```

Healthy output for the second command is **empty**. Anything printed is restored by relinking that
entry at the durable checkout:

```sh
ln -sfn /Users/m/projects/threadmill/skills/<name> ~/.claude/skills/<name>
```

`-n` matters: without it, `ln -sf` on an existing symlink-to-a-directory creates the new link
*inside* the target instead of replacing it.

## 5. Uninstall

`skills/threadmill-uninstall/SKILL.md` prints the teardown commands. Note that the farm may hold
**more** entries than that list names — the short aliases and any legacy `traktor*` shims — so a
teardown should enumerate `~/.claude/skills/` and remove every entry whose target resolves into the
threadmill checkout, rather than working from a hardcoded list that silently goes stale.

## 6. Who does what in the rebrand chain

- **rr3 (this milestone)** — writes this contract; changes no machine state.
- **rr4** — executes the machine-side relink and owns the durable guard from the alias-farm ticket
  (a doctor check that reports dangling farm entries and names the restore command). §4 above is the
  behaviour that guard must have.
- **rr5** — deletes the repo's `skills/traktor*` symlinks and the farm's `traktor*` entries, and
  asserts the `/traktor-*` trigger phrases are **still present**.
