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
Built: the This PC panel now says when the PC sidecar is down, and heals itself.
Before, a down sidecar printed its raw error text inside the panel and stayed that way until you left and came back.
Now the panel first asks quietly; if the sidecar is down you read "The PC sidecar is not running. Start pcnode and try again." with a Retry button.
While that notice is up it re-asks every 4 seconds, so the panel appears on its own the moment pcnode starts.
If the dashboard itself is unreachable it says so instead, and a signed-out phone says to reload.
Once the panel is up it stops asking in the background; Reload still re-checks and refreshes it.
Checks after my last edit, all passed: typecheck, the web build, the full mobile suite (1301 tests).
Also drove it in a browser: down showed the notice, the panel appeared by itself when the sidecar came up, and a die/reload/heal cycle worked.
Built: the This PC panel now keeps a small health check on the PC sidecar, every few seconds.
A brief hiccup - a busy PC, one slow answer - no longer tears the panel down; it just stays open.
If the sidecar is truly gone you read "The PC sidecar is not running. Start pcnode and try again." with a Retry button.
The panel then opens by itself the moment the sidecar answers again, no leaving and coming back.
An older pcnode without the health route still works: the panel checks the page itself instead.
Checks after my last edit, all passed: typecheck, the web build, the full mobile suite (1303 tests).
Also drove it in a browser: a blip kept the panel, a real death showed the notice, recovery healed on its own, and the old-pcnode fallback caught a death too.
Not verified on a real phone. Nothing committed; my files sit beside the other agents' uncommitted work.
Say "commit and push" if you want it in.
