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
- **First or parallel.** Every line has a *stage* (1 to 9, default 1). Lines of one stage may run at the same time on different panes; a later stage starts after the earlier ones are done. The screen lists the run order ("First 1 task · Stage 2 …") and each line has a *Stage* and a *Pane* picker (`POST /api/monitor/plan/line {index, stage?, paneId?}`; a waiting or closed pane is refused). A line the person put on a pane stays there when the plan is revised. Nothing starts a stage by itself: *Send* types a pane's lines sorted by stage and says a later stage begins only when the person says the earlier ones are done. Two panes in the same repo and the same stage can still edit the same files.
- **Skip a task.** Each line has a *Skip* box (`POST /api/monitor/plan/line {index, skip}`). A skipped line stays listed but struck through; it is left out of the stage list, the hours, *Send* and Auto, and the talk keeps it skipped when the model rewrites the list; the talk can also skip or bring back a line ("skip task 3": the model gives `"skip": true|false` per line, and a line it says nothing about keeps its skip).
- **Which model plans.** The *Plan with* box (`model` in the settings) names the model for Plan now, Auto, the daily plan and the talk. A name starting `agy/` (the list comes from `agy models`, `GET /api/routines/agy-models`) is asked of agy in plan mode in an empty folder; any other name goes to omp, as before. Empty: omp's default.
- **Talk about the plan.** The box under the plan sends a message (`POST /api/monitor/plan/discuss {message}`, up to 1000 characters, one model call). The model answers in the transcript (`plan.chat`, the last 20 turns) and, when asked, returns the whole revised list with stages and pane numbers; a plain-text answer leaves the plan as it is. The talk ends when a new plan is written.
- **Implement with a model.** A pane's card has *Implement with*: *Send* then types `/model <name>` (as `POST /api/panes/:id/model`, which needs an idle omp or Claude pane; if it is refused nothing is sent) before the plan. The provider in the name (`anthropic/…`, `alibaba-token-plan/…`) is what selects the quota plan. The card shows the pane's current account. Switching a running pane's account directly is not possible: omp pins it per session.
- Read-only like the steward: nothing is typed into a pane unless *Send to <pane>* is confirmed (`POST /api/panes/:id/reply`).
- The minutes are the model's estimate: tasks carry no time of their own.

## Two modes

- **Quota first.** Before it plans or answers in a talk, the server reads the 5h/7d/month quota the status bar shows (`freshQuota`, the same data as the Account view) and puts it in the prompt: a window under 20 % means little or no work for that account, a low 5h window that resets soon fits work after the reset, a low 7d window means fewer and smaller tasks. The plan's summary names what limits the day.
- **Discuss.** *Plan now*, then talk it over, pick stage, pane and model per line, and *Send* each pane yourself (above). Nothing is typed without a tap.
- **Auto.** *Plan and run automatically* (`POST /api/monitor/auto {action: "start" | "stop"}`) writes a plan for the chosen panes from the quota left and types it itself into panes that are already open, no tap. Stage 1 goes to every pane that has lines in it; the next stage starts when each of those panes has been idle 15 s after it worked (a pane never seen working gets 90 s). It never opens a pane, and keeps each pane's current model and account: choosing a model per task is for Discuss.
- **Auto stops, and notifies, when** a pane it is using waits for the person (`kind: needs`), an account a pane in the stage uses has under 20 % in any window (`kind: quota`), a new plan is written (the run ends silently), or typing into a pane is refused. It refuses to start when quota is already under 20 %. Tasks with no pane are left out and counted in the finishing notification (`kind: finish`).
- State is in `monitor-auto.json` beside `monitor.json`, so a restart keeps a run. The tick runs every 20 s. An idle pane does not prove the task is done; two panes in one repo and stage can still edit the same files.
