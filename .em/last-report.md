Mermaid diagrams and the header fix are pushed to main.
An agent's closed mermaid fence now draws as a picture instead of a wall of code; a wide one keeps its size and scrolls.
All eight header buttons fit a phone again, and the quota line shows one number per provider, worst first.
Checks after my last edit: typecheck clean, web build fine, 1410 mobile tests pass.
Measured in headless Chromium at 393 and 360px wide; not run on a real phone.
Two features are built but not pushed: rex panes, and sending an issue list to another project's agent.
Both are wired through the uncommitted pty pane backend that was already in the tree, so they go with it, not before.
Your call: commit that backend too and they ship, or rebuild them on tmux only.
Stats and the pane list now remember the quota bars separately.
Before, one saved choice served both: opening the bars on Stats pushed the first agent down the pane list.
Of 107 quota taps in the usage log, 28 were undoing that on the other screen.
Now Stats opens the bars the first time, then keeps your choice. The pane list stays folded and keeps its saved choice.
Checks after my last edit: typecheck clean, web build fine, all 1429 mobile tests pass.
Not driven in a browser or on a phone. The dashboard needs a restart before it shows. Nothing is committed.
Your call 1: rex panes and the issue list wait on the uncommitted pty pane backend. Commit it too, or rebuild them on tmux only?
Your call 2: the koufu-daily-tasks routine keeps failing on Jira (HTTP 530). Want a circuit breaker for it?
