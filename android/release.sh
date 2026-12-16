#!/usr/bin/env bash
# Builds the signed release APK with the key kept outside the repo.
# One-time key (the store and key share one password, kept in the .pass file); each line on its own, or joined with &&:
#   umask 077 && head -c 24 /dev/urandom | base64 | tr -d '=+/' > ~/.android/empi-release.pass && \
#   keytool -genkeypair -keystore ~/.android/empi-release.jks -alias empi -keyalg RSA -keysize 4096 \
#     -validity 36500 -dname "CN=em-pi, O=ninosh.us" -storepass "$(cat ~/.android/empi-release.pass)" \
#     -keypass "$(cat ~/.android/empi-release.pass)"
# An app signed with another key (the debug one) cannot be updated by this build: uninstall it once first.
set -euo pipefail
cd "$(dirname "$0")"
SDK=${EMPI_SDK:-$PWD/.sdk/libexec/android-sdk} # the Nix SDK; an inherited ANDROID_HOME may point at one that is not there
export ANDROID_HOME=$SDK
export EMPI_KEYSTORE=${EMPI_KEYSTORE:-$HOME/.android/empi-release.jks}
export EMPI_STORE_PASS=${EMPI_STORE_PASS:-$(cat "$HOME/.android/empi-release.pass")}
export EMPI_KEY_PASS=$EMPI_STORE_PASS
export EMPI_KEY_ALIAS=empi
./gradlew --no-daemon -Pandroid.aapt2FromMavenOverride="$SDK/build-tools/36.0.0/aapt2" testDebugUnitTest lintRelease assembleRelease
APK=app/build/outputs/apk/release/app-release.apk
"$SDK/build-tools/36.0.0/apksigner" verify --verbose --print-certs "$APK" | grep -E "Verifies|Verified using|certificate DN"
echo "$APK"
