#!/usr/bin/env bash
# Installs the em-agent nono profile and the em-sandbox wrapper. Safe to run again.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

command -v nono >/dev/null || { echo "nono is not installed (nix build nixpkgs#nono, see config/guard/README.md)"; exit 1; }

mkdir -p "$HOME/.config/nono/profiles" "$HOME/.local/bin"
ln -sfn "$here/em-agent.json" "$HOME/.config/nono/profiles/em-agent.json"
ln -sfn "$here/em-sandbox" "$HOME/.local/bin/em-sandbox"
nono profile validate "$HOME/.config/nono/profiles/em-agent.json" 2>&1 | grep -E 'Result|error' || true
