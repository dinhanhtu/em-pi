I fixed a bug where opening one session after another could make the transcript chase the old session's pages and fail with "not found" errors.
Each session now opens on a fresh transcript view. Reload the phone after a dashboard restart to get it.
In a browser on a second copy of the dashboard, opening a missing session after a real one sent one read and no paging.
After my last edit: the mobile tests passed (1438, 0 failed) and the web typecheck is clean.
The mobile typecheck has one error in pi-dash.test.ts, from the uncommitted pane-walk work, not from my change.
I added no automated test because the web has no component-test setup, and I did not try it on a phone.
Nothing is committed or pushed.
The usage log showed no new problem, so I built one small thing.
A pane page now takes a new build by itself when you come back to the app, so there is no "new version" banner to tap.
It reloads only when no box is focused and no box holds text, so a half-written message or search is never lost.
The transcript, terminal, Pi and inbox screens still show the banner.
Why: 7 of 13 reload taps today came from a pane.
Checks after my last edit: web typecheck clean, build-logic tests 9 pass, web build ok.
The mobile typecheck still fails on one error in pi-dash.test.ts, which I did not touch. ESLint did not run, since it needs a config migration.
I did not try the reload in a browser or on a phone. The web part needs a rebuild and a phone reload. Nothing is committed or pushed.
Your call: commit the pane-walk, pty-pane and rex work, or rebuild it on tmux only?
Your call: add a circuit breaker for the koufu-daily-tasks routine, which keeps failing on Jira (HTTP 530)?
The dashboard now takes a new build by itself when you move to the pane list or a pane after the "new version" banner went unanswered.
You no longer need to tap Reload there. It never reloads with text in a box, and "Not now" is still honoured.
Why: 34 of the last 7 days' 49 Reload taps came from the pane list or a pane. The usage log showed no other current problem.
After my last edit: the web typecheck is clean, the 13 build-logic tests pass, and the web build works.
I did not try it in a browser or on a phone, and I did not rerun the mobile typecheck, which has one old error in pi-dash.test.ts.
The dashboard needs a restart and a reload to show it. Nothing is committed or pushed.
I added no row to the features doc, because it holds the earlier uncommitted work.
The usage log showed nothing new that outranks the backlog. The old rage taps are already fixed, and the failed requests are dashboard-restart blips.
I built one small fix: the host details on Stats and on the pane list are now remembered separately.
Before, opening them on Stats left them open on the pane list. 9 of 51 taps in two weeks were an undo of that on the other screen.
Now Stats starts open and the pane list stays folded, so the first agent sits above the fold. Each screen keeps its own choice.
Checks after my last edit: the new test and the two related tests passed (12 of 12), the web typecheck was clean, and the web build worked.
I did not run the mobile or root typecheck, or the full mobile suite. I did not try it in a browser or on a phone.
The dashboard needs a rebuild and a reload to show it. Nothing is committed.
I left the other uncommitted work alone: the pane-walk and rex files.
Your call: commit the pane-walk and rex work, or rebuild it on tmux only?
Your call: should koufu-daily-tasks pause itself after some failures in a row?
I checked the week's usage log first: no open problem stands out, so I built a small feature instead.
The "A new version is ready" banner no longer needs a tap on the Pi panel, Stats, Tasks, Projects and the inbox.
When you come back to the app on one of those screens, the new build loads by itself.
It was tapped 13 times in two days on the Pi panel alone, once per dashboard restart.
It never reloads while a text box holds text, including boxes inside the Pi panel, so a half-typed Wi-Fi password is safe.
Transcript, terminal, Git, This PC and share still show the banner.
Checks after my last edit, all passed: web typecheck, and the build-logic tests (13 of 13).
I could not lint: eslint has no config here.
The new frame check has no test, and I did not try it in a browser or on a phone.
The dashboard needs a web rebuild and restart to show it. Nothing is committed.
The usage log showed no open problem: errors and failed requests were old or already fixed.
So I built a small feature: Docs in a pane's Git view now reopens the file you were reading.
Before, going to Changes or History, or leaving the screen, sent you back to the file list.
Now the open file is kept per project for 30 minutes, up to 20 projects.
The back button in Docs (‹ Files) closes it for good. Your place inside the file is not kept.
Checks after my last edit: the new doc-memory tests and the Git tab tests pass (11 of 11), and the web type check is clean.
Not checked: a browser or phone run, lint, the server type check, and the web build.
The dashboard needs a web rebuild and a restart before you see it.
Nothing was committed. Someone else's uncommitted pane-walk and rex work is still in the tree, untouched.
Nothing needs your decision.
