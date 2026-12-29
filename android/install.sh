#!/usr/bin/env bash
# Updates the em-pi app on a phone in place: `adb install -r` keeps its data and settings, and nothing is uninstalled.
#   ./install.sh            install the APK ./release.sh last built (app/build/outputs/apk/release/app-release.apk)
#   ./install.sh --build    run ./release.sh first (tests, lint, signed release build)
#   ./install.sh path.apk   install that APK
# Device: $ANDROID_SERIAL, else the one attached non-emulator device (EMPI_ALLOW_EMULATOR=1 also accepts an emulator).
# An app signed with another key (the debug one) cannot be updated; this script stops with a message and never uninstalls it.
set -euo pipefail
cd "$(dirname "$0")"
SDK=${EMPI_SDK:-$PWD/.sdk/libexec/android-sdk}
ADB=$SDK/platform-tools/adb
[ -x "$ADB" ] || ADB=$(command -v adb) || { echo "adb not found" >&2; exit 1; }
AAPT2=$SDK/build-tools/36.0.0/aapt2
PKG=us.ninosh.empi
APK=app/build/outputs/apk/release/app-release.apk

case "${1:-}" in
  --build) ./release.sh ;;
  "") ;;
  *) APK=$1 ;;
esac
[ -f "$APK" ] || { echo "no APK at $APK; run ./install.sh --build" >&2; exit 1; }

if [ -n "${ANDROID_SERIAL:-}" ]; then
  SERIAL=$ANDROID_SERIAL
else
  mapfile -t DEVS < <("$ADB" devices | awk 'NR>1 && $2=="device" {print $1}')
  [ -n "${EMPI_ALLOW_EMULATOR:-}" ] || mapfile -t DEVS < <(printf '%s\n' "${DEVS[@]}" | grep -v '^emulator-' || true)
  if [ "${#DEVS[@]}" -ne 1 ] || [ -z "${DEVS[0]}" ]; then
    echo "need exactly one attached phone (found ${#DEVS[@]}); pair/connect it or set ANDROID_SERIAL" >&2
    "$ADB" devices -l >&2
    exit 1
  fi
  SERIAL=${DEVS[0]}
fi
A=("$ADB" -s "$SERIAL")

new=$("$AAPT2" dump badging "$APK" | sed -n "s/^package: .*versionCode='\([0-9]*\)' versionName='\([^']*\)'.*/\1 \2/p")
NEW_CODE=${new%% *}
OLD=$("${A[@]}" shell dumpsys package "$PKG" | tr -d '\r' | sed -n 's/^ *versionCode=\([0-9]*\).*/\1/p;s/^ *versionName=//p' | paste -sd' ')
echo "device $SERIAL: installed ${OLD:-none}, installing $new"
OLD_CODE=${OLD%% *}
if [ -n "$OLD_CODE" ] && [ "$OLD_CODE" -gt "$NEW_CODE" ]; then
  echo "the phone has a newer build ($OLD_CODE > $NEW_CODE); refusing to downgrade" >&2
  exit 1
fi

if ! OUT=$("${A[@]}" install -r "$APK" 2>&1); then
  echo "$OUT" >&2
  case "$OUT" in
    *UPDATE_INCOMPATIBLE*) echo "the installed app is signed with another key (probably a debug build); remove it by hand if you accept losing its data" >&2 ;;
  esac
  exit 1
fi
echo "$OUT"
"${A[@]}" shell dumpsys package "$PKG" | tr -d '\r' | sed -n 's/^ *versionName=/now running /p;s/^ *lastUpdateTime=/updated at /p'
"${A[@]}" shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 && echo "started $PKG"
