# Pair another device from the native Devices screen

Status: built (S lane, one responsibility: show the pairing code as a QR).

`android/README.md` listed the pairing QR code as not carried over from Devices; a button opened the dashboard's page.
`POST /api/pair` (needs write permission) answers `{url, expiresIn}`; a device that opens the URL gets a token of its own.

- "Pair a device" on Devices makes a code and draws it as a QR (black on white, quiet zone, at most 280 dp), with the
  minutes left, Copy link and New code. After it expires: "That code has expired." and "Make a new code".
- The Devices list is read again every 3 s while the code lives, so a device that pairs shows up.
- No library: `QrCode`/`QrData`/`QrPenalty` encode byte mode, level M, versions 1 to 40. Checked against `qrencode -8 -l M`
  for 44 text lengths covering versions 1 to 40 (some mask of each equals qrencode's); `QrCodeTest` keeps a version 2 and a
  version 7 (alignment and version bits) reference.
- The More chip and its web button, and `DevicesScreen.Hooks.openWeb`, are removed.
