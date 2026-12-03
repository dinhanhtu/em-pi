# em-pi Android app

A thin shell around the em-pi mobile dashboard: a WebView plus a pairing screen. Plain Java, no AppCompat; the only
library is Google's code scanner (`play-services-code-scanner`), which scans in a Play services screen, so the app
needs no camera permission and has no camera code. Needs Google Play services.

## How it pairs

1. On the computer: `bun run mobile:pair` (QR in the terminal), or in the dashboard open **Devices**, **Show QR code**.
2. In the app tap **Scan QR code** (or paste the link). Only `http(s)://host/pair?code=…` links are accepted
   (`PairLink`), anything else is refused before it is loaded.
3. The app opens the link with the phone's model as the device name. The server spends the code, hands the WebView a
   cookie of its own and redirects to the dashboard; the app remembers that server.
4. Revoking the device in **Devices** makes the dashboard answer 401: the app forgets the server and shows the
   pairing screen again.

The WebView may only show the paired server; links to other sites open in the browser. The picture button in the
composer opens the phone's file picker. Not in a WebView: push notifications and the Share button (no share sheet), and clipboard
copy needs https (the dashboard falls back to the old copy command otherwise). Plain `http://` servers are blocked by
default (`usesCleartextTraffic="false"`); use the https tunnel, or change that for a Tailscale address.

## Build (NixOS, no SDK installed)

```sh
cd android
nix-build sdk.nix -o .sdk                      # Android SDK 36 from nixpkgs (large, once)
echo "sdk.dir=$(readlink -f .sdk)/libexec/android-sdk" > local.properties
SDK=$(readlink -f .sdk)/libexec/android-sdk
ANDROID_HOME=$SDK ./gradlew --no-daemon -Pandroid.aapt2FromMavenOverride=$SDK/build-tools/36.0.0/aapt2 \
  testDebugUnitTest assembleDebug lintDebug
```

The APK is `app/build/outputs/apk/debug/app-debug.apk`. For a release build set `EMPI_KEYSTORE`, `EMPI_STORE_PASS`,
`EMPI_KEY_ALIAS` and `EMPI_KEY_PASS` (keep the keystore outside the repo) and run `assembleRelease`.
