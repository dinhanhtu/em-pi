# 009 — VI reply translate (change.md)

**Lane:** S+ (built in one pass; spec kept as this file).

**What.** A `VI` button in the pane card's reply foot toggles the whole project between English and Vietnamese. Only the card's last reply is translated, never the transcript. Default English.

**How.**
- `mobile/translate.ts` — prefs store (`~/.config/em-pi/translate.json`: `{vi:[projects], words:{project:[kept words]}}`), prompt builder (code/paths/numbers verbatim + per-project glossary), helper call (`POST $EM_REPLY_HELPER_URL|http://127.0.0.1:9322/complete`, 12 s timeout), reply cache (64 entries) so polls never re-bill.
- `mobile/translate-routes.ts` — `POST /api/translate {text, project}` (write), `GET|POST /api/translate/settings`; wired in `route-chain.ts` after the router.
- Web — `translateLogic.ts` (prefs fetch cached per visit, `viOn`), `ReplyFoot.tsx` VI/EN button, `PaneList.tsx` card translates when its project is on and swaps the shown reply; a failed call leaves English.

**Behaviors (tested, `mobile/tests/translate.test.ts`, 8 pass).**
1. Missing/corrupt prefs file → English everywhere.
2. Toggle round-trips per project; words dedup/trim, cap 40; glossary survives switching off.
3. Same reply text + project → one helper call (cache).
4. Helper down/empty/timeout → 502 with a plain message; card stays English.
5. Empty text → 400; anonymous write → 401; bad project name → 400.

**Deploy note.** `ExecStartPre` rebuilds the web bundle on service restart; restarting drops any open `/api/router` proposal cards.
