I fixed a bug where opening one session after another could make the transcript chase the old session's pages and fail with "not found" errors.
Each session now opens on a fresh transcript view. Reload the phone after a dashboard restart to get it.
In a browser on a second copy of the dashboard, opening a missing session after a real one sent one read and no paging.
After my last edit: the mobile tests passed (1438, 0 failed) and the web typecheck is clean.
The mobile typecheck has one error in pi-dash.test.ts, from the uncommitted pane-walk work, not from my change.
I added no automated test because the web has no component-test setup, and I did not try it on a phone.
Nothing is committed or pushed.
Your call: commit the pane-walk, pty-pane and rex work, or rebuild it on tmux only?
Your call: add a circuit breaker for the koufu-daily-tasks routine, which keeps failing on Jira (HTTP 530)?
