# VI reply translate

**Problem.** The agents reply in English; the owner reads faster in Vietnamese, but some projects carry special words (stall, KEA, DTW) that must not be translated, and the phone should not have to tap per message.

**Goal.** A VI button on the pane card's reply foot toggles the whole project between English and Vietnamese. Only the last reply shown on the card is translated, not the transcript.

**Scope.** `POST /api/translate {text, project}` proxying the wording reply-helper (`127.0.0.1:9322/complete`), per-project prefs + kept-words in `~/.config/em-pi/translate.json` (`GET|POST /api/translate/settings`), card auto-translates when its project is on, cached per reply so polls don't re-bill. Default English.

**Constraints.** Helper down or >12 s → card stays English, never an error wall. Code, paths, numbers verbatim. No new dependency; reuse the last-reply text the card already renders.
