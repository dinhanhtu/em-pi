# em-pi Android app

A shell around the em-pi mobile dashboard: a WebView, a pairing screen and two native screens (Panes, Inbox). Plain Java, no AppCompat; the only
library is Google's code scanner (`play-services-code-scanner`), which scans in a Play services screen, so the app
needs no camera permission and has no camera code. Needs Google Play services. The other library is `androidx.webkit`, for the page bridge below.

## Native home and the look

The launcher opens `NativeHomeActivity` (`MainActivity` stays the pairing screen and the WebView dashboard, and still
takes deep links). Its tabs:

- **Steward bubble**: a round button over every screen (tabs, panes, Console, Git and the rest), badged with how many panes need you or are working. Drag it out of the way of a composer; it rests on the nearer side. A tap opens the steward (report, ask, settings) in a sheet with a Console shortcut (the open pane's own console when a pane is in front). It reads `/api/panes` itself, so reports and read-aloud work on any screen. Over a pane it steps aside for the Latest and Top buttons when it has been dragged to the bottom-right.
- **Steward wording**: the steward's question box is one inset box like the message box's: the mic (and its engine badge) beside the text, and the wand (nine tones, To English and Check), the clip and Route below; Ask stays outside it. A reworded question replaces the text only if it was not edited meanwhile (`StewardWording`, `WordingCall`). The sheet pads itself by the keyboard, read from the window insets or, on ROMs that never report it, from the visible frame (`SheetInsets`).
- **Magnifier**: a small round button resting at the left or right edge, clear of the top bar and the bottom row, opens a lens, a borderless pill 96% of the screen wide that shows what is under it at 2x or 3x (two buttons under the pill, remembered). Drag the button anywhere along the edge and the pill anywhere on the screen; a tap puts the pill away. The web dashboard has the same lens.
- **Panes**: the pane list (polled every 3 s) with the system strip,
  search, agents / by-project / collapse / model filters, a More chip that opens the places the list links to (Pinned, Tasks, Alerts, Gemini, Monitor, This PC, Console, Sessions, Devices, + Project; a waiting Gemini note shows on it), project chips with swipe, and per card the status chip,
  notes, usage, activity, the last reply (collapse, translate, copy, pin, Speak), approvals, questions, the message box
  (modes, saved messages, later, attach, camera and recent pictures under "+", @project chips, mic (the host's tinyasr writes English or Vietnamese as spoken; a T / W / G badge beside the mic names the engine and, when the host offers Whisper or Gemini (English), a tap switches to it), queue, Check: the draft goes
  to `/api/wording/check` and its issues list under the box, a tap on a row puts that fix in, and Ctrl-G on a hardware keyboard does
  the same, `ComposeCheck`, `ComposeCheckView`, and so do the ask form's text and Other boxes, the ask deck's note box and the
  gate's text box, the queue form's "Message to send later" box, the console's answer box, the steward's question box, the saved message editor, the steward's report-focus setting, the Git commit message, the Routines "Say what it should do" box and the Monitor's "Talk about the plan" box, and the Sessions, Alerts, Tasks and Projects search boxes (`GhostBox.checked`, `SearchBox.checked`, `ComposeCheckView.under`; a fix that would pass a box's length limit is refused and the draft stays); "tell raspberry
  to run the tests" goes to that pane instead of this one, at once or after a Yes, `ComposeForward`) and Pin /
  Name / Close. Tap a card's head to open the pane page. Speak reads with the host's natural voice when the
  server has one (`/api/tts`), else the device voice; the steward reads through the same speaker. Tap the "waiting" /
  "needs approval" chip for the full-screen attention popup (approval, question, the reply, a message box with its own
  draft); its arrows and a sideways swipe walk the list, and "Next after send" goes on to the next pane after an answer.
  Tap a card's name to open the pane page natively (`PaneScreen`): the head with the state chip and the More tray
  (Next walks to the neighbouring pane; Console, Git and Explorer are native), the transcript with markdown, pictures an agent's reply names (a path on the host, as on the web; a web address stays a
  link), a project path an agent's reply names (relative to the project, in `code` or plain words) opens in the pane's Explorer on a tap, tool-call groups, Pin / Unpin under a message, result or diff, the Pinned list of the session, search and
  the sticky Session/Top bar (tap a sub-agent in it, or the parent line of a sub-agent, to read that session with a Back
  link; Select text pauses the page so the phone's handles pick text, and Copy all takes every message shown), the steward status line, the message box and, for a shell pane, the terminal view with
  the key pad (it floats over the page just above the key row, `PaneKeysFloat`, so it costs no height: drag its grip to move it, kept on the screen and per pane as `pane-key-pad-at:<pane>`; the terminal's search field completes to an earlier query that found something, `SearchRecent`, `search-recent.screen-find`: grey text after the caret, a line under the field to tap; the whole-session transcript search does the same from `search-recent.transcript`, `PaneTxSearchBar`; the pane list's Find box, the Pinned screen and a session's pinned panel do it through `SearchBox`, which also completes from the names on screen: pane and project names, pin projects and titles); a swipe or Next walks the list in its order. The "Pinned" chip on the list opens every pinned message of
  every session (search, one project at a time, Unpin); a tap reads that session at the message, with Back to the list.
  "Export" above a transcript copies the whole conversation as Markdown or saves it as a .md file in Downloads (the
  system's download manager, so a huge session comes whole). Under each message, Speak reads it (the same voice as on
  a card) and, on the agent's words, VI/EN swaps them for a Vietnamese translation of the same text. Naming a pane (Name or Rename on a card, the pane page or its
  steward details) completes what you type to a name another pane carries: grey text after the caret, tap the line under
  the box to take it. Where the web completes from the messages you sent (a question's answer and note, a gate's text,
  Later, saved messages, the steward's "what every report should cover") those native boxes do the same (`GhostBox`).
  The steward's settings also hold the web's two read-aloud switches (`PaneTxReader`): a pane that needs you reads its
  agent's last message when opened (on), and each new message is read in turn while it stays open (off).
  Settings has a Mini switch (the web's compact layout): tighter header, bars, bubbles, keys and
  message box, and Tools in place of More; the page is rebuilt when it is flipped, so scroll position and the open
  tray are not kept. A tap on a notification opens its pane's native page, the native Inbox, Stats, Projects, Tasks, Alerts, Sessions, Monitor, This PC, Console or Devices; other views
  open on the dashboard. Maths (`$..$` in a line, `$$..$$`, ```` ```math ````/```` ```tex ````) and ```` ```mermaid ```` fences are drawn as pictures by the bundled KaTeX, Mermaid and Viz.js (`dot`/`graphviz` fences; plantuml, d2 and dbml go through the server's Kroki when it has one, `DiagramKroki`)
  (`assets/diagram`, offline; about 8 MB more in the APK); a closed fence only, and one that fails to parse stays as its
  source. Graphviz and Kroki fences stay source. The search panel also has Jump to a time (a date and time, or Start, An hour ago, A day ago; the server finds the first
  message at or after it). A search result, a pin or a jump opens the transcript at that message with an accent outline, and a diff, result or tool group that holds it
  is opened. A search result also marks its word in every message drawn, with a bar of previous, next and clear under the header (`PaneTxMarks`; a fold never opened has no text to search, and Latest clears the marks). Reopening a transcript within 30 minutes brings back the message at the top of the view (`PaneTxSpots`, `em-pi.reading-spots`; up to 12 older pages are
  read to find it), and Latest forgets it. The session's totals sit in the pane page's header as a chip (the figure and a chevron); it opens the
  reading tools (First message, Pinned, Search, Select text), the token split and the sub-agents under the header, and a touch anywhere else closes them.
  The Stats tab (`StatsScreen`, web Stats.tsx) reads `/api/stats`, `/api/stats/summary`, `/api/stats/routines` and `/api/quota` every 30 s: the
  range chip (one chip when shut, the four when tapped; stored as `stats-range`), the per-agent totals table that also picks the source
  (omp, agy, Claude, the Alibaba slice; `stats-source`), spend per routine, the quota strip, the system strip, four tiles with the change against
  the stretch before, the over-time bars (a tap names a bucket, a drag reads along them, `StatsBarsView`) and the By model / By project rankings
  with their shares. A tap on a row of the spend per routine table opens Sessions narrowed to that routine (all agents, not only open: `SessionsFilters.pickRoutine`,
  the same stored filter the web writes). Compaction and App usage open under it (the usage switch is the same one as in Settings). Under a By project row the agents working in that folder show
  as under a routine's question, up to two with "+N more", a tap on the name opening the pane (`GatePanes.inProject`). The wording and sums are
  `StatsLogic`, tested in `StatsLogicTest`.
  The Projects screen (`ProjectsScreen`, web Projects.tsx; the pane list's "+ Project") reads `/api/projects` every 5 s: a search box (every word in
  the name), one All / Open now chip, the open target ("Opens in this app", "Opens in tmux"), and a row per folder with its git, open-pane count and "recent"
  mark (the six opened last come first, kept on the phone). A tap on a row opens its git state, panes and latest sessions in place (`ProjectPeek`, `GET /api/projects/detail`; a pane or session in it opens, and "Open a shell here" is the old tap that opens the project and goes to its pane); Start lists console (the terminal page, or the pane
  page for a rex pane), omp, claude, agy and issues (a note typed or, if the agent cannot take it yet, kept as that pane's draft). A reply that never came
  is rechecked for 6 s before saying whether the window opened (`ProjectOpen`, `ProjectRow`, `ProjectsFilter`, `ProjectsLogic`, tested in `ProjectsLogicTest`).
  The Tasks screen (`TasksScreen`, web Tasks.tsx; the pane list's "Tasks" chip, an overlay with Back rather than a tab) reads `/api/em/tasks` every 5 s: a
  filter chip for the status and project (kept on the phone), a search box (every word, over project, feature, id, description and status), tasks grouped by
  project and feature, and per task its status chips, "Send to agent" (a running agent, the task's own project first), the board's detail and a note box
  (`TasksLogic`, `TaskCalls`, `TaskPanel`, `TasksList`, `TasksFilter`, tested in `TasksLogicTest`). An "Agents today" card under the bar (`UsageToday`,
  tested in `UsageTodayTest`) sums today's requests, cost and tokens from `/api/stats/summary?range=today` (refreshed at most every minute); a tap opens the per-agent table under it
  (its rows and an "Open Stats" button go to Stats). The agent a task is sent to shows its activity strip under the picker (`TaskPanel`). The note box completes from the messages sent lately (`GhostBox`).
  The Recent alerts screen (`AlertsScreen`, web Alerts.tsx; the pane list's "Alerts" chip, an overlay with Back) reads `/api/alerts` every 15 s: the last
  week's notifications newest first under day headings, those a snooze or pane mute held back dimmed, an All / Held filter (kept on the phone), a search box
  from four alerts on, Clear (after a question, behind a More chip in the header) and a tap that opens the alert's pane, the Inbox, Stats, or the Monitor (`AlertsLogic`, tested in
  `AlertsLogicTest`). The top bar's snooze moon counts the held alerts not yet seen (`AlertsBadge`, read at most once a minute; opening this list clears it).
  The Gemini inbox (`GeminiNotesScreen`; the pane list's "Gemini" chip, an overlay with Back) reads `/api/gemini-notes` every 15 s: the notes in the
  connector's inbox (`~/.config/gemini-mcp/reports`, written by `em report` and the connector's watcher), split into Waiting for Gemini and Gemini has
  read (last week), as a glass card of inset rows with an accent bar and a status dot; a tap on a waiting note opens its pane, a waiting note's second line says "waiting 5m" ("just arrived" under a minute) and the Waiting tab's "Newest first" button flips the list to "Longest waiting first" (earliest written on top, sorted on the phone; the choice is kept on the phone), and a tap on a read note
  shows its full text (tap again to fold it; its second line adds "read 2h ago", from the `readAt` the server takes from the file's change time, which a move into `read/` sets; Undo of a delete puts the original time back from `read/.read-times.json`; on the row's right, under the agent/automatic label, a small stamp gives the same time as the clock: "Read 12:40" today, "Read Mon 12:40" within the six days before, "Read 22 Dec 12:40" before that, in the phone's time zone, none for a note with no read time), with Mark unread (POST `/api/gemini-notes/unread`, which moves that one file back out of `read/`), Open
  pane buttons; the Read tab's "Newest written first" button flips the list to "Newest read first" (the note Gemini read last on top, sorted on the phone by `readAt`; a note with no read time goes last) and back, and the choice is kept on the phone; each tab's sort button has that tab's note count ("3 notes") beside it, the sort button's own text ends with how long ago the newest note was written ("Newest first · 5m"; on the Read tab it follows the sort: read time under "Newest read first", written time under "Newest written first"; none when no note has that time), and on the Waiting tab the count adds how long the oldest and the newest note have waited ("3 notes · oldest 2h · newest 5m"; one note shows only its oldest), and on the Read tab the count adds how long ago Gemini read the earliest and the latest read note ("3 notes · oldest read 2d · newest read 5m", by `readAt`; a note with no read time is counted but not timed); the two tab pills read "Waiting · 3 · 2d–5m" and "Read · 5 · 1d–2h": the count and how long ago the oldest and the newest note were written (Waiting) or read (Read; one age when both are the same, none when no note has a read time), and a tap on a pill shows that tab, scrolls to its oldest note (the first age) and outlines it for a moment; on both tabs the "oldest" and "newest" labels are underlined and a tap scrolls the list to that note and outlines it for a moment; each tab's Delete all read / Delete all waiting
  (behind a More chip; a second tap confirms) sends the ids on screen to `/api/gemini-notes/delete-many`, so a note that arrived or was read meanwhile is not swept away unseen. A swipe right on a waiting note marks it read (POST `/api/gemini-notes/read` moves that one file into `read/`; Mark unread brings it back). A swipe left on a note deletes it with no second tap and no Delete button (`SwipeRow`; POST `/api/gemini-notes/delete` removes that one file; the Undo bar is the safety net). A delete shows "Deleted N notes" with an Undo button for 8 seconds (POST `/api/gemini-notes/undo`): the server keeps deleted notes a minute in `reports/.trash/`, out of Gemini's sight, then drops them. Nothing else here changes the inbox: only Gemini's `read_reports` and that swipe move a note to read (`GeminiNotesLogic`, tested in `GeminiNotesLogicTest`). While notes wait the chip reads "Gemini · N" and is filled
  (the pane list's own poll asks `/api/gemini-notes?count=1`, which counts the waiting files without reading them).
  The Devices screen (`DevicesScreen`, web Devices.tsx; the pane list's "Devices" chip, an overlay with Back) reads `/api/devices` and `/api/public-url` every 15 s:
  how this phone reaches the server (This PC, Tailscale, Public tunnel with the hint to try the tailnet address, Local network), the paired devices with when
  each paired and was last seen, Revoke after a question (this device warns that it signs itself out) and Revoke the other N (`DevicesLogic`, tested in
  `DevicesLogicTest`). A "Notifications" section (`NotifySettings`, `DigestPanel`, web NotifyPrefs.tsx and DigestSettings.tsx) holds this app's switch (starts or stops
  the background connection), the kinds this phone shows and its quiet hours (kept in the app and read by `NotifyFilter`), the daily summary with its time, "Send now" and
  cost limits, and the quota warning level (both saved on the server at once; `NotifyPrefsLogic`, tested in `NotifyPrefsLogicTest`). "Pair a device" (`DevicesPair`) makes
  a one-use code (`POST /api/pair`) and shows it as a QR code (`QrView`, drawn by the app's own encoder `QrCode`, `QrData`, `QrPenalty`: byte mode, level M, versions 1 to 40; `QrCodeTest`
  compares it with `qrencode` output) with the minutes left, Copy link and New code; the list is read again every 3 s while the code lives, so the device that pairs appears.
  The Sessions screen (`SessionsScreen`, web Sessions.tsx; the pane list's "Sessions" chip, an overlay with Back) reads `/api/sessions?children=titles` and
  `/api/sessions/open` every 10 s: past omp, agy and Claude Code sessions newest first under day headings, a search over title, project, folder and the titles of sub-agents (a card that matched only through one shows it),
  agent chips (All, omp, agy, claude, alibaba) with counts, "Open now" and "Routines" (pick one routine when several), "Clear filters", the totals line and
  "Load more sessions" (100 more per agent). A second box, "Search what was said" (`SessionsFind`, web ContentSearch.tsx), asks `/api/search` for the words inside the newest sessions of every agent or of one (chips, Clear); a hit line opens that session at the message with the words marked. A tap opens the session's page, native (`SessionScreen`): the whole session in the transcript reader (search, pins, copy, sub-agent
  links), with Resume (a first tap asks, a second starts it in a new pane and opens that; a note offers the pane when the same agent already runs in the folder) or, when it
  is open in a pane, Open pane, and "Continue in" omp or agy (`SessionActions`, tested in `SessionActionsLogicTest`). The same page opens from an Inbox routine's session and from
  an alert or pane card that links to one. A session that is open in a pane has "Open the pane" in the list (`SessionsLogic`, tested in `SessionsLogicTest`).
  Each card has a "Sub-agents" button (`SessionsSubs`): the list is asked without them to stay small, so a tap reads that one session's `/api/sessions/<id>?limit=1`, lists the
  sub-agents as the session page does (the last 3 days, "Show N older" for the rest, nested ones indented), and a tap on a row opens that sub-agent's session.
  The Monitor screen (`MonitorScreen`, web Monitor.tsx; the pane list's "Monitor" chip, an overlay with Back) reads `/api/monitor` and `/api/monitor/plan` every 10 s
  (every 3 s while a plan is being written or an auto run goes): the day's headline, "To settle today" (a tap opens the issue's pane), the plan with its run order,
  one card per pane with its tasks, Skip, Stage and Pane per task, "Model · Account" and "Send to <pane>" after a question (the model and the Claude account are
  set on the pane first, as on the web), Plan now / Plan again, Plan and run automatically / Stop auto run, "Plan settings" (the panes the plan is written for, the
  model, the daily time and Notify; a model typed there is saved before the plan is written), "Talk about the plan", and a card per project with its panes (a tap
  opens one, the activity strip sits under it) and board (`MonitorLogic`, `MonitorPlan`, `MonitorPlanText`, `MonitorPlanEdit`, `MonitorSettings`, `MonitorSendBox`,
  tested in `MonitorLogicTest`, `MonitorPlanTest` and `MonitorPlanEditTest`). A More chip in the header opens Stats. The plan model box also suggests agy's models (`agy/<model>`, `BulkModelField`).
  The This PC screen (`PcScreen`, web PcNode.tsx, which is only the pcnode panel in a frame; the pane list's "This PC" chip, an overlay with Back) reaches the
  sidecar through the dashboard's `/pcnode/*` proxy (it needs `EM_PCNODE_URL` on the server) and reads the levels and the lock every 5 s: the desktop (a shot on
  Refresh, a new one with every poll while Live is on), output and input volume with Mute, brightness, each monitor Turn off/on, "Listen 5 s" (the PC's microphone
  played on the phone) and Camera (only when the PC has one; nothing is captured before a tap), Lock now, Unlock, the Proximity lock and Auto-unlock switches, and
  the System card (CPU, memory, hottest sensor, battery, network and what is slowing the PC; one read takes the PC about 2 s, so it is asked every 10 s) (`PcLogic`,
  tested in `PcLogicTest`). A slider is sent when released and a poll does not move it while it is held. The Lock card has the "Lock after N s off WiFi" box (15 to 600, sent by Done or Set; `PcLogic.graceSeconds`).
  The Phones card pairs the phones the lock watches: Find my phone (the PC finds it through tailscale), Scan WiFi, the paired phones with when each last answered and Unpair, and a Devices on this WiFi fold whose rows have Name or Rename and This is my phone (`PcPhones`, `PcPhonesCard`, tested in `PcPhonesTest`).
  The Console screen (`ConsoleScreen`, web GlobalConsole.tsx; the pane list's "Console" chip, an overlay with Back) runs a command in a project folder of the PC
  (the spinner remembers the last folder; the server runs it with the host shell) and lists the runs newest first, since the command box is above them, read every
  second: the command, `running 3.2 s` / `done · 1.2 s` / `exit 2 · 1.2 s`, and the output with its colours. Each run has Stop (while it runs), Hide output, Show all
  output (the list carries only the last 8000 characters), Copy, Rerun, Edit (back into the box), Pin and Remove; Clear log removes what is not pinned. The arrows
  step through past commands and a key row types `| / ~ - -- && > $ * " ' . ../ 2>&1`; while a command runs, a line answers it (its standard input) and ^C interrupts it
  (`ConsoleLogic`, tested in `ConsoleLogicTest`). Clear log and Terminal sit behind a More chip in the header. Terminal opens a real shell in the folder (`POST /api/projects/open`, the project of the chosen folder or of the pane's folder) on the native pane page, for a command that asks something, as `sudo` does; the shell of each project is kept while the app lives and a closed one is opened again (`ConsoleShell`, tested in `ConsoleShellTest`). The key row under the command box has Attach (any file from the phone goes to the folder's upload route and its path, shell-quoted when needed, lands at the caret) and Recent (the files changed lately in the folder; a tap puts one in the command) (`ConsoleFiles`, `ConsoleRecent`, tested in `ConsoleFilesTest`). Pad shows the terminal's floating key pad over the box, kept on this phone: the arrows move the caret (right at the end takes the grey suggestion), up and down step through past commands, backspace and ^U edit, and the return runs the command (`ConsolePad`, `ConsolePadLogic`, tested in `ConsolePadLogicTest`). A command that runs sudo is not run in the log, which has no terminal for the password: it is typed at the project's shell pane (the one Terminal opens) and that pane opens (`ConsoleLogic.needsTerminal`, `ConsoleShell.typing`). A finished run that printed something has Share: after a warning it makes the run's public link (`POST .../console/<run>/share`, one hour, no sign-in), and the card then says how long it still works and has Copy link, Send… (the share sheet) and Revoke link; the link is built on `/api/public-url` (`ConsoleShare`, tested in `ConsoleShareTest`). A run card has Label (Rename once named, up to 80 characters, `ConsoleLabel`; the name shows above the command and an empty one removes it). A Find button in the header opens a search over the runs' output (`ConsoleFind`, tested in `ConsoleFindTest`): "n/N" over every run that is not folded, ▲/▼ to step, and an "Only" chip that cuts each output to the matching lines. The command box completes from the host's zsh history (grey text and a tap line, `GhostBox` with `PaneKeysHistory`). A pane's own Console (its tray's "Console") is the same screen over that pane, in that pane's folder, with Back to the pane and "Ask agent" on a run, which hands its command, exit and output to the pane's agent. A code block in a pane's reply has a Run button beside Copy code that opens this Console with the command in its input line, as the web's does; nothing runs until Run is pressed (`ConsoleDraft`, tested in `ConsoleDraftTest`).
  The Git screen (`GitScreen`, web GitView.tsx; a pane's Git chip, an overlay over that pane with Back) shows the branch and its ahead/behind, the remotes and the commit author,
  and runs Fetch, Pull (asks first) and Push (asks first). Branches switches (asks first) or creates one. Changes lists Conflicts, Staged, Changes and Untracked with Stage and
  Unstage per file or all at once, a tap on a file opens its diff, and the commit box keeps its draft on the phone until the commit goes through. History searches the log,
  pages 30 at a time (narrowed by a file or folder and a first and last day: `GitLogFilter`, `GitHistoryFilters`), and opens a commit to its message and file diffs, with Copy hash/message (`GitLogic`, `GitLog`, tested in `GitLogicTest`). Docs lists the project's Markdown files (a filter past 8) and reads one as a page with Copy text and, from 4 headings, a Contents list that scrolls to a heading and, from 3000 characters, a Find box that marks and steps between the matches (`GitDocs`, `GitDocFind`, `GitDocsLogic`, `GitTabs`, tested in `GitDocsLogicTest`). A link in a doc to another listed file, with or without an `#anchor`, opens that file at the heading, and a `#anchor` link scrolls within the page; a link to a file that is not listed reads as its label (`DocLinks`, `GitDocsPage`, tested in `DocLinksTest`). The commit message completes from the repository's own commit subjects (`PaneKeysHistory`); the dashboard's Git has nothing the native page lacks, so the page has no button to it.
  Docs also lists the diagram pages archify wrote and opens one in a locked-down WebView (`GitPagePreview`: scripts only, with no bridge into the app, file or content access, network, storage or navigation) 65% of the screen high with pan, pinch zoom and Full screen; a Markdown link to a page opens it (`GitDocsLogic.isPage`); a page whose text is over 4 MB says the answer is too large.
  The Explorer screen (`ExplorerScreen`, web ExplorerView.tsx; a pane's Explorer chip, an overlay over that pane with Back) lists the project's folders with breadcrumbs, a filter,
  sort (when a folder has 8 or more entries), git change marks and Changed and Newest lists, and finds names anywhere in the project; a folder holding only one folder is followed down. A file
  opens as text (Wrap, or the last 200 KB), a Markdown preview, a picture or a diff of its changes, with Copy text and Save (the system download manager); Copy path and Copy link (only when the server has a files host for it) sit behind a More chip. The pane keeps its last folder
  and file for the next visit (`ExplorerLogic`, `ExplorerData`, tested in `ExplorerLogicTest`). A folder page's Recent chip lists the last 5 files opened in the project (kept per project on the phone, `ExplorerRecent`). A folder page also shows the pane's activity strip (`ExplorerActivity`).
  The app keeps the dashboard's usage log (`Usage`; `/api/usage`, same screen and control names, so one Stats ranking): screens opened and held, controls
  tapped, taps that did nothing (rage), failed requests, a dashboard outage and crashes (exception name, file:line and the app's version, never the message). It never
  records what was typed or read. Settings has a "Usage log on/off" switch of its own; the dashboard in a browser has its own.
- **Inbox**: the routines' questions (single choice, multi-select with a minimum, text with min/max).
  The Inbox has no link to the dashboard: a routine's plan, steps, history and editing are native too. The **Autopilot** card on top turns
  autopilot on for 1, 4 or 12 hours (or extends or ends it), sets the wait, what it answers, and which routines and projects it leaves to
  you, and lists what it did (`AutopilotView`, `AutopilotState`, `AutopilotLog`; open or closed is kept like the web's). A question's text is drawn as markdown, selectable, with Show raw / Copy
  under it (`OutputText`, as a step's printed output and a failure are), and a "commit and push?" question has the web's fold "Project now:
  main · 3 changed": it lists the changed files and a file opens its coloured change (`GateGitFold`, `DiffText`). With two or more
  projects among the routines, one button under the count names the project shown and what waits there ("shop · 2 (5 in all)");
  a tap lists the projects, and picking one filters the questions (`InboxProjectBar`, `InboxScope`). Two or more open questions
  that only ask for an OK get one "OK all N" button, which answers them in turn and stops at the first refusal (`AckAllBar`).
  A question names its routine's project, and the up to two agents working in that folder show under it with their activity
  strip; a tap on the name opens the pane (`GatePanes`). An open question also has "Send to pane": it lists the panes with an agent in them, the ones the question names first, and forwards the question's title and body to the one you tap (`GateSend`, `GateSendLogic`). The commit-and-push fold shows only for a routine that has a project.
  "From your PC" lists what the PC's voice agent forwarded from the desktop's notifications: tick several and Mark read, fold
  the read ones in or out and Clear read (`OsNoticesView`, `OsNotices`). "Routines" lists each routine's last run (failed and
  waiting first), its result, what a running run is doing, schedule, next run and hold, with Run now and Stop run (tap twice),
  Retry, Resume and Pause 1 day / 1 week, following the project filter (`RoutinesView`, `RoutineCards`, `RoutineWords`). A card also
  says why a run is idle (on a break outside its time windows, `RoutineBreak`), how long a run usually takes and when it is well
  past that, that a "done" run skipped every step, and that the last runs all failed (with Pause 1 week beside it); a routine em no
  longer lists gets Clear history, a file em refused is listed with its error, and a stop shows em's answer (`RoutineNotes`). Each
  card has a "Plan (N steps)" fold (what each step of the file does, loop bodies indented) and a "Steps (N)" fold (what the last
  run did, the failed step in red, the skipped ones named together), plus the loop's pass line; they stay open or shut as on the
  web (`RoutineSteps`, `RoutineFold`). A card also shows what the routine spent today and over 7 days (money, or tokens for agents
  with no price; `RoutineSpend`) and an "Options" fold with a picker for each choice the file declares, which model or agent its
  steps use (`RoutineOptions`, `RoutineOptionsFold`). A failed run that hit its agent's quota offers "Retry with <agent>" for each other agent the file allows (`RoutineAgents`, `RoutineAgentSwitch`). A "History" fold lists the last runs, each opening to its steps, with what omp logged for it and its result (`RoutineHistory`, `RoutineHistoryFold`); "Show output" under a run's steps (and each history run) reads what its steps printed (`RoutineOutputs`, `RoutineOutputsFold`). A plan's List / Flow / Time buttons draw its steps as a chain coloured by the latest run, each with an Output button and Open session, or as bars along the run's time (`RoutineFlow`, `RoutineFlowView`, `RoutineFlowOutput`, `TrackBar`). "Show sessions" lists the agent sessions a run started with Open (the dashboard's session page), Resume and Compact (`RoutineSessions`, `RoutineSessionsFold`; a resume or compact asks twice). More on a card offers Edit (and Fix with words after a failed run): change the routine in your own words (an agent writes it; `RoutineAsk`), by the schedule form (days, time windows, repeat and each step's time limit, written into the file as text so comments survive; `RoutineScheduleFields`, `RoutineYaml`) or as the file's text, then Check, Save, Save and retry or Remove (`RoutineEditor`, `RoutineFileOps`). A file em refused has Edit and Fix with words, and "New routine" names one, picks its project and has an agent write it before anything is saved (`RoutineNew`, `RoutineEdits`). A "Project folders" fold adds a folder by path or from an open terminal and takes one off, so its `.em/routines` files are read (`RoutineFolders`); the path box completes from folders open in a terminal, then from folders added before (`ComposeField`).
- **Dashboard**: the WebView, for everything else.
- **Old app / New app** (`ClassicApp`): while the migration is unfinished, "Old app" makes a launch or a notification tap open the
  web dashboard first, as before the native screens; Back from it lands on this Home, whose button now reads "New app" and turns it off.
- **Look**: one of four light Aurora Glass themes (Morning Dew, Nordic Glacier, Spring Breeze, Pearl Studio; a drifting aurora behind frosted cards,
  native only), chosen under Look. The web dashboard keeps its own Original, Moderate or Colorful, read through the bridge ops
  `look` / `setLook`; the web CSS scales its tints with `--k` (0, 0.5, 1) just as `Look.tint` does, and the native screens ignore it.

## How it pairs

1. On the computer: `bun run mobile:pair` (QR in the terminal), or in the dashboard open **Devices**, **Show QR code**.
2. In the app tap **Scan QR code** (or paste the link). Only `http(s)://host/pair?code=…` links are accepted
   (`PairLink`), anything else is refused before it is loaded.
3. The app opens the link with the phone's model as the device name. The server spends the code, hands the WebView a
   cookie of its own and redirects to the dashboard; the app remembers that server.
4. Revoking the device in **Devices** makes the dashboard answer 401: the app forgets the server and shows the
   pairing screen again.

**No other device.** Type the server's address (`em-pi.ninosh.us`) in the link box and tap **Sign in with Cloudflare Access**
(`AccessLink`). Cloudflare Access asks for the owner's email PIN on `/access-login` only, and the server signs the phone in
after checking Access's signed token (`mobile/access-login.ts`). It needs `~/.config/em-pi/access.json`
(`{"team": "<org>.cloudflareaccess.com", "aud": "<application AUD tag>", "emails": ["owner@example.com"]}`); without it the route is a 404.

**Other addresses.** A phone paired on a Tailscale (or https) address asks the server for its other two (`/api/public-url`):
`url`, its public one (`~/.config/em-pi/public-url`), and `tailnet`, its `https://<pc>.<tailnet>.ts.net` (read from
`tailscale serve status --json`, or `EM_PI_TAILNET_URL` / `~/.config/em-pi/tailnet-url`; `mobile/tailnet-url.ts`).
It keeps them as *fallback* and *near*, only when they are https and were learned over https or the tailnet
(`Fallback.accept`). At launch, on a tapped notification, and for the notification stream and its replies, the app
probes every known address side by side (2.5 s at most) and uses the first that answers in the order **near, paired,
public**. Tailscale connects a phone on the PC's own Wi-Fi to it directly, so *near* is the local-network path without
opening the dashboard to the LAN in plain http (the app refuses cleartext, and the server listens on loopback only).
If the page's address stops answering while it is open, the app carries on at the next one in that order, with the same
device token copied to it. A new pairing clears both.

The WebView may only show the paired server; links to other sites open in the browser. Subframes are the exception
(`shouldOverrideUrlLoading` lets `!isForMainFrame()` through): a panel inside our own page — the *Pi* panel frames the
Pi's own origin — is not the app leaving it, and sending it to the browser would leave a blank frame in a page that
stays ours. The picture button in the
composer opens the phone's file picker: the page's own request first, then the system document picker, and a message
when the phone has no app that can pick a picture. A picker that closes OK with no file in it (some phones' galleries
do) hands over to the next picker by itself; when none returns a file, a toast shows what came back. A pick that
arrives after the phone restarted the app says so in a toast too. The activity handles every configuration change itself (density, font size,
locale and the like) so the picker cannot make the phone recreate it, which would drop the pending pick.

- **Page bridge** (`AppBridge`, `AppMessage`; page side `mobile/web/src/appBridge.ts`): the notification switch and choices, what was shared, the phone's voice (`Speech`) and the recorder (`Recorder`) reach the page as one message channel, `EmPiApp`, added with `WebViewCompat.addWebMessageListener` and an origin rule of the paired server only. It replaces `addJavascriptInterface`, which hands its objects to every frame: a sandboxed preview of an agent's HTML, or the terminal's frame, would have had the microphone. Now a frame of any other origin has no `EmPiApp`, and a request is checked again against the paired server and must come from the main frame. Requests are JSON `{id, op, args}`; answers `{id, ok, value|error}`; the app pushes `{event:"speech", type, id}`. The bridge is rebound before every page load, so it follows a re-pair, and is dropped when the device is revoked. The WebView component needs WebMessageListener support (WebView 74+); without it the page has no app features. The mic permission prompt (`onPermissionRequest`) was already limited to the paired origin and audio-only. **Not run on a device**: the message parsing and origin check have unit tests, the rest is compiled and linted only.
- **Downloads** (*Download .md* on a session): the system download manager fetches the file with the device's cookie
  and saves it to the Downloads folder, with its usual notification. Only URLs on the paired server are fetched
  (`Origins`); anything else gets a toast.
- **Share to em-pi** (`Shared`, `SharedJson`): the app is offered in other apps' share sheets for pictures (one or
  several) and plain text. The pictures are copied into the app's cache (at most 6, 20 MB each; the permission to read
  them ends with the activity) and the dashboard opens its *Send to…* page, which lists the agent panes. Picking one
  opens that pane with the text in the message box and the pictures attached (the same upload as the paperclip, so
  large photos are scaled down); nothing is sent until you press Send. *Discard* throws the share away. The page reads
  it through the app bridge (`shared.pending`) and fetches each picture from `/__shared/<n>`, which the app answers itself
  (`shouldInterceptRequest`, only for a page on the paired server) and deletes after use (`shared.clear`). Other
  file types are not accepted. **Not yet run on a device**: the JSON and URL parsing have unit tests, the intent
  handling is compiled and linted only; the web side was checked in a browser against a mocked bridge.
- **Notifications** (`EventService`): a WebView cannot receive web push and Firebase would need a Google account and a
  relay, so the app keeps its own connection instead. After pairing it starts a foreground service (a quiet "em-pi is
  watching your agents" notification) that holds `GET /api/events`, a Server-Sent Events stream of the same events the
  server web-pushes: needs you, finished, looks idle. Each becomes a native notification on its own channel (*Needs you*
  high, *Finished* default, *Looks idle* and *Daily summary* low, *Run gone quiet*, *Daily budget* and *Quota running low* default, *Routine questions* high), so Android's notification settings give per-kind control and Do Not
  Disturb stands in for quiet hours. A notification's tag is the pane, so a question replaces that pane's "finished".
  Tapping one opens that pane, or the Stats page for the daily summary, budget and quota warnings, or the Inbox for a routine question (`DashboardLink`; `MainActivity` is `singleTop`, the pane id is checked, `PaneIds`); a routine question (`kind: gate`, its own *Routine questions* channel, high importance) with one choice among up to three options carries them as buttons that post `/api/gates/<id>/answer` with the chosen option (`Answers.gateBody`; the server checks the question is still open); Yes / No buttons on a
  `y/n` question post `/api/panes/<id>/answer`, and Approve / Deny buttons on an omp or Claude Code permission prompt post
  `/api/panes/<id>/approval` with the dialog's id (`Answers`), and the *Reply* button opens Android's inline reply box (`RemoteInput`) and posts `/api/panes/<id>/reply`, all with the device's cookie (`AnswerReceiver`); the server
  still checks the question is on screen (and is that dialog) first. It reconnects with a 2 s to 60 s back-off (`Backoff`), treats 45 s of silence as a
  dead connection (the server pings every 15 s), stops on 401/403 (revoked), and restarts after a reboot or app update
  (`BootReceiver`). Android 13+ asks for the notification permission at first start. The Devices view has a switch for
  it (`notify.set`). The service type is `specialUse`, which has no time limit (Android 15 cuts
  `dataSync` services after 6 hours). Battery: one idle TCP connection; if a phone's battery saver kills it, exempt
  em-pi from battery optimisation. **Not yet run on a device**; only the line parser, back-off and pane-id check have
  unit tests, the service and notification code are compiled and linted only.
- **Wording assistant** (`WordingHelper`): inline wording checks, *Reply* on selected text and local-only style learning
  from the [Wording repo](https://github.com/dinhanhtu/wording-assistant), running inside the paired dashboard page
  only (`onPageFinished`, same-origin check). The page script is `assets/wording.webview.js`; refresh it with
  `./sync-wording.sh` after `npm run build` there. The model and project context stay on the computer: the page talks
  to the Reply helper (`companion/reply-helper.mjs`) over `tailscale serve --bg --https=9322 http://127.0.0.1:9322`,
  with the helper's token, and wording checks use its token-gated `POST /complete`. The phone holds no model key.
  To connect, run `npm run helper:link` in the Wording repo and scan the QR code (or open
  `wording-helper://setup?url=...&token=...`): the app accepts only an https `.ts.net` address and shows its host
  before it saves the address and token in its private preferences (`WordingHelper.parse`, unit-tested). The learned
  writing style stays in the dashboard origin's `localStorage` (`wording:style`) on the phone, is never synced, and
  only a trait summary with up to 3 redacted examples goes into a Reply prompt; the page's own settings panel has
  *Clear style data*. **Not yet run on a device**: link parsing and the injected script are unit-tested; the WebView
  injection, the intent filter and the camera-to-app hand-off are compiled and linted only (the bundle itself was
  driven in headless Chromium against a stub helper). If the camera does not open the link, `adb shell am start -a
  android.intent.action.VIEW -d '<link>'` does.
- **Wording in other apps** (same paired helper, `POST /complete`): select text anywhere and pick *Wording* in the
  selection menu (`WordingActionActivity`, `ACTION_PROCESS_TEXT`) to translate, improve or draft a reply; *Replace*
  writes the result back into an editable field. With *Notification access* granted in Settings (offered after
  pairing, and once on a later launch for an already-paired phone; sideloaded builds may need *Allow restricted
  settings* in the app info first), `MessageListener` posts a quiet "Draft a reply" notification for each message
  that has a reply box (channel *Reply drafts*, mute it in system settings). The message text stays in memory until that
  offer is tapped; *Send* then fires the messaging app's own reply button (`PendingReplies`), and never without the tap.
  Unit-tested: prompts, helper answers, offer filter. **Not run on a device**: the listener, the menu entry and the send
  path are compiled and linted only.
- Not in a WebView: clipboard copy needs https (the dashboard falls back to the old copy command otherwise).
  Plain `http://` servers are blocked by default (`usesCleartextTraffic="false"`); use the https tunnel, or change that
  for a Tailscale address.

## Build (NixOS, no SDK installed)

```sh
cd android
nix-build sdk.nix -o .sdk                      # Android SDK 36 from nixpkgs (large, once)
echo "sdk.dir=$(readlink -f .sdk)/libexec/android-sdk" > local.properties
SDK=$(readlink -f .sdk)/libexec/android-sdk
ANDROID_HOME=$SDK ./gradlew --no-daemon -Pandroid.aapt2FromMavenOverride=$SDK/build-tools/36.0.0/aapt2 \
  testDebugUnitTest assembleDebug lintDebug
```

The APK is `app/build/outputs/apk/debug/app-debug.apk`. For a signed release build run `./release.sh`: it reads the
key from `~/.android/empi-release.{jks,pass}` (outside the repo; the one-time `keytool` line is in the script) and
checks the signature. Without `EMPI_KEYSTORE` set, `assembleRelease` leaves the APK unsigned. A phone with the
debug-signed app must uninstall it once before the release-signed one installs, and pairing is done again.
