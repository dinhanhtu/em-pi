#!/usr/bin/env bash
# Installs the em-agent nono profile and the em-sandbox wrapper. Safe to run again.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

command -v nono >/dev/null || { echo "nono is not installed (nix build nixpkgs#nono, see config/guard/README.md)"; exit 1; }

mkdir -p "$HOME/.config/nono/profiles" "$HOME/.local/bin"
for f in "$here"/em-*.json; do ln -sfn "$f" "$HOME/.config/nono/profiles/$(basename "$f")"; done
ln -sfn "$here/em-sandbox" "$HOME/.local/bin/em-sandbox"
for f in "$here"/em-*.json; do nono profile validate "$f" 2>&1 | grep -E "Result|error" || true; done
