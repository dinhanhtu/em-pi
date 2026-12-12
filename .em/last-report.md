Every yes-or-no the dashboard asks now appears in a small box drawn in the page, with a No and a Yes button.
Before, these used the browser's own confirm box, which the phone app shows nothing for and answers silently, so those taps did nothing at all.
Clearing a pane's screen, stopping an agent, compacting a session, keeping or dropping a queued message while editing it, deleting a snippet, dismissing an alert, forgetting a push device and dropping a git commit all ask this way now.
No, Escape or a tap on the dimmed page behind the box keeps everything as it was; Yes runs the action.
For you: taps that silently did nothing on the phone now show their question and work.
Checks after my last edit, all passed: a headless-browser drive of a pane against a stub server (the box opened with its question, No sent nothing to the server, Yes sent exactly one clear, no page errors), the type check of all three projects, and the web build.
Not tried on a real phone.
The running dashboard needs a restart before the change shows.
Nothing needs your decision; nothing was committed.
Built: holding an arrow key on the dashboard now keeps moving, like a real keyboard.
Before, each step through a menu or history cost one tap and one wait for the screen.
Now hold Up, Down, Left, Right, Backspace, Del or a page key for half a second and it keeps sending, about eight times a second, until you let go or slide off.
A tap is unchanged, and Enter, y, n and ^C still send once however long you hold.
Checks after my last edit, all passed: typecheck, the web build, the full mobile suite (1294 tests), and a live browser drive: one tap sent one key, a one-second hold sent five, a held y sent one, sliding off stopped the repeats.
Not verified on a real phone.
Nothing is committed; my files sit beside the other agents' uncommitted work.
Say "commit and push" if you want it in.
