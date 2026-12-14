Mermaid diagrams and the header fix are pushed to main.
An agent's closed mermaid fence now draws as a picture instead of a wall of code; a wide one keeps its size and scrolls.
All eight header buttons fit a phone again, and the quota line shows one number per provider, worst first.
Checks after my last edit: typecheck clean, web build fine, 1410 mobile tests pass.
Measured in headless Chromium at 393 and 360px wide; not run on a real phone.
Two features are built but not pushed: rex panes, and sending an issue list to another project's agent.
Both are wired through the uncommitted pty pane backend that was already in the tree, so they go with it, not before.
Your call: commit that backend too and they ship, or rebuild them on tmux only.
