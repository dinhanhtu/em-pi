# Lock after N seconds, from the native This PC page

Backlog row TD in `mobile-next-features.md`.

`android/README.md` listed "pairing phones, the WiFi scan and the lock time" as not carried over from the This PC screen: a button opened the
dashboard's page. The pcnode panel's "Lock after N s off WiFi" box is one number (15 to 600, `POST /pcnode/api/lock {action:"grace", grace_secs}`),
so the native Lock card now has it: a numeric box filled from `grace_secs`, sent from the keyboard's Done or the Set button, clamped to the
panel's range first so the box shows what pcnode keeps. A poll does not overwrite the box while it has focus.

Still on the dashboard: pairing phones and the WiFi scan.

Scope: `PcLogic` (`graceSeconds`, `graceBody`, `Lock.graceSecs`), `PcLockCard`, `PcLogicTest`.
