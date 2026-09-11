#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
GUARD="$ROOT/skills/_aliases/farm-guard.mjs"
declare -a TARGETS=()
CHECK=0

usage() {
  cat <<'EOF'
Usage: ./install.sh --claude|--codex|--opencode|--all [--target DIR] [--check]

Installs every Threadmill skill as a symlink. Use --target for another harness.
Restart the coding-agent session after installation so skill discovery refreshes.

  --check   install nothing; audit the selected skill dirs instead and name every
            entry that dangles or points into a temporary directory, with the
            command that restores it. Exit 0 = clean, 1 = findings.

An install links the skill dirs at THIS checkout, so the checkout has to outlive
the install: before anything is linked, skills/_aliases/farm-guard.mjs refuses a
source that is under a temporary directory or is not a git checkout (exit 3,
nothing linked). See that file's header for the whole policy.
EOF
}

add_target() {
  local target="$1"
  local existing
  for existing in "${TARGETS[@]:-}"; do
    [[ "$existing" == "$target" ]] && return
  done
  TARGETS+=("$target")
}

while (($#)); do
  case "$1" in
    --claude) add_target "${CLAUDE_SKILLS_DIR:-$HOME/.claude/skills}" ;;
    --codex) add_target "${CODEX_HOME:-$HOME/.codex}/skills" ;;
    --opencode)
      add_target "${OPENCODE_SKILLS_DIR:-${XDG_CONFIG_HOME:-$HOME/.config}/opencode/skills}"
      ;;
    --all)
      add_target "${CLAUDE_SKILLS_DIR:-$HOME/.claude/skills}"
      add_target "${CODEX_HOME:-$HOME/.codex}/skills"
      add_target "${OPENCODE_SKILLS_DIR:-${XDG_CONFIG_HOME:-$HOME/.config}/opencode/skills}"
      ;;
    --target)
      shift
      [[ $# -gt 0 ]] || { echo "--target requires a directory" >&2; exit 2; }
      add_target "$1"
      ;;
    --check) CHECK=1 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done

if ((${#TARGETS[@]} == 0)); then
  usage >&2
  exit 2
fi

# ── the farm guard, before a single link is made ───────────────────────────────────────────────
# An install points every entry in the skill dir at THIS checkout, so a run from a throwaway tree
# takes the whole farm down with it when that tree is cleaned — silently, because nothing reads a
# skill entry until someone types its command (ticket 20260808-0700). The policy lives in one
# place, skills/_aliases/farm-guard.mjs: exit 0 = durable source, 3 = refused (and then nothing
# here has run yet, so there is nothing to undo). --check runs the same file's read-only doctor.
if ! command -v node >/dev/null 2>&1; then
  echo "install.sh: node is not on PATH, so the source-durability check cannot run." >&2
  echo "  Every Threadmill tool is a Node script, so Node is required anyway: install it," >&2
  echo "  then re-run this installer. Nothing was linked." >&2
  exit 2
fi
if [[ ! -f "$GUARD" ]]; then
  echo "install.sh: $GUARD is missing — that file is the check that keeps the skill dir from" >&2
  echo "  being pointed at a tree which disappears. Refusing to link without it; re-clone or" >&2
  echo "  update this checkout. Nothing was linked." >&2
  exit 2
fi

if ((CHECK)); then
  status=0
  node "$GUARD" --doctor "${TARGETS[@]}" --source "$ROOT" || status=$?
  exit "$status"
fi

node "$GUARD" --source "$ROOT" || exit $?

install_link() {
  local source="$1" destination="$2"
  if [[ -L "$destination" ]]; then
    ln -sfn "$source" "$destination"
  elif [[ -e "$destination" ]]; then
    echo "refusing to replace non-symlink: $destination" >&2
    return 1
  else
    ln -s "$source" "$destination"
  fi
}

failed=0
for target in "${TARGETS[@]}"; do
  target_failed=0
  mkdir -p "$target"
  for source in "$ROOT"/skills/*; do
    [[ -f "$source/SKILL.md" ]] || continue
    name="$(basename "$source")"
    install_link "$source" "$target/$name" || { failed=1; target_failed=1; }
  done

  # Compatibility for handoffs naming the pre-rebrand core directory.
  install_link "$ROOT/skills/threadmill" "$target/traktor" || { failed=1; target_failed=1; }
  if ((target_failed)); then
    echo "Threadmill installation incomplete in $target" >&2
  else
    echo "installed Threadmill skills in $target"
  fi
done

exit "$failed"
