id: bk-alias-farm-temp-dir
slug: alias-farm-repointed-to-temp-dir
scope: An installer run from an ad-hoc temp checkout repointed all 11 SHORT alias entries in
  ~/.claude/skills at that temp dir. When the temp dir was deleted, every short slash-command
  (/t-scr /t-save /t-s /t-r /t-resume /threadmill-r /t-c /t-confer /threadmill-c /t-pp /t-report)
  was silently dead machine-wide, while the canonical entries kept working — so the breakage was
  invisible unless you happened to type a short alias.
owns:
  - skills/_aliases/generate-aliases.mjs
done_when: The installer/alias tooling cannot leave the farm pointing at a path outside a real
  checkout — either it refuses to link from a temp/ephemeral dir, or a doctor check reports
  dangling farm entries and names the restore command.
out_of_scope:
  - The alias CONTENT (generate-aliases.mjs already regenerates bodies correctly — ra4 verified).
  - The canonical entries, which were never affected.
  - Restoring the links on this machine — already done (see Resolution).
Repro: `readlink ~/.claude/skills/t-scr` pointed at
  /private/var/folders/8s/.../T/tm-pp-caffeinate/skills/t-scr, a deleted dir. `ls` on it failed.
  The name suggests an ad-hoc checkout used for the pp-caffeinate work (PR #33).
Resolution (2026-08-08, orchestrator, with the user's explicit go-ahead — this is an out-of-repo
  write): all 11 relinked to /Users/m/projects/threadmill/skills/<alias>; verified each resolves
  and serves a readable SKILL.md; zero dangling entries remain in the farm.
Provenance: found by ra4 (W3) during alias regeneration; it correctly did NOT touch the farm
  (out of repo) and reported the restore loop instead. Relevant to rr3 (farm-install-config) and
  rr4 (machine-sweep) — the durable fix belongs to one of them.
