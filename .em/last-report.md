The Pi panel's Auto chip now says which way it left the panel.
Before it always read "Auto" and only changed colour, so you could not tell
whether auto re-reading was on or off; you tapped it four times in two minutes.
Now it reads "Auto on" or "Auto off", so one tap shows one change.
Built after the last pass's reload-button work; nothing committed.
Checks after my last edit, all passed: typecheck, web build, full mobile
test suite (1379 tests, 1 new), and a headless-browser run against a fake
Pi: the words flip with the tap, and off really stops the minute re-read.
Not verified on a real phone. Say "commit and push" if you want it in.
