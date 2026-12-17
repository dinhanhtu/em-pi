#!/usr/bin/env bash
# Copies the Wording assistant's WebView bundle into the app's assets. Run it after rebuilding the Wording repo
# (npm run build there), then rebuild the app. WORDING_DIR overrides where that repo is.
set -euo pipefail
src="${WORDING_DIR:-$HOME/Develop/wording}/dist/wording.webview.js"
[ -f "$src" ] || { echo "sync-wording: $src not found - run 'npm run build' in the Wording repo" >&2; exit 1; }
install -D -m 644 "$src" "$(dirname "$0")/app/src/main/assets/wording.webview.js"
