# A monitor beside the steward

Backlog row MS in `mobile-next-features.md`. Status: built, not run on a phone.

## Need

The steward answers about panes one moment at a time. The person acts as the CEO of their agents and wants one screen for the day:

- every pane's workload, by project (what it runs, for how long, waiting or not),
- the host's resources, each provider's token use and what remains,
- the issues to resolve today,
- at the end of the day, a plan for tomorrow: the tasks, how long each should take, and which pane does which.

## Parts

| Part | Source (already read by the server) | Model |
| --- | --- | --- |
| Pane workload | pane list (`paneSnapshot`), grouped by project folder | none |
| Resources | `SystemStrip` (`system.ts`) | none |
| Tokens used and remaining | `AgentTotals` (`stats-summary.ts`, today), `QuotaStrip` (`quota.ts`) | none |
| Issues | panes waiting on the person, a context 85 % full or more, an idle pane with unpushed commits, a run over an hour, em tasks `failed`/`blocked` (one line per project), quota windows under 20 % | none |
| Tomorrow's plan | the open tasks, the panes and the issues | one cheap model call a day |

Issues come from em tasks and panes only. A Jira ticket shows up inside a task a pane works on, so there is no separate Jira source.
The numbers never wait for a model; the model writes only the plan and the minutes.

## Plan rules

- One plan a day, grouped on screen by the pane that does it; each line names its project.
- Written at a set time (default 17:30, changeable in the screen) and on *Plan now*. From 12:00 on it is for the next day, before that for today.
- A notification (`kind: digest`, so a device's Digest setting applies) says how many tasks and how long, and opens the Monitor. It can be turned off.
- **Which panes.** *Plan for these panes* (shown with two or more panes) picks the panes the plan is for; the daily plan and *Plan now* both use it. Only those panes' projects are planned. All ticked means every pane, including ones opened later. A choice whose panes have all closed plans for every pane.
- Each line: task, estimated minutes, pane, why. The model writes the task, project, minutes and why; the server picks the pane. A line goes to a pane of its own project that is not waiting on the person and has context below 85 %, the least loaded first, up to 7 h a pane. With none, it reads *Open a pane for the project* or *No free pane in the project*. The server keeps a task id only if it is on a board.
- Read-only like the steward: nothing is typed into a pane unless *Send to <pane>* is confirmed (`POST /api/panes/:id/reply`).
- The minutes are the model's estimate: tasks carry no time of their own.
