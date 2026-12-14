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
Your call: commit the pane-walk and rex work, or rebuild it on tmux only?
Your call: should koufu-daily-tasks pause itself after some failures in a row?
