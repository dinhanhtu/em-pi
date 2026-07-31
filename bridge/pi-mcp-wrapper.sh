#!/usr/bin/env sh
# pi-mcp-wrapper.sh — auto-inject --mcp-config when .mcp.json exists in cwd
# and the user hasn't already passed it.
#
# Install as a shell function (recommended) or a PATH-priority wrapper.
#
# Usage:
#   # bash / zsh — add to ~/.bashrc or ~/.zshrc:
#   pi() {
#     case "$*" in *--mcp-config*) ;;
#       *) [ -f .mcp.json ] && set -- --mcp-config "$(pwd)/.mcp.json" "$@" ;;
#     esac
#     command pi "$@"
#   }
#
#   # fish — add to ~/.config/fish/functions/pi.fish:
#   function pi
#     if not contains -- --mcp-config $argv; and test -f .mcp.json
#       command pi --mcp-config (pwd)/.mcp.json $argv
#     else
#       command pi $argv
#     end
#   end
#
# Or run this script directly to install for the detected shell:
#   sh pi-mcp-wrapper.sh [--install]

BASH_FUNC='
pi() {
  case "$*" in *--mcp-config*) ;;
    *) [ -f .mcp.json ] && set -- --mcp-config "$(pwd)/.mcp.json" "$@" ;;
  esac
  command pi "$@"
}'

FISH_FUNC='function pi
  if not contains -- --mcp-config $argv; and test -f .mcp.json
    command pi --mcp-config (pwd)/.mcp.json $argv
  else
    command pi $argv
  end
end'

install_for_shell() {
  shell="$1"
  case "$shell" in
    *zsh)
      rc="$HOME/.zshrc"
      if grep -q "# pi-mcp-wrapper" "$rc" 2>/dev/null; then
        echo "Already installed in $rc"
      else
        printf '\n# pi-mcp-wrapper: auto-inject --mcp-config when .mcp.json exists\n%s\n' "$BASH_FUNC" >> "$rc"
        echo "Installed in $rc — restart your shell or: source $rc"
      fi
      ;;
    *bash)
      rc="$HOME/.bashrc"
      if grep -q "# pi-mcp-wrapper" "$rc" 2>/dev/null; then
        echo "Already installed in $rc"
      else
        printf '\n# pi-mcp-wrapper: auto-inject --mcp-config when .mcp.json exists\n%s\n' "$BASH_FUNC" >> "$rc"
        echo "Installed in $rc — restart your shell or: source $rc"
      fi
      ;;
    *fish)
      dir="$HOME/.config/fish/functions"
      file="$dir/pi.fish"
      mkdir -p "$dir"
      if [ -f "$file" ]; then
        echo "Already exists: $file (edit manually to add pi-mcp-wrapper logic)"
      else
        printf '%s\n' "$FISH_FUNC" > "$file"
        echo "Installed in $file"
      fi
      ;;
    *)
      echo "Unknown shell: $shell"
      echo "Add this to your shell rc manually:"
      echo "$BASH_FUNC"
      ;;
  esac
}

if [ "${1}" = "--install" ]; then
  install_for_shell "$SHELL"
elif [ -z "$1" ]; then
  echo "Usage: sh pi-mcp-wrapper.sh --install"
  echo "Detected shell: $SHELL"
  echo ""
  echo "Or add manually to your shell rc:"
  echo "$BASH_FUNC"
fi
