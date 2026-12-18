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
- Each line: task, estimated minutes, pane, why. The server keeps a task id only if it is on a board, never gives work to a pane that waits on the person, and never gives a task to a pane of another project; a line with no fitting pane reads *open one for the project*.
- Read-only like the steward: nothing is typed into a pane unless *Send to <pane>* is confirmed (`POST /api/panes/:id/reply`).
- The minutes are the model's estimate: tasks carry no time of their own.
