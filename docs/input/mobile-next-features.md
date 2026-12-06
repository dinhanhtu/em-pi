# Mobile dashboard: next features

Backlog for the em-pi mobile dashboard (`mobile/`), captured after pins shipped (`0957dbe`). One feature at a time.
Status: `todo` unless marked.

## Chosen next (in this order, 1 then 2 and 3 together)

### 1. Notify when an agent waits for input or finishes (built, M)
- Problem: you have to keep checking the phone to know whether an agent is blocked or done.
- Goal: a push notification per pane when it starts waiting for you (prompt, permission question) or a run finishes;
  tapping it opens that pane or session.
- Scope: a "needs you" detector per pane on the server (web push and VAPID already exist), de-duplicated so one wait
  gives one notification, and a per-device on/off switch.
- Constraints: no push in the Android WebView today, so this works in the browser or installed web app first.

### 2. Global Pinned list (built, S)
- Problem: pins are listed per session only; finding an old pin means remembering the session.
- Goal: a Pinned entry on Home listing every pin across sessions (project, snippet, time); tapping opens that session
  at the message.
- Scope: `GET /api/pins` without `session` (or a separate route) plus a view; reuses `load(at, "start")`.

### 3. Quick replies and saved snippets (built, S)
- Problem: typing on a phone is slow; the same instructions are sent over and over.
- Goal: one-tap chips in the composer that put a snippet in the input box (a tap fills the box; optional send on tap).
- Scope: snippets stored server-side like pins (`~/.config/em-pi/snippets.json`, mode 600, shared across devices),
  add, edit and delete in the UI (reordering is not built: new ones go last). A tap fills the message box; "Send on
  tap" is a per-device option.
- Built-in starter set:
  - `commit and push`
  - `logwork 8h for this project`
  - `check the new srs on sharepoint`
  - `update daily report for today, create new file if needed`
  - plus `continue`, `yes`, `run the tests`
- Notes: snippets are sent verbatim to the agent in the open session, so "this project" resolves to that session's
  project. Sending is a write action (existing write token).

## Later (all built or dropped)

| # | Feature | Size | Now |
|---|---|---|---|
| 4 | Jump to a time or message number in the transcript | S | built as E (time only) |
| 5 | Fix the Terminal view's clipped first row | S | built as F |
| 6 | Voice input in the composer | M | dropped as L |
| 7 | Android: save downloads and share sheet | M | built as K; not run on a device |
| 8 | Stop or interrupt a run from the transcript | S | already there (G) |
| 9 | Readable diffs for `edit` / `write` tool calls | M | built as I |
| 10 | Cost and token dashboard per day and project | M | built as J |
| 11 | Per-match highlight in transcript search | S | built as H |
| 12 | Offline cache of recently viewed sessions | M | built as AH |

## Round 2 (every row built or dropped)

