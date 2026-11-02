# Why Threadmill installs its own instruction, and how the Brain ask is seeded

**Rules** (`skills/threadmill/SKILL.md` → Self-install; full text in
`skills/threadmill/references/phases.md` → Self-install and Phase 1):

- `[cap:instruction_file_install]`: on Claude Code, ask once to add the marker block to the global
  and the project `CLAUDE.md`, via `bin/claude-md.mjs` only;
- ask once per project whether to wire a Brain; never re-ask once `field.yml brain.choice` is set.

## Why CLAUDE.md and not a SessionStart hook

Every Claude Code session reads `CLAUDE.md`, so a marker block there is an instruction surface that
is always present, with no extra hook to install or keep working. The audit
`docs/audits/2026-11-02-native-alignment/01-core-mechanics.md` lists skill triggers or a
SessionStart hook as possible future replacements.

## Why the project file too

A project's own `.claude/CLAUDE.md` can override or displace the global instruction. If the project
runs on Threadmill, the project file must carry the marker as well, or a local convention silently
wins.

## Brain decisions

| Decision | What it settled |
|---|---|
| 0301 | Every new `field.yml` path seeds `brain: { choice: solo }`. For a legacy `field.yml` with no `brain:` parent, `field-config.mjs --set` refuses to invent a missing top-level parent, so the value is written as a normal in-repo edit. |
| 0203 | At run end, with a bound Brain, the distillate-to-Brain ship is an ask-once-per-run, default-yes gate ("ship this run's learnings as a capture PR?"); it is skipped silently when `brain.choice` is `solo`. |
