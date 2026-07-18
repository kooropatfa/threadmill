#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
declare -a TARGETS=()

usage() {
  cat <<'EOF'
Usage: ./install.sh --claude|--codex|--opencode|--all [--target DIR]

Installs every Threadmill skill as a symlink. Use --target for another harness.
Restart the coding-agent session after installation so skill discovery refreshes.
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
    -h|--help) usage; exit 0 ;;
    *) echo "unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done

if ((${#TARGETS[@]} == 0)); then
  usage >&2
  exit 2
fi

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
