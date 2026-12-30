# Pair phones and scan the WiFi, from the native This PC page

Backlog row TH in `mobile-next-features.md`.

`android/README.md` listed pairing phones and the WiFi scan as not carried over from This PC: a button opened the dashboard's page. The pcnode
panel does both through `/api/lock` (`GET` lists the paired phones, `targets`, and the devices the PC sees, `neighbors`; `POST` takes
`pair_phone`, `scan`, `pair`, `unpair` and `name`). The native page has a Phones card after the Lock card:

- Find my phone (`pair_phone`: the PC finds the phone through tailscale and pairs it; the button reads Looking… until the answer is in).
- Scan WiFi (`scan`: the PC pings the LAN so the list is complete).
- The paired phones, each with how long since the PC heard it answer, and Unpair.
- A Devices on this WiFi fold: each device with Name or Rename (an empty name takes it away) and This is my phone (left out for one already paired).

Still on the dashboard: the pairing QR code (Devices) and the Console's terminal view.

Scope: `PcPhones` (parse, lines, bodies), `PcPhonesCard`, `PcScreen` (the card, `Write.post` with a done callback), `PcLockCard` and `NativeHomeActivity` (the dashboard button and its hook go), `PcPhonesTest`.
