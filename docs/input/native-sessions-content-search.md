# Search what was said from the native Sessions page

## Problem
The web Sessions tab and the text client can search the words inside the newest sessions of every agent (`GET /api/search`). The native Android Sessions page only filtered title, project, folder and sub-agent titles, so finding "the session where we talked about X" meant opening the web dashboard.

## Goal
On the phone, type words, see which sessions have them and the lines that match, tap one and read the session at that message with the words marked.

## Scope
`SessionsFind` (box with Go, agent chips, Clear, note and result cards) and `SessionsFindLogic` (answer parsing, note, word marks), placed under the title filter on `SessionsScreen`. A hit opens `SessionScreen` at the message through `PaneTxView.openAt(..., query)`. `SearchBox` gained `submitting` so the keyboard's search key runs the server search instead of filtering as it is typed.

## Constraints
Words of 2 to 200 characters only, as the server refuses others. The last result stays while the app is open. A search still on its way when Clear or a newer search happens is dropped.