| # | Feature | Why | Size |
|---|---|---|---|
| A | Answer from the notification (Yes / No action buttons on the needs-you push) | The push says an agent is waiting but you still have to open the app; the service worker can send `y` / `n` to the pane. | S, built |
| B | Show the real question in the needs-you push | For an omp `ask` form the body is the last screen line; the question and options are in the session log (`pending-ask.ts` already reads it). | S, built |
| C | Per-device notification settings: finish, needs-you, idle on or off, plus quiet hours | Three notification kinds now exist behind one "Notify" switch. | S, built |
| D | Reorder saved messages, and per-project saved messages | `logwork` and daily-report messages only fit some projects. | S, built |
| E | Jump to a time or message number (was #4) | Pins and search cover most of it. | S, built (time only; no message numbers are shown, and counting them reads the whole file) |
| F | Fix the Terminal view's clipped first row (was #5) | Open bug. | S, built (the floating *Top* button covered the status line; moved to the header) |
| G | Stop or interrupt a run from the transcript (was #8) | | S, already there: a pane's transcript keeps Esc / ^C and *Stop* (the standalone session view is read-only history) |
| H | Per-match highlight in transcript search (was #11) | | S, built |
| I | Readable diffs for `edit` / `write` tool calls (was #9) | Reviewing changes from a phone. | M, built (omp edit results show the real `-` / `+` lines) |
| M | Native Android notifications | The APK is a WebView and has no push. | M, built (SSE stream + foreground service); not yet run on a device |
| Q | Reply from the notification (text box) | Buttons only cover yes/no and approve/deny. | M, built (web push `reply` action, Android RemoteInput; Android not run on a device) |
| R | Git status, branches, stage / unstage files, commit, fetch / pull / push | Reviewing what an agent changed without a terminal. | S, built |
| O | Pin a tool result or code block | A command's output or a diff is worth coming back to, but only chat messages could be pinned. | S, built (tool calls and results; code blocks inside a message are still pinned with the message) |
| U | Android share target: share a picture or text to em-pi from another app | Sharing a screenshot to em-pi did nothing: the app was not offered in the share sheet. | M, built; not yet run on a device |
| V | Daily summary notification | Cost and tokens for the day without opening Stats. | S, built (server schedule, web push and the app's own channel) |
| W | Daily budget warning | Agents run unattended and a day can reach hundreds of dollars; the summary only tells you afterwards. | S, built (one warning a day when the day's cost passes an amount; omp and Claude Code estimates) |
| X | Backspace quick key | Fixing a typo in an agent's prompt box meant opening the terminal. | S, built (also Alt+Backspace, which deletes a word) |
| Y | More keys: Shift+Tab, Home, End, Delete, Page up / down | Claude Code cycles its modes with Shift+Tab, and long prompts need Home / End. | S, built (behind a ⋯ key) |
| Z | Magnifier: hold on the screen text to zoom the lines around the finger | The pane text is shrunk to fit, often 8 px, and is hard to read on a phone. | S, built (pane screen only; not run on a phone) |
| AA | Tapping the daily summary or budget notification opens Stats | It opened the pane list, which has nothing to do with it. | S, built (web push and the app) |
| AB | Output tokens beside the token total in Stats rankings | By model and By project showed total tokens only; most of that is cache reads. | S, built |
| AC | Text size buttons for the pane screen | The text is shrunk to fit, often 8 px; the magnifier helps for a word but not for reading a screen. | S, built (A− / A+ under More, remembered) |
| AD | Pick the project on the Tasks tab | Tasks showed only the em project; the others have task boards too. | S, built (project picker, All projects, remembered) |
| AE | Search the Tasks list | With every project listed there are hundreds of todo tasks; finding one means opening features one by one. | S, built (Search tasks box, matching features open) |
| AF | Set a task's status from the Tasks tab | Tasks could be read on the phone but not moved on. | S, built (tap a task, status chips, `em update-task`) |
| AG | Send a task to a running agent | Starting on a task meant copying its text into a pane by hand. | S, built (tap a task, pick an agent, Send to agent) |
| AH | Offline copies of recent history (was #12) | A dropped tunnel or a lift ride left the app blank even for sessions you had just read. | M, built (service worker; sessions list, opened sessions and pins; not run on a phone) |
| AI | Pane screen fills the phone's width | A narrow pane left a blank strip on the right at 12 px; Wrap was fixed at 12 px whatever the pane's width. | S, built (text 8-16 px in Fit, 12-16 px in Wrap, sized to the widest line; not run on a phone) |
| AJ | Readable errors when the server sends a page | Saved messages showed "Unexpected token '<', \"<!doctype\"... is not valid JSON" after a deploy or a proxy error. | S, built (502-504, signed out, page instead of data; not run on a phone) |
| AK | Task detail and notes on the Tasks tab | A task row showed only its description; time, tokens, file and notes meant `em task` in a terminal. | S, built (tap a task; add a note; not run on a phone) |
| AL | Agent panes open on the transcript | Reading an agent meant tapping Transcript every time; the screen is a shrunk terminal. | S, built (remembered per phone; falls back to the screen when the agent has no session) |
| AM | The app's picture button always opens a picker | In the Android app the paperclip did nothing for you; the page's request was the only route. | S, built as a guess (a fallback to the system document picker and a message when none opens); the cause was not seen, and it is not run on a phone |
| AN | Say why a picture did not attach | In the app you picked a file, pressed Send and nothing happened; no upload ever reached the server. | S, built (messages that name the file and reason; upload as picked when the browser cannot decode it; the app's toasts and config changes); the phone's first picker returned OK with no file, so the app now moves on to the document picker by itself (not run on a phone) |
| AO | Rework the transcript page | The totals, sub-agents and three floating buttons took 40% of a phone screen and covered the text; in the app the top gap was doubled. | M, built (one slim bar, pins and matches split out of the 280-line body, no floating buttons, no doubled inset in the app, page revalidated on load; not run on a phone) |
| AP | Search every session at once | Finding where something was said meant opening sessions one by one; the Sessions title box only matches titles. | M, built (`GET /api/search?q=&agent=`: the newest 40 sessions of each agent searched four at a time within 8 s, two hits each; a box on the Sessions tab with an agent filter; a result opens at its message with the words marked; the list says how many sessions it covered and when time ran out) |
| AQ | Keep a half-written message | Leaving the pane, or the app being closed, lost what was typed. | S, built (kept per pane on the phone, cleared when sent or emptied, dropped after a week since pane ids are reused) |
| AR | One row of quick keys | The keys, in two rows, with the saved-message chips took about a third of the pane screen. | S, built (one scrolling row of 44 px keys; Esc, Enter, arrows, Tab come first, then ^C, y, n, Ctrl, Alt, [, ], backspace; the more-keys button scrolls the extra keys into view) |
| AS | Recall a sent message | Sending the same instruction again meant typing it again. | S, built (a Recent chip before the saved messages lists the last 8 of the 20 sent from this phone; a tap puts one in the box) |
| AT | Resume a past session from the phone | Reading an old session was as far as the phone went; continuing it meant going to the computer. | M, built (`POST /api/sessions/:id/resume`: a new tmux window in the session's own folder, the agent started on that session with full permissions like Open agent, left unselected; a Resume button with a confirming second tap on the transcript page opens the new pane) |
| AU | Keep the quota numbers fresh | The quota panel showed "Quota cache is 1h old": the status-bar script only refreshes it while a tmux client is attached. | S, built (a request that finds the cache over 90 s old runs the same script and reads again; one run at a time, one try a minute) |
| AV | Show when the quota resets | The reset time was only in the meter's screen-reader label; the panel showed the percent left and nothing about days and hours. | S, built (a "resets in 2d 17h" line under each 5h and 7d meter) |
| AW | Rules on the Wrap screen | In Wrap mode a rule as wide as the terminal (the lines around Claude's input box) wrapped into five or six rows, so one line looked like a stack of lines. | S, built (in Wrap mode a row of only box-drawing lines is cut to what fits the phone, colours kept; not while searching, and Fit mode is unchanged) |
| AX | Task lists offline | The Tasks tab was empty without a connection, although sessions and pins had saved copies. | S, built (the task list and a task's detail are saved like sessions, with the "copy saved" note; writes still need the server) |
| AY | Warn before a second agent | Resume started a second agent in a folder where one was already running. | S, built (tapping Resume says when the same agent is already running in that folder, with a link to its pane; sub-agents have no Resume button, since they cannot be resumed) |
| AZ | Account and quota in a pane's transcript | In transcript mode there was no way to see which agent and account the pane was on, or what was left on it. | M, built (`GET /api/panes/:id/account`; a strip above the transcript: agent, provider and the account omp has pinned to the session, with the 5h and 7d meters and when each resets; Claude Code and agy show their one account) |
| BA | Warn before a quota runs out | You only learned an account was nearly empty by opening the app, and then only if the cache was fresh. | M, built (a push when a 5h or 7d window is at 10% or less, once per window, with its reset time; checked every 15 minutes with the server refreshing the cache itself; a per-device switch; its own Android channel) |
| BB | Show working / needs you / idle in the transcript | The transcript hid whether the agent was still working or waiting; you had to go back to the list or the screen. | S, built (a status bar under the toolbar, same status as the list, with how long it has been quiet) |
| BC | An omp that is waiting was shown as working | omp's status line ticks, so its screen changed every few seconds and the bar (and the list, and the Stop button) said working for an idle agent. | S, built (an omp's state comes from the end of its session log) |
| BD | Mark the sessions that are open now | The Sessions list looked the same for a finished session and one an agent is running in; reaching its pane meant going back to the Panes tab. | S, built (an "open now" chip, a button to the pane and an Open now filter) |
| BE | Choose the quota warning level | The warning fired at 10% only; some accounts need an earlier one. | S, built (5, 10, 20 or 30% left, one setting for the server, in Notifications) |
| BF | Approval buttons for Gemini CLI and opencode | Only omp and Claude Code permission prompts could be answered from the phone. | M, built from their source and driven with fake panes (Gemini by digit; opencode Allow once with Enter, Reject with Esc); not seen on a real session; Codex not done (never used here, no layout to go on) |
| BG | Mute a noisy pane's finished alerts | One pane finishing every few minutes buried the others in notifications. | S, built (Mute 1h / 8h on the card; questions and approvals still notify; ends on its own) |
| BH | Show the waiting count outside the app | The Panes tab had the number, but a tab in the background or the home-screen icon did not. | S, built (tab title "(2) em-pi" and the app icon badge) |
| BI | Snooze all alerts | Meetings and sleep need every alert off at once; muting panes one by one does not cover the digest, budget and quota alerts. | S, built (a moon button in the header: 1 or 4 hours for every device; holds back every notification, questions and approvals too, and nothing is replayed after; ends on its own; not run on a phone) |
| BJ | Notify me when this pane finishes | A long run needs one alert, but finished alerts are off or the pane is muted because it is noisy. | S, built (*Notify when done* on the card and *Notify* in the pane toolbar; beats a mute, the dedupe window and the device's Finished setting; used up by the alert; lapses after 12 h; not run on a phone) |
| BK | Send a message when the agent is idle, at a time, or when the quota resets | Telling an agent to continue after a quota limit, or to run the tests when it finishes, meant waiting by the phone. | M, built (*Later* in the pane toolbar; the server types it in once the time has come and the agent has been idle 8 s, never over a question; checked against a fake agent pane in tmux; not run on a phone) |
| BL | Show how full an agent's context is | Agents slow down and compact as the context fills, and the phone showed only cost and quota. | S, built (a context meter in the pane's account strip: tokens of the last reply against the model's window for omp, tokens only for Claude Code; amber from 70%, red from 90%) |
| BM | Recent alerts: what was sent, and what a snooze held back | After a snooze or a night away there was no way to see what the agents had said; a dropped notification was gone. | S, built (every notification is recorded before the snooze can drop it; a list of the last 100 from the week, held ones marked, tap to open the pane or Stats; reached from the moon button; a count of held alerts not yet seen on the moon button) |
| BN | Headless tmux for agents opened from the phone | With no tmux running (after a reboot, before any terminal), opening a project from the phone started tmux as a child of the dashboard's systemd unit, so the next dashboard restart (every deploy) would have stopped it and every agent in it. | S, built (the dashboard starts a tmux server in a unit of its own with `systemd-run`, foreground `tmux -D`, so no client needs to be attached; a terminal's `tmux` attaches to it later) |
| BO | Open a project and start an agent in one tap | Open a project, wait for the shell pane, then tap omp: two steps and a screen in between, for the most common thing done from the phone. | S, built (omp, claude and agy buttons on each project row; the plain tap still opens a shell) |
| BP | Context fill on the pane cards | The context meter exists only inside a pane; to see which agent is about to run out you had to open each one. | S, built (omp panes: "context 25%" on the card, amber from 70%, red from 90%; Claude Code and agy cards show none) |
| BQ | Ask an omp which account it uses | An omp started before the account extension was installed publishes nothing, so its pane showed every account it might be using. | S, built (*Ask omp which account* sends `/session pin active` to an idle pane and reads omp's reply; matched to the quota cache by email, else the Claude account by elimination) |
| BR | Compact the context from the phone | An agent past half its context is slow and costly, and the meter could only tell you so; compacting meant opening the pane and typing /compact. | S, built (*Compact context* under the meter at 50% or more for omp, or 200K tokens for Claude Code; asks first, types `/compact` into an idle pane only) |
| BS | See what an agent last said, in the list | The card showed what you last asked, so telling a finished agent from one with a question or an error meant opening it. | S, built (omp and Claude Code cards: the first two lines of its newest message that has text, under your last prompt; read from the log's tail and kept per file until it grows) |
| BT | Show how long a run has been going | A card said "working" for a two-minute task and a two-hour one alike; telling a long run from a stuck one meant opening it. | S, built (omp only: "running 19 min" on the card and in the pane's status bar, from the first user message after the agent's last finished turn; unknown rather than wrong when the log's last 4 MB do not reach back to it) |
| BU | Warn when a run goes quiet mid-way | An overnight run stuck on a hung command looks like a long run until you open it; the finished alert never comes. | S, built (a push when an omp run is mid-turn and its log has not changed for 15 minutes, once per stretch of quiet; off until a device turns *Quiet mid-run* on) |
| BV | Give a pane a name | Two agents in one project look alike in the list, and the tmux target (0:3.1) tells you nothing about what each is for. | S, built (*Name* / *Rename* under More in the pane; up to 40 characters, kept on the server for every device, shown in the list, the pane header and the pickers; the project folder stays in the small print) |
| BW | Find a pane in a long list | With ten agents running, finding the one you want meant scrolling cards; names (BV) made it findable, but not searchable. | S, built (a *Find a pane* box once the list has four or more panes: every word must match the name, project, path, target, agent, status, your last prompt or the agent's last reply; "2 of 9" and an empty-result message) |
| BX | Context on a Claude Code card | The context figure (BP) only showed for omp, because only omp's catalogue knows a model's window; a Claude pane near its limit looked like any other. | S, built (the card reads the Claude session log's last reply: "context 183K", amber from 200K; no percent, since Claude Code's log does not say whether the model has a 200K or a 1M window) |
| BY | Use the agent's suggested next message | omp and Claude Code draw a suggested next message in their empty input box; on the phone it could only be seen on the screen view and retyped. | S, built (the pane's message box is filled with it once per suggestion, with a note, never over a draft; omp's full text comes from its prediction table because the pane shows it cut to the width; Claude's is read from the screen) |
| BZ | See what a pane mute held back | A muted pane's finished alert was dropped without a trace, so unmuting meant wondering whether it had finished. | S, built (it goes to Recent alerts as "pane muted, not sent"; not counted in the snooze badge) |
| CA | Send the suggested message from the Panes list | "commit and push" and "continue" are what most replies are; each still meant opening the pane. | S, built (an idle omp or Claude pane's card carries its suggestion as a one-tap button) |
| CB | Routine questions inbox | `em routine` reaches a decision point and writes a gate file; there was no way to answer it from the phone. | M, built (Inbox view at `#/inbox`, push on new gate, radio/checkbox/button UI, atomic gate-file answer, `em routine tick` trigger) |
| CC | See and restart routines from the Inbox | The Inbox showed questions only; a routine that had failed (an expired login) or finished left no sign, and restarting it meant a terminal. | S, built (the latest run of each routine with the step it stopped at and why; *Retry* a failed run, *Run now* a finished one; a never-run routine is not listed) |
| CD | Notify for a confirmation taller than the screen | A confirmation for a long command (a heredoc, wrapped to a phone-sized pane) pushed its title out of the lines read, so no push came and the card said "working" while omp waited on Yes / No. | S, built (a box whose footer and Yes / No rows are at the bottom counts as a question; its text is read again from 400 lines; the pane list shows *needs you*) |
| CE | List routines that have never run, and files that fail to load | The Inbox learned routines from their runs, so a new routine could not be started from the phone, and a typo in its file showed nothing. | S, built (asks `em routine list --json`; a card per defined routine with its schedule and *Run now*; a broken file as a red line; run against the real `em` binary) |
| CF | Answer a routine question from its notification | Approving a routine's "go ahead?" meant opening the app, then the Inbox. | S, built (a single-choice question with up to three options carries them as notification buttons; the service worker's click handler is tested against a stub, not a real notification) |
| CG | Pause a routine from the phone | The only way to stop a scheduled routine for a holiday or a bad week was deleting its file. | S, built (`em routine pause|resume` hold new scheduled runs; *Pause 1 day*, *Pause 1 week* and *Resume* on each routine card, which says "on hold until ..."; run against the real `em`) |
| CH | See a routine run's steps | A failed run said which step stopped, but not what ran before it, how many tickets a scan found, or which item of a loop failed. | S, built (*Steps (n)* on each routine card, a native `details`: one line per step with status, item count and error) |
| CI | Android app: routine questions open the Inbox, have their own channel and buttons | The app's notifications knew only panes and Stats: a routine question opened the home page, sounded like a finished agent, and had no buttons. | S, built (view `inbox` accepted, a *Routine questions* channel, `gate:<option>` buttons posting `/api/gates/<id>/answer`; unit tests, debug build and lint pass; not run on a device) |
| CJ | Answer a routine question by typing | A routine could only ask to approve or pick; an instruction ("fix the login loop first") had no way in from the phone. | M, built (`ask: text` gates in `em routine`, a labelled box in the Inbox with its limits under it, `em routine answer --text`; run end to end against the real `em`, the text reaching a later step as one quoted argument) |
| CK | Notify when a routine run fails | A routine that failed overnight (an expired login) was only found by opening the Inbox; only questions pushed. | S, built (`routine-watch.ts` polls the run files every 30 s; a push naming the routine, the failed step and its error; shares the *Routine questions* switch, now *Routine questions and failures*; opens the Inbox; the first check after a start only remembers old failures; not run on a phone) |
| CL | Retry a failed routine from its notification | The failure push (CK) told you what broke, but retrying meant opening the app, then the Inbox. | S, built (a *Retry* button on the web push posting `/api/routines/<name>/retry`, the same route as the card; service worker tested against a stub; the Android notification has no button; not run on a phone) |
| CM | Count failed routines on the Inbox button | The ✦ badge counted open questions only, so a failed routine whose push was missed or muted left no sign outside the Inbox. | S, built (the badge adds routines whose latest run failed and its screen-reader name says both; polled every 30 s while the page is visible; not run on a phone) |
| CN | Ask before *Run now* | A routine can post to Jira or send mail, and *Run now* is a 44 px button next to the scroll area; one stray tap started it. | S, built (first tap shows "Run it?", a second within 4 s runs; *Retry* still starts at once since it follows reading the failure; not run on a phone) |
| CO | Inbox items in the tab title and app badge | BH put waiting agents there; a failed routine or open question did not show outside the app. | S, built (title and badge = waiting agents + open questions + failed routines; not run on a phone) |
| CP | Stop a running routine from the phone | Pause only holds new runs; an unattended agent loop that goes wrong kept running until someone killed it from a terminal. | M, built (*Stop run* on the card asks first, then `em routine stop`: the step in progress is killed with its process group, an open question is withdrawn, the run is abandoned and nothing is reported as broken) |
| CQ | See when a routine runs next | A card said when it last ran and its schedule ("mon,tue · 09:00-12:00 · every 2h") but not whether anything would start in the next hour or only on Monday. | S, built (`em routine list --json` gains `next`, worked out by the engine from days, windows, the repeat gap and a pause; the card shows "next run today 14:30") |
| CR | Task loops in routines (read the tasks from a database, one run per task, back to the first after the last, end after N passes or at a time) | A routine ran the same steps each time, so "take the board's tasks in turn until 19:00" meant an agent prompt that picked its own task. | M, built (`loop:` in the routine file, `em routine example task-board`; a card shows "task 3/7: <name>") |
| CS | See where a task loop stands | CR ran the loop but the card did not say which pass it was on, when it ends, or that it had ended. | S, built (`em routine list --json` gains `loop`: passes done, `max`, `until`, why it ended; the card shows "pass 2 of 3 · until 19:00") |
| BI | Approve a permission dialog from the Panes list; show it for Gemini and opencode panes too | Allowing a command meant opening the pane first, and for Gemini CLI and opencode the pane view never showed the buttons the server could answer. | S, built (the dialog on the card of a pane that needs you; one `canApprove` rule for list and view) |
| BJ | Filter the Panes list to the agents waiting on you | With a dozen panes, and approval dialogs now on the cards, the ones that need you were pages apart from each other. | S, built (*Needs you · N* chip; appears only while something waits) |
| U | See a project's git log | Git showed only what was uncommitted; what an agent had just committed meant a terminal. | S, built (History in the Git view: the current branch newest first, tap a commit for its message, files and each file's change; filter by message, author, file or folder, and date range) |
| T | Pin panes to the top of the list | The pane you care about is buried when ten agents run. | S, built |
| P | Approve or deny omp tool prompts from the notification or the pane | A stuck "Allow tool" prompt is the most common reason an agent waits. | M, built (omp: Allow tool and yes/no confirmations such as `rm -rf`; Claude Code: its numbered permission menu) |
| N | Answer an omp `ask` form by tapping its options | Answering meant opening the pane and driving arrow keys. | M, built (radio and checkbox forms, including typed *Other* answers) |
| J | Cost and token dashboard (was #10) | | M, built (Stats already had per-agent totals, a trend, by model and by project; added an All row summing agents) |
| K | Android: downloads, share sheet, first run on a real device (was #7) | The app has never run on a device. | M, built; not yet run on a device |
| L | Voice input in the composer (was #6) | The phone keyboard's own mic already types into the message box; a server-side whisper costs about 5 cores and 500 MB per clip. | Dropped (tried and removed) |
| R | Restyle: Ada (plum) first, then Geneva (near-black, green, Mona Sans) for easy night reading | The old blue-grey look was plain, and the plum was too busy at night. | S, built (Geneva) |
