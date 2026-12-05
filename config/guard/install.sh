#!/usr/bin/env bash
# Links the guard policy into place and allowlists the routine cleanups an agent does daily. Safe to run again.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

command -v dcg >/dev/null || { echo "dcg is not installed (see config/guard/README.md)"; exit 1; }

mkdir -p "$HOME/.config/dcg"
ln -sfn "$here/dcg.toml" "$HOME/.config/dcg/config.toml"

# Exact commands only: `rm -rf node_modules` is allowed, `rm -rf node_modules ~` is not.
while IFS= read -r cmd; do
  [ -n "$cmd" ] || continue
  dcg allowlist add-command "$cmd" -r "Routine build cleanup (em-pi config/guard)" --user >/dev/null 2>&1 || true
done < "$here/allow-commands.txt"

dcg doctor 2>&1 | tail -5
